// Posts a part fitted to a bike: Dr stock / Cr parts stock for the part's cost
// (read server-side). No-op when no Parts stock account is mapped.
import { purchaseVat } from '../_shared/purchase-vat.ts';
import { isVatRegistered } from '../_shared/xero.ts';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import {
  serviceClient, requireUser, getQboAuth, qboFetch, logIntegrationError, qboErrorInfo,
} from '../_shared/quickbooks.ts';
import { profileFor } from '../_shared/xero.ts';
import { buildFitPartLines } from '../_shared/quickbooks-lines.ts';
import { assertTenantRow } from '../_shared/tenant.ts';
import { demoBlock } from '../_shared/demo.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const supabase = serviceClient();
  let partId: string | undefined;
  try {
    const user = await requireUser(req, supabase);
    const profile = await profileFor(supabase, user.id);
    if (!['admin', 'owner', 'mechanic'].includes(String(profile.role))) return json({ error: 'You do not have permission to post parts to QuickBooks' }, 403);
    const body = await req.json().catch(() => ({}));
    partId = typeof body.part_id === 'string' && UUID_RE.test(body.part_id) ? body.part_id : undefined;
    try { await assertTenantRow(supabase, req, 'parts', partId); } catch (e) { return new Response(JSON.stringify({ error: (e as Error).message }), { status: (e as { status?: number }).status ?? 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }); }
    { const demo = await demoBlock(supabase, 'parts', partId, corsHeaders, true); if (demo) return demo; }
    if (!partId) return json({ error: 'part_id is required' }, 400);
    const reverse = body.reverse === true;

    const { data: part, error } = await supabase.from('parts')
      .select('id, business_id, bike_id, description, brand, cost_price, purchase_vat_treatment, fit_qb_posting_id, stock_status, stripped_from_bike_id, bikes:bike_id(reference)')
      .eq('id', partId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!part || part.business_id !== profile.business_id) return json({ error: 'Part not found' }, 404);
    if (reverse) {
      if (part.bike_id || part.stock_status !== 'in_stock') return json({ error: 'Part is not back in stock' }, 409);
      if (!part.fit_qb_posting_id) return json({ ok: true, skipped: 'Fit was never posted — nothing to reverse' });
    } else {
      if (!part.bike_id) return json({ error: 'Fitted part not found' }, 404);
      if (part.fit_qb_posting_id) return json({ ok: true, skipped: 'Already posted' });
    }

    const { data: integ } = await supabase.from('integrations').select('is_active').eq('name', 'quickbooks').eq('business_id', part.business_id).maybeSingle();
    if (!integ?.is_active) return json({ ok: true, skipped: 'QuickBooks is not connected' });

    const { accessToken, realmId, settings } = await getQboAuth(supabase, part.business_id);
    const ref = (part as any).bikes?.reference || (part.bike_id ?? '').slice(0, 8) || 'STOCK';
    const description = `${[part.brand, part.description].filter(Boolean).join(' ')} → ${ref}`;
    const fitLines = buildFitPartLines(purchaseVat(Number(part.cost_price || 0), part.purchase_vat_treatment, await isVatRegistered(supabase, part.business_id)).netCost, settings.accounts ?? {}, description);
    const lines = reverse
      ? fitLines.map((l: any) => ({ ...l, Description: String(l.Description ?? '').replace('Part fitted to bike', 'Part returned to stock'),
          JournalEntryLineDetail: { ...l.JournalEntryLineDetail, PostingType: l.JournalEntryLineDetail?.PostingType === 'Debit' ? 'Credit' : 'Debit' } }))
      : fitLines;
    if (lines.length === 0) return json({ ok: true, skipped: 'No parts stock account mapped — value already in stock' });

    const res = await qboFetch(accessToken, realmId, '/journalentry?minorversion=75', {
      method: 'POST',
      body: JSON.stringify({
        DocNumber: `${reverse ? 'UNFIT' : 'FIT'}-${ref}`.slice(0, 21),
        TxnDate: new Date().toISOString().slice(0, 10),
        PrivateNote: description.slice(0, 2000),
        Line: lines,
      }),
    });
    const journalId = res?.JournalEntry?.Id;
    if (!journalId) throw new Error('QuickBooks did not return the journal entry');
    const { error: recErr } = await supabase.from('parts').update({
      fit_qb_posting_id: reverse ? null : journalId, fit_qb_sync_status: reverse ? 'reversed' : 'synced', fit_qb_sync_error: null,
    }).eq('id', partId);
    if (recErr) return json({ error: `Posted to QuickBooks but not recorded: ${recErr.message}. Do not re-run.`, posted: true }, 500);
    return json({ ok: true, qb_journal_id: journalId });
  } catch (e) {
    const info = qboErrorInfo(e);
    const message = (e as Error).message;
    if (partId) await supabase.from('parts').update({ fit_qb_sync_status: 'failed', fit_qb_sync_error: message }).eq('id', partId);
    await logIntegrationError(supabase, {
      integration: 'quickbooks', operation: 'part.fit', entity_ref: partId ?? null,
      status: info.status, intuit_tid: info.intuitTid, message,
    });
    return json({ error: message }, 500);
  }
});
