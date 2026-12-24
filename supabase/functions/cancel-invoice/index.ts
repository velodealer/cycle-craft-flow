import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { serviceClient, requireUser, getQboAuth, qboFetch } from '../_shared/quickbooks.ts';
import { getXeroAuth, xeroFetch } from '../_shared/xero.ts';
import { assertTenantRow } from '../_shared/tenant.ts';
import { partExchangeBikeIds } from '../_shared/part-exchange-links.ts';
import { canCancelInvoice } from '../_shared/invoice-cancellation.ts';
import { qboInvoicePaid, xeroInvoicePaid } from '../_shared/invoice-price-sync.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = serviceClient();
  try {
    const user = await requireUser(req, db);
    const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization')! } }, auth: { persistSession: false } });
    const { data: allowed, error: roleError } = await caller.rpc('has_any_role', { roles: ['owner', 'admin'] });
    if (roleError || !allowed) return json({ error: 'Only owners and admins can cancel invoices' }, 403);
    const p = z.object({ invoice_id: z.string().uuid(), confirm_deposit: z.boolean().default(false) }).safeParse(await req.json().catch(() => null));
    if (!p.success) return json({ error: 'Invalid cancellation request', fields: p.error.flatten().fieldErrors }, 400);
    await assertTenantRow(db, req, 'invoices', p.data.invoice_id);
    const { data: profile } = await db.from('profiles').select('id, business_id').eq('user_id', user.id).is('deleted_at', null).single();
    const { data: inv, error } = await db.from('invoices').select('*').eq('id', p.data.invoice_id).single();
    if (error || !profile || !inv || inv.business_id !== profile.business_id) return json({ error: 'Invoice not found' }, 404);
    if (inv.status === 'cancelled') return json({ ok: true, already_cancelled: true });
    if (!canCancelInvoice(inv)) return json({ error: 'Paid-in-full invoices cannot be cancelled' }, 409);
    if ((inv.deposit_received_at || Number(inv.deposit_amount) > 0) && !p.data.confirm_deposit) return json({ error: 'Confirm that the recorded deposit will be handled separately' }, 409);

    const { data: linked, error: be } = await db.from('bikes').select('id').eq('part_exchange_invoice_id', inv.id);
    if (be) throw new Error('Could not check incoming bikes');
    const ids = partExchangeBikeIds([inv], linked ?? []);
    const { data: bikes, error: pe } = ids.length ? await db.from('bikes').select('*').in('id', ids).eq('business_id', inv.business_id) : { data: [], error: null };
    const { data: parts, error: pp } = await db.from('parts').select('*').eq('part_exchange_invoice_id', inv.id).eq('business_id', inv.business_id);
    if (pe || pp || bikes?.length !== ids.length) throw new Error('Could not check every part-exchange item');
    const incoming = [...(bikes ?? []), ...(parts ?? [])];
    // Read both providers before changing either. A fully paid provider invoice blocks cancellation.
    const needsQbo = !inv.is_demo && (inv.quickbooks_invoice_id || inv.quickbooks_journal_id || incoming.some(x => x.quickbooks_purchase_journal_id));
    const qbo = needsQbo ? await getQboAuth(db, inv.business_id) : null;
    const qb = (path: string, init?: RequestInit) => qboFetch(qbo!.accessToken, qbo!.realmId, path, init);
    if (qbo && inv.quickbooks_invoice_id) {
      const r = await qb(`/invoice/${encodeURIComponent(inv.quickbooks_invoice_id)}?minorversion=70`);
      if (!r?.Invoice || r.Invoice.Balance == null) throw new Error('Could not verify the QuickBooks balance');
      if (qboInvoicePaid(r.Invoice)) return json({ error: 'QuickBooks shows this invoice as paid in full. It cannot be cancelled here.' }, 409);
    }
    const needsXero = !inv.is_demo && (inv.xero_invoice_id || inv.xero_journal_id || incoming.some(x => x.xero_purchase_journal_id || x.xero_purchase_vat_journal_id));
    const xero = needsXero ? await getXeroAuth(db, inv.business_id) : null;
    if (xero && inv.xero_invoice_id) {
      const r = await xeroFetch(xero, `/Invoices/${encodeURIComponent(inv.xero_invoice_id)}`);
      const i = r?.Invoices?.[0];
      if (!i) throw new Error('Could not verify the Xero invoice');
      if (!['VOIDED', 'DELETED'].includes(i.Status) && (i.AmountDue == null || xeroInvoicePaid(i))) return json({ error: 'Xero has no unpaid balance available to cancel. Check its payments first.' }, 409);
    }
    const { error: startError } = await db.rpc('cancel_invoice_state', { p_invoice: inv.id, p_actor: profile.id, p_finish: false });
    if (startError) return json({ error: startError.message }, 409);

    if (qbo) {
      // Voiding the invoice first means a provider refusal never deletes its stock journal.
      if (inv.quickbooks_invoice_id) {
        const r = await qb(`/invoice/${encodeURIComponent(inv.quickbooks_invoice_id)}?minorversion=70`);
        if (qboInvoicePaid(r.Invoice)) throw new Error('Payment arrived in QuickBooks. Resolve it there before retrying cancellation');
        if (Number(r.Invoice.TotalAmt) !== 0) await qb('/invoice?operation=void&minorversion=70', { method: 'POST', body: JSON.stringify({ Id: r.Invoice.Id, SyncToken: r.Invoice.SyncToken, sparse: true }) });
      }
      for (const id of [inv.quickbooks_journal_id, ...incoming.map(x => x.quickbooks_purchase_journal_id)].filter(Boolean)) {
        let r;
        try { r = await qb(`/journalentry/${encodeURIComponent(id)}?minorversion=70`); }
        catch (e) { if (/"code"\s*:\s*"?610"?|Object Not Found/i.test((e as Error).message)) continue; throw e; }
        if (r?.JournalEntry) await qb('/journalentry?operation=delete&minorversion=70', { method: 'POST', body: JSON.stringify({ Id: r.JournalEntry.Id, SyncToken: r.JournalEntry.SyncToken }) });
      }
    }
    if (xero) {
      const voidDoc = async (kind: string, field: string, id: string | null) => {
        if (!id) return;
        const r = await xeroFetch(xero, `/${kind}/${encodeURIComponent(id)}`);
        if (['VOIDED', 'DELETED'].includes(r?.[kind]?.[0]?.Status)) return;
        await xeroFetch(xero, `/${kind}`, { method: 'POST', body: JSON.stringify({ [kind]: [{ [field]: id, Status: 'VOIDED' }] }) });
      };
      await voidDoc('Invoices', 'InvoiceID', inv.xero_invoice_id);
      await voidDoc('ManualJournals', 'ManualJournalID', inv.xero_journal_id);
      for (const px of incoming) {
        await voidDoc('ManualJournals', 'ManualJournalID', px.xero_purchase_vat_journal_id);
        const id = px.xero_purchase_journal_id;
        if (id?.startsWith('CN:')) await voidDoc('CreditNotes', 'CreditNoteID', id.slice(3));
        else await voidDoc('ManualJournals', 'ManualJournalID', id);
      }
    }
    const { data: result, error: finishError } = await db.rpc('cancel_invoice_state', { p_invoice: inv.id, p_actor: profile.id, p_finish: true });
    if (finishError) throw new Error(`Accounting cancellation processed, but stock was not restored: ${finishError.message}. Retry cancellation.`);
    return json(result);
  } catch (e) {
    return json({ error: (e as Error).message || 'Could not cancel invoice', pending_message: 'If cancellation has started, retry it from the invoice. Refunds must be handled separately.' }, (e as { status?: number }).status ?? 400);
  }
});
