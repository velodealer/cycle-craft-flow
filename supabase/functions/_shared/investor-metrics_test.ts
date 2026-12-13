import { assertEquals } from 'jsr:@std/assert';
import { investorBikeMetrics, isInvestorBikeSold, summariseInvestor, type InvestorMetricBike } from '../../../src/lib/investorMetrics.ts';

const bike = (overrides: Partial<InvestorMetricBike>): InvestorMetricBike => ({
  id: crypto.randomUUID(), reference: 'BPS-TEST-0001', make: 'Pinarello', model: 'Dogma', year: 2025,
  status: 'listed', sold_at: null, purchase_price: 6000, purchase_cost: 5900, asking_price: 9000,
  sale_price: null, collection_cost: 100, delivery_cost: 50, profit_share_pct: 50,
  finance_scheme: 'margin_scheme', is_export: false, intake_date: '2026-01-01', ...overrides,
});

Deno.test('investor totals include added wheels without changing the acquisition balance deduction', () => {
  const purchased = bike({ purchase_price: 708.91, purchase_cost: null, component_parts_cost: 325, purchase_price_from_components: false, asking_price: 1399, collection_cost: 0, delivery_cost: 0 });
  const summary = summariseInvestor([purchased], {}, 2000, false);
  assertEquals(summary.bikeCost, 708.91);
  assertEquals(summary.remainingBalance, 1291.09);
  assertEquals(summary.totalCost, 1033.91);
  assertEquals(summary.metrics[0].partsCost, 325);
  assertEquals(summary.metrics[0].netProfit, 365.09);
});

Deno.test('investor delivered exports include extras and retain bike-record revenue and original purchase VAT', () => {
  const exported = bike({ status: 'delivered', sale_price: 1399, purchase_price: 708.91, purchase_cost: null, component_parts_cost: 325, collection_cost: 0, delivery_cost: 0, finance_scheme: 'vat_qualifying', purchase_vat_treatment: 'standard_20', is_export: true });
  const metric = investorBikeMetrics(exported, { partsCost: 0, jobsCost: 0 }, true);
  assertEquals(metric.totalCost, 1033.91);
  assertEquals(metric.revenue, 1399);
  assertEquals(metric.netVat, -118.15);
  assertEquals(metric.netProfit, 483.24);
});

Deno.test('investor component-only builds include acquisition once', () => {
  const metric = investorBikeMetrics(bike({ purchase_price: 1750, component_parts_cost: 0, purchase_price_from_components: true, collection_cost: 0, delivery_cost: 0 }), { partsCost: 750, jobsCost: 0 }, false);
  assertEquals(metric.acquisition, 1750);
  assertEquals(metric.partsCost, 750);
  assertEquals(metric.totalCost, 2500);
});

Deno.test('realised and projected ROI stay separate and opening balance is not double counted', () => {
  const sold = bike({ status: 'sold', sold_at: '2026-02-01', sale_price: 9000 });
  const active = bike({ purchase_price: 1200, purchase_cost: null, asking_price: 2400, collection_cost: 0, delivery_cost: 0, finance_scheme: 'vat_qualifying' });
  const summary = summariseInvestor([sold, active], {
    [sold.id]: { partsCost: 100, jobsCost: 150 },
    [active.id]: { partsCost: 0, jobsCost: 0 },
  }, 10000, true);
  assertEquals(summary.totalBikes, 2);
  assertEquals(summary.activeBikes, 1);
  assertEquals(summary.soldBikes, 1);
  assertEquals(summary.bikeCost, 7200);
  assertEquals(summary.saleRevenue, 9000);
  assertEquals(summary.currentAskingValue, 2400);
  assertEquals(summary.realisedReturn, 1050);
  assertEquals(summary.projectedReturn, 1550);
  assertEquals(summary.realisedRoi, 10.5);
  assertEquals(summary.projectedRoi, 15.5);
});

Deno.test('collected and delivered bikes count as realised sales', () => {
  assertEquals(isInvestorBikeSold(bike({ status: 'collected' })), true);
  assertEquals(isInvestorBikeSold(bike({ status: 'delivered' })), true);
  assertEquals(isInvestorBikeSold(bike({ status: 'listed' })), false);
});

Deno.test('export sale includes purchase VAT reclaim without charging sale VAT', () => {
  const exported = bike({ status: 'sold', sale_price: 2400, purchase_price: 1200, collection_cost: 0, delivery_cost: 0, finance_scheme: 'vat_qualifying', is_export: true, profit_share_pct: 100 });
  const metric = investorBikeMetrics(exported, { partsCost: 0, jobsCost: 0 }, true);
  assertEquals(metric.netVat, -200);
  assertEquals(metric.netProfit, 1400);
  assertEquals(metric.investorReturn, 1400);
});

Deno.test('ROI remains unavailable until a positive opening balance is recorded', () => {
  const summary = summariseInvestor([bike({ status: 'sold', sale_price: 9000 })], {}, null, true);
  assertEquals(summary.realisedRoi, null);
  assertEquals(summary.projectedRoi, null);
  assertEquals(summariseInvestor([], {}, 0).projectedRoi, null);
});

Deno.test('loss-making bikes do not create a negative investor profit share', () => {
  const loss = bike({ status: 'sold', sale_price: 5000, profit_share_pct: 50 });
  assertEquals(investorBikeMetrics(loss).investorReturn, 0);
});

Deno.test('non-VAT-registered dealership does not deduct margin VAT', () => {
  const metric = investorBikeMetrics(bike({ status: 'sold', sale_price: 9000 }), { partsCost: 100, jobsCost: 150 }, false);
  assertEquals(metric.netVat, 0);
  assertEquals(metric.netProfit, 2600);
  assertEquals(metric.investorReturn, 1300);
});

Deno.test('allocated bike purchase costs come off the opening balance', () => {
  const summary = summariseInvestor([bike({ purchase_price: 6000 }), bike({ purchase_price: 1500, purchase_cost: null })], {}, 10000);
  assertEquals(summary.remainingBalance, 2500);
  assertEquals(summariseInvestor([bike({})], {}, null).remainingBalance, null);
});

Deno.test('archived split bike preserves investment history but has no stock value or projected return', () => {
  const summary = summariseInvestor([bike({ status: 'split_for_parts' })], {}, 10000);
  assertEquals(summary.totalBikes, 1);
  assertEquals(summary.activeBikes, 0);
  assertEquals(summary.soldBikes, 0);
  assertEquals(summary.currentAskingValue, 0);
  assertEquals(summary.projectedReturn, 0);
  assertEquals(summary.remainingBalance, 10000);
});

Deno.test('allocation display includes component-build acquisition and fitted wheels/groupset once', () => {
  const build = bike({ purchase_price: 1750, purchase_cost: null, purchase_price_from_components: true, component_parts_cost: 0, collection_cost: 0, delivery_cost: 0 });
  const metric = investorBikeMetrics(build, { partsCost: 750, jobsCost: 0 }, false);
  assertEquals(metric.acquisition, 1750);
  assertEquals(metric.partsCost, 750);
  assertEquals(metric.totalCost, 2500);
});
