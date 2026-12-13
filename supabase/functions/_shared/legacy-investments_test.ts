import { assertEquals, assertThrows } from 'jsr:@std/assert';
import { parseLegacyInvestments, legacyTotals, activeLegacyEntries } from '../../../src/lib/legacyInvestments.ts';
import { summariseInvestor, type InvestorMetricBike } from '../../../src/lib/investorMetrics.ts';

Deno.test('standard CSV keeps recorded profit, quoted names and gross purchases', () => {
  const p = parseLegacyInvestments('Bike,Purchase,Sale,Investor Return,Net Profit\r\n"Road, bike","£1,100.00",1450,64.66,129.32\r\n');
  assertEquals(p.entries, [{ bike: 'Road, bike', purchase: 1100, sale: 1450, investor_return: 64.66, net_profit: 129.32 }]);
});
Deno.test('old side-by-side worksheet recognises blocks without treating ledger totals as bikes', () => {
  const p = parseLegacyInvestments(',,Title,Amount,,Madone SL6,,,TCR SL0\n10/3/2024,,Loan Amount,"£2,500.00",,Purchase,"-£2,500.00",,Purchase,"-£1,400.00"\n,,,,,Sale,3065,,Sale,2250\n,,,,,Total Profit,£336.67,,Total Profit,£622.67\n,,,,,50% Profit Split,£168.33,,50% Profit Split,£311.33\n,,Balance,£2979.67,,,,,\n');
  assertEquals(p.entries.length, 2); assertEquals(p.openingBalance, 2500); assertEquals(p.closingBalance, 2979.67);
  assertEquals(p.entries[0].purchase, 2500); assertEquals(p.total.investorReturn, 479.66); assertEquals(p.roundingAdjustment, 0.01);
});
Deno.test('larger unexplained balance differences are flagged, not invented as profit', () => {
  const p = parseLegacyInvestments(',,Loan Amount,1000,,Road\n,,Balance,1500,,Purchase,-500\n,,,,,Sale,600\n,,,,,50% Profit Split,50');
  assertEquals(p.roundingAdjustment, 0); assertEquals(p.warnings.length, 1);
});
Deno.test('annotated worksheet sales retain recorded revenue and reconcile Mansoor-style balances', () => {
  const p = parseLegacyInvestments(',,Title,Amount,,S5 Black 51,,,S-Works Venge Hansgrohe\n6/27/2024,,Loan Amount,"£2,750.00",,Purchase,"-£2,140.00",,Purchase,-3000\n,,,,,Sale,"£4,384.580",,"Sale (+1100 for Venge part ex)",4252\n,,,,,Total Profit,£806.23,,Total Profit,£834.67\n,,,,,50% Profit Split,£403.11,,25% Profit Split,£208.67\n,,Balance,"£3,361.78",,,,,,');
  assertEquals(p.entries, [
    { bike: 'S5 Black 51', purchase: 2140, sale: 4384.58, investor_return: 403.11, net_profit: 806.23 },
    { bike: 'S-Works Venge Hansgrohe', purchase: 3000, sale: 4252, investor_return: 208.67, net_profit: 834.67 },
  ]);
  assertEquals(p.openingBalance, 2750); assertEquals(p.closingBalance, 3361.78);
  assertEquals(p.total.investorReturn, 611.78); assertEquals(p.roundingAdjustment, 0); assertEquals(p.warnings, []);
});
Deno.test('sale annotations never supply a missing amount or accept ambiguous sale rows', () => {
  assertThrows(() => parseLegacyInvestments(',,,,,Road\n,,,,,Purchase,-500\n,,,,,Sale (+1100 part ex),\n,,,,,50% Profit Split,50'), Error, 'Missing sale');
  assertThrows(() => parseLegacyInvestments(',,,,,Road\n,,,,,Purchase,-500\n,,,,,Sale,600\n,,,,,Sale (+1100 part ex),1700\n,,,,,50% Profit Split,50'), Error, 'multiple sale rows');
});
Deno.test('malformed, missing, formula and duplicated rows cannot change balances', () => {
  assertThrows(() => parseLegacyInvestments('Bike,Purchase,Sale,Investor Return\nRoad,500,600,'));
  assertThrows(() => parseLegacyInvestments('Bike,Purchase,Sale,Investor Return\nRoad,=SUM(10),600,50'));
  assertThrows(() => parseLegacyInvestments('Bike,Purchase,Sale,Investor Return\nRoad,500,600,50\nRoad,500,600,50'));
  assertThrows(() => parseLegacyInvestments('Bike,Purchase,Sale,Investor Return\n"Road,500,600,50'));
});
Deno.test('negative historical returns are retained, not clamped or charged twice', () => {
  const p = parseLegacyInvestments('Bike,Purchase,Sale,Investor Return\nRoad,500,400,-50');
  assertEquals(p.total.investorReturn, -50);
});
const legacy = [{ id: 'legacy', investor_id: 'investor', source_name: 'history.csv', created_at: '2026-01-01', balance_adjustment: 0.01, entries: [{ bike: 'Historic', purchase: 2500, sale: 3065, investor_return: 836.10, net_profit: null }] }];
Deno.test('retained historic profits give 3336.11 funds without subtracting sold purchases', () => {
  const s = summariseInvestor([], {}, 2500, false, legacy);
  assertEquals(s.remainingBalance, 3336.11); assertEquals(s.realisedReturn, 836.10); assertEquals(s.realisedRoi, 33.44);
  assertEquals(s.totalBikes, 0); assertEquals(s.activeBikes, 0); assertEquals(s.legacy.count, 1);
});
Deno.test('only current unsold bikes tie up funds; completed live returns also remain invested', () => {
  const base = { id: 'a', reference: null, make: 'Road', model: 'Bike', year: null, status: 'listed', sold_at: null, purchase_price: 1000, purchase_cost: null, asking_price: 1200, sale_price: null, collection_cost: 0, delivery_cost: 0, profit_share_pct: 50, finance_scheme: 'margin_scheme', is_export: false, intake_date: null } satisfies InvestorMetricBike;
  const s = summariseInvestor([base, { ...base, id: 'b', status: 'delivered', sale_price: 1200 }], {}, 2500, false, legacy);
  assertEquals(s.remainingBalance, 2436.11); assertEquals(s.realisedReturn, 936.10); assertEquals(s.activeBikes, 1);
});
Deno.test('removing history reverses its returns and adjustment without changing live purchases', () => {
  assertEquals(summariseInvestor([], {}, 2500, false, []).remainingBalance, 2500);
  assertEquals(legacyTotals([]).investorReturn, 0);
});
Deno.test('individual removal keeps stable indices and excludes only its recorded return', () => {
  const batch = { ...legacy[0], entries: [...legacy[0].entries, { bike: 'Second', purchase: 500, sale: 600, investor_return: 50, net_profit: 100 }], removed_indices: [0] };
  assertEquals(activeLegacyEntries(batch).map(row => [row.index, row.entry.bike]), [[1, 'Second']]);
  const summary = summariseInvestor([], {}, 2500, false, [batch]);
  assertEquals(summary.remainingBalance, 2550.01);
  assertEquals(summary.realisedReturn, 50);
  assertEquals(summary.realisedRoi, 2);
  assertEquals(summary.legacy.count, 1);
  assertEquals(batch.entries.length, 2);
});
Deno.test('removing final legacy bike also removes rounding adjustment, not opening funds', () => {
  const summary = summariseInvestor([], {}, 2500, false, [{ ...legacy[0], removed_indices: [0] }]);
  assertEquals(summary.remainingBalance, 2500);
  assertEquals(summary.legacy.adjustment, 0);
  assertEquals(summary.realisedReturn, 0);
});
Deno.test('removing a loss increases funds by reversing its negative return once', () => {
  const batch = { ...legacy[0], entries: [{ ...legacy[0].entries[0], investor_return: -50 }], balance_adjustment: 0 };
  assertEquals(summariseInvestor([], {}, 2500, false, [batch]).remainingBalance, 2450);
  assertEquals(summariseInvestor([], {}, 2500, false, [{ ...batch, removed_indices: [0, 0] }]).remainingBalance, 2500);
});
