import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { invoiceVatNote } from '../../../src/lib/invoiceVatNote.ts';

Deno.test('an export invoice states that no VAT was charged', () => {
  const n = invoiceVatNote({ is_export: true, tax: 0 });
  assertEquals(n?.headline, 'No VAT charged — export sale');
  assertEquals(n?.vatRow, 'Not applicable — export (0%)');
  assertEquals(n?.detail.includes('0%'), true);
});

Deno.test('a normal VAT invoice gets no export notice', () => {
  assertEquals(invoiceVatNote({ is_export: false, tax: 333.17 }), null);
  assertEquals(invoiceVatNote({ tax: 0 }), null);
});
