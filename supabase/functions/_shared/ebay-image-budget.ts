/** eBay picture limits: 24 pictures, 500 characters each, 3,975 characters across all of them. */
export const EBAY_MAX_IMAGES = 24;
export const EBAY_MAX_URL_LENGTH = 500;
export const EBAY_MAX_TOTAL_URL_LENGTH = 3975;

export interface FittedEbayImages {
  /** Addresses to send to eBay, in listing order. */
  urls: string[];
  /** The stored addresses those came from, same order and length as `urls`. */
  sources: string[];
  /** How many of the supplied photos eBay will not receive. */
  dropped: number;
}

const total = (urls: string[]) => urls.reduce((sum, u) => sum + u.length, 0);

/** Shortens the numeric cache tag (`?v=1797961724153`) while keeping it unique per retake. */
const compactVersion = (url: string) =>
  url.replace(/([?&]v=)(\d{6,15})(?=$|&)/, (_m, key: string, digits: string) => `${key}${Number(digits).toString(36)}`);

/** Fits photos to eBay's limits: shorten first so none are lost, then leave off trailing photos. */
export function fitEbayImageUrls(input: string[]): FittedEbayImages {
  const sources = input.filter((u) => u.length <= EBAY_MAX_URL_LENGTH).slice(0, EBAY_MAX_IMAGES);
  let urls = [...sources];
  if (total(urls) > EBAY_MAX_TOTAL_URL_LENGTH) urls = urls.map(compactVersion);
  while (urls.length && total(urls) > EBAY_MAX_TOTAL_URL_LENGTH) urls.pop();
  return { urls, sources: sources.slice(0, urls.length), dropped: input.length - urls.length };
}
