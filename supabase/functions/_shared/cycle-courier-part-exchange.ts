export interface CourierBikeTypeSource {
  bike_type?: string | null;
  is_electric?: boolean | null;
  weight_kg?: number | string | null;
}

/** Numeric IDs from https://booking.cyclecourierco.com/api-docs. */
export function cycleCourierBikeType(bike: CourierBikeTypeSource): number | null {
  const type = String(bike.bike_type ?? '').trim().toLowerCase();
  const weight = Number(bike.weight_kg);
  if (bike.is_electric || type === 'electric') {
    return Number.isFinite(weight) && weight >= 25
      ? 5
      : 4;
  }
  if (['mtb_hardtail', 'mtb_full_sus'].includes(type)) return 1;
  if (['road', 'gravel', 'tt', 'touring', 'cyclocross', 'track', 'recumbent'].includes(type)) return 2;
  if (['hybrid', 'city'].includes(type)) return 3;
  if (type === 'cargo') return 6;
  if (type === 'folding') return 12;
  if (type === 'kids') return 9;
  if (type === 'bmx') return 10;
  if (type === 'tandem') return 13;
  return null;
}

export interface PartExchangeBike extends CourierBikeTypeSource {
  make?: string | null;
  model?: string | null;
  purchase_price?: number | string | null;
}

/** Builds the native linked-return object; returns null until its required fields exist. */
export function cycleCourierPartExchange(bike: PartExchangeBike, typeOverride?: string | null) {
  const brand = String(bike.make ?? '').trim();
  const model = String(bike.model ?? '').trim();
  const type_id = cycleCourierBikeType({ ...bike, bike_type: typeOverride || bike.bike_type });
  if (!brand || !model || !type_id) return null;
  const value = Number(bike.purchase_price);
  return {
    brand,
    model,
    type_id,
    ...(Number.isFinite(value) && value >= 0 ? { value } : {}),
  };
}

/** Accepts the documented return_order plus camelCase/nested response variants. */
export function extractPartExchangeReturn(payload: any): any | null {
  const order = payload?.order ?? payload?.data ?? payload;
  return order?.return_order ?? order?.returnOrder ?? payload?.return_order ?? payload?.returnOrder ?? null;
}
