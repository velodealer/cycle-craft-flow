import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const ALLOWED_ROLES = ['owner', 'admin', 'mechanic', 'detailer', 'accountant', 'investor', 'social_manager', 'customer_service'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Verify caller and check admin role
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: callerProfile, error: profErr } = await admin
      .from('profiles')
      .select('id, role, business_id')
      .eq('user_id', userData.user.id)
      .maybeSingle();
    const { data: callerRoleRows } = callerProfile
      ? await admin.from('staff_roles').select('role').eq('profile_id', callerProfile.id)
      : { data: [] };
    const callerIsManager = !!callerProfile && [callerProfile.role, ...((callerRoleRows ?? []) as { role: string }[]).map((r) => r.role)]
      .some((r) => r === 'admin' || r === 'owner');
    if (profErr || !callerProfile || !callerIsManager) {
      return new Response(JSON.stringify({ error: 'Forbidden: admin only' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => null);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const rawRoles: unknown[] = Array.isArray(body?.roles) ? body.roles : [body?.role];
    const roles = [...new Set(rawRoles.filter((r): r is string => typeof r === 'string' && ALLOWED_ROLES.includes(r)))];
    const role = ALLOWED_ROLES.find((r) => roles.includes(r)) ?? '';
    if (!name || !email || !password || password.length < 6 || roles.length === 0 || roles.length !== rawRoles.length) {
      return new Response(
        JSON.stringify({ error: 'name, email, password (min 6 chars) and a valid role are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    });
    if (createErr || !created.user) {
      return new Response(JSON.stringify({ error: createErr?.message ?? 'Create failed' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // handle_new_user trigger creates a pending business + profile; move the profile
    // into the caller's business with the chosen role and remove the stray business.
    const { data: newProfile } = await admin
      .from('profiles')
      .select('id, business_id')
      .eq('user_id', created.user.id)
      .maybeSingle();

    const strayBusinessId = newProfile?.business_id;

    const { error: updErr } = await admin
      .from('profiles')
      .update({ role, name, business_id: callerProfile.business_id })
      .eq('user_id', created.user.id);
    if (updErr) {
      return new Response(JSON.stringify({ error: updErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (newProfile?.id) {
      await admin.from('staff_roles').delete().eq('profile_id', newProfile.id).not('role', 'in', `(${roles.join(',')})`);
      await admin.from('staff_roles').upsert(
        roles.map((r) => ({ business_id: callerProfile.business_id, profile_id: newProfile.id, role: r })),
        { onConflict: 'profile_id,role', ignoreDuplicates: true },
      );
    }

    if (strayBusinessId && strayBusinessId !== callerProfile.business_id) {
      await admin.from('businesses').delete().eq('id', strayBusinessId);
    }

    return new Response(
      JSON.stringify({ user_id: created.user.id, name, email, roles }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message ?? 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
