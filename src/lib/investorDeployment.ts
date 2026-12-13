import { daysSincePurchase } from './purchaseAge.ts';

type TimedInvestment = {
  bike: { purchase_date?: string | null; sold_at: string | null };
  isSold: boolean;
  acquisition: number;
  investorReturn: number;
};
const average = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

export function investmentHolding(metric: TimedInvestment, asOf: Date | string = new Date()) {
  const days = metric.isSold
    ? metric.bike.sold_at ? daysSincePurchase(metric.bike.purchase_date, metric.bike.sold_at) : null
    : daysSincePurchase(metric.bike.purchase_date, asOf);
  return {
    days,
    label: days == null ? 'Holding time unavailable' : metric.isSold ? `Sold in ${days} ${days === 1 ? 'day' : 'days'}` : `Held ${days} ${days === 1 ? 'day' : 'days'}`,
    annualisedRoi: metric.isSold && days != null && days > 0 && metric.acquisition > 0
      ? metric.investorReturn / metric.acquisition * 100 * 365 / days : null,
  };
}

/** Timing uses dated live bikes only; annualisation is simple, equal-weight and not a forecast. */
export function investmentVelocity(metrics: TimedInvestment[], active: TimedInvestment[], asOf: Date | string = new Date()) {
  const currentDays = active.map(m => investmentHolding(m, asOf).days).filter((v): v is number => v != null);
  const sold = metrics.filter(m => m.isSold).map(m => investmentHolding(m, asOf));
  const soldDays = sold.map(m => m.days).filter((v): v is number => v != null);
  const annualised = sold.map(m => m.annualisedRoi).filter((v): v is number => v != null);
  return { averageHoldingDays: average(currentDays), averageTurnaroundDays: average(soldDays), averageAnnualisedRoi: average(annualised), datedActiveCount: currentDays.length, datedSoldCount: soldDays.length, annualisedCount: annualised.length };
}

/** Funds remain acquisition-based; overdeployment can exceed 100% and cash may be negative. */
export function capitalDeployment(deployedCapital: number, availableCash: number | null) {
  const capitalBase = availableCash == null ? null : Math.round((deployedCapital + availableCash) * 100) / 100;
  return { deployedCapital, availableCash, capitalBase, utilisationPct: capitalBase != null && capitalBase > 0 ? deployedCapital / capitalBase * 100 : null };
}

/** Portfolio timing averages weight eligible bikes, not investors with differently sized portfolios. */
export function portfolioTiming(reports: ReturnType<typeof investmentVelocity>[]) {
  const weighted = (key: 'averageHoldingDays' | 'averageTurnaroundDays' | 'averageAnnualisedRoi', countKey: 'datedActiveCount' | 'datedSoldCount' | 'annualisedCount') => {
    const eligible = reports.filter(r => r[key] != null && r[countKey] > 0);
    const count = eligible.reduce((sum, r) => sum + r[countKey], 0);
    return count ? eligible.reduce((sum, r) => sum + r[key]! * r[countKey], 0) / count : null;
  };
  return { holding: weighted('averageHoldingDays', 'datedActiveCount'), turnaround: weighted('averageTurnaroundDays', 'datedSoldCount'), annualised: weighted('averageAnnualisedRoi', 'annualisedCount') };
}