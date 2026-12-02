import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { ALLOWED_STAFF_ROLES, checkStaffChange, primaryStaffRole } from '../_shared/staff-roles.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({ action: z.literal('update'), profile_id: z.string().uuid(), name: z.string().trim().min(1).max(120), email: z.string().trim().email().max(255), roles: z.array(z.enum(ALLOWED_STAFF_ROLES as [string, ...string[]])).min(1).max(8) }),
  z.object({ action: z.literal('set_active'), profile_id: z.string().uuid(), active: z.boolean() }),
  z.object({ action: z.literal('remove'), profile_id: z.string().uuid() }),
]);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const auth = req.headers.get('Authorization');
    if (!auth) return json({ error: 'Unauthorized' }, 401);
    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: u, error: ue } = await userClient.auth.getUser();
    if (ue || !u.user) return json({ error: 'Unauthorized' }, 401);
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;

    const { data: caller } = await admin.from('profiles').select('id, business_id, role, deleted_at').eq('user_id', u.user.id).maybeSingle();
    const { data: sa } = await admin.from('super_admins').select('user_id').eq('user_id', u.user.id).maybeSingle();
    const isSuper = !!sa;
    if (!caller || caller.deleted_at) return json({ error: 'Forbidden' }, 403);
    const { data: callerRoles } = await admin.from('staff_roles').select('role').eq('profile_id', caller.id);
    const isManager = [caller.role, ...(callerRoles ?? []).map((r) => r.role)].some((r) => r === 'admin' || r === 'owner');
    if (!isManager && !isSuper) return json({ error: 'Only an owner or admin can manage staff' }, 403);

    // Target and its dealership
    let businessId = caller.business_id as string;
    let target: { id: string; user_id: string; business_id: string; email: string; name: string } | null = null;
    if (body.action !== 'list') {
      const { data: t } = await admin.from('profiles').select('id, user_id, business_id, email, name, deleted_at').eq('id', body.profile_id).maybeSingle();
      if (!t || t.deleted_at) return json({ error: 'Staff member not found' }, 404);
      if (t.business_id !== caller.business_id && !isSuper) return json({ error: 'Staff member not found' }, 404);
      target = t;
      businessId = t.business_id;
    }

    const { data: profs } = await admin.from('profiles').select('id, user_id, name, email, role, created_at, deleted_at').eq('business_id', businessId);
    const { data: roleRows } = await admin.from('staff_roles').select('profile_id, role').eq('business_id', businessId);
    const rolesOf = (p: { id: string; role: string | null }) => {
      const set = new Set((roleRows ?? []).filter((r) => r.profile_id === p.id).map((r) => r.role as string));
      if (p.role) set.add(p.role);
      return ALLOWED_STAFF_ROLES.filter((r) => set.has(r));
    };
    const staff = (profs ?? []).map((p) => ({ profileId: p.id, roles: rolesOf(p), removed: !!p.deleted_at }));

    if (body.action === 'list') {
      const people = await Promise.all((profs ?? []).filter((p) => !p.deleted_at).map(async (p) => {
        const { data } = await admin.auth.admin.getUserById(p.user_id);
        const banned = data.user?.banned_until ? new Date(data.user.banned_until) > new Date() : false;
        return { id: p.id, user_id: p.user_id, name: p.name, email: data.user?.email ?? p.email, roles: rolesOf(p), created_at: p.created_at, last_sign_in_at: data.user?.last_sign_in_at ?? null, active: !banned };
      }));
      return json({ people, me: caller.id });
    }

    const t = target!;
    if (body.action === 'update') {
      const err = checkStaffChange(staff, caller.id, t.id, { roles: body.roles });
      if (err) return json({ error: err }, 400);
      if (body.email.toLowerCase() !== (t.email ?? '').toLowerCase()) {
        const { error } = await admin.auth.admin.updateUserById(t.user_id, { email: body.email, email_confirm: true });
        if (error) return json({ error: error.message.includes('already') ? 'That email is already used by another account.' : error.message }, 400);
      }
      const { error: pe } = await admin.from('profiles').update({ name: body.name, email: body.email, role: primaryStaffRole(body.roles) }).eq('id', t.id);
      if (pe) return json({ error: pe.message }, 500);
      await admin.from('staff_roles').delete().eq('profile_id', t.id).not('role', 'in', `(${body.roles.join(',')})`);
      const { error: re } = await admin.from('staff_roles').upsert(body.roles.map((role) => ({ business_id: businessId, profile_id: t.id, role })), { onConflict: 'profile_id,role', ignoreDuplicates: true });
      if (re) return json({ error: re.message }, 500);
      return json({ ok: true });
    }

    if (body.action === 'set_active') {
      if (!body.active) {
        const err = t.id === caller.id ? "You can't disable yourself." : checkStaffChange(staff, caller.id, t.id, { remove: true });
        if (err) return json({ error: err }, 400);
      }
      const { error } = await admin.auth.admin.updateUserById(t.user_id, { ban_duration: body.active ? 'none' : '876000h' });
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    if (body.action === 'remove') {
      const err = checkStaffChange(staff, caller.id, t.id, { remove: true });
      if (err) return json({ error: err }, 400);
      const { error } = await admin.auth.admin.updateUserById(t.user_id, { ban_duration: '876000h' });
      if (error) return json({ error: error.message }, 500);
      await admin.auth.admin.signOut(t.user_id).catch(() => null);
      await admin.from('profiles').update({ deleted_at: new Date().toISOString() }).eq('id', t.id);
      await admin.from('staff_roles').delete().eq('profile_id', t.id);
      return json({ ok: true });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Unknown error' }, 500);
  }
});
