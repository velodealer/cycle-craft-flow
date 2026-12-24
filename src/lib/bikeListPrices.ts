import type { InvestorMetricBike, InvestorBikeCosts } from './investorMetrics.ts';
import { bikeVat } from './bikeVat.ts';
import { bikeTotalCost } from '../../supabase/functions/_shared/bike-total-cost.ts';
export { preparationCosts } from '../../supabase/functions/_shared/bike-total-cost.ts';
export type { PricePart, PriceJob } from '../../supabase/functions/_shared/bike-total-cost.ts';

export interface BikePriceRecord extends InvestorMetricBike { source: string }
export interface BikePriceDraft { asking_price: string; purchase_price: string; sale_price: string }
const isPriceSold = (bike: BikePriceRecord) => ['sold', 'collected', 'delivered'].includes(bike.status) || Boolean(bike.sold_at);
const rounded = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function bikeListPriceSummary(bike: BikePriceRecord, costs: InvestorBikeCosts = { partsCost: 0, jobsCost: 0 }, vatRegistered: boolean) {
  const sold = isPriceSold(bike);
  const acquisition = Number(bike.purchase_price ?? bike.purchase_cost ?? 0);
  const totalCost = bikeTotalCost(bike, costs);
  const revenueValue = sold ? bike.sale_price : bike.asking_price;
  const revenue = Number(revenueValue ?? 0);
  const vat = bikeVat({ scheme: bike.finance_scheme, purchaseTreatment: bike.purchase_vat_treatment, revenue, acquisition, vatRegistered, isExport: Boolean(bike.is_export) });
  const hasCost = bike.purchase_price != null || bike.purchase_cost != null;
  const profit = rounded(rounded(revenue - (totalCost ?? 0)) - vat.netVat);
  return { totalCost: hasCost ? totalCost : null, profit: hasCost && revenueValue != null && bike.status !== 'split_for_parts' ? profit : null, sold };
}

export function canEditBikeAcquisition(bike: Pick<BikePriceRecord, 'source' | 'purchase_price_from_components'>) {
  return bike.source !== 'customer_consignment' && !bike.purchase_price_from_components;
}

export function bikePriceEditPayload(bike: BikePriceRecord, draft: BikePriceDraft, canSeeCosts: boolean) {
  const fields: (keyof BikePriceDraft)[] = ['asking_price'];
  if (canSeeCosts && canEditBikeAcquisition(bike)) fields.push('purchase_price');
  if (isPriceSold(bike) || bike.sale_price != null) fields.push('sale_price');
  const payload: Partial<Record<keyof BikePriceDraft, number | null>> = {};
  for (const field of fields) {
    const raw = draft[field].trim();
    if (raw && (!/^\d+(\.\d{1,2})?$/.test(raw) || !Number.isFinite(Number(raw)))) throw new Error('Enter prices of zero or more, with at most two decimal places, or leave them blank.');
    const value = raw === '' ? null : Number(raw);
    if (value !== (bike[field] ?? null)) payload[field] = value;
  }
  return payload;
}
