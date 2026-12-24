import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { canCancelInvoice } from './invoice-cancellation.ts';
Deno.test('unpaid and deposit-only invoices may be cancelled', () => {
  for (const status of ['draft','issued','overdue']) assertEquals(canCancelInvoice({ status }), true);
});
Deno.test('paid-in-full and already cancelled invoices cannot be cancelled again', () => {
  for (const status of ['paid','cancelled']) assertEquals(canCancelInvoice({ status }), false);
  assertEquals(canCancelInvoice({ status: 'issued', paid_at: '2026-12-24' }), false);
});
