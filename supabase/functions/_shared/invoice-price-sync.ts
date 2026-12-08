/** Shared safety rules for automatic price updates and their manual retries. */
export function isInvoicePriceSync(invoice: { sync_status?: string; sync_error?: string; xero_sync_status?: string; xero_sync_error?: string }, requested = false): boolean {
  return requested || invoice.sync_status === 'price_pending' || invoice.xero_sync_status === 'price_pending'
    || !!invoice.sync_error?.startsWith('Invoice price update:') || !!invoice.xero_sync_error?.startsWith('Invoice price update:');
}

export function canUpdateInvoicePrice(invoice: { status?: string; paid_at?: string | null }): boolean {
  return ['draft', 'issued', 'overdue'].includes(invoice.status ?? '') && !invoice.paid_at;
}

export function qboInvoicePaid(invoice: { TotalAmt?: number; Balance?: number }): boolean {
  return Number(invoice.TotalAmt) > 0 && invoice.Balance != null && Number(invoice.Balance) <= 0;
}

export function xeroInvoicePaid(invoice: { Status?: string; AmountDue?: number; Total?: number }): boolean {
  return invoice.Status === 'PAID' || (Number(invoice.Total) > 0 && invoice.AmountDue != null && Number(invoice.AmountDue) <= 0);
}