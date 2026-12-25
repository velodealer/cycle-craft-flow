// eBay price check (Browse API) rules. Pure and import-free: used by the edge function, the app and Deno tests.
// deno-lint-ignore-file no-explicit-any

/** Fresh eBay lookups each dealership may make in 24 hours (eBay allows 5,000 a day for the whole platform). */
export const DAILY_CAP = 300;
export const CACHE_HOURS = 24;
export const MAX_QUERY = 120;
export type PriceCheckCondition = 'used' | 'new' | 'any';

/** Mirrors hidesFinancials (src/lib/staffRoles.ts) and also refuses detailer-only and investor-only sign-ins. */
export function canPriceCheck(roles: readonly string[]): boolean {
  const manager = roles.some((r) => ['admin', 'owner', 'accountant'].includes(r));
  if (roles.includes('mechanic') && !manager) return false;
  return roles.some((r) => !['mechanic', 'detailer', 'investor'].includes(r));
}

/** Search text from whatever details are known, e.g. year, brand, model. */
export function defaultSearch(parts: readonly (string | number | null | undefined)[]): string {
  return parts.map((p) => String(p ?? '').trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, MAX_QUERY).trim();
}

/** Same search typed differently shares one remembered result. */
export function queryKey(q: string, condition: PriceCheckCondition): string {
  return `${condition}|${q.toLowerCase().replace(/\s+/g, ' ').trim()}`;
}

export function browseFilter(condition: PriceCheckCondition): string {
  const base = 'buyingOptions:{FIXED_PRICE}';
  return condition === 'any' ? base : `${base},conditions:{${condition === 'used' ? 'USED' : 'NEW'}}`;
}

export interface PriceCheckItem {
  title: string; price: number; currency: string; condition: string | null; image: string | null; url: string; country: string | null;
}

/** Fixed projection of eBay's reply: nothing else from eBay reaches the browser. */
export function projectItems(payload: any): PriceCheckItem[] {
  const rows = Array.isArray(payload?.itemSummaries) ? payload.itemSummaries : [];
  return rows.map((r: any) => ({
    title: String(r?.title ?? ''),
    price: Number(r?.price?.value),
    currency: String(r?.price?.currency ?? ''),
    condition: r?.condition ?? null,
    image: r?.image?.imageUrl ?? null,
    url: String(r?.itemWebUrl ?? ''),
    country: r?.itemLocation?.country ?? null,
  })).filter((i: PriceCheckItem) => i.title && Number.isFinite(i.price) && i.price > 0 && /^https:\/\//.test(i.url));
}

/** Lowest, middle and highest asking price, in the first listing's currency only so currencies never mix. */
export interface PriceSummary { count: number; low: number | null; median: number | null; high: number | null; currency: string | null }

export function priceSummary(items: readonly PriceCheckItem[]): PriceSummary {
  const currency: string | null = items[0]?.currency ?? null;
  const prices = items.filter((i) => i.currency === currency).map((i) => i.price).sort((a, b) => a - b);
  if (!prices.length) return { count: 0, low: null, median: null, high: null, currency };
  const mid = Math.floor(prices.length / 2);
  const median = prices.length % 2 ? prices[mid] : Math.round(((prices[mid - 1] + prices[mid]) / 2) * 100) / 100;
  return { count: prices.length, low: prices[0], median, high: prices[prices.length - 1], currency };
}

export function overCap(usedToday: number): boolean {
  return usedToday >= DAILY_CAP;
}
