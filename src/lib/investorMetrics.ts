import { payoutTotal, type InvestorPayout } from './investorPayouts.ts';
import { legacyTotals, type LegacyImport } from './legacyInvestments.ts';
import { bikeVat } from './bikeVat.ts';
import { isBikeInStock } from './bikeStockFilter.ts';
import { additionalComponentPartsCost } from './componentBuildCosts.ts';
import { capitalDeployment, investmentVelocity } from './investorDeployment.ts';

export const INVESTOR_SOLD_STATUSES = ['sold', 'collected', 'delivered'];

export interface InvestorMetricBike {
  id: string;
  reference: string | null;
  make: string;
  model: string;
  year: number | null;
  status: string;
  sold_at: string | null;
  purchase_price: number | null;
  purchase_cost: number | null;
  purchase_price_from_components?: boolean;
  component_parts_cost?: number | null;
  asking_price: number | null;
  sale_price: number | null;
  collection_cost: number | null;
  delivery_cost: number | null;
  profit_share_pct: number | null;
  finance_scheme: string | null;
  purchase_vat_treatment?: string | null;
  is_export: boolean | null;
  intake_date: string | null;
  purchase_date?: string | null;
  photos?: string[] | null;
  listing_photos?: string[] | null;
}

export interface InvestorBikeCosts {
  partsCost: number;
  jobsCost: number;
}

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const sum = (values: number[]) => money(values.reduce((total, value) => total + value, 0));
const roi = (returnValue: number, openingBalance: number | null) =>
  openingBalance != null && openingBalance > 0
    ? Math.round((returnValue / openingBalance) * 10000) / 100
    : null;

export function isInvestorBikeSold(bike: Pick<InvestorMetricBike, 'status' | 'sold_at'>) {
  return INVESTOR_SOLD_STATUSES.includes(bike.status) || Boolean(bike.sold_at);
}

/** Uses the same VAT rules as the bike cost breakdown, with the bike record as its sale-price source. */
export function investorBikeMetrics(
  bike: InvestorMetricBike,
  costs: InvestorBikeCosts = { partsCost: 0, jobsCost: 0 },
  vatRegistered = true,
) {
  const isSold = isInvestorBikeSold(bike);
  const acquisition = Number(bike.purchase_price ?? bike.purchase_cost ?? 0);
  const collectionCost = Number(bike.collection_cost ?? 0);
  const deliveryCost = Number(bike.delivery_cost ?? 0);
  const partsCost = Number(costs.partsCost ?? 0) + additionalComponentPartsCost(bike);
  const jobsCost = Number(costs.jobsCost ?? 0);
  const totalCost = sum([acquisition, collectionCost, deliveryCost, partsCost, jobsCost]);
  const revenue = Number((isSold ? bike.sale_price : bike.asking_price) ?? 0);
  const grossProfit = money(revenue - totalCost);
  const vat = bikeVat({
    scheme: bike.finance_scheme,
    purchaseTreatment: bike.purchase_vat_treatment,
    revenue,
    acquisition,
    vatRegistered,
    isExport: Boolean(bike.is_export),
  });
  const netProfit = money(grossProfit - vat.netVat);
  const sharePct = Number(bike.profit_share_pct ?? 0);
  const investorReturn = money(Math.max(0, netProfit) * sharePct / 100);

  return {
    bike,
    isSold,
    acquisition,
    collectionCost,
    deliveryCost,
    partsCost,
    jobsCost,
    totalCost,
    revenue,
    grossProfit,
    netVat: vat.netVat,
    netProfit,
    sharePct,
    investorReturn,
  };
}

export type InvestorBikeMetric = ReturnType<typeof investorBikeMetrics>;

/** Opening balance is the cash-contribution denominator; bike purchases are not added to it again. */
export function summariseInvestor(
  bikes: InvestorMetricBike[],
  costsByBike: Record<string, InvestorBikeCosts>,
  openingBalance: number | null,
  vatRegistered = true,
  legacyImports: LegacyImport[] = [],
  payouts: InvestorPayout[] = [],
) {
  const legacy = legacyTotals(legacyImports);
  const totalPayouts = payoutTotal(payouts);
  const metrics = bikes.map((bike) => investorBikeMetrics(bike, costsByBike[bike.id], vatRegistered));
  const sold = metrics.filter((metric) => metric.isSold);
  const active = metrics.filter((metric) => isBikeInStock(metric.bike));
  const realisedReturn = sum([...sold.map((metric) => metric.investorReturn), legacy.investorReturn]);
  const projectedReturn = sum([...sold, ...active].map((metric) => metric.investorReturn).concat(legacy.investorReturn));
  const deployedCapital = sum(active.map(metric => metric.acquisition));
  const remainingBalance = openingBalance == null ? null : money(openingBalance + realisedReturn + legacy.adjustment - totalPayouts - deployedCapital);

  return {
    metrics,
    legacy,
    legacyImports,
    payouts,
    totalPayouts,
    ...capitalDeployment(deployedCapital, remainingBalance),
    ...investmentVelocity(metrics, active),
    totalBikes: metrics.length,
    activeBikes: active.length,
    soldBikes: sold.length,
    bikeCost: sum(metrics.map((metric) => metric.acquisition)),
    /** Completed investments return capital; only unsold stock ties up acquisition funds. */
    remainingBalance,
    totalCost: sum(metrics.map((metric) => metric.totalCost)),
    saleRevenue: sum([...sold.map((metric) => metric.revenue), legacy.sale]),
    currentAskingValue: sum(active.map((metric) => metric.revenue)),
    realisedReturn,
    projectedReturn,
    realisedRoi: roi(realisedReturn, openingBalance),
    projectedRoi: roi(projectedReturn, openingBalance),
  };
}

export type InvestorSummary = ReturnType<typeof summariseInvestor>;
