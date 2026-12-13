import { assertEquals } from 'jsr:@std/assert';
import { inRange, matchesMissing, buyPrice, sellPrice, type FilterableBike } from '../../../src/lib/bikeListFilters.ts';

const bike = (o: Partial<FilterableBike> = {}): FilterableBike => ({
  purchase_date: '2026-01-01', purchase_price: 1000, purchase_cost: null, asking_price: 2000, sale_price: null,
  photos: ['a.jpg'], serial_number: 'S1', frame_number: null, size: '54', ...o,
});

Deno.test('missing purchase date, purchase price and asking price are detected', () => {
  assertEquals(matchesMissing(bike({ purchase_date: null }), 'purchase_date'), true);
  assertEquals(matchesMissing(bike({ purchase_price: null }), 'purchase_price'), true);
  assertEquals(matchesMissing(bike({ purchase_price: null, purchase_cost: 900 }), 'purchase_price'), false);
  assertEquals(matchesMissing(bike({ asking_price: 0 }), 'asking_price'), true);
  assertEquals(matchesMissing(bike(), 'any'), false);
  assertEquals(matchesMissing(bike({ size: '' }), 'any'), true);
});

Deno.test('buy and sell price ranges are inclusive and skip blank bounds', () => {
  assertEquals(inRange(buyPrice(bike()), '1000', '1500'), true);
  assertEquals(inRange(buyPrice(bike()), '1001', ''), false);
  assertEquals(inRange(sellPrice(bike({ sale_price: 2500 })), '', '2400'), false);
  assertEquals(inRange(null, '', ''), true);
  assertEquals(inRange(null, '1', ''), false);
});
Deno.test('consignment bikes do not need purchase dates in bike-list filters', () => {
  assertEquals(matchesMissing(bike({ source: 'customer_consignment', purchase_date: null }), 'purchase_date'), false);
  assertEquals(matchesMissing(bike({ source: 'customer_consignment', purchase_date: null }), 'any'), false);
  assertEquals(matchesMissing(bike({ source: 'owned', purchase_date: null }), 'purchase_date'), true);
});
