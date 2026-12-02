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
});