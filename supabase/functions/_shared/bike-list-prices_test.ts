import { assertEquals, assertThrows } from 'jsr:@std/assert';
import { bikeListPriceSummary, bikePriceEditPayload, preparationCosts, type BikePriceRecord } from '../../../src/lib/bikeListPrices.ts';
const bike = (changes: Partial<BikePriceRecord> = {}): BikePriceRecord => ({
  id: 'build', reference: 'BPS-SPE-DBJS', make: 'Specialized', model: 'Tarmac', year: 2025,
  source: 'owned', status: 'listed', sold_at: null, purchase_price: 1750, purchase_cost: null,
  purchase_price_from_components: true, component_parts_cost: 0, asking_price: 3500, sale_price: null,
  collection_cost: 0, delivery_cost: 0, profit_share_pct: null, finance_scheme: 'margin_scheme',
  purchase_vat_treatment: 'no_vat', is_export: false, intake_date: null, ...changes,
});
Deno.test('Bikes cost includes the 1750 build and 750 fitted parts once', () => {
  assertEquals(bikeListPriceSummary(bike(), { partsCost: 750, jobsCost: 0 }, false), { totalCost: 2500, profit: 1000, sold: false });
});
Deno.test('Bikes purchased-bike cost preserves acquisition and adds component labour logistics costs', () => {
  assertEquals(bikeListPriceSummary(bike({ purchase_price_from_components: false, purchase_price: 708.91, component_parts_cost: 325, collection_cost: 20, delivery_cost: 30, asking_price: 1399 }), { partsCost: 10, jobsCost: 40 }, false).totalCost, 1133.91);
});
Deno.test('Bikes estimated profit deducts margin VAT', () => {
  assertEquals(bikeListPriceSummary(bike(), { partsCost: 750, jobsCost: 0 }, true).profit, 708.33);
});
Deno.test('Bikes delivered profit uses sold price and export purchase reclaim', () => {
  assertEquals(bikeListPriceSummary(bike({ status: 'delivered', purchase_price: 1200, asking_price: 3500, sale_price: 2400, finance_scheme: 'vat_qualifying', purchase_vat_treatment: 'standard_20', is_export: true }), undefined, true), { totalCost: 1200, profit: 1400, sold: true });
});
Deno.test('Bikes missing purchase or revenue stays unknown rather than invented profit', () => {
  assertEquals(bikeListPriceSummary(bike({ purchase_price: null }), undefined, false).totalCost, null);
  assertEquals(bikeListPriceSummary(bike({ asking_price: null }), undefined, false).profit, null);
});
Deno.test('Bikes zero prices and losses remain real values', () => {
  assertEquals(bikeListPriceSummary(bike({ purchase_price: 0, asking_price: 0 }), undefined, false).profit, 0);
  assertEquals(bikeListPriceSummary(bike({ asking_price: 1500 }), undefined, false).profit, -250);
});
Deno.test('Bikes archive has no estimated sale profit', () => {
  assertEquals(bikeListPriceSummary(bike({ status: 'split_for_parts' }), undefined, false).profit, null);
});
Deno.test('Bikes prep aggregation reclaims standard parts VAT and keeps actual zero labour', () => {
  assertEquals(preparationCosts([{ bike_id: 'build', cost_price: 120, quantity: 2, purchase_vat_treatment: 'standard_20' }, { bike_id: null, cost_price: 1000, quantity: 1 }], [{ bike_id: 'build', actual_cost: 0, estimated_cost: 100 }, { bike_id: 'build', actual_cost: null, estimated_cost: 20 }], true), { build: { partsCost: 200, jobsCost: 20 } });
});
Deno.test('Bikes asking-only edit cannot change stage, sale or calculated build acquisition', () => {
  assertEquals(bikePriceEditPayload(bike(), { asking_price: '3600', purchase_price: '900', sale_price: '4500' }, true), { asking_price: 3600 });
});
Deno.test('Bikes consigned acquisition cannot be overwritten', () => {
  assertEquals(bikePriceEditPayload(bike({ source: 'customer_consignment', purchase_price_from_components: false }), { asking_price: '3600', purchase_price: '900', sale_price: '' }, true), { asking_price: 3600 });
});
Deno.test('Bikes customer service price edits never send acquisition costs', () => {
  assertEquals(bikePriceEditPayload(bike({ purchase_price_from_components: false }), { asking_price: '3600', purchase_price: '900', sale_price: '' }, false), { asking_price: 3600 });
});
Deno.test('Bikes sold and manual acquisition edits send changed price fields only', () => {
  assertEquals(bikePriceEditPayload(bike({ purchase_price_from_components: false, status: 'sold', sale_price: 3200 }), { asking_price: '3500', purchase_price: '1800', sale_price: '3250' }, true), { purchase_price: 1800, sale_price: 3250 });
});
Deno.test('Bikes invalid and negative prices cannot be saved', () => {
  for (const value of ['-1', 'Infinity', '12abc', '100.001']) assertThrows(() => bikePriceEditPayload(bike(), { asking_price: value, purchase_price: '', sale_price: '' }, true));
});
Deno.test('Bikes unchanged values send no patch and blank asks can be cleared', () => {
  assertEquals(bikePriceEditPayload(bike(), { asking_price: '3500', purchase_price: '', sale_price: '' }, true), {});
  assertEquals(bikePriceEditPayload(bike(), { asking_price: '', purchase_price: '', sale_price: '' }, true), { asking_price: null });
});
