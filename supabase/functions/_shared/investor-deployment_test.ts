import { assertEquals, assertAlmostEquals } from 'jsr:@std/assert';
import { capitalDeployment, investmentHolding, investmentVelocity, portfolioTiming } from '../../../src/lib/investorDeployment.ts';
import { summariseInvestor, type InvestorMetricBike } from '../../../src/lib/investorMetrics.ts';
const metric = (date: string | null, sold: string | null, acquisition = 1000, investorReturn = 100) => ({ bike: { purchase_date: date, sold_at: sold }, isSold: sold != null, acquisition, investorReturn });
Deno.test('holding uses recorded UTC purchase dates and freezes at sale', () => {
  assertEquals(investmentHolding(metric('2026-01-01', null), '2026-01-31').label, 'Held 30 days');
  assertEquals(investmentHolding(metric('2026-01-01', '2026-01-21'), '2026-12-13').label, 'Sold in 20 days');
});
Deno.test('invalid missing future and reversed dates never invent timing', () => {
  for (const date of [null, '2026-02-30', '2027-01-01']) assertEquals(investmentHolding(metric(date, null), '2026-12-13').days, null);
  assertEquals(investmentHolding(metric('2026-02-01', '2026-01-01')).days, null);
  assertEquals(investmentHolding({ ...metric('2026-01-01', null), isSold: true }).days, null);
});
Deno.test('annualised realised bike ROI is simple and excludes zero days or capital', () => {
  assertAlmostEquals(investmentHolding(metric('2026-01-01', '2026-02-06')).annualisedRoi!, 100 * 365 / 36 / 10);
  assertEquals(investmentHolding(metric('2026-01-01', '2026-01-01')).annualisedRoi, null);
  assertEquals(investmentHolding(metric('2026-01-01', '2026-02-01', 0)).annualisedRoi, null);
  assertEquals(investmentHolding(metric('2026-01-01', null)).annualisedRoi, null);
});
Deno.test('timing averages exclude missing data and annualisation uses equal bike weights', () => {
  const active = [metric('2026-01-01', null), metric('2026-01-11', null), metric(null, null)];
  const sold = [metric('2026-01-01', '2026-01-11'), metric('2026-01-01', '2026-01-21', 2000, 100), metric(null, '2026-02-01')];
  const result = investmentVelocity([...active, ...sold], active, '2026-01-31');
  assertEquals(result.averageHoldingDays, 25);
  assertEquals(result.averageTurnaroundDays, 15);
  assertEquals(result.annualisedCount, 2);
  assertAlmostEquals(result.averageAnnualisedRoi!, (365 + 91.25) / 2);
});
Deno.test('capital includes retained returns and payouts through available balance', () => {
  assertEquals(capitalDeployment(3000, 2000), { deployedCapital: 3000, availableCash: 2000, capitalBase: 5000, utilisationPct: 60 });
  assertEquals(capitalDeployment(3000, -500).utilisationPct, 120);
  assertEquals(capitalDeployment(3000, null).utilisationPct, null);
  assertEquals(capitalDeployment(3000, -3000).utilisationPct, null);
  assertEquals(capitalDeployment(0, 1000).utilisationPct, 0);
});

Deno.test('portfolio timing weights eligible bikes and excludes undated portfolios', () => {
  const one = investmentVelocity([], [metric('2026-01-01', null)], '2026-01-31');
  const three = investmentVelocity([], Array.from({ length: 3 }, () => metric('2026-01-11', null)), '2026-01-31');
  assertEquals(portfolioTiming([one, three, investmentVelocity([], [metric(null, null)])]).holding, 22.5);
  assertEquals(portfolioTiming([]).annualised, null);
});

Deno.test('deployed capital excludes sold and archived bikes and payouts reduce available cash only', () => {
  const bike = (id: string, status: string): InvestorMetricBike => ({ id, reference: null, make: 'Test', model: 'Bike', year: null, status, sold_at: status === 'sold' ? '2026-01-21' : null, purchase_date: '2026-01-01', purchase_price: 1000, purchase_cost: null, asking_price: 2000, sale_price: 1600, collection_cost: 0, delivery_cost: 0, profit_share_pct: 50, finance_scheme: 'margin_scheme', is_export: false, intake_date: null });
  const bikes = [bike('a', 'listed'), bike('b', 'sold'), bike('c', 'split_for_parts')];
  const before = summariseInvestor(bikes, {}, 3000, false);
  const after = summariseInvestor(bikes, {}, 3000, false, [], [{ id: 'p', investor_id: 'i', amount: 500, paid_on: '2026-02-01', note: null, created_at: '2026-02-01' }]);
  assertEquals(before.deployedCapital, 1000);
  assertEquals(before.availableCash, 2300);
  assertEquals(after.availableCash, 1800);
  assertEquals(after.deployedCapital, 1000);
  assertEquals(after.realisedRoi, before.realisedRoi);
  assertEquals(after.annualisedCount, 1);
});
