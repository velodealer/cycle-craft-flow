/** Pure filters for the Bikes list: missing details and buy/sell price ranges. */
export type MissingField = 'all' | 'purchase_date' | 'purchase_price' | 'asking_price' | 'photos' | 'serial' | 'size' | 'any';

export interface FilterableBike {
  purchase_date?: string | null;
  source?: string;
  purchase_price: number | null;
  purchase_cost: number | null;
  asking_price: number | null;
  sale_price: number | null;
  photos: string[] | null;
  serial_number?: string | null;
  frame_number?: string | null;
  size?: string | null;
}

const blank = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '');
const noPrice = (v: number | null) => v == null || Number(v) <= 0;

/** Buy price: purchase price, falling back to recorded purchase cost. */
export const buyPrice = (b: FilterableBike) => b.purchase_price ?? b.purchase_cost ?? null;
/** Sell price: actual sale price once sold, otherwise the asking price. */
export const sellPrice = (b: FilterableBike) => b.sale_price ?? b.asking_price ?? null;

const checks: Record<Exclude<MissingField, 'all' | 'any'>, (b: FilterableBike) => boolean> = {
  purchase_date: (b) => b.source !== 'customer_consignment' && blank(b.purchase_date),
  purchase_price: (b) => noPrice(buyPrice(b)),
  asking_price: (b) => noPrice(b.asking_price),
  photos: (b) => !b.photos || b.photos.length === 0,
  serial: (b) => blank(b.serial_number) && blank(b.frame_number),
  size: (b) => blank(b.size),
};

export function matchesMissing(b: FilterableBike, field: MissingField): boolean {
  if (field === 'all') return true;
  if (field === 'any') return Object.values(checks).some((c) => c(b));
  return checks[field](b);
}

const parse = (v: string) => (v.trim() === '' ? null : Number(v));

/** Inclusive range; blank bounds are ignored; a bike with no price fails any set bound. */
export function inRange(value: number | null, min: string, max: string): boolean {
  const lo = parse(min), hi = parse(max);
  if (lo == null && hi == null) return true;
  if (value == null) return false;
  if (lo != null && Number.isFinite(lo) && value < lo) return false;
  if (hi != null && Number.isFinite(hi) && value > hi) return false;
  return true;
}
