import { supabase } from '@/integrations/supabase/client';
import { FunctionsHttpError } from '@supabase/supabase-js';

export interface QboAccountMap {
  stock?: string;
  /** Optional: kept parts move here when a bike is broken. Falls back to stock. */
  parts_stock?: string;
  cogs?: string;
  sales?: string;
  vat?: string;
  purchase_funding?: string;
}


export interface QboCapabilities {
  sales_tax: boolean;
  tax_codes: string[];
  journal_entries: boolean;
  multicurrency: boolean;
  accounts_present: string[];
  accounts_missing: string[];
  country?: string;
  home_currency?: string;
}

export interface QboStatus {
  connected: boolean;
  environment: string;
  realm_id: string | null;
  accounts: QboAccountMap;
  tax_codes: QboTaxCodeMap;
  connected_at: string | null;
  auth_error: string | null;
  capabilities: QboCapabilities | null;
  capabilities_checked_at: string | null;
  capabilities_error: string | null;
  redirect_uri: string;
}


export interface QboAccount {
  id: string;
  name: string;
  type: string;
  subType?: string;
  classification?: string;
}

export interface QboTaxCodeMap {
  standard_sales?: string;
  margin_sales?: string;
}

export interface QboTaxCode {
  id: string;
  name: string;
  rate: number | null;
}

async function invoke<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
    let message = details;
    try {
      const parsed = JSON.parse(details);
      message = parsed.error || details;
    } catch { /* keep raw text */ }
    throw new Error(message);
  }
  return data as T;
}

export const getQuickBooksStatus = () => invoke<QboStatus>('quickbooks-oauth', { action: 'status' });
export const getQuickBooksAuthUrl = () => invoke<{ url: string }>('quickbooks-oauth', { action: 'auth_url' });
export const listQuickBooksAccounts = () => invoke<{ accounts: QboAccount[] }>('quickbooks-oauth', { action: 'accounts' });
export const saveQuickBooksAccounts = (accounts: QboAccountMap) =>
  invoke<{ ok: true }>('quickbooks-oauth', { action: 'save_accounts', accounts });
export const listQuickBooksTaxCodes = () =>
  invoke<{ tax_codes: QboTaxCode[] }>('quickbooks-oauth', { action: 'tax_codes' });
export const saveQuickBooksTaxCodes = (taxCodes: QboTaxCodeMap) =>
  invoke<{ ok: true }>('quickbooks-oauth', { action: 'save_tax_codes', tax_codes: taxCodes });
export const disconnectQuickBooks = () => invoke<{ ok: true }>('quickbooks-oauth', { action: 'disconnect' });

/** Re-reads which QuickBooks features this company currently has. */
export const checkQuickBooksCapabilities = (force = false) =>
  invoke<{
    connected: boolean;
    capabilities: QboCapabilities | null;
    checked_at?: string | null;
    error?: string | null;
  }>('quickbooks-capabilities', { force });


/** Readable QuickBooks Doc Numbers (max 21 chars) — must match the edge functions. */
export const stockInDocNumber = (bikeReference?: string | null) =>
  bikeReference ? `STK-IN-${bikeReference}`.slice(0, 21) : null;
export const stockOutDocNumber = (bikeReference?: string | null) =>
  bikeReference ? `STK-OUT-${bikeReference}`.slice(0, 21) : null;


export const syncBikePurchase = (bikeId: string) =>
  invoke<{ ok: true; journal_id?: string; skipped?: string }>('quickbooks-sync-purchase', { bike_id: bikeId });

/** Posts a bike break's stock reclassification to QuickBooks. */
export const syncBreakToQuickBooks = (bikeId: string) =>
  invoke<{ ok: true; skipped?: string; qb_journal_id?: string }>('quickbooks-break-bike', { bike_id: bikeId });

export const syncInvoice = (invoiceId: string, forceFresh = false) =>
  invoke<{ ok: true; quickbooks_invoice_id?: string; margin_vat?: number }>('quickbooks-sync-invoice', {
    invoice_id: invoiceId,
    ...(forceFresh ? { force_fresh: true } : {}),
  });

/** Fire-and-forget purchase posting: never blocks or breaks the calling UI flow. */
export async function tryPostPurchase(bikeId: string) {
  try {
    await syncBikePurchase(bikeId);
    return { ok: true as const };
  } catch (e) {
    console.warn('QuickBooks purchase posting failed', e);
    return { ok: false as const, error: (e as Error).message };
  }
}

/** Fire-and-forget break posting: never blocks or breaks the calling UI flow. */
export async function tryPostBreakToQuickBooks(bikeId: string) {
  try {
    const res = await syncBreakToQuickBooks(bikeId);
    return { ok: true as const, skipped: res.skipped };
  } catch (e) {
    console.warn('QuickBooks break posting failed', e);
    return { ok: false as const, error: (e as Error).message };
  }
}

export interface ReverseSaleResult {
  ok: true;
  invoices_deleted: number;
  part_exchange_bikes_deleted: number;
  part_exchange_parts_deleted?: number;
  bike_id: string | null;
  new_status: string | null;
}

/**
 * Reverses a sale: voids the QuickBooks invoice, deletes the stock-out journal
 * and any part-exchange bike, removes the invoice and resets the bike status.
 */
export const reverseSale = (params: { invoiceId?: string; bikeId?: string; newStatus?: string }) =>
  invoke<ReverseSaleResult>('reverse-sale', {
    invoice_id: params.invoiceId,
    bike_id: params.bikeId,
    new_status: params.newStatus,
  });


export interface IntegrationErrorRow {
  id: string;
  integration: string;
  operation: string;
  entity_ref: string | null;
  status: number | null;
  intuit_tid: string | null;
  message: string;
  created_at: string;
}

/** Recent QuickBooks failures for the Settings support panel (admin/owner/accountant). */
export async function listRecentQuickBooksErrors(limit = 20): Promise<IntegrationErrorRow[]> {
  const { data, error } = await supabase
    .from('integration_error_log')
    .select('id, integration, operation, entity_ref, status, intuit_tid, message, created_at')
    .eq('integration', 'quickbooks')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as IntegrationErrorRow[];
}

/** Fire-and-forget: post a part fitted from stock to QuickBooks. Never throws. */
export async function tryPostFitPartToQuickBooks(partId: string): Promise<{ ok: boolean; error?: string; skipped?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('quickbooks-fit-part', { body: { part_id: partId } });
    if (error) {
      const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
      return { ok: false, error: details };
    }
    return { ok: true, skipped: data?.skipped };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Reverses a fit when the part goes back to stock (Dr parts stock / Cr stock at its stock value). */
export async function tryPostUnfitPartToQuickBooks(partId: string): Promise<{ ok: boolean; error?: string; skipped?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('quickbooks-fit-part', { body: { part_id: partId, reverse: true } });
    if (error) {
      const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
      return { ok: false, error: details };
    }
    return { ok: true, skipped: data?.skipped };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
