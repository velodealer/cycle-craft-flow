import { purchasePosting, purchaseVat } from '../_shared/purchase-vat.ts';
import { isVatRegistered } from '../_shared/xero.ts';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import {
  serviceClient,
  getQboAuth,
  qboFetch,
  requireUser,
  ensureCapabilities,
  requireCapability,
  refreshCapabilities,
  isFeatureFault,
  QboFeatureUnavailable,
  logIntegrationError,
  qboErrorInfo,
  type QboSettings,
} from '../_shared/quickbooks.ts';

import { buildPartExchangeAdjustmentLines, partExchangeSettlement, purchaseFundingAccount } from '../_shared/quickbooks-lines.ts';
import { findAccountsReceivableAccount, findOrCreateCustomer } from '../_shared/quickbooks-names.ts';
import { assertTenantRow } from '../_shared/tenant.ts';
import { z } from 'npm:zod@3';
import { exchangeStockPurchase, exchangeStockAccount } from '../_shared/exchange-stock.ts';
import { demoBlock } from '../_shared/demo.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = serviceClient();
  try {
    await requireUser(req, supabase);
  } catch (e) {
    return json({ error: (e as Error).message }, 401);
  }

  let bikeId: string | undefined;
  let stockTable: 'parts' | 'bikes' = 'bikes';
  let businessId = '';
  try {
    const parsed = z.object({ bike_id: z.string().uuid().optional(), part_id: z.string().uuid().optional() }).refine((v) => !!v.bike_id !== !!v.part_id, 'Supply one bike or part').safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
    stockTable = parsed.data.part_id ? 'parts' : 'bikes';
    bikeId = parsed.data.part_id || parsed.data.bike_id;
    try { await assertTenantRow(supabase, req, stockTable, bikeId); } catch (e) { return new Response(JSON.stringify({ error: (e as Error).message }), { status: (e as { status?: number }).status ?? 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }); }
    { const demo = await demoBlock(supabase, stockTable === 'parts' ? 'parts' : 'bikes', bikeId, corsHeaders, true); if (demo) return demo; }
    if (!bikeId) return json({ error: 'bike_id is required' }, 400);

    const { data: row, error: bikeError } = await supabase
      .from(stockTable)
      .select(stockTable === 'parts' ? 'id, business_id, brand, description, cost_price, quantity, purchase_vat_treatment, created_at, part_exchange_invoice_id, quickbooks_purchase_journal_id' : 'id, business_id, reference, make, model, frame_number, intake_date, purchase_price, purchase_vat_treatment, purchase_date, acquired_via, part_exchange_invoice_id, quickbooks_purchase_journal_id')
      .eq('id', bikeId)
      .maybeSingle();
    if (bikeError) throw new Error(bikeError.message);
    if (!row) return json({ error: 'Stock item not found' }, 404);
    const bike = exchangeStockPurchase(row, stockTable);
    businessId = bike.business_id;
    if (stockTable === 'parts' && bike.quickbooks_purchase_journal_id) return json({ ok: true, skipped: 'Stock posting already recorded', journal_id: bike.quickbooks_purchase_journal_id });

    const { data: connection, error: connectionError } = await supabase.from('integrations').select('is_active').eq('name', 'quickbooks').eq('business_id', bike.business_id).maybeSingle();
    if (connectionError) throw new Error(connectionError.message);
    if (!connection?.is_active) return json({ ok: true, skipped: 'QuickBooks is not connected' });
    const registered = await isVatRegistered(supabase, bike.business_id);
    const amount = Number(bike.purchase_price || 0) * (stockTable === 'parts' ? Number(bike.quantity ?? 1) : 1);
    if (!(amount > 0)) {
      if (stockTable === 'bikes') await supabase.from('bikes')
        .update({ purchase_sync_status: 'skipped', purchase_sync_error: null })
        .eq('id', bikeId);
      return json({ ok: true, skipped: 'No purchase price to post' });
    }

    const { accessToken, realmId, settings } = await getQboAuth(supabase, bike.business_id);
    const accounts = ((settings as QboSettings).accounts ?? {});
    if (!accounts.stock) {
      throw new Error('QuickBooks account mapping is incomplete (Stock and purchase funding accounts are required)');
    }
    // The company's QuickBooks version may have changed since the last sync.
    const capabilities = await ensureCapabilities(supabase, settings as QboSettings, false, bike.business_id);
    requireCapability(capabilities, { journalEntries: true, accounts: ['stock'] });

    const isPartExchange = (bike as any).acquired_via === 'part_exchange';
    const fundingAccount = purchaseFundingAccount((bike as any).acquired_via, accounts);
    const fetcher = (path: string, init?: RequestInit) => qboFetch(accessToken, realmId, path, init);

    const reference = bike.reference || bike.id;
    const docNumber = `STK-IN-${reference}`.slice(0, 21);
    const label = `${stockTable === 'parts' ? 'Part' : 'Bike'} purchase ${reference} — ${[bike.make, bike.model].filter(Boolean).join(' ')}`;

    // Part exchange: credit Accounts Receivable for the buyer's full allowance.
    // Where consignor credit differs, one linked item carries the sale-level difference to COGS.
    let settlement = partExchangeSettlement(amount, 0, false);
    let creditLineDetail: Record<string, unknown>;
    let partExInvoiceNumber: string | null = null;
    if (isPartExchange) {
      const invoiceId = (bike as any).part_exchange_invoice_id as string | null;
      if (!invoiceId) {
        throw new Error('This part-exchange bike is not linked to a sale invoice, so the AR credit cannot be posted.');
      }
      const { data: pxInvoice, error: pxError } = await supabase
        .from('invoices')
        .select('invoice_number, customer_name, status, bike_id, external_owners:external_customer_id(name, email, phone, address)')
        .eq('id', invoiceId)
        .maybeSingle();
      if (pxError) throw new Error(pxError.message);
      if (stockTable === 'parts' && pxInvoice?.status === 'paid') return json({ ok: true, skipped: 'Paid sale left unchanged' });
      const customer: any = (pxInvoice as any)?.external_owners || { name: (pxInvoice as any)?.customer_name || 'Part sales' };
      if (!customer?.name) {
        throw new Error('The linked sale invoice has no customer, so the AR credit cannot be posted.');
      }
      partExInvoiceNumber = (pxInvoice as any)?.invoice_number ?? null;
      let saleAdjustment = 0;
      if ((pxInvoice as any)?.bike_id) {
        const { data: saleBike, error: saleBikeError } = await supabase.from('bikes')
          .select('consignor_sale_adjustment').eq('id', (pxInvoice as any).bike_id).maybeSingle();
        if (saleBikeError) throw new Error(saleBikeError.message);
        saleAdjustment = Number(saleBike?.consignor_sale_adjustment || 0);
      }
      const [{ data: linkedBikes, error: linkedBikesError }, { data: linkedParts, error: linkedPartsError }] = await Promise.all([
        supabase.from('bikes').select('id').eq('part_exchange_invoice_id', invoiceId).order('id'),
        supabase.from('parts').select('id').eq('part_exchange_invoice_id', invoiceId).order('id'),
      ]);
      if (linkedBikesError) throw new Error(linkedBikesError.message);
      if (linkedPartsError) throw new Error(linkedPartsError.message);
      const settlementOwner = linkedBikes?.[0]?.id ?? linkedParts?.[0]?.id;
      settlement = partExchangeSettlement(amount, saleAdjustment, settlementOwner === bikeId);
      const customerRef = await findOrCreateCustomer(fetcher, customer);
      const arAccount = await findAccountsReceivableAccount(fetcher);
      creditLineDetail = {
        PostingType: 'Credit',
        AccountRef: { value: arAccount },
        Entity: { Type: 'Customer', EntityRef: { value: customerRef } },
      };
    } else {
      creditLineDetail = { PostingType: 'Credit', AccountRef: { value: fundingAccount } };
    }

    const note = [
      isPartExchange ? 'Stock in (bike taken in part exchange)' : 'Stock in (bike purchase)',
      `Bike reference: ${reference}`,
      `Bike: ${[bike.make, bike.model].filter(Boolean).join(' ') || '—'}`,
      `Frame number: ${bike.frame_number || '—'}`,
      `Intake date: ${(bike.intake_date || bike.purchase_date || new Date().toISOString()).slice(0, 10)}`,
      ...(partExInvoiceNumber ? [`Settled against sale invoice: ${partExInvoiceNumber}`] : []),
      `Doc number: ${docNumber}`,
    ].join(' | ');

    const payload: Record<string, unknown> = {
      DocNumber: docNumber,
      TxnDate: (bike.purchase_date || new Date().toISOString()).slice(0, 10),
      PrivateNote: note,
      Line: [
        ...purchasePosting(amount, bike.purchase_vat_treatment, registered, exchangeStockAccount(stockTable, accounts), accounts.vat).map(line => ({ Description: label, Amount: line.amount, DetailType: 'JournalEntryLineDetail', JournalEntryLineDetail: { PostingType: 'Debit', AccountRef: { value: line.account } } })),
        ...buildPartExchangeAdjustmentLines(settlement.cogsAdjustment, accounts, `Part-exchange allowance difference — ${reference}`),
        {
          Description: isPartExchange
            ? `Part exchange allowance settled against invoice ${partExInvoiceNumber || ''} — ${label}`.trim()
            : label,
          Amount: settlement.allowance,
          DetailType: 'JournalEntryLineDetail',
          JournalEntryLineDetail: creditLineDetail,
        },
      ],
    };


    // Update in place when we already posted this bike's purchase.
    if (bike.quickbooks_purchase_journal_id) {
      const existing = await qboFetch(
        accessToken,
        realmId,
        `/journalentry/${bike.quickbooks_purchase_journal_id}?minorversion=70`,
      );
      const je = existing?.JournalEntry;
      if (je) {
        payload.Id = je.Id;
        payload.SyncToken = je.SyncToken;
        payload.sparse = false;
      }
    }

    const result = await qboFetch(accessToken, realmId, '/journalentry?minorversion=70', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const journalId = result?.JournalEntry?.Id;

    const { error: recErr } = await supabase.from(stockTable).update(stockTable === 'parts' ? { quickbooks_purchase_journal_id: journalId } : {
      quickbooks_purchase_journal_id: journalId, purchase_sync_status: 'synced', purchase_sync_error: null,
    }).eq('id', bikeId);
    // Posted but not recorded: returning here (not via catch) stops it being marked for retry and double-posted.
    if (recErr) {
      console.error(`POSTED BUT NOT RECORDED: QuickBooks journal ${journalId} for bike ${bikeId}: ${recErr.message}`);
      return json({ error: `Posted to QuickBooks (journal ${journalId}) but VeloDealer could not record it: ${recErr.message}. Do not re-sync.`, posted: true, journal_id: journalId }, 500);
    }

    return json({ ok: true, journal_id: journalId, amount });
  } catch (e) {
    let message = (e as Error).message;
    console.error('quickbooks-sync-purchase error', message);
    let pending = e instanceof QboFeatureUnavailable;
    if (!pending && isFeatureFault(message)) {
      pending = true;
      if (businessId) await refreshCapabilities(supabase, businessId).catch(() => null);
      message =
        'This posting is waiting on QuickBooks: the company\'s current QuickBooks version rejected part of it. ' +
        'Check Settings → Integrations → QuickBooks for the feature or account that is missing, then retry. ' +
        `QuickBooks said: ${message}`;
    }
    if (bikeId && stockTable === 'bikes') {
      await supabase.from('bikes')
        .update({ purchase_sync_status: pending ? 'pending_feature' : 'failed', purchase_sync_error: message })
        .eq('id', bikeId);
    }
    const info = qboErrorInfo(e);
    await logIntegrationError(supabase, {
      integration: 'quickbooks',
      operation: 'purchase.sync',
      entity_ref: bikeId ?? null,
      status: info.status,
      intuit_tid: info.intuitTid,
      message,
    });
    return json({ error: message, pending_feature: pending }, pending ? 409 : 500);
  }

});
