import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { EBAY_MAX_TOTAL_URL_LENGTH, fitEbayImageUrls } from './ebay-image-budget.ts';

const base = 'https://api.velodealer.com/storage/v1/object/public/bike-photos/3eb6de56-eb88-4836-b854-6891f01dce67/6832f318-c4b9-44d5-8448-4ed6db0a5eb7/';
const shot = (i: number, name: string) => `${base}${String(i + 1).padStart(2, '0')}-${name}.jpg?v=17979617${String(24153 + i).padStart(5, '0')}`;
const len = (urls: string[]) => urls.reduce((s, u) => s + u.length, 0);
// 23 photos totalling 4,016 characters, as on the bike eBay rejected.
const real = Array.from({ length: 23 }, (_, i) => shot(i, i === 0 ? 'front-three-quarter-profile' : 'detail-photos'));

Deno.test('23 guided photos over the combined limit all still go to eBay', () => {
  assertEquals(len(real), 4016);
  const fitted = fitEbayImageUrls(real);
  assertEquals(fitted.dropped, 0);
  assertEquals(fitted.urls.length, 23);
  assertEquals(fitted.sources, real);
  assert(len(fitted.urls) <= EBAY_MAX_TOTAL_URL_LENGTH);
  assertEquals(new Set(fitted.urls).size, 23);
  assert(fitted.urls[0].startsWith(`${base}01-front-three-quarter-profile.jpg?v=`));
});

Deno.test('photos under the limit are sent unchanged', () => {
  const few = real.slice(0, 10);
  assertEquals(fitEbayImageUrls(few), { urls: few, sources: few, dropped: 0 });
});

Deno.test('a set still over the limit loses only its last photos, in order', () => {
  const long = Array.from({ length: 24 }, (_, i) => `https://example.com/${'p'.repeat(170)}/${i}.jpg`);
  const fitted = fitEbayImageUrls(long);
  assert(fitted.dropped > 0);
  assertEquals(fitted.urls, long.slice(0, fitted.urls.length));
  assertEquals(fitted.dropped, 24 - fitted.urls.length);
  assert(len(fitted.urls) <= EBAY_MAX_TOTAL_URL_LENGTH);
  assert(len(long.slice(0, fitted.urls.length + 1)) > EBAY_MAX_TOTAL_URL_LENGTH);
});

Deno.test('an address over 500 characters and photos past 24 are left off', () => {
  const tooLong = `https://example.com/${'a'.repeat(500)}.jpg`;
  assertEquals(fitEbayImageUrls([tooLong, 'https://example.com/a.jpg']), {
    urls: ['https://example.com/a.jpg'], sources: ['https://example.com/a.jpg'], dropped: 1,
  });
  const many = Array.from({ length: 30 }, (_, i) => `https://example.com/${i}.jpg`);
  const fitted = fitEbayImageUrls(many);
  assertEquals(fitted.urls.length, 24);
  assertEquals(fitted.dropped, 6);
});
