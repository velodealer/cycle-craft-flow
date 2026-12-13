/** UTC calendar-day counts, not elapsed 24-hour periods. Missing/invalid/future dates stay unknown. */
const calendarDay = (value: string | Date | null | undefined): number | null => {
  if (!value) return null;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()) : null;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
  if (!match) return null;
  const [, y, m, d] = match;
  const stamp = Date.UTC(Number(y), Number(m) - 1, Number(d));
  const parsed = new Date(stamp);
  return parsed.getUTCFullYear() === Number(y) && parsed.getUTCMonth() === Number(m) - 1 && parsed.getUTCDate() === Number(d) ? stamp : null;
};

export function daysSincePurchase(purchaseDate: string | null | undefined, asOf: Date | string = new Date()): number | null {
  const start = calendarDay(purchaseDate), end = calendarDay(asOf);
  if (start == null || end == null || start > end) return null;
  return (end - start) / 86_400_000;
}

export function purchaseAgeLabel(purchaseDate: string | null | undefined, asOf: Date | string = new Date()) {
  const days = daysSincePurchase(purchaseDate, asOf);
  return days == null ? (purchaseDate ? 'Purchase date needs checking' : 'Purchase date not recorded') : `${days} ${days === 1 ? 'day' : 'days'} since purchase`;
}

export function bikeTrackingAgeLabel(bike: { source?: string; purchase_date?: string | null; consigned_on?: string | null }, asOf: Date | string = new Date()) {
  if (bike.source !== 'customer_consignment') return purchaseAgeLabel(bike.purchase_date, asOf);
  const days = daysSincePurchase(bike.consigned_on, asOf);
  return days == null ? (bike.consigned_on ? 'Consigned on date needs checking' : 'Consigned on date not recorded') : `${days} ${days === 1 ? 'day' : 'days'} since consigned`;
}

export function bikeTrackingDatePayload(source: string, value: string, asOf: Date | string = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || daysSincePurchase(value, asOf) == null) throw new Error('Choose a valid date no later than today or the recorded sale date.');
  return source === 'customer_consignment' ? { consigned_on: value } : { purchase_date: `${value}T00:00:00.000Z` };
}
