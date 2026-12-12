import { assertEquals } from 'jsr:@std/assert';
import { partExchangeBikeIds } from './part-exchange-links.ts';

Deno.test('sale reversal includes every incoming bike, not just the legacy first bike', () => {
  assertEquals(partExchangeBikeIds([{ part_exchange_bike_id: 'first' }], [{ id: 'first' }, { id: 'second' }, { id: 'third' }]), ['first', 'second', 'third']);
});
Deno.test('legacy sale reversal retains its scalar bike link and does not duplicate bikes', () => {
  assertEquals(partExchangeBikeIds([{ part_exchange_bike_id: 'first' }, { part_exchange_bike_id: 'first' }], []), ['first']);
  assertEquals(partExchangeBikeIds([{ part_exchange_bike_id: null }], []), []);
});