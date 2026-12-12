import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildBikeRows, groupStats, periodStats } from '../../../src/lib/reportMetrics.ts';

const fixture = (patch = {}) => ({
  bikes: [{ id: 'dogma', reference: 'BPS-PIN-9FF7', make: 'Pinarello', model: 'Dogma F Q365', status: 'delivered', purchase_price: 10526.05, sale_price: 11575, delivery_cost: 75, finance_scheme: 'vat_qualifying', is_export: true, sold_at: '2026-12-11', ...patch }],
  parts: [], jobs: [], invoices: [], events: [], inspections: [], faults: [], bays: [], ebay: [], shopify: [],
});

Deno.test('Dogma export margin includes eligible purchase VAT exactly once', () => {
  const [row] = buildBikeRows(fixture());
  assertEquals(row.outputVat, 0);
  assertEquals(row.inputVat, 1754.34);
  assertEquals(row.totalCost, 10601.05);
  assertEquals(row.margin, 2728.29);
});

Deno.test('VAT-unregistered export has no purchase reclaim', () => {
  assertEquals(buildBikeRows(fixture(), false)[0].margin, 973.95);
});

Deno.test('A £250 wheelset fitted from stock adds £250 to bike costs, not a credit', () => {
  const data = fixture({ purchase_price: null, delivery_cost: 0 });
  data.parts = [{ bike_id: 'dogma', cost_price: 250, quantity: 1, type: 'secondhand_stripped' }] as any;
  const [row] = buildBikeRows(data, false);
  assertEquals(row.partsCost, 250);
  assertEquals(row.totalCost, 250);
  assertEquals(row.margin, 11325);
});

Deno.test('Reports preserve £708.91 purchase and include £325 wheel costs once in projected profit', () => {
  const [row] = buildBikeRows(fixture({ status: 'ready', purchase_price: 708.91, component_parts_cost: 325, purchase_price_from_components: false, asking_price: 1399, delivery_cost: 0, finance_scheme: 'margin_scheme', is_export: false }), false);
  assertEquals(row.purchaseCost, 708.91);
  assertEquals(row.partsCost, 325);
  assertEquals(Math.round(row.totalCost * 100) / 100, 1033.91);
  assertEquals(row.projectedProfit, 365.09);
});

Deno.test('Reports add component extras for a delivered export while retaining paid-invoice revenue and purchase VAT basis', () => {
  const data = fixture({ purchase_price: 708.91, purchase_vat_treatment: 'standard_20', component_parts_cost: 325, purchase_price_from_components: false, sale_price: 1399, delivery_cost: 0 });
  data.invoices = [{ bike_id: 'dogma', type: 'sale', status: 'paid', gross: 1500, paid_at: '2026-12-11', is_export: true }] as any;
  const [row] = buildBikeRows(data);
  assertEquals(row.revenue, 1500);
  assertEquals(row.inputVat, 118.15);
  assertEquals(row.partsCost, 325);
  assertEquals(row.margin, 584.24);
});

Deno.test('Reports do not double-count component-only acquisition builds', () => {
  const [row] = buildBikeRows(fixture({ purchase_price: 1750, component_parts_cost: 0, purchase_price_from_components: true, delivery_cost: 0 }), false);
  assertEquals(row.purchaseCost, 1750);
  assertEquals(row.partsCost, 0);
  assertEquals(row.totalCost, 1750);
});

Deno.test('Domestic VAT qualifying sale deducts sale VAT and reclaims purchase VAT', () => {
  const [row] = buildBikeRows(fixture({ is_export: false, sale_price: 1200, purchase_price: 600, delivery_cost: 0 }));
  assertEquals(row.margin, 500);
});

Deno.test('Domestic margin scheme deducts margin VAT without purchase reclaim', () => {
  const [row] = buildBikeRows(fixture({ is_export: false, finance_scheme: 'margin_scheme', sale_price: 1200, purchase_price: 600, delivery_cost: 0 }));
  assertEquals(row.margin, 500);
  assertEquals(row.inputVat, 0);
});

Deno.test('Export margin-scheme purchase never invents reclaimable VAT', () => {
  assertEquals(buildBikeRows(fixture({ finance_scheme: 'margin_scheme' }))[0].margin, 973.95);
});

Deno.test('Group totals and period profit preserve export reclaim', () => {
  const data = fixture();
  const rows = buildBikeRows(data);
  assertEquals(groupStats(rows, rows, r => r.scheme)[0].margin, 2728.29);
  assertEquals(periodStats(rows, data, { from: new Date('2026-12-01'), to: new Date('2026-12-31') }).grossProfit, 2728.29);
});

Deno.test('unsold Photos bikes count as stock and projected profit includes VAT at asking price', () => {
  const [row] = buildBikeRows(fixture({ status: 'photos', sold_at: null, asking_price: 1200, purchase_price: 600, delivery_cost: 0, is_export: false }));
  assertEquals(row.isStock, true);
  assertEquals(row.isSold, false);
  assertEquals(row.projectedProfit, 500);
});

Deno.test('export projected profit reclaims purchase VAT once and completed sales are not stock', () => {
  const [row] = buildBikeRows(fixture({ status: 'photos', sold_at: null, asking_price: 1200, purchase_price: 600, delivery_cost: 0 }));
  assertEquals(row.projectedProfit, 700);
  assertEquals(buildBikeRows(fixture())[0].isStock, false);
  assertEquals(buildBikeRows(fixture({ status: 'listed' }))[0].isStock, false);
});

Deno.test('archived split bikes remain in history but not report stock or sale totals', () => {
  const data = fixture({ status: 'split_for_parts', sold_at: null, asking_price: 1200 });
  const rows = buildBikeRows(data);
  assertEquals(rows.length, 1);
  assertEquals(rows[0].isStock, false);
  assertEquals(rows[0].isSold, false);
  const totals = periodStats(rows, data, { from: new Date('2026-12-01'), to: new Date('2026-12-31') });
  assertEquals(totals.stockUnits, 0);
  assertEquals(totals.stockValue, 0);
  assertEquals(totals.units, 0);
});