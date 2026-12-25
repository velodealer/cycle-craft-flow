import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { browseFilter, canPriceCheck, DAILY_CAP, defaultSearch, overCap, priceSummary, projectItems, queryKey } from './ebay-price-check.ts';

Deno.test('only people who can see prices may check eBay', () => {
  assertEquals(canPriceCheck(['mechanic']), false);
  assertEquals(canPriceCheck(['detailer']), false);
  assertEquals(canPriceCheck(['mechanic', 'detailer']), false);
  assertEquals(canPriceCheck(['investor']), false);
  assertEquals(canPriceCheck(['mechanic', 'customer_service']), false);
  assertEquals(canPriceCheck([]), false);
  assertEquals(canPriceCheck(['mechanic', 'owner']), true);
  assertEquals(canPriceCheck(['admin']), true);
  assertEquals(canPriceCheck(['customer_service']), true);
});

Deno.test('search text and remembered key', () => {
  assertEquals(defaultSearch([2021, ' Bianchi ', null, 'Oltre  XR4', undefined]), '2021 Bianchi Oltre XR4');
  assertEquals(defaultSearch(['x'.repeat(200)]).length, 120);
  assertEquals(queryKey('  Bianchi   OLTRE xr4 ', 'used'), queryKey('bianchi oltre xr4', 'used'));
  assertEquals(queryKey('bianchi', 'used') === queryKey('bianchi', 'new'), false);
});

Deno.test('condition filter', () => {
  assertEquals(browseFilter('any'), 'buyingOptions:{FIXED_PRICE}');
  assertEquals(browseFilter('used'), 'buyingOptions:{FIXED_PRICE},conditions:{USED}');
  assertEquals(browseFilter('new'), 'buyingOptions:{FIXED_PRICE},conditions:{NEW}');
});

Deno.test('only the fixed fields leave, bad rows are dropped, and prices are summarised per currency', () => {
  const items = projectItems({ itemSummaries: [
    { title: 'A', price: { value: '300.00', currency: 'GBP' }, itemWebUrl: 'https://www.ebay.co.uk/itm/1', seller: { username: 'secret' }, condition: 'Used', image: { imageUrl: 'https://i.ebayimg.com/a.jpg' }, itemLocation: { country: 'GB' } },
    { title: 'B', price: { value: '100', currency: 'GBP' }, itemWebUrl: 'https://www.ebay.co.uk/itm/2' },
    { title: 'C', price: { value: '200', currency: 'GBP' }, itemWebUrl: 'https://www.ebay.co.uk/itm/3' },
    { title: 'D', price: { value: '900', currency: 'USD' }, itemWebUrl: 'https://www.ebay.co.uk/itm/4' },
    { title: 'no price', itemWebUrl: 'https://www.ebay.co.uk/itm/5' },
    { title: 'bad link', price: { value: '5', currency: 'GBP' }, itemWebUrl: 'javascript:alert(1)' },
  ] });
  assertEquals(items.length, 4);
  assertEquals(items[0], { title: 'A', price: 300, currency: 'GBP', condition: 'Used', image: 'https://i.ebayimg.com/a.jpg', url: 'https://www.ebay.co.uk/itm/1', country: 'GB' });
  assertEquals(priceSummary(items), { count: 3, low: 100, median: 200, high: 300, currency: 'GBP' });
  assertEquals(priceSummary(items.slice(0, 2)).median, 200);
  assertEquals(priceSummary(projectItems({})), { count: 0, low: null, median: null, high: null, currency: null });
});

Deno.test('daily cap', () => {
  assertEquals(overCap(DAILY_CAP - 1), false);
  assertEquals(overCap(DAILY_CAP), true);
});
