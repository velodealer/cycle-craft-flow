import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { canUpdateInvoicePrice, isInvoicePriceSync, qboInvoicePaid, xeroInvoicePaid } from './invoice-price-sync.ts';

Deno.test('issued and overdue invoices may follow the bike sale price', () => {
  assertEquals(canUpdateInvoicePrice({ status: 'issued' }), true);
  assertEquals(canUpdateInvoicePrice({ status: 'overdue' }), true);
});
Deno.test('paid invoices remain untouched even if their status is stale', () => {
  assertEquals(canUpdateInvoicePrice({ status: 'paid' }), false);
  assertEquals(canUpdateInvoicePrice({ status: 'issued', paid_at: '2026-12-08' }), false);
});
Deno.test('cancelled invoices are not repriced', () => {
  assertEquals(canUpdateInvoicePrice({ status: 'cancelled' }), false);
});
Deno.test('a failed price update retry retains paid-invoice safeguards', () => {
  assertEquals(isInvoicePriceSync({ sync_error: 'Invoice price update: network failed' }), true);
  assertEquals(isInvoicePriceSync({ xero_sync_status: 'price_pending' }), true);
  assertEquals(isInvoicePriceSync({ sync_status: 'synced' }), false);
});
Deno.test('QuickBooks paid invoices are locked, deposits are not full payment', () => {
  assertEquals(qboInvoicePaid({ TotalAmt: 12999, Balance: 0 }), true);
  assertEquals(qboInvoicePaid({ TotalAmt: 12999, Balance: 12000 }), false);
});
Deno.test('Xero paid invoices are locked, unpaid invoices are not', () => {
  assertEquals(xeroInvoicePaid({ Status: 'PAID' }), true);
  assertEquals(xeroInvoicePaid({ Status: 'AUTHORISED', Total: 12999, AmountDue: 0 }), true);
  assertEquals(xeroInvoicePaid({ Status: 'AUTHORISED', Total: 12999, AmountDue: 12999 }), false);
});