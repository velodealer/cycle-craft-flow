import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { purchaseVat, partVat, purchasePosting, purchaseVatAdjustment } from './purchase-vat.ts';
import { exchangePayload, emptyExchangeItem } from '../../../src/lib/mixedPartExchange.ts';
import { buildBikeRows } from '../../../src/lib/reportMetrics.ts';
import { bikeVat } from '../../../src/lib/bikeVat.ts';
import { exchangeStockPurchase } from './exchange-stock.ts';
Deno.test('VAT-inclusive standard purchase reclaims one sixth, retaining gross cost', () => {
  assertEquals(purchaseVat(120, 'standard_20', true), { gross: 120, inputVat: 20, netCost: 100 });
});
Deno.test('margin no-VAT and unclassified purchases never invent reclaim', () => {
  for (const treatment of ['margin_scheme', 'no_vat', null, undefined]) assertEquals(purchaseVat(120, treatment, true).inputVat, 0);
});
Deno.test('unregistered dealer cannot reclaim purchase VAT', () => assertEquals(purchaseVat(120, 'standard_20', false).netCost, 120));
Deno.test('round input VAT once and retain penny-exact gross balance', () => assertEquals(purchaseVat(99.99, 'standard_20', true), { gross: 99.99, inputVat: 16.67, netCost: 83.32 }));
Deno.test('standard part profit deducts sale VAT and reclaims purchase VAT once', () => {
  assertEquals(partVat({ cost_price: 120, purchase_vat_treatment: 'standard_20', finance_scheme: 'vat_qualifying' }, 240, true), { saleScheme: 'vat_qualifying', inputVat: 20, outputVat: 40, netProfit: 100 });
});
Deno.test('export part profit has zero sale VAT while retaining eligible purchase reclaim', () => assertEquals(partVat({ cost_price: 120, purchase_vat_treatment: 'standard_20', finance_scheme: 'vat_qualifying' }, 240, true, true).netProfit, 140));
Deno.test('no VAT purchase is not a VAT-free resale', () => {
  const result = partVat({ cost_price: 120, purchase_vat_treatment: 'no_vat', finance_scheme: 'vat_qualifying' }, 240, true);
  assertEquals(result.inputVat, 0); assertEquals(result.outputVat, 40); assertEquals(result.netProfit, 80);
});
Deno.test('margin part sale uses full gross acquisition basis, no input reclaim', () => {
  const result = partVat({ cost_price: 120, purchase_vat_treatment: 'margin_scheme', finance_scheme: 'margin_scheme' }, 240, true);
  assertEquals(result.inputVat, 0); assertEquals(result.outputVat, 20); assertEquals(result.netProfit, 100);
});
Deno.test('standard VAT purchase rejects margin-scheme resale', () => assertThrows(() => partVat({ cost_price: 120, purchase_vat_treatment: 'standard_20' }, 240, true, false, 'margin_scheme'), Error));
Deno.test('net stock plus input VAT balances the full exchange or supplier funding', () => assertEquals(purchasePosting(120, 'standard_20', true, 'stock', 'vat'), [{ account: 'stock', amount: 100 }, { account: 'vat', amount: 20 }]));
Deno.test('missing VAT mapping stops posting rather than losing reclaim', () => assertThrows(() => purchasePosting(120, 'standard_20', true, 'stock', undefined), Error));
Deno.test('exchanges carry treatment and keep allowance unchanged for each item', () => {
  const payload = exchangePayload([{ ...emptyExchangeItem('part'), description: 'Wheels', value: '120', purchase_vat_treatment: 'standard_20' }, { ...emptyExchangeItem('bike'), make: 'Giant', model: 'TCR', value: '240', purchase_vat_treatment: 'no_vat' }]);
  assertEquals(payload.parts[0].purchase_vat_treatment, 'standard_20'); assertEquals(payload.parts[0].value, 120);
  assertEquals(payload.bikes[0].bike.purchase_vat_treatment, 'no_vat'); assertEquals(payload.bikes[0].bike.finance_scheme, 'vat_qualifying'); assertEquals(payload.bikes[0].value, 240);
});
Deno.test('direct purchased parts use funding, not exchange receivables', () => assertEquals(exchangeStockPurchase({ id: 'part', cost_price: 120 }, 'parts').acquired_via, 'purchase'));
Deno.test('reports reclaim fitted part VAT without altering gross cost or reclaiming twice', () => {
  const [row] = buildBikeRows({ bikes: [{ id: 'bike', status: 'sold', sale_price: 240, purchase_price: 0, finance_scheme: 'vat_qualifying' }], parts: [{ bike_id: 'bike', cost_price: 120, quantity: 1, purchase_vat_treatment: 'standard_20' }], jobs: [], invoices: [] } as any);
  assertEquals(row.partsCost, 100); assertEquals(row.margin, 100);
});
Deno.test('bike exchange no-VAT purchase overrides standard resale reclaim', () => {
  assertEquals(bikeVat({ scheme: 'vat_qualifying', acquisition: 120, revenue: 240, vatRegistered: true, isExport: false, purchaseTreatment: 'no_vat' }).inputVat, 0);
});
Deno.test('Xero exchange VAT adjustment removes VAT from stock without changing the customer credit', () => {
  const lines = purchaseVatAdjustment(120, 'standard_20', true, 'stock', 'vat');
  assertEquals(lines.map(line => [line.AccountCode, line.LineAmount]), [['vat', 20], ['stock', -20]]);
  assertEquals(lines.reduce((sum, line) => sum + line.LineAmount, 0), 0);
});
Deno.test('Xero creates no VAT adjustment for no-VAT or unregistered purchases', () => {
  assertEquals(purchaseVatAdjustment(120, 'no_vat', true, 'stock', undefined), []);
  assertEquals(purchaseVatAdjustment(120, 'standard_20', false, 'stock', undefined), []);
});
Deno.test('margin-scheme parts do not become zero-rated merely by switching on export', () => {
  assertEquals(partVat({ cost_price: 120, finance_scheme: 'margin_scheme', purchase_vat_treatment: 'margin_scheme' }, 240, true, true).outputVat, 20);
});