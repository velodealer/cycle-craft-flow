import { purchaseVat } from '../_shared/purchase-vat.ts';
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
import { taxCodeForScheme, exportTaxCode } from '../_shared/quickbooks-tax.ts';
import { findOrCreateCustomer, findOrCreateItem } from '../_shared/quickbooks-names.ts';
import { buildSaleInvoiceLines, buildPartStockOutLines } from '../_shared/quickbooks-lines.ts';
import { assertTenantRow } from '../_shared/tenant.ts';
import { isScheduledCall } from '../_shared/scheduled.ts';
import { canUpdateInvoicePrice, isInvoicePriceSync, qboInvoicePaid } from '../_shared/invoice-price-sync.ts';
import { z } from 'npm:zod@3';
import { demoBlock } from '../_shared/demo.ts';

/** QuickBooks 610 "Object Not Found" — deleted, inactive or wrong-type stored ID. */
function isStaleRefError(e: unknown) {
  const m = e instanceof Error ? e.message : String(e ?? '');
  return /Object Not Found/i.test(m) || /"code"\s*:\s*"?610"?/.test(m);
}


const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });


Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = serviceClient();
  // Server-to-server calls (eBay order sync) authenticate with the service key.
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const isService = !!serviceKey && req.headers.get('Authorization') === `Bearer ${serviceKey}`;
  const scheduled = await isScheduledCall(req, supabase);
  if (!isService && !scheduled) {
    try {
      await requireUser(req, supabase);
    } catch (e) {
      return json({ error: (e as Error).message }, 401);
    }
  }

  let invoiceId: string | undefined;
  let businessId = '';
  let priceSync = false;
  try {
    const parsed = z.object({ invoice_id: z.string().uuid(), force_fresh: z.boolean().optional(), price_sync: z.boolean().optional() }).safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
    const body = parsed.data;
    // The private event token authorises price refreshes only, not general posting.
    if (scheduled && (body.price_sync !== true || body.force_fresh)) return json({ error: 'Invalid price update event' }, 403);
    invoiceId = body.invoice_id;
    if (!scheduled) {
      try { await assertTenantRow(supabase, req, 'invoices', invoiceId); } catch (e) { return json({ error: (e as Error).message }, (e as { status?: number }).status ?? 403); }
    }
    const forceFresh = body.force_fresh === true;

    const { data: invoice, error: invError } = await supabase
      .from('invoices')
      .select('*, bikes:bike_id(*), external_owners:external_customer_id(*), parts:part_id(*)')
      .eq('id', invoiceId)
      .maybeSingle();
    if (invError) throw new Error(invError.message);
    if (!invoice) return json({ error: 'Invoice not found' }, 404);
    if (invoice.status === 'cancelled' || invoice.cancellation_requested_at) return json({ error: 'Cancelled or cancelling invoices cannot be synced' }, 409);
    { const demo = await demoBlock(supabase, 'invoices', invoiceId, corsHeaders, true); if (demo) return demo; }
    businessId = invoice.business_id;
    priceSync = isInvoicePriceSync(invoice, body.price_sync === true);
    if (priceSync && !canUpdateInvoicePrice(invoice)) return json({ ok: true, skipped: 'Paid or cancelled invoice left unchanged' });
    if (priceSync && forceFresh) return json({ error: 'Price updates cannot create a fresh invoice' }, 409);

    const bike: any = invoice.bikes;
    const part: any = invoice.parts;
    let customer: any = invoice.external_owners;

    const { accessToken, realmId, settings } = await getQboAuth(supabase, businessId);
    const accounts = ((settings as QboSettings).accounts ?? {});
    if (!accounts.sales || !accounts.stock || !accounts.cogs) {
      throw new Error('QuickBooks account mapping is incomplete (Sales, Stock and COGS accounts are required)');
    }
    // The company's QuickBooks version may have changed since the last sync.
    const capabilities = await ensureCapabilities(supabase, settings as QboSettings, false, businessId);
    requireCapability(capabilities, { journalEntries: true, accounts: ['sales', 'stock', 'cogs'] });


    // A business can tell us it is not VAT registered — then nothing carries VAT.
    let vatRegistered = true;
    businessId = (invoice as any).business_id ?? bike?.business_id ?? undefined;
    if (businessId) {
      const { data: vatSetting, error: vatErr } = await supabase
        .from('app_settings')
        .select('value')
        .eq('business_id', businessId)
        .eq('key', `vat_registered:${businessId}`)
        .maybeSingle();
      // Guessing VAT status would post the wrong VAT to the ledger.
      if (vatErr) throw new Error(`Could not read VAT registration setting: ${vatErr.message}`);
      if (vatSetting && vatSetting.value === false) vatRegistered = false;
    }

    const isPartSale = (invoice as any).type === 'part_sale';

    let isMargin: boolean;
    let gross: number;
    let description: string;
    let bikeReference: string;
    let stockInDoc: string | null;
    let stockOutDoc: string | null;
    let marginVat: number;
    let deliveryCharge = 0;

    if (isPartSale) {
      // Part sales follow the same VAT treatment as bike sales; the part's cost
      // price is the margin purchase basis.
      const customerName = customer?.name || (invoice as any).customer_name || 'Part sales';
      customer = { ...customer, name: customerName };
      gross = Number(invoice.sale_gross || invoice.gross || invoice.total || 0);
      description = `${[part?.brand, part?.description].filter(Boolean).join(' — ') || 'Part'}`.slice(0, 200);
      bikeReference = (invoice as any).invoice_number || invoiceId;
      stockInDoc = null;
      stockOutDoc = `PSTK-OUT-${bikeReference}`.slice(0, 21);
      const cost = Math.abs(Number(part?.cost_price || 0));
      isMargin = vatRegistered && (invoice as any).finance_scheme === 'margin_scheme';
      marginVat = isMargin ? Math.max(0, gross - cost) * 20 / 120 : 0;
    } else {
      if (!bike) throw new Error('Invoice has no bike to send to QuickBooks');
      if (!customer?.name) throw new Error('Invoice has no customer to send to QuickBooks');
      isMargin = vatRegistered && bike.finance_scheme === 'margin_scheme';
      const balanceDue = Number(invoice.gross || invoice.total || 0);
      const partExValue = Number(invoice.part_exchange_value || 0);
      deliveryCharge = invoice.delivery_charged_to_customer ? Number(invoice.delivery_charge || 0) : 0;
      // VAT always follows the FULL sale value, part exchange included.
      gross = Number(invoice.sale_gross || 0) || Math.max(0, balanceDue + partExValue - deliveryCharge);
      const purchasePrice = Number(bike.purchase_price || 0);
      marginVat = isMargin ? Math.max(0, gross - purchasePrice) * 20 / 120 : 0;
      description = `${[bike.make, bike.model].filter(Boolean).join(' ')} (${bike.reference || ''})`.trim();
      bikeReference = bike.reference || bike.id || '';
      stockInDoc = bikeReference ? `STK-IN-${bikeReference}`.slice(0, 21) : null;
      stockOutDoc = bikeReference ? `STK-OUT-${bikeReference}`.slice(0, 21) : null;
    }

    // Exports zero-rate standard VAT sales (and their delivery); margin sales are unaffected.
    const isExport = vatRegistered && !isMargin && (invoice as any).is_export === true;
    const qboTax = (settings as QboSettings).tax_codes;
    const salesTaxCode = !vatRegistered ? undefined : isExport ? exportTaxCode(qboTax) : taxCodeForScheme(isMargin, qboTax);
    const fetcher = (path: string, init?: RequestInit) => qboFetch(accessToken, realmId, path, init);
    const customerRef = await findOrCreateCustomer(fetcher, customer);
    const itemRef = await findOrCreateItem(fetcher, accounts.sales);
    // Delivery is a standard-rated service even on a margin scheme bike.
    const deliveryItemRef = deliveryCharge > 0
      ? await findOrCreateItem(fetcher, accounts.sales, 'Delivery')
      : undefined;
    const deliveryTaxCode = vatRegistered && deliveryCharge > 0
      ? (isExport ? exportTaxCode(qboTax) : taxCodeForScheme(false, qboTax))
      : undefined;

    // 1. Customer invoice at the FULL sale value. A part exchange is not a
    // negative line here — its stock-in journal credits this customer's AR,
    // which settles that part of the balance (no clearing account).
    const invoicePayload: Record<string, unknown> = {
      CustomerRef: { value: customerRef },
      DocNumber: invoice.invoice_number,
      TxnDate: (invoice.issued_at || new Date().toISOString()).slice(0, 10),
      GlobalTaxCalculation: !vatRegistered || (isMargin && deliveryCharge <= 0) ? 'NotApplicable' : 'TaxInclusive',
      Line: buildSaleInvoiceLines({
        saleGross: gross,
        description,
        saleItemRef: itemRef,
        saleTaxCode: salesTaxCode,
        deliveryCharge,
        deliveryItemRef,
        deliveryTaxCode,
      }),
      PrivateNote: [
        !vatRegistered
          ? 'Sale by a business that is not VAT registered — no VAT charged.'
          : isExport
          ? 'Export sale — zero-rated, no VAT charged.'
          : isMargin
          ? `Margin scheme sale. VAT of ${marginVat.toFixed(2)} posted to the VAT control account by journal.`
          : 'Standard VAT sale.',
        ...(isPartSale
          ? ['Part sale.']
          : [
              ...(deliveryCharge > 0 ? [`Delivery charged to the customer: ${deliveryCharge.toFixed(2)} (standard rated).`] : []),
              ...(Number(invoice.part_exchange_value || 0) > 0
                ? [`Part exchange allowance of ${Number(invoice.part_exchange_value).toFixed(2)} settled via the part-ex bike's stock-in journal (AR credit); cash balance due ${Number(invoice.gross || invoice.total || 0).toFixed(2)}. VAT is on the full sale value.`]
                : []),
              `Bike reference: ${bikeReference || '—'}`,
            ]),
        `Stock in journal: ${stockInDoc || '—'}`,
        `Stock out journal: ${stockOutDoc || '—'}`,
      ].join(' | '),
    };




    // A stored ID QuickBooks no longer recognises (deleted, inactive, or a
    // different transaction type) is stale: post a fresh record instead.
    const readExisting = async (path: string) => {
      try { return await qboFetch(accessToken, realmId, path); }
      catch (e) {
        if (isStaleRefError(e)) { console.warn(`Stale QuickBooks ref ${path}; posting fresh`); return null; }
        throw e;
      }
    };

    if (invoice.quickbooks_invoice_id && !forceFresh) {
      const existing = await readExisting(`/invoice/${invoice.quickbooks_invoice_id}?minorversion=70`);
      if (priceSync && (!existing?.Invoice || existing.Invoice.status === 'Deleted')) throw new Error('The existing QuickBooks invoice is missing; no replacement was created');
      if (priceSync && qboInvoicePaid(existing?.Invoice ?? {})) throw new Error('QuickBooks has recorded full payment; its paid invoice was left unchanged');
      if (existing?.Invoice && existing.Invoice.status !== 'Deleted') {
        invoicePayload.Id = existing.Invoice.Id;
        invoicePayload.SyncToken = existing.Invoice.SyncToken;
        invoicePayload.sparse = false;
      }
    }

    const invoiceResult = await qboFetch(accessToken, realmId, '/invoice?minorversion=70', {
      method: 'POST',
      body: JSON.stringify(invoicePayload),
    });
    const qbInvoiceId = invoiceResult?.Invoice?.Id;

    // 2. Journal: move stock (purchase price only) to COGS, plus margin VAT to VAT control.
    let journalId = invoice.quickbooks_journal_id as string | null;
    const lines: Record<string, unknown>[] = [];
    const note = [
      `Stock out / sale of ${description || 'bike'}`,
      `Invoice: ${invoice.invoice_number}`,
      isPartSale ? 'Part sale' : `Bike reference: ${bikeReference || '—'}`,
      `Stock in journal: ${stockInDoc || '—'}`,
      `Doc number: ${stockOutDoc || '—'}`,
    ].join(' | ');
    const purchasePrice = isPartSale ? 0 : purchaseVat(Number(bike?.purchase_price || 0), bike?.purchase_vat_treatment, vatRegistered).netCost;

    if (purchasePrice > 0) {
      lines.push({
        Description: `Cost of goods sold — ${description}`,
        Amount: purchasePrice,
        DetailType: 'JournalEntryLineDetail',
        JournalEntryLineDetail: { PostingType: 'Debit', AccountRef: { value: accounts.cogs } },
      });
      lines.push({
        Description: `Stock released — ${description}`,
        Amount: purchasePrice,
        DetailType: 'JournalEntryLineDetail',
        JournalEntryLineDetail: { PostingType: 'Credit', AccountRef: { value: accounts.stock } },
      });
    }

    // Part sale stock-out: credits the parts stock account when mapped,
    // otherwise the main stock account.
    if (isPartSale) {
      lines.push(...buildPartStockOutLines(purchaseVat(Math.abs(Number(part?.cost_price || 0)), part?.purchase_vat_treatment, vatRegistered).netCost, accounts, description));
    }

    if (marginVat > 0) {
      if (!accounts.vat) throw new Error('A VAT control account must be mapped for margin scheme sales');
      lines.push({
        Description: `Margin scheme VAT — ${description}`,
        Amount: Number(marginVat.toFixed(2)),
        DetailType: 'JournalEntryLineDetail',
        JournalEntryLineDetail: { PostingType: 'Credit', AccountRef: { value: accounts.vat } },
      });
      lines.push({
        Description: `Margin scheme VAT (sales adjustment) — ${description}`,
        Amount: Number(marginVat.toFixed(2)),
        DetailType: 'JournalEntryLineDetail',
        JournalEntryLineDetail: { PostingType: 'Debit', AccountRef: { value: accounts.sales } },
      });
    }

    if (lines.length > 0) {
      const journalPayload: Record<string, unknown> = {
        ...(stockOutDoc ? { DocNumber: stockOutDoc } : {}),
        TxnDate: (invoice.issued_at || new Date().toISOString()).slice(0, 10),
        PrivateNote: note,
        Line: lines,
      };

      if (journalId && !forceFresh) {
        const existing = await readExisting(`/journalentry/${journalId}?minorversion=70`);
        if (existing?.JournalEntry) {
          journalPayload.Id = existing.JournalEntry.Id;
          journalPayload.SyncToken = existing.JournalEntry.SyncToken;
          journalPayload.sparse = false;
        }
      }
      const journalResult = await qboFetch(accessToken, realmId, '/journalentry?minorversion=70', {
        method: 'POST',
        body: JSON.stringify(journalPayload),
      });
      journalId = journalResult?.JournalEntry?.Id ?? journalId;
    }

    let recordQuery = supabase.from('invoices').update({
      quickbooks_invoice_id: qbInvoiceId,
      quickbooks_journal_id: journalId,
      sync_status: 'synced',
      sync_error: null,
    }).eq('id', invoiceId);
    if (priceSync) recordQuery = recordQuery.eq('sale_gross', invoice.sale_gross);
    const { data: recorded, error: recErr } = await recordQuery.select('id');
    if (!recErr && !recorded?.length) {
      await supabase.rpc('enqueue_invoice_price_sync', { _invoice: invoiceId });
      return json({ ok: true, queued: 'A newer price will be sent next' });
    }
    if (recErr) {
      console.error(`POSTED BUT NOT RECORDED: QuickBooks invoice ${qbInvoiceId} / journal ${journalId} for ${invoiceId}: ${recErr.message}`);
      return json({ error: `Posted to QuickBooks (invoice ${qbInvoiceId}) but VeloDealer could not record it: ${recErr.message}. Do not re-sync.`, posted: true }, 500);
    }

    return json({ ok: true, quickbooks_invoice_id: qbInvoiceId, quickbooks_journal_id: journalId, margin_vat: marginVat });
  } catch (e) {
    let message = (priceSync ? 'Invoice price update: ' : '') + (e as Error).message;
    console.error('quickbooks-sync-invoice error', message);
    // A feature or account the company no longer has: hold the posting rather
    // than failing it, and re-read what this QuickBooks version supports.
    let pending = e instanceof QboFeatureUnavailable;
    if (!pending && isFeatureFault(message)) {
      pending = true;
      if (businessId) await refreshCapabilities(supabase, businessId).catch(() => null);
      message =
        'This posting is waiting on QuickBooks: the company\'s current QuickBooks version rejected part of it. ' +
        'Check Settings → Integrations → QuickBooks for the feature or account that is missing, then retry. ' +
        `QuickBooks said: ${message}`;
    }
    if (invoiceId) {
      await supabase.from('invoices')
        .update({ sync_status: pending ? 'pending_feature' : 'failed', sync_error: message })
        .eq('id', invoiceId);
    }
    const info = qboErrorInfo(e);
    await logIntegrationError(supabase, {
      integration: 'quickbooks',
      operation: 'invoice.sync',
      entity_ref: invoiceId ?? null,
      status: info.status,
      intuit_tid: info.intuitTid,
      message,
    });
    return json({ error: message, pending_feature: pending }, pending ? 409 : 500);
  }

});
