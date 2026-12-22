import { supabase } from '@/integrations/supabase/client';

export interface InspectABikeStatus {
  configured: boolean;
  connected: boolean;
  needs_reconnect: boolean;
  account_name: string | null;
  connected_at: string | null;
  last_error: string | null;
  callback_url: string;
  webhook_url: string;
  has_webhook_secret: boolean;
  has_platform_webhook_secret?: boolean;
}

async function callOauth<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('inspectabike-oauth', { body });
  if (error) throw new Error(error.message);
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

export const getInspectABikeStatus = () =>
  callOauth<InspectABikeStatus>({ action: 'status' });

export const getInspectABikeAuthUrl = () =>
  callOauth<{ url: string }>({ action: 'auth_url', origin: window.location.origin });

export const disconnectInspectABike = () =>
  callOauth<{ ok: boolean }>({ action: 'disconnect' });

export async function fetchInspectABikeWebhookSecret() {
  const { data, error } = await supabase.functions.invoke('inspectabike-oauth', {
    body: { action: 'fetch_webhook_secret' },
  });
  if (error || (data as any)?.error) throw new Error(await functionErrorMessage(error, data));
  return data as { ok: boolean };
}

/**
 * Make sure a bike has an inspection on the dealer's InspectABike account.
 * Fire-and-forget: never blocks or alerts the user when the dealer has not
 * connected an account yet.
 */
export async function ensureInspectionQuietly(bikeId: string): Promise<void> {
  try {
    const { data: existing } = await supabase
      .from('inspections')
      .select('id, external_inspection_id')
      .eq('bike_id', bikeId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing?.external_inspection_id) return;

    // Dealerships without their own InspectABike account inspect by hand.
    const status = await getInspectABikeStatus();
    if (!status.connected && !status.needs_reconnect) return;

    await supabase.functions.invoke('inspectabike-create', { body: { bike_id: bikeId } });
  } catch (e) {
    console.warn('Automatic InspectABike inspection skipped:', e);
  }
}

/** Pull the real error message out of an edge function failure. */
export async function functionErrorMessage(error: any, data?: any): Promise<string> {
  if (data?.error) return String(data.error);
  try {
    const body = await (error?.context?.clone?.() ?? error?.context)?.json?.();
    if (body?.error) return String(body.error);
  } catch { /* ignore */ }
  return error?.message || 'InspectABike request failed';
}

/** Read field issues (missing/invalid bike details) from a failed inspectabike-create call. */
export async function functionFieldIssues(error: any, data?: any): Promise<{ field: string; message: string }[] | null> {
  let body = data;
  if (!body?.fields) {
    try { body = await error?.context?.clone?.().json?.(); } catch { body = null; }
  }
  return Array.isArray(body?.fields) && body.fields.length ? body.fields : null;
}

export const INSPECTABIKE_APP_BASE = 'https://inspectabike.com';

/**
 * Where "open report" should point: unfinished inspections go to the edit
 * screen (inspections/<id>); finished ones go to the report itself.
 */
export function inspectionOpenUrl(inspection: any): string | null {
  const reportUrl: string = inspection?.report_url || '';
  const status = String(inspection?.status || '').toLowerCase();
  if (status === 'completed') return reportUrl || null;
  const reportId = /\/report\/([0-9a-f-]{36})/i.exec(reportUrl)?.[1];
  const id = reportId || inspection?.external_inspection_id;
  return id ? `${INSPECTABIKE_APP_BASE}/inspection/${id}` : reportUrl || null;
}
