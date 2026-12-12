import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { invoiceBalance } from './invoice-balance.ts';

const base = { total: 3049, providerBalance: 3049, partExchange: 1000, cashPayments: 0, markedPaid: false };
Deno.test('BPS-INV-007215 owes £2049 after £1000 PX on a £3049 sale', () => {
  assertEquals(invoiceBalance(base), { partExchange: 1000, balance: 2049, amountPaid: 0 });
});
Deno.test('already applied allowance is not deducted twice', () => {
  assertEquals(invoiceBalance({ ...base, providerBalance: 2049 }).balance, 2049);
});
Deno.test('cash payment reduces the remaining balance with or without applied PX credit', () => {
  for (const providerBalance of [2849, 1849]) {
    assertEquals(invoiceBalance({ ...base, providerBalance, cashPayments: 200 }), { partExchange: 1000, balance: 1849, amountPaid: 200 });
  }
});
Deno.test('marked-paid and fully paid invoices have zero balance', () => {
  assertEquals(invoiceBalance({ ...base, markedPaid: true }), { partExchange: 1000, balance: 0, amountPaid: 2049 });
  assertEquals(invoiceBalance({ ...base, providerBalance: 0 }).balance, 0);
});
Deno.test('non-PX invoice preserves provider balance and cash payments', () => {
  assertEquals(invoiceBalance({ ...base, partExchange: 0, providerBalance: 2849, cashPayments: 200 }), { partExchange: 0, balance: 2849, amountPaid: 200 });
});