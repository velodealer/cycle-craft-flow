// Removes the walkthrough's demo bikes and everything created with them.
// Only ever touches rows marked is_demo in the caller's own dealership.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const Body = z.object({ action: z.literal('remove') });

/** Lists every file under a storage folder (one level of sub-folders is enough for bike photos). */
async function listAll(admin: any, bucket: string, prefix: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string, depth: number) => {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await admin.storage.from(bucket).list(dir, { limit: 1000, offset });
      if (error) throw new Error(error.message);
      for (const item of data ?? []) {
        const path = `${dir}/${item.name}`;
        if (item.id === null && depth < 3) await walk(path, depth + 1); else out.push(path);
      }
      if (!data || data.length < 1000) break;
    }
  };
  await walk(prefix, 0);
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return json({ error: 'Missing Authorization header' }, 401);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth?.user) return json({ error: 'Invalid or expired session' }, 401);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);

    const { data: profile } = await admin.from('profiles')
      .select('id, role, business_id, deleted_at').eq('user_id', auth.user.id).maybeSingle();
    if (!profile?.business_id || profile.deleted_at) return json({ error: 'Forbidden' }, 403);
    const { data: extra } = await admin.from('staff_roles').select('role').eq('profile_id', profile.id);
    const roles = [profile.role, ...((extra ?? []) as any[]).map((r) => r.role)];
    if (!roles.some((r) => r === 'owner' || r === 'admin')) return json({ error: 'Only an owner or admin can remove the demo bike' }, 403);
    const businessId = profile.business_id as string;

    const { data: bikes, error: bikesError } = await admin.from('bikes')
      .select('id').eq('business_id', businessId).eq('is_demo', true);
    if (bikesError) return json({ error: bikesError.message }, 500);
    const bikeIds = (bikes ?? []).map((b: any) => b.id as string);

    const fail = (label: string, error: any) => json({ error: `Could not remove demo ${label}: ${error.message}` }, 500);
    const storageErrors: string[] = [];

    if (bikeIds.length) {
      // Files first: every demo photo lives under the bike's own folder.
      for (const id of bikeIds) {
        try {
          // Guided photos sit under the dealership folder; intake photos use their own prefixes.
          const paths: string[] = [];
          for (const prefix of [`${businessId}/${id}`, `bike-${id}`, `intake-${id}`, `serial-${id}`, `register-check-${id}`]) {
            paths.push(...await listAll(admin, 'bike-photos', prefix));
          }
          for (let i = 0; i < paths.length; i += 100) {
            const { error } = await admin.storage.from('bike-photos').remove(paths.slice(i, i + 100));
            if (error) storageErrors.push(error.message);
          }
        } catch (e) { storageErrors.push((e as Error).message); }
      }

      // Rows that do not cascade from the bike, in dependency order.
      let r = await admin.from('bikes').update({ part_exchange_invoice_id: null }).in('id', bikeIds).eq('business_id', businessId).eq('is_demo', true);
      if (r.error) return fail('part exchange links', r.error);
      r = await admin.from('invoices').delete().eq('business_id', businessId).eq('is_demo', true);
      if (r.error) return fail('invoices', r.error);
      r = await admin.from('parts').delete().eq('business_id', businessId).in('bike_id', bikeIds);
      if (r.error) return fail('parts', r.error);
      r = await admin.from('parts').delete().eq('business_id', businessId).in('stripped_from_bike_id', bikeIds);
      if (r.error) return fail('stripped parts', r.error);
      r = await admin.from('jobs').delete().eq('business_id', businessId).in('bike_id', bikeIds);
      if (r.error) return fail('jobs', r.error);
      r = await admin.from('bikes').delete().eq('business_id', businessId).eq('is_demo', true).in('id', bikeIds);
      if (r.error) return fail('bikes', r.error);
    } else {
      const r = await admin.from('invoices').delete().eq('business_id', businessId).eq('is_demo', true);
      if (r.error) return fail('invoices', r.error);
    }
    const c = await admin.from('external_owners').delete().eq('business_id', businessId).eq('is_demo', true);
    if (c.error) return fail('customer', c.error);

    return json({ ok: true, removed_bikes: bikeIds.length, storage_errors: storageErrors });
  } catch (e) {
    return json({ error: (e as Error).message ?? 'Unknown error' }, 500);
  }
});
