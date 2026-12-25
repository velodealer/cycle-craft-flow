// Reads what the connected QuickBooks Online company can do today.
// Customers change QuickBooks subscriptions at any time, so the integration is
// driven by this profile rather than by assumptions about their product level.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import {
  serviceClient,
  requireUser,
  loadIntegration,
  ensureCapabilities,
  refreshCapabilities,
  logIntegrationError,
  qboErrorInfo,
  type QboSettings,
} from '../_shared/quickbooks.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = serviceClient();
  let user;
  try {
    user = await requireUser(req, supabase);
  } catch (e) {
    return json({ error: (e as Error).message }, 401);
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, business_id')
    .eq('user_id', user.id)
    .maybeSingle();
  const businessId = profile?.business_id as string | undefined;
  if (!profile || !businessId || !['admin', 'owner', 'accountant'].includes(profile.role)) {
    return json({ error: 'Not allowed' }, 403);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const force = body?.force === true;

    const integration = await loadIntegration(supabase, businessId);
    const settings = (integration?.settings ?? {}) as QboSettings;
    if (!integration?.is_active || !settings.refresh_token) {
      return json({ connected: false, capabilities: null });
    }

    const capabilities = force
      ? await refreshCapabilities(supabase, businessId)
      : await ensureCapabilities(supabase, settings, false, businessId);

    const after = await loadIntegration(supabase, businessId);
    const s = (after?.settings ?? {}) as QboSettings;

    return json({
      connected: true,
      capabilities,
      checked_at: s.capabilities_checked_at ?? null,
      error: s.capabilities_error ?? null,
    });
  } catch (e) {
    const message = (e as Error).message;
    console.error('quickbooks-capabilities error', message);
    const info = qboErrorInfo(e);
    await logIntegrationError(supabase, {
      integration: 'quickbooks',
      operation: 'capabilities',
      status: info.status,
      intuit_tid: info.intuitTid,
      message,
    });
    return json({ error: message }, 500);
  }
});
