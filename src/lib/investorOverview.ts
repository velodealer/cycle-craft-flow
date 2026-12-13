import type { InvestorSummary } from './investorMetrics.ts';

export type InvestorStatusFilter = 'all' | 'active' | 'inactive';
export function matchesInvestorStatus(isActive: boolean, filter: InvestorStatusFilter) {
  return filter === 'all' || (filter === 'active' ? isActive : !isActive);
}
/** Equal-weight investor averages, not pooled ROI; missing ROI never becomes zero. */
export function investorOverview(reports: InvestorSummary[]) {
  const count = reports.length;
  const sum = (value: (r: InvestorSummary) => number) => reports.reduce((n, r) => n + value(r), 0);
  const averageRoi = (key: 'realisedRoi' | 'projectedRoi') => {
    const values = reports.map(r => r[key]).filter((v): v is number => v != null && Number.isFinite(v));
    return { value: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null, count: values.length };
  };
  const purchase = sum(r => r.bikeCost + r.legacy.purchase);
  const bikes = sum(r => r.totalBikes + r.legacy.count);
  const potentialSales = sum(r => r.currentAskingValue);
  return {
    count, purchase, bikes, potentialSales,
    liveBikes: sum(r => r.totalBikes), legacyBikes: sum(r => r.legacy.count),
    unsoldBikes: sum(r => r.activeBikes), realisedReturn: sum(r => r.realisedReturn),
    saleRevenue: sum(r => r.saleRevenue),
    avgPurchase: count ? purchase / count : null,
    avgBikes: count ? bikes / count : null,
    avgPotentialSales: count ? potentialSales / count : null,
    realisedRoi: averageRoi('realisedRoi'), projectedRoi: averageRoi('projectedRoi'),
  };
}
