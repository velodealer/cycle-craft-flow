import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { reportSummary, type SummaryBike } from '../../../src/lib/reportSummary.ts';

const range = { from: new Date('2026-12-01'), to: new Date('2026-12-31T23:59:59Z') };
const bike = (patch: Partial<SummaryBike> = {}): SummaryBike => ({
  isSold: false, isStock: true, source: 'Owned', saleDate: null,
  purchaseCost: 600, totalCost: 700, askingPrice: 1200, revenue: 0, margin: 0,
  projectedProfit: 400, hasPurchasePrice: true, hasAskingPrice: true,
  intakeDate: '2026-11-01', ageDays: 40, daysToSell: null, ...patch,
});

Deno.test('current stock separates ownership, cost, asking value and per-bike averages', () => {
  const { current } = reportSummary([bike(), bike({ source: 'Customer Consignment', purchaseCost: 400, askingPrice: 800, projectedProfit: 200, ageDays: 20 })], range);
  assertEquals(current, { units: 2, ownedUnits: 1, purchaseCost: 1000, askingValue: 2000, avgProfit: 300, avgPurchase: 500, avgAsking: 1000, avgAge: 30, avgPurchaseAge: null, missingPurchaseDates: 1, avgConsignmentAge: null, missingConsignmentDates: 1, unpriced: 0 });
});

Deno.test('sold units, revenue, profit, costs and averages only use sales in the period', () => {
  const { sold, current } = reportSummary([
    bike(),
    bike({ isSold: true, isStock: false, saleDate: '2026-12-10', revenue: 1500, margin: 700, daysToSell: 30 }),
    bike({ isSold: true, isStock: false, source: 'Investor', saleDate: '2026-12-20', revenue: 1000, margin: 300, daysToSell: 10 }),
    bike({ isSold: true, isStock: false, saleDate: '2026-11-20', revenue: 9000, margin: 8000 }),
  ], range);
  assertEquals(current.units, 1);
  assertEquals(sold, { units: 2, ownedUnits: 1, revenue: 2500, profit: 1000, totalCost: 1400, avgProfit: 500, avgPurchase: 600, avgRevenue: 1250, avgCost: 700, avgDaysToSell: 20, avgPurchaseToSale: null, missingPurchaseDates: 2, avgConsignmentToSale: null });
});

Deno.test('changing the sold period does not change current inventory', () => {
  const rows = [bike({ intakeDate: '2020-01-01' }), bike({ isSold: true, isStock: false, saleDate: '2026-12-10' })];
  assertEquals(reportSummary(rows, range).current, reportSummary(rows, { from: new Date('2020-01-01'), to: new Date('2020-12-31') }).current);
});

Deno.test('missing prices and dates are excluded from averages while zero prices count', () => {
  const { current } = reportSummary([bike({ purchaseCost: 0, askingPrice: 0, projectedProfit: -100, ageDays: 0 }), bike({ hasPurchasePrice: false, hasAskingPrice: false, intakeDate: null, purchaseCost: 0, askingPrice: 0 })], range);
  assertEquals(current.avgPurchase, 0);
  assertEquals(current.avgAsking, 0);
  assertEquals(current.avgProfit, -100);
  assertEquals(current.avgAge, 0);
  assertEquals(current.unpriced, 1);
});

Deno.test('empty periods have zero totals and no invented averages', () => {
  const result = reportSummary([], range);
  assertEquals(result.current.units, 0);
  assertEquals(result.sold.revenue, 0);
  assertEquals(result.current.avgProfit, null);
  assertEquals(result.sold.avgProfit, null);
});

Deno.test('purchase age average includes zero and excludes missing future or invalid ages', () => {
  const { current } = reportSummary([bike({ purchaseAgeDays: 0 }), bike({ purchaseAgeDays: 20 }), bike({ purchaseAgeDays: null }), bike({ purchaseAgeDays: -1 }), bike({ purchaseAgeDays: NaN })], range);
  assertEquals(current.avgPurchaseAge, 10);
  assertEquals(current.missingPurchaseDates, 3);
  assertEquals(current.avgAge, 40);
});

Deno.test('sold purchase-to-sale average follows sold period and never uses ongoing purchase age', () => {
  const { sold } = reportSummary([
    bike({ isSold: true, isStock: false, saleDate: '2026-12-10', purchaseToSaleDays: 30, purchaseAgeDays: 100 }),
    bike({ isSold: true, isStock: false, saleDate: '2026-12-20', purchaseToSaleDays: 0, purchaseAgeDays: 80 }),
    bike({ isSold: true, isStock: false, saleDate: '2026-12-20', purchaseToSaleDays: null }),
    bike({ isSold: true, isStock: false, saleDate: '2026-11-10', purchaseToSaleDays: 999 }),
  ], range);
  assertEquals(sold.avgPurchaseToSale, 15);
  assertEquals(sold.missingPurchaseDates, 1);
});
Deno.test('consignments never count as missing purchases and use independent recorded ages', () => {
  const { current } = reportSummary([
    bike({ purchaseAgeDays: 10 }), bike({ purchaseAgeDays: null }),
    bike({ source: 'Customer Consignment', purchaseAgeDays: 999, consignmentAgeDays: 20 }),
    bike({ source: 'Customer Consignment', purchaseAgeDays: null, consignmentAgeDays: null }),
  ], range);
  assertEquals(current.avgPurchaseAge, 10);
  assertEquals(current.missingPurchaseDates, 1);
  assertEquals(current.avgConsignmentAge, 20);
  assertEquals(current.missingConsignmentDates, 1);
});
Deno.test('sold consignments use consigned-to-sale duration, not purchase-to-sale', () => {
  const { sold } = reportSummary([
    bike({ isSold: true, isStock: false, saleDate: '2026-12-10', purchaseToSaleDays: 10 }),
    bike({ isSold: true, isStock: false, source: 'Customer Consignment', saleDate: '2026-12-10', purchaseToSaleDays: 999, consignmentToSaleDays: 30 }),
  ], range);
  assertEquals(sold.avgPurchaseToSale, 10); assertEquals(sold.missingPurchaseDates, 0);
  assertEquals(sold.avgConsignmentToSale, 30);
});
