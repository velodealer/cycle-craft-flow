/** Pure aggregation: stock is today's unsold inventory, sales use the selected period. */
export interface SummaryBike {
  isSold: boolean;
  isStock: boolean;
  source: string;
  isConsignment?: boolean;
  saleDate: string | null;
  purchaseCost: number;
  totalCost: number;
  askingPrice: number;
  revenue: number;
  margin: number;
  projectedProfit?: number;
  hasPurchasePrice?: boolean;
  hasAskingPrice?: boolean;
  intakeDate: string | null;
  ageDays: number;
  purchaseAgeDays?: number | null;
  purchaseToSaleDays?: number | null;
  consignmentAgeDays?: number | null;
  consignmentToSaleDays?: number | null;
  daysToSell: number | null;
}

const total = (rows: SummaryBike[], key: keyof SummaryBike) => rows.reduce((n, r) => n + (Number(r[key]) || 0), 0);
const average = (rows: SummaryBike[], key: keyof SummaryBike) => rows.length ? total(rows, key) / rows.length : null;
export const isConsignmentRow = (row: Pick<SummaryBike, 'source' | 'isConsignment'>) => row.isConsignment ?? ['Customer Consignment', 'customer_consignment'].includes(row.source);
export const validAge = (value: number | null | undefined) => value != null && Number.isFinite(value) && value >= 0;

export function reportSummary(rows: SummaryBike[], range: { from: Date; to: Date }) {
  const current = rows.filter((r) => r.isStock && !r.isSold);
  const sold = rows.filter((r) => r.isSold && r.saleDate && new Date(r.saleDate).getTime() >= range.from.getTime()
    && new Date(r.saleDate).getTime() <= range.to.getTime());
  const priced = current.filter((r) => r.hasAskingPrice !== false);
  const purchasedCurrent = current.filter(r => !isConsignmentRow(r));
  const purchasedSold = sold.filter(r => !isConsignmentRow(r));
  const consignedCurrent = current.filter(isConsignmentRow);
  const consignedSold = sold.filter(isConsignmentRow);
  return {
    current: {
      units: current.length,
      ownedUnits: current.filter((r) => r.source === 'Owned').length,
      purchaseCost: total(current, 'purchaseCost'),
      askingValue: total(current, 'askingPrice'),
      avgProfit: average(priced, 'projectedProfit'),
      avgPurchase: average(current.filter((r) => r.hasPurchasePrice !== false), 'purchaseCost'),
      avgAsking: average(priced, 'askingPrice'),
      avgAge: average(current.filter((r) => r.intakeDate), 'ageDays'),
      avgPurchaseAge: average(purchasedCurrent.filter(r => validAge(r.purchaseAgeDays)), 'purchaseAgeDays'),
      missingPurchaseDates: purchasedCurrent.filter(r => !validAge(r.purchaseAgeDays)).length,
      avgConsignmentAge: average(consignedCurrent.filter(r => validAge(r.consignmentAgeDays)), 'consignmentAgeDays'),
      missingConsignmentDates: consignedCurrent.filter(r => !validAge(r.consignmentAgeDays)).length,
      unpriced: current.length - priced.length,
    },
    sold: {
      units: sold.length,
      ownedUnits: sold.filter((r) => r.source === 'Owned').length,
      revenue: total(sold, 'revenue'),
      profit: total(sold, 'margin'),
      totalCost: total(sold, 'totalCost'),
      avgProfit: average(sold, 'margin'),
      avgPurchase: average(sold.filter((r) => r.hasPurchasePrice !== false), 'purchaseCost'),
      avgRevenue: average(sold, 'revenue'),
      avgCost: average(sold, 'totalCost'),
      avgDaysToSell: average(sold.filter((r) => r.daysToSell != null), 'daysToSell'),
      avgPurchaseToSale: average(purchasedSold.filter(r => validAge(r.purchaseToSaleDays)), 'purchaseToSaleDays'),
      missingPurchaseDates: purchasedSold.filter(r => !validAge(r.purchaseToSaleDays)).length,
      avgConsignmentToSale: average(consignedSold.filter(r => validAge(r.consignmentToSaleDays)), 'consignmentToSaleDays'),
    },
  };
}