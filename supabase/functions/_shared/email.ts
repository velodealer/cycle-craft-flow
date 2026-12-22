// Shared email notification helper (Resend, direct API).
import { createClient } from 'npm:@supabase/supabase-js@2';

export const RESEND_INTEGRATION_NAME = 'resend';
export const DEFAULT_FROM = 'VeloDealer <notifications@velodealer.com>';
export const DEFAULT_APP_URL = 'https://velodealer.com';

export type NotificationKind =
  | 'submission_received'
  | 'faults_awaiting_approval'
  | 'logistics_update'
  | 'support_ticket'
  | 'job_application'
  | 'ebay_sale'
  | 'sync_failed'
  | 'dealer_signup'
  | 'system_errors'
  | 'deletion_request'
  | 'test';

/** Platform events: emailed only to super admins, never dealership staff. */
export const PLATFORM_KINDS: NotificationKind[] = [
  'support_ticket', 'job_application', 'dealer_signup', 'system_errors', 'deletion_request',
];

interface KindSettings {
  enabled?: boolean;
  mode?: 'roles' | 'addresses';
  addresses?: string[];
}

export interface ResendSettings {
  enabled?: boolean;
  from_address?: string;
  app_url?: string;
  notifications?: Record<string, KindSettings>;
}

type Client = ReturnType<typeof createClient>;

export function emailServiceClient(): Client {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );
}

export async function loadEmailSettings(supabase: Client, businessId?: string | null): Promise<ResendSettings> {
  let query = supabase
    .from('integrations')
    .select('settings, is_active')
    .eq('name', RESEND_INTEGRATION_NAME);
  if (businessId) query = query.eq('business_id', businessId);
  const { data, error } = await query.order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (error) {
    console.error('email: failed to load settings', error.message);
    return {};
  }
  if (!data) return {};
  const settings = (data.settings ?? {}) as ResendSettings;
  if (data.is_active === false) return { ...settings, enabled: false };
  return settings;
}

export function appUrl(settings: ResendSettings): string {
  const url = (settings.app_url || DEFAULT_APP_URL).trim();
  return url.replace(/\/+$/, '');
}

async function resolveRecipients(
  supabase: Client,
  settings: ResendSettings,
  kind: NotificationKind,
  businessId?: string | null,
): Promise<string[]> {
  const kindSettings = settings.notifications?.[kind] ?? {};
  const mode = kindSettings.mode ?? 'roles';
  if (mode === 'addresses') {
    return (kindSettings.addresses ?? [])
      .map((a) => String(a).trim())
      .filter((a) => a.includes('@'));
  }
  // Website enquiries and job applications are VeloDealer-platform events:
  // only the super admin(s) receive them, never dealership staff.
  if (PLATFORM_KINDS.includes(kind)) {
    const { data: admins, error: adminError } = await supabase
      .from('super_admins')
      .select('user_id');
    if (adminError) {
      console.error('email: failed to load super admins', adminError.message);
      return [];
    }
    const ids = (admins ?? []).map((a: any) => a.user_id).filter(Boolean);
    if (!ids.length) return [];
    const { data: superProfiles, error: profileError } = await supabase
      .from('profiles')
      .select('email')
      .in('user_id', ids);
    if (profileError) {
      console.error('email: failed to load super admin profiles', profileError.message);
      return [];
    }
    return (superProfiles ?? [])
      .map((p: any) => String(p.email ?? '').trim())
      .filter((e: string) => e.includes('@'));
  }
  let query = supabase
    .from('profiles')
    .select('email, role')
    .in('role', ['admin', 'owner']);
  if (businessId) query = query.eq('business_id', businessId);
  const { data, error } = await query;
  if (error) {
    console.error('email: failed to load admin recipients', error.message);
    return [];
  }
  return (data ?? [])
    .map((p: any) => String(p.email ?? '').trim())
    .filter((e: string) => e.includes('@'));
}

export interface SendResult {
  sent: boolean;
  reason?: string;
  recipients?: string[];
}

/** Sends a Resend email for a notification kind. Never throws. */
export async function sendNotification(
  supabase: Client,
  kind: NotificationKind,
  subject: string,
  html: string,
  businessId?: string | null,
): Promise<SendResult> {
  try {
    const settings = await loadEmailSettings(supabase, businessId);
    if (settings.enabled === false) return { sent: false, reason: 'Email notifications are switched off' };
    if (kind !== 'test' && settings.notifications?.[kind]?.enabled === false) {
      return { sent: false, reason: 'This notification type is switched off' };
    }
    const to = await resolveRecipients(supabase, settings, kind, businessId);
    if (!to.length) return { sent: false, reason: 'No recipients configured' };

    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) {
      console.error('email: RESEND_API_KEY is not configured');
      return { sent: false, reason: 'RESEND_API_KEY is not configured' };
    }

    const from = (settings.from_address || DEFAULT_FROM).trim();
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ from, to, subject, html }),
    });

    if (!response.ok) {
      const body = await response.text();
      console.error(`Resend request failed [${response.status}]: ${body}`);
      return { sent: false, reason: `Resend error ${response.status}: ${body}` };
    }
    console.log(`email: sent "${subject}" to ${to.length} recipient(s)`);
    return { sent: true, recipients: to };
  } catch (e) {
    console.error('email: send failed', (e as Error).message);
    return { sent: false, reason: (e as Error).message };
  }
}

/**
 * Sends to an explicit address (account emails such as password resets).
 * Ignores per-notification toggles; honours the master switch and sender address.
 */
export async function sendDirect(
  supabase: Client,
  to: string,
  subject: string,
  html: string,
): Promise<SendResult> {
  try {
    const settings = await loadEmailSettings(supabase);
    if (settings.enabled === false) return { sent: false, reason: 'Email sending is switched off' };
    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) return { sent: false, reason: 'RESEND_API_KEY is not configured' };

    const from = (settings.from_address || DEFAULT_FROM).trim();
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    if (!response.ok) {
      const body = await response.text();
      console.error(`Resend request failed [${response.status}]: ${body}`);
      return { sent: false, reason: `Resend error ${response.status}` };
    }
    return { sent: true, recipients: [to] };
  } catch (e) {
    console.error('email: direct send failed', (e as Error).message);
    return { sent: false, reason: (e as Error).message };
  }
}

/** Convenience: email admins about newly reported faults on a bike. Never throws. */
export async function notifyFaultsAwaitingApproval(
  supabase: Client,
  bikeId: string,
  faults: any[],
): Promise<void> {
  try {
    const pending = (faults || []).filter((f) => String(f?.status ?? 'reported') === 'reported');
    if (!pending.length) return;
    const { faultsEmail } = await import('./email-templates.ts');
    const { data: bike } = await supabase
      .from('bikes')
      .select('id, reference, make, model, business_id, is_demo')
      .eq('id', bikeId)
      .maybeSingle();
    // Demo bikes (walkthrough) never send an email; an unreadable bike is treated the same way.
    if (!bike || (bike as any).is_demo) return;
    const businessId = (bike as any)?.business_id ?? null;
    const settings = await loadEmailSettings(supabase, businessId);
    const { subject, html } = faultsEmail(bike ?? { id: bikeId }, pending, appUrl(settings));
    await sendNotification(supabase, 'faults_awaiting_approval', subject, html, businessId);
    await notifyConsignorFaults(supabase, bike, pending, appUrl(settings));
  } catch (e) {
    console.error('email: fault notification failed', (e as Error).message);
  }
}

/** Convenience: email admins about a collection/delivery status change. Never throws. */
export async function notifyLogistics(
  supabase: Client,
  bikeId: string,
  opts: { direction: string; status: string; trackingNumber?: string | null; orderId?: string | null },
): Promise<void> {
  try {
    const { logisticsEmail } = await import('./email-templates.ts');
    const { data: bike } = await supabase
      .from('bikes')
      .select('id, reference, make, model, business_id, is_demo')
      .eq('id', bikeId)
      .maybeSingle();
    // Demo bikes (walkthrough) never send an email; an unreadable bike is treated the same way.
    if (!bike || (bike as any).is_demo) return;
    const businessId = (bike as any)?.business_id ?? null;
    const settings = await loadEmailSettings(supabase, businessId);
    const { subject, html } = logisticsEmail({ bike: bike ?? { id: bikeId }, ...opts, appUrl: appUrl(settings) });
    await sendNotification(supabase, 'logistics_update', subject, html, businessId);
  } catch (e) {
    console.error('email: logistics notification failed', (e as Error).message);
  }
}

/** Emails the consignor of a consignment bike a link to approve newly raised repairs. Never throws. */
async function notifyConsignorFaults(supabase: Client, bike: any, faults: any[], baseUrl: string): Promise<void> {
  try {
    if (!bike?.id || !bike.business_id) return;
    const { data: full } = await supabase.from('bikes').select('source, external_owner_id, year, make, model, reference').eq('id', bike.id).maybeSingle();
    if (!full || (full as any).source !== 'customer_consignment' || !(full as any).external_owner_id) return;
    const ownerId = (full as any).external_owner_id;
    const { data: owner } = await supabase.from('external_owners').select('name, email').eq('id', ownerId).eq('business_id', bike.business_id).maybeSingle();
    const to = String((owner as any)?.email ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return;
    let { data: portal } = await supabase.from('consignment_portals').select('token, enabled').eq('owner_id', ownerId).eq('business_id', bike.business_id).maybeSingle();
    if (!portal || !(portal as any).enabled) {
      // A consignor without a live link gets one, so the email can always be acted on.
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) => x.toString(16).padStart(2, '0')).join('');
      const { data } = await supabase.from('consignment_portals').upsert({ owner_id: ownerId, business_id: bike.business_id, token, enabled: true }, { onConflict: 'owner_id' }).select('token, enabled').single();
      portal = data;
    }
    if (!(portal as any)?.token) return;
    const { data: business } = await supabase.from('businesses').select('name').eq('id', bike.business_id).maybeSingle();
    const { consignorFaultsEmail } = await import('./email-templates.ts');
    const { subject, html } = consignorFaultsEmail({ ...full, id: bike.id }, faults, (owner as any)?.name ?? '', (business as any)?.name ?? 'Your dealership', `${baseUrl.replace(/\/$/, '')}/c/${(portal as any).token}`);
    const result = await sendDirect(supabase, to, subject, html);
    if (!result.sent) console.error('email: consignor fault email not sent', result.reason);
  } catch (e) {
    console.error('email: consignor fault email failed', (e as Error).message);
  }
}
