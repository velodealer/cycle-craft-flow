export interface CourierBikeTypeSource {
  bike_type?: string | null;
  is_electric?: boolean | null;
  weight_kg?: number | string | null;
}

/** Maps VeloDealer's bike type onto Cycle Courier's accepted type names. */
export function cycleCourierBikeType(bike: CourierBikeTypeSource): string | null {
  const type = String(bike.bike_type ?? '').trim().toLowerCase();
  const weight = Number(bike.weight_kg);
  if (bike.is_electric || type === 'electric') {
    return Number.isFinite(weight) && weight >= 25
      ? 'Electric Bike - Over 25kg'
      : 'Electric Bike - Under 25kg';
  }
  if (['mtb_hardtail', 'mtb_full_sus'].includes(type)) return 'Non-Electric - Mountain Bike';
  if (['road', 'gravel', 'tt', 'touring', 'cyclocross', 'track', 'recumbent'].includes(type)) return 'Non-Electric - Road Bike';
  if (['hybrid', 'city'].includes(type)) return 'Non-Electric - Hybrid';
  if (type === 'cargo') return 'Cargo Bike';
  if (type === 'folding') return 'Folding Bikes';
  if (type === 'kids') return 'Kids Bikes';
  if (type === 'bmx') return 'BMX Bikes';
  if (type === 'tandem') return 'Tandem';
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
  const type = cycleCourierBikeType({ ...bike, bike_type: typeOverride || bike.bike_type });
  if (!brand || !model || !type) return null;
  const value = Number(bike.purchase_price);
  return {
    brand,
    model,
    type,
    ...(Number.isFinite(value) && value >= 0 ? { value } : {}),
  };
}

/** Accepts the documented return_order plus camelCase/nested response variants. */
export function extractPartExchangeReturn(payload: any): any | null {
  const order = payload?.order ?? payload?.data ?? payload;
  return order?.return_order ?? order?.returnOrder ?? payload?.return_order ?? payload?.returnOrder ?? null;
}
