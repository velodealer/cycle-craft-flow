import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { consignmentPayout, publicBike, portalStage, safePortalUrl, type Agreement } from './consignment.ts';
const agreement: Agreement = { reserve_price: 1000, commission_type: 'percentage', commission_value: 15, agreed_deductions: 50, deduction_description: 'Agreed repairs', public_update: '', paid_at: null, payout_reference: null, paid_amount: null };
Deno.test('Custom percentage commission per bike deducts only agreed amounts', () => {
  assertEquals(consignmentPayout(2000, agreement), { commission: 300, deductions: 50, net: 1650 });
});
Deno.test('Custom fixed commission per bike', () => {
  assertEquals(consignmentPayout(2000, { ...agreement, commission_type: 'fixed', commission_value: 150 })?.net, 1800);
});
Deno.test('No payout inferred without an agreement or sale', () => {
  assertEquals(consignmentPayout(2000, null), null); assertEquals(consignmentPayout(null, agreement), null);
});
Deno.test('Completed payout displays the recorded amount', () => {
  assertEquals(consignmentPayout(2100, { ...agreement, paid_at: '2026-12-02', paid_amount: 1650 })?.net, 1650);
});
Deno.test('Consignor projection hides buyer data internal costs and private photos', () => {
  const result = publicBike({ id: 'bike', status: 'listed', sale_price: 2000, purchase_price: 600, buyer_email: 'private', description: 'internal', photos: ['private.jpg'], listing_photos: ['studio.jpg'] }, agreement, [], []);
  assertEquals(result.sale_price, null); assertEquals(result.photos, ['studio.jpg']);
  for (const key of ['purchase_price', 'buyer_email', 'description', 'business_id', 'external_owner_id']) assertEquals(key in result, false);
});
Deno.test('Portal never marks a payout complete just because bike is sold', () => {
  assertEquals(portalStage('sold', false), 4); assertEquals(portalStage('sold', true), 5);
});
Deno.test('Marketplace links reject executable and credential-bearing URLs', () => {
  assertEquals(safePortalUrl('javascript:alert(1)'), null); assertEquals(safePortalUrl('https://user:pass@store.example/bike'), null);
  assertEquals(safePortalUrl('https://store.example/bike'), 'https://store.example/bike');
});Deno.test('Payout uses the part-exchange value credited to the consignor, not the buyer allowance', () => {
  // £3000 sale, buyer allowed £1000, consignor credited £800: adjustment -200, proceeds £2800.
  const result = publicBike({ id: 'bike', status: 'sold', sale_price: 3000, consignor_part_exchange_value: 800, consignor_sale_adjustment: -200 }, agreement, [], []);
  assertEquals(result.sale_price, 2800); assertEquals(result.part_exchange_credit, 800);
  assertEquals(result.payout, { commission: 420, deductions: 50, net: 2330 });
  assertEquals('consignor_sale_adjustment' in result, false);
});
Deno.test('Sales without a part exchange keep the sale price as the payout base', () => {
  const result = publicBike({ id: 'bike', status: 'sold', sale_price: 2000, consignor_part_exchange_value: null, consignor_sale_adjustment: 0 }, agreement, [], []);
  assertEquals(result.sale_price, 2000); assertEquals(result.cash_proceeds, 2000); assertEquals(result.part_exchange_credit, null); assertEquals(result.payout?.net, 1650);
});
Deno.test('Consignor breakdown separates the actual cash and part-exchange credit', () => {
  const result = publicBike({ id: 'bike', status: 'sold', sale_price: 4499, consignor_part_exchange_value: 1750, consignor_sale_adjustment: -250 }, { ...agreement, commission_value: 5, agreed_deductions: 0 }, [], []);
  assertEquals(result.cash_proceeds, 2499);
  assertEquals(result.part_exchange_credit, 1750);
  assertEquals(result.sale_price, 4249);
  assertEquals(result.payout, { commission: 212.45, deductions: 0, net: 4036.55 });
});
