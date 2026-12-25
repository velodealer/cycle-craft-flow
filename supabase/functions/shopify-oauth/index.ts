// Shopify OAuth + configuration endpoint.
// GET  with ?code=&shop=  → OAuth callback from Shopify (browser redirect, no JWT)
// POST { action }         → authenticated JSON API
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { allowedOrigin } from '../_shared/ebay-oauth-origin.ts';
import { callerBusiness } from '../_shared/tenant.ts';
import {
  serviceClient,
  loadIntegration,
  loadIntegrationByShop,
  loadSettings,
  saveSettings,
  normaliseShopDomain,
  redirectUri,
  webhookUrl,
  fetchShopName,
  fetchLocations,
  ensureWebhooks,
  requireUser,
  requireRole,
  hmacHex,
  timingSafeEqual,
  type ShopifySettings,
} from '../_shared/shopify.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const FALLBACK_APP_ORIGIN = Deno.env.get('SHOPIFY_APP_ORIGIN')
  || 'https://id-preview--ccc5c487-99e6-4e3f-8a56-0755e4113f30.lovable.app';

/** True when the install started on Shopify (no VeloDealer session to return to). */
function isInstallState(state: string | null): boolean {
  if (!state) return false;
  try {
    return decodeURIComponent(state).startsWith('install|');
  } catch {
    return false;
  }
}

function safeOrigin(state: string | null): string {
  if (!state) return FALLBACK_APP_ORIGIN;
  try {
    const decoded = decodeURIComponent(state);
    const origin = decoded.split('|')[0];
    return allowedOrigin(origin, FALLBACK_APP_ORIGIN);
  } catch { /* ignore */ }
  return FALLBACK_APP_ORIGIN;
}

const backToApp = (origin: string, params: Record<string, string>) => {
  const qs = new URLSearchParams({ tab: 'integrations', ...params });
  return new Response(null, { status: 302, headers: { Location: `${origin}/settings?${qs}` } });
};

/** Merchants arriving from a Shopify install land on sign-in/sign-up with the store carried across. */
const toSignUp = (shop: string, params: Record<string, string> = {}) => {
  const qs = new URLSearchParams({ shopify: 'connected', shop, ...params });
  return new Response(null, {
    status: 302,
    headers: { Location: `${FALLBACK_APP_ORIGIN}/auth?${qs}` },
  });
};

const CLAIM_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const WEBHOOK_TOPICS = ['orders/paid', 'orders/cancelled', 'refunds/create'];
// Compliance topics and app/uninstalled are declared in shopify.app.toml.

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = serviceClient();
  const url = new URL(req.url);

  // ---- OAuth callback from Shopify ----
  if (req.method === 'GET' && url.searchParams.get('code') && url.searchParams.get('shop')) {
    const state = url.searchParams.get('state');
    try {
      const clientId = Deno.env.get('SHOPIFY_CLIENT_ID');
      const clientSecret = Deno.env.get('SHOPIFY_CLIENT_SECRET');
      if (!clientId || !clientSecret) throw new Error('SHOPIFY_CLIENT_ID / SHOPIFY_CLIENT_SECRET are not configured');

      // Verify Shopify's query signature.
      const params = new URLSearchParams(url.search);
      const providedHmac = params.get('hmac') || '';
      params.delete('hmac');
      params.delete('signature');
      const sorted = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => `${k}=${v}`).join('&');
      const expected = await hmacHex(clientSecret, sorted);
      if (!timingSafeEqual(expected, providedHmac)) throw new Error('Signature check failed');

      const shop = normaliseShopDomain(url.searchParams.get('shop')!);

      // Install flow: the state must be one we issued, for this shop, unused and < 10 minutes old.
      if (isInstallState(state)) {
        const { data: st } = await supabase.from('shopify_oauth_states')
          .delete().eq('state', decodeURIComponent(state!)).select('shop, created_at').maybeSingle();
        const fresh = st && Date.now() - new Date(st.created_at).getTime() < 10 * 60 * 1000;
        if (!st || !fresh || st.shop !== shop) throw new Error('Install session expired or invalid — please start the install again from Shopify');
      }
      const tokenRes = await fetch(`https://${shop}/admin/oauth/access_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code: url.searchParams.get('code'),
        }),
      });
      const tokenText = await tokenRes.text();
      if (!tokenRes.ok) throw new Error(`Token exchange failed [${tokenRes.status}]: ${tokenText}`);
      const tokens = JSON.parse(tokenText);

      const connection = { shop_domain: shop, access_token: tokens.access_token as string };

      let shopName = shop;
      let locationId: string | undefined;
      try {
        shopName = await fetchShopName(connection);
      } catch { /* non-fatal */ }
      try {
        const locations = await fetchLocations(connection);
        const active = locations.find((l) => l.active) ?? locations[0];
        if (active) locationId = active.id;
      } catch { /* non-fatal */ }

      // Shopify's install page cannot tell us which dealership started this, so the
      // approved store is held here until a signed-in admin claims it with this one-time code.
      const claim = crypto.randomUUID();
      await supabase.from('shopify_oauth_states').delete().lt('created_at', new Date(Date.now() - CLAIM_TTL_MS).toISOString());
      const { error: holdErr } = await supabase.from('shopify_oauth_states').insert({
        state: `claim|${claim}`,
        shop,
        pending: {
          shop_domain: shop,
          access_token: tokens.access_token,
          scope: tokens.scope,
          shop_name: shopName,
          location_id: locationId,
          connected_at: new Date().toISOString(),
        },
      });
      if (holdErr) throw new Error('Could not save the approved store — please try again');

      await ensureWebhooks(connection, WEBHOOK_TOPICS, webhookUrl());

      if (isInstallState(state)) return toSignUp(shop, { claim });
      return backToApp(safeOrigin(state), { shopify: 'connected', claim });
    } catch (e) {
      console.error('Shopify callback error', e);
      const message = String((e as Error).message).slice(0, 300);
      if (isInstallState(state)) {
        return toSignUp(url.searchParams.get('shop') ?? '', { shopify: 'error', message });
      }
      return backToApp(safeOrigin(state), { shopify: 'error', message });
    }
  }

  // ---- Authenticated JSON API ----
  let userId: string;
  let businessId = '';
  try {
    const user = await requireUser(req, supabase);
    await requireRole(supabase, user.id, ['admin', 'owner']);
    userId = user.id;
    businessId = (await callerBusiness(supabase, req))?.businessId ?? '';
    if (!businessId) throw new Error('Your account is not linked to a dealership');
  } catch (e) {
    return json({ error: (e as Error).message }, 401);
  }

  try {
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const action = body.action || url.searchParams.get('action') || 'status';

    if (action === 'status') {
      const row = await loadIntegration(supabase, businessId);
      const settings = ((row?.settings ?? {}) as ShopifySettings) || {};
      return json({
        connected: Boolean(row?.is_active && settings.access_token && settings.shop_domain),
        shop_domain: settings.shop_domain ?? null,
        shop_name: settings.shop_name ?? null,
        connected_at: settings.connected_at ?? null,
        auto_list: settings.auto_list ?? true,
        product_type: settings.product_type ?? 'Bicycle',
        vendor: settings.vendor ?? '',
        location_id: settings.location_id ?? null,
        callback_url: redirectUri(),
      });
    }

    if (action === 'auth_url') {
      // Installation must begin on a Shopify-owned surface: send the merchant to
      // Shopify's own install page, which then calls our install entry point.
      const clientId = Deno.env.get('SHOPIFY_CLIENT_ID');
      if (!clientId) throw new Error('SHOPIFY_CLIENT_ID is not configured');
      return json({
        url: `https://admin.shopify.com/oauth/install?client_id=${encodeURIComponent(clientId)}`,
      });
    }

    // Hands a just-approved store to the caller's dealership. One use only.
    if (action === 'claim') {
      const code = String(body.claim ?? '');
      if (!/^[0-9a-f-]{36}$/i.test(code)) return json({ error: 'That Shopify connection link is not valid' }, 400);
      const key = `claim|${code}`;
      const { data: held } = await supabase.from('shopify_oauth_states').select('shop, created_at').eq('state', key).maybeSingle();
      if (!held || Date.now() - new Date(held.created_at).getTime() > CLAIM_TTL_MS) {
        return json({ error: 'That Shopify connection has expired — press Connect again' }, 410);
      }
      const other = await loadIntegrationByShop(supabase, held.shop);
      if (other && (other as any).is_active && (other as any).business_id !== businessId) {
        return json({ error: 'That Shopify store is already connected to another VeloDealer account' }, 409);
      }
      const { data: taken } = await supabase.from('shopify_oauth_states').delete().eq('state', key).select('pending').maybeSingle();
      if (!taken?.pending) return json({ error: 'That Shopify connection has already been used' }, 410);
      await saveSettings(supabase, businessId, taken.pending as ShopifySettings);
      console.log(`Shopify store ${held.shop} claimed by ${userId}`);
      return json({ ok: true });
    }

    if (action === 'save_settings') {
      const settings = await saveSettings(supabase, businessId, {
        auto_list: Boolean(body.auto_list),
        product_type: typeof body.product_type === 'string' ? body.product_type.slice(0, 80) : undefined,
        vendor: typeof body.vendor === 'string' ? body.vendor.slice(0, 80) : undefined,
        location_id: typeof body.location_id === 'string' ? body.location_id : undefined,
      });
      return json({ ok: true, auto_list: settings.auto_list });
    }

    if (action === 'locations') {
      const settings = await loadSettings(supabase, businessId);
      if (!settings.access_token || !settings.shop_domain) return json({ locations: [] });
      const list = await fetchLocations(settings as { shop_domain: string; access_token: string });
      return json({ locations: list.map((l) => ({ id: l.id, name: l.name })) });
    }

    if (action === 'disconnect') {
      const row = await loadIntegration(supabase, businessId);
      if (row) {
        const { error } = await supabase
          .from('integrations')
          .update({ settings: {}, is_active: false, updated_at: new Date().toISOString() })
          .eq('id', (row as { id: string }).id);
        if (error) throw new Error(error.message);
      }
      console.log(`Shopify disconnected by ${userId}`);
      return json({ ok: true });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (e) {
    console.error('shopify-oauth error:', (e as Error).message);
    return json({ error: (e as Error).message }, 400);
  }
});
