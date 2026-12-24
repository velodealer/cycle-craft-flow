import { purchaseVat } from './purchase-vat.ts';

export interface PricePart { bike_id: string | null; cost_price: number | null; quantity: number | null; purchase_vat_treatment?: string | null }
export interface PriceJob { bike_id: string | null; actual_cost: number | null; estimated_cost: number | null }
export interface PreparationCosts { partsCost: number; jobsCost: number }
export interface CostBike {
  purchase_price?: number | null; purchase_cost?: number | null;
  collection_cost?: number | null; delivery_cost?: number | null;
  purchase_price_from_components?: boolean; component_parts_cost?: number | null;
}
export function preparationCosts(parts: PricePart[], jobs: PriceJob[], vatRegistered: boolean): Record<string, PreparationCosts> {
  const costs: Record<string, PreparationCosts> = {};
  for (const part of parts) {
    if (!part.bike_id) continue;
    const cost = costs[part.bike_id] ?? { partsCost: 0, jobsCost: 0 };
    cost.partsCost += purchaseVat(Number(part.cost_price ?? 0), part.purchase_vat_treatment, vatRegistered).netCost * Number(part.quantity ?? 1);
    costs[part.bike_id] = cost;
  }
  for (const job of jobs) {
    if (!job.bike_id) continue;
    const cost = costs[job.bike_id] ?? { partsCost: 0, jobsCost: 0 };
    cost.jobsCost += Number(job.actual_cost ?? job.estimated_cost ?? 0);
    costs[job.bike_id] = cost;
  }
  return costs;
}
export function bikeTotalCost(bike: CostBike, costs: PreparationCosts = { partsCost: 0, jobsCost: 0 }): number | null {
  if (bike.purchase_price == null && bike.purchase_cost == null) return null;
  const total = Number(bike.purchase_price ?? bike.purchase_cost) + Number(bike.collection_cost ?? 0) + Number(bike.delivery_cost ?? 0)
    + costs.partsCost + costs.jobsCost + (bike.purchase_price_from_components ? 0 : Number(bike.component_parts_cost ?? 0));
  return Number.isFinite(total) ? Math.round((total + Number.EPSILON) * 100) / 100 : null;
}
