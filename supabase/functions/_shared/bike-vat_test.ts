import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { bikeVat, quoteVatForBike } from '../../../src/lib/bikeVat.ts';

const base = { vatRegistered: true, isExport: false };

Deno.test('VAT qualifying: 20% on sale, purchase VAT reclaimed', () => {
  const v = bikeVat({ ...base, scheme: 'vat_qualifying', revenue: 1200, acquisition: 600 });
  assertEquals(v.outputVat, 200);
  assertEquals(v.inputVat, 100);
  assertEquals(v.netVat, 100);
});

Deno.test('Commercial VAT reclaims purchase VAT too', () => {
  assertEquals(bikeVat({ ...base, scheme: 'commercial_vat', revenue: 1200, acquisition: 600 }).inputVat, 100);
});

Deno.test('Margin scheme: no purchase VAT reclaimed', () => {
  const v = bikeVat({ ...base, scheme: 'margin_scheme', revenue: 1200, acquisition: 600 });
  assertEquals(v.outputVat, 100);
  assertEquals(v.inputVat, 0);
});

Deno.test('Export: zero sale VAT and eligible purchase VAT reclaimed once', () => {
  const v = bikeVat({ ...base, isExport: true, scheme: 'vat_qualifying', revenue: 1200, acquisition: 600 });
  assertEquals(v.outputVat, 0);
  assertEquals(v.inputVat, 100);
  assertEquals(v.netVat, -100);
  assertEquals(1200 - 600 - v.netVat, 700);
});

Deno.test('Unregistered: no VAT either way', () => {
  assertEquals(bikeVat({ ...base, vatRegistered: false, scheme: 'vat_qualifying', revenue: 1200, acquisition: 600 }).netVat, 0);
});

Deno.test('Export quotes create zero-rated VAT-qualifying build bikes', () => {
  assertEquals(quoteVatForBike('export'), { finance_scheme: 'vat_qualifying', is_export: true });
  assertEquals(quoteVatForBike('margin'), { is_export: false });
});

Deno.test('Export Colnago gross supplier cost stays intact and net cost matches quote', () => {
  const v = bikeVat({ ...base, isExport: true, scheme: 'vat_qualifying', revenue: 12999, acquisition: 13330 });
  assertEquals(v.inputVat, 2221.67);
  assertEquals(Math.round((13330 - v.inputVat) * 100) / 100, 11108.33);
});
Deno.test('Export margin purchases do not invent reclaimable VAT', () => {
  assertEquals(bikeVat({ ...base, isExport: true, scheme: 'margin_scheme', revenue: 1200, acquisition: 600 }).inputVat, 0);
});
