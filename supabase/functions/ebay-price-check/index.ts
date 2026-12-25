// Looks up live eBay asking prices (Browse API) with the platform's own app token.
// Read-only: it never touches a dealer's eBay account or any listing.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { apiBase, ebayAppToken, ebayMessage, loadSettings, requireUser, serviceClient } from '../_shared/ebay.ts';
import { assertTenantRow } from '../_shared/tenant.ts';
import { demoBlock } from '../_shared/demo.ts';
import { browseFilter, CACHE_HOURS, canPriceCheck, DAILY_CAP, MAX_QUERY, overCap, priceSummary, projectItems, queryKey } from '../_shared/ebay-price-check.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const Body = z.object({
  q: z.string().trim().min(2).max(MAX_QUERY),
  condition: z.enum(['used', 'new', 'any']).default('any'),
  bike_id: z.string().uuid().nullish(),
});

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // deno-lint-ignore no-explicit-any
  const supabase: any = serviceClient();

  let businessId: string;
  try {
    const user = await requireUser(req, supabase);
    const { data: profile } = await supabase.from('profiles')
      .select('id, role, business_id').eq('user_id', user.id).is('deleted_at', null).maybeSingle();
    if (!profile?.business_id) return json({ error: 'Forbidden' }, 403);
    const { data: extra } = await supabase.from('staff_roles')
      .select('role').eq('profile_id', profile.id).eq('business_id', profile.business_id);
    // deno-lint-ignore no-explicit-any
    const roles = [profile.role, ...((extra ?? []) as any[]).map((r) => r.role)];
    if (!canPriceCheck(roles)) return json({ error: 'Your sign-in cannot check prices' }, 403);
    businessId = profile.business_id;
  } catch (e) {
    return json({ error: (e as Error).message }, 401);
  }

  try {
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: 'Enter at least two characters to search', fields: parsed.error.flatten().fieldErrors }, 400);
    const { q, condition, bike_id } = parsed.data;

    if (bike_id) {
      try { await assertTenantRow(supabase, req, 'bikes', bike_id); }
      catch (e) { return json({ error: (e as Error).message }, (e as { status?: number }).status ?? 403); }
      const demo = await demoBlock(supabase, 'bikes', bike_id, corsHeaders);
      if (demo) return demo;
    }

    const marketplace = (await loadSettings(supabase, businessId)).marketplace_id || 'EBAY_GB';
    const key = queryKey(q, condition);

    // Results are public eBay data, so one dealership's lookup can serve another's identical search.
    const { data: hit } = await supabase.from('ebay_price_lookups').select('payload, created_at')
      .eq('marketplace_id', marketplace).eq('query_key', key).gte('created_at', hoursAgo(CACHE_HOURS))
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (hit) return json({ ...hit.payload, cached: true, checked_at: hit.created_at });

    const { count, error: countError } = await supabase.from('ebay_price_lookups')
      .select('id', { count: 'exact', head: true }).eq('business_id', businessId).gte('created_at', hoursAgo(24));
    if (countError) throw new Error(countError.message); // fail closed: never spend the shared allowance uncounted
    if (overCap(count ?? 0)) return json({ error: `Your dealership has used today's ${DAILY_CAP} eBay price checks. Try again tomorrow.` }, 429);

    const url = `${apiBase('production')}/buy/browse/v1/item_summary/search?${new URLSearchParams({ q, limit: '25', filter: browseFilter(condition) })}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${await ebayAppToken('production')}`, 'X-EBAY-C-MARKETPLACE-ID': marketplace },
    });
    if (res.status === 429) return json({ error: 'eBay has reached its daily lookup limit for the platform. Try again tomorrow.' }, 429);
    if (!res.ok) {
      const text = await res.text();
      console.error(`eBay browse ${res.status}: ${text.slice(0, 500)}`);
      return json({ error: `eBay could not run this search: ${ebayMessage(text)}` }, 502);
    }

    const items = projectItems(await res.json());
    const payload = { items, summary: priceSummary(items) };
    const { error: saveError } = await supabase.from('ebay_price_lookups')
      .insert({ business_id: businessId, marketplace_id: marketplace, query_key: key, payload });
    if (saveError) throw new Error(saveError.message);
    await supabase.from('ebay_price_lookups').delete().lt('created_at', hoursAgo(24 * 7));
    return json({ ...payload, cached: false, checked_at: new Date().toISOString() });
  } catch (e) {
    console.error('ebay-price-check failed', e);
    return json({ error: (e as Error).message }, 500);
  }
});
