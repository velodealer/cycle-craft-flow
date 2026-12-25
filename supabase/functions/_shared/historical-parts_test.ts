import { parseHistoricalParts } from '../../../src/lib/historicalParts.ts';
function assert(value: unknown, message: string) { if (!value) throw new Error(message); }
const header = 'Handle,Title,Vendor,Option1 Value,Variant Price,Variant SKU,Image Src,Image Position';
Deno.test('archive groups image rows, preserves variants and image order, never manufactures sales', () => {
  const rows = parseHistoricalParts(header + '\na,"Wheel, carbon",Brand,42cm,99.99,S1,https://example.com/2.jpg,2\na,,,,,,https://example.com/1.jpg,1\na,,,44cm,109.99,S2,,\na,,,,,,https://example.com/1.jpg,3');
  assert(rows.length === 2 && rows[0].title === 'Wheel, carbon — 42cm', 'Variants retained');
  assert(rows[0].photos.join(',') === 'https://example.com/1.jpg,https://example.com/2.jpg', 'Ordered and deduplicated');
  assert(rows[1].catalogue_price === 109.99, 'Variant price');
  assert(!('sold_at' in rows[0]) && !('sale_price' in rows[0]) && !('cost_price' in rows[0]), 'Not sales data');
  assert(JSON.stringify(rows) === JSON.stringify(parseHistoricalParts(header + '\na,"Wheel, carbon",Brand,42cm,99.99,S1,https://example.com/2.jpg,2\na,,,,,,https://example.com/1.jpg,1\na,,,44cm,109.99,S2,,\na,,,,,,https://example.com/1.jpg,3')), 'Stable repeat import keys');
});
Deno.test('invalid prices, missing titles, duplicate variants and unsafe images reject the file', () => {
  for (const csv of ['Handle,Title\na,b', header+'\na,Wheel,B,Default Title,wrong,,,', header+'\na,,B,Default Title,5,,,', header+'\na,Wheel,B,Default Title,5,,javascript:alert(1),1', header+'\na,Wheel,B,42,5,,,\na,,,42,6,,,']) {
    let failed = false; try { parseHistoricalParts(csv); } catch { failed = true; }
    assert(failed, 'Invalid file rejected');
  }
});