// Posts a bike's stock-in to Xero: manual journal Dr stock / Cr funding (purchase price only).
// Part exchange: a sales credit note to the customer coded to stock (Dr stock / Cr AR),
// allocated to the sale invoice when it is already in Xero. Stored as "CN:<id>".
import { purchasePosting, purchaseVat, purchaseVatAdjustment } from '../_shared/purchase-vat.ts';
import { isVatRegistered } from '../_shared/xero.ts';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import {
  serviceClient, requireUser, profileFor, getXeroAuth, xeroFetch, findOrCreateContact, logXeroError, round2, stockInRef,
} from '../_shared/xero.ts';

import { assertTenantRow } from '../_shared/tenant.ts';
import { z } from 'npm:zod@3';
import { exchangeStockPurchase, exchangeStockAccount } from '../_shared/exchange-stock.ts';
import { demoBlock } from '../_shared/demo.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const supabase = serviceClient();
  let businessId: string;
  try {
    const user = await requireUser(req, supabase);
    businessId = (await profileFor(supabase, user.id)).business_id;
  } catch (e) {
    return json({ error: (e as Error).message }, 401);
  }

  let bikeId: string | undefined;
  let stockTable: 'parts' | 'bikes' = 'bikes';
  try {
    const parsed = z.object({ bike_id: z.string().uuid().optional(), part_id: z.string().uuid().optional() }).refine((v) => !!v.bike_id !== !!v.part_id, 'Supply one bike or part').safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
    stockTable = parsed.data.part_id ? 'parts' : 'bikes';
    bikeId = parsed.data.part_id || parsed.data.bike_id;
    try { await assertTenantRow(supabase, req, stockTable, bikeId); } catch (e) { return new Response(JSON.stringify({ error: (e as Error).message }), { status: (e as { status?: number }).status ?? 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }); }
    { const demo = await demoBlock(supabase, stockTable === 'parts' ? 'parts' : 'bikes', bikeId, corsHeaders, true); if (demo) return demo; }
    if (!bikeId) return json({ error: 'bike_id is required' }, 400);

    const { data: bike, error } = await supabase.from(stockTable)
      .select(stockTable === 'parts' ? 'id, business_id, brand, description, cost_price, quantity, purchase_vat_treatment, created_at, part_exchange_invoice_id, xero_purchase_journal_id, xero_purchase_vat_journal_id' : 'id, business_id, reference, make, model, frame_number, purchase_price, purchase_vat_treatment, purchase_date, acquired_via, part_exchange_invoice_id, xero_purchase_journal_id, xero_purchase_vat_journal_id')
      .eq('id', bikeId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!bike || (bike as any).business_id !== businessId) return json({ error: 'Bike not found' }, 404);
    const b = exchangeStockPurchase(bike, stockTable);
    if (stockTable === 'parts' && b.xero_purchase_journal_id && (b.purchase_vat_treatment !== 'standard_20' || !b.part_exchange_invoice_id || b.xero_purchase_vat_journal_id)) return json({ ok: true, skipped: 'Stock posting already recorded', journal_id: b.xero_purchase_journal_id });

    // Only dealerships that connected Xero post to it.
    const { data: integ, error: iErr } = await supabase.from('integrations').select('is_active')
      .eq('name', 'xero').eq('business_id', businessId).maybeSingle();
    if (iErr) throw new Error(iErr.message);
    if (!integ?.is_active) return json({ ok: true, skipped: 'Xero is not connected' });

    const registered = await isVatRegistered(supabase, businessId);
    const amount = round2(Number(b.purchase_price || 0) * (stockTable === 'parts' ? Number(b.quantity ?? 1) : 1));
    if (!(amount > 0)) {
      if (stockTable === 'bikes') await supabase.from('bikes').update({ xero_purchase_sync_status: 'skipped', xero_purchase_sync_error: null }).eq('id', bikeId);
      return json({ ok: true, skipped: 'No purchase price to post' });
    }

    const auth = await getXeroAuth(supabase, businessId);
    const call = (p: string, init?: RequestInit) => xeroFetch(auth, p, init);
    const accounts = auth.settings.accounts ?? {};
    const purchaseDebits = purchasePosting(amount, b.purchase_vat_treatment, registered, exchangeStockAccount(stockTable, accounts), accounts.vat);
    const reference = b.reference || b.id;
    const label = `${stockTable === 'parts' ? 'Part' : 'Bike'} purchase ${reference} — ${[b.make, b.model].filter(Boolean).join(' ')}`;
    const date = (b.purchase_date || new Date().toISOString()).slice(0, 10);
    const existing: string | null = b.xero_purchase_journal_id;
    let recorded: string;

    if (b.acquired_via === 'part_exchange') {
      if (!accounts.stock) throw new Error('Xero account mapping is incomplete (Stock account is required)');
      if (!b.part_exchange_invoice_id) throw new Error('This part-exchange bike is not linked to a sale invoice, so the credit cannot be posted.');
      const { data: inv, error: invErr } = await supabase.from('invoices')
        .select('invoice_number, customer_name, status, xero_invoice_id, external_owners:external_customer_id(name, email, phone, address)')
        .eq('id', b.part_exchange_invoice_id).maybeSingle();
      if (invErr) throw new Error(invErr.message);
      if (stockTable === 'parts' && inv?.status === 'paid') return json({ ok: true, skipped: 'Paid sale left unchanged' });
      const customer = (inv as any)?.external_owners || { name: (inv as any)?.customer_name || 'Part sales' };
      if (!customer?.name) throw new Error('The linked sale invoice has no customer, so the credit cannot be posted.');
      const contactId = await findOrCreateContact(call, customer);
      const cn: Record<string, unknown> = {
        Type: 'ACCRECCREDIT',
        Contact: { ContactID: contactId },
        Date: date,
        Status: 'AUTHORISED',
        LineAmountTypes: 'NoTax',
        Reference: `${stockInRef(reference)} · part exchange on ${(inv as any)?.invoice_number ?? ''}`.slice(0, 255),
        LineItems: [{ Description: `Part exchange allowance — ${label}`, Quantity: 1, UnitAmount: amount, AccountCode: exchangeStockAccount(stockTable, accounts), TaxType: 'NONE' }],
      };
      if (existing?.startsWith('CN:')) cn.CreditNoteID = existing.slice(3);
      const res = await call('/CreditNotes', { method: 'POST', body: JSON.stringify({ CreditNotes: [cn] }) });
      const id = res?.CreditNotes?.[0]?.CreditNoteID;
      if (!id) throw new Error('Xero did not return the credit note');
      recorded = `CN:${id}`;
      const { error: creditRecordError } = await supabase.from(stockTable).update({ xero_purchase_journal_id: recorded }).eq('id', bikeId);
      if (creditRecordError) return json({ error: 'Credit note posted but could not be recorded. Do not retry.', posted: true }, 500);
      const xInv = (inv as any)?.xero_invoice_id;
      if (xInv && !existing) {
        await call(`/CreditNotes/${id}/Allocations`, {
          method: 'PUT',
          body: JSON.stringify({ Allocations: [{ Invoice: { InvoiceID: xInv }, Amount: amount, Date: date }] }),
        }).catch((e) => console.warn('Xero credit allocation failed:', (e as Error).message));
      }
      const inputVat = purchaseVat(amount, b.purchase_vat_treatment, registered).inputVat;
      if (inputVat > 0 && !b.xero_purchase_vat_journal_id) {
        const adj = await call('/ManualJournals', { method: 'POST', body: JSON.stringify({ ManualJournals: [{ Narration: `Purchase VAT reclaim — ${reference}`, Date: date, Status: 'POSTED', JournalLines: purchaseVatAdjustment(amount, b.purchase_vat_treatment, registered, exchangeStockAccount(stockTable, accounts), accounts.vat) }] }) });
        const adjustmentId = adj?.ManualJournals?.[0]?.ManualJournalID;
        if (!adjustmentId) throw new Error('Xero did not return the purchase VAT adjustment');
        const { error: adjustmentError } = await supabase.from(stockTable).update({ xero_purchase_vat_journal_id: adjustmentId }).eq('id', bikeId);
        if (adjustmentError) return json({ error: 'VAT adjustment posted but could not be recorded. Do not retry.', posted: true }, 500);
      }
    } else {
      if (!accounts.purchase_funding) throw new Error('Choose a purchase funding account before posting');
      const mj: Record<string, unknown> = {
        Narration: `${label} | ${stockInRef(reference)} | Frame ${b.frame_number || '—'}`.slice(0, 4000),
        Date: date,
        Status: 'POSTED',
        JournalLines: [...purchaseDebits.map(line => ({ LineAmount: line.amount, AccountCode: line.account, Description: label, TaxType: 'NONE' })), { LineAmount: -amount, AccountCode: accounts.purchase_funding, Description: label, TaxType: 'NONE' }],
      };
      if (existing && !existing.startsWith('CN:')) mj.ManualJournalID = existing;
      const res = await call('/ManualJournals', { method: 'POST', body: JSON.stringify({ ManualJournals: [mj] }) });
      const id = res?.ManualJournals?.[0]?.ManualJournalID;
      if (!id) throw new Error('Xero did not return the journal');
      recorded = id;
    }

    const { error: recErr } = await supabase.from(stockTable).update(stockTable === 'parts' ? { xero_purchase_journal_id: recorded } : {
      xero_purchase_journal_id: recorded, xero_purchase_sync_status: 'synced', xero_purchase_sync_error: null,
    }).eq('id', bikeId);
    if (recErr) {
      console.error(`POSTED BUT NOT RECORDED: Xero ${recorded} for bike ${bikeId}: ${recErr.message}`);
      return json({ error: `Posted to Xero but VeloDealer could not record it: ${recErr.message}. Do not re-sync.`, posted: true }, 500);
    }
    return json({ ok: true, journal_id: recorded, amount });
  } catch (e) {
    const message = (e as Error).message;
    console.error('xero-sync-purchase error', message);
    if (bikeId && stockTable === 'bikes') await supabase.from('bikes').update({ xero_purchase_sync_status: 'failed', xero_purchase_sync_error: message }).eq('id', bikeId);
    await logXeroError(supabase, 'purchase.sync', bikeId ?? null, message, (e as { status?: number }).status ?? null);
    return json({ error: message }, 500);
  }
});
