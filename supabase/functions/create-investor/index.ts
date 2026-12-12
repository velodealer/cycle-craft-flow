import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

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

    // Verify caller and check dealership owner/admin roles, including additional staff roles.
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
      .is('deleted_at', null)
      .maybeSingle();
    const { data: extraRoles } = callerProfile
      ? await admin.from('staff_roles').select('role').eq('profile_id', callerProfile.id)
      : { data: [] };
    const callerRoles = new Set([callerProfile?.role, ...(extraRoles ?? []).map((row) => row.role)]);
    if (profErr || !callerProfile || (!callerRoles.has('admin') && !callerRoles.has('owner'))) {
      return new Response(JSON.stringify({ error: 'Forbidden: dealership owner or admin only' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => null);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const startingBalance = body?.starting_balance == null ? null : Number(body.starting_balance);
    if (startingBalance != null && (!Number.isFinite(startingBalance) || startingBalance < 0)) {
      return new Response(JSON.stringify({ error: 'starting_balance must be zero or greater' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!name || !email || !password || password.length < 6) {
      return new Response(
        JSON.stringify({ error: 'name, email, and password (min 6 chars) are required' }),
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

    // handle_new_user trigger inserts profile row; move it into the caller's business
    const { data: newProfile } = await admin
      .from('profiles')
      .select('id, business_id')
      .eq('user_id', created.user.id)
      .maybeSingle();
    const strayBusinessId = newProfile?.business_id;

    const { error: updErr } = await admin
      .from('profiles')
      .update({ role: 'investor', name, business_id: callerProfile.business_id })
      .eq('user_id', created.user.id);
    if (updErr) {
      return new Response(JSON.stringify({ error: updErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (strayBusinessId && strayBusinessId !== callerProfile.business_id) {
      await admin.from('businesses').delete().eq('id', strayBusinessId);
    }

    let warning: string | undefined;
    if (startingBalance != null) {
      const { error: balanceError } = await admin.from('investor_accounts').insert({
        business_id: callerProfile.business_id,
        investor_id: created.user.id,
        opening_balance: startingBalance,
        notes: 'Opening balance set when the account was created',
        updated_by: userData.user.id,
      });
      if (balanceError) warning = 'Investor created, but the starting balance was not saved. Set it from the Investors page.';
    }

    return new Response(
      JSON.stringify({ user_id: created.user.id, name, email, warning }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message ?? 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
