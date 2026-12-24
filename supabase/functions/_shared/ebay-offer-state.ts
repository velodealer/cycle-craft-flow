// Decides whether a listing we think is live on eBay still is, from eBay's
// answer to GET /sell/inventory/v1/offer/{id}. Pure, so it is tested as it runs.
export type OfferState = 'live' | 'ended' | 'unknown';

const ENDED = new Set(['ENDED', 'EBAY_ENDED', 'NOT_LISTED']);

/** `httpStatus` is the failed request's status, when the lookup failed. */
export function offerState(offer: unknown, httpStatus?: number): OfferState {
  if (httpStatus === 404) return 'ended'; // offer deleted on eBay
  // Any other failure (rate limit, outage, expired sign-in) must never end a live listing.
  if (httpStatus || !offer || typeof offer !== 'object') return 'unknown';
  const o = offer as { status?: string; listing?: { listingStatus?: string } };
  const listing = String(o.listing?.listingStatus ?? '').toUpperCase();
  if (ENDED.has(listing)) return 'ended';
  const status = String(o.status ?? '').toUpperCase();
  if (status === 'UNPUBLISHED') return 'ended';
  return status === 'PUBLISHED' ? 'live' : 'unknown';
}

/** Status code out of ebayFetch's "eBay request failed [404]: …" message. */
export function failedStatus(message: string): number {
  return Number(/\[(\d{3})\]/.exec(message)?.[1] ?? 0) || 500;
}
