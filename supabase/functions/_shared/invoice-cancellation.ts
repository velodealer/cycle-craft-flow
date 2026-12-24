/** Cancellation keeps the invoice and any recorded deposit; refunds are a separate action. */
export function canCancelInvoice(invoice: { status?: string; paid_at?: string | null }) {
  return ['draft', 'issued', 'overdue'].includes(invoice.status ?? '') && !invoice.paid_at;
}
