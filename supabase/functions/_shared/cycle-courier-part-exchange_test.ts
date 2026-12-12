import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  cycleCourierBikeType,
  cycleCourierPartExchange,
  extractPartExchangeReturn,
} from './cycle-courier-part-exchange.ts';

Deno.test('part-exchange payload uses the allowance and a Cycle Courier road type', () => {
  assertEquals(cycleCourierPartExchange({ make: 'Pinarello', model: 'Dogma F', bike_type: 'road', purchase_price: 500 }), {
    brand: 'Pinarello', model: 'Dogma F', type: 'Non-Electric - Road Bike', value: 500,
  });
});

Deno.test('electric part exchanges use their weight to choose the courier type', () => {
  assertEquals(cycleCourierBikeType({ bike_type: 'mtb_full_sus', is_electric: true, weight_kg: 27 }), 'Electric Bike - Over 25kg');
  assertEquals(cycleCourierBikeType({ bike_type: 'electric', weight_kg: 22 }), 'Electric Bike - Under 25kg');
});

Deno.test('mountain, folding, cargo and kids types map explicitly', () => {
  assertEquals(cycleCourierBikeType({ bike_type: 'mtb_hardtail' }), 'Non-Electric - Mountain Bike');
  assertEquals(cycleCourierBikeType({ bike_type: 'folding' }), 'Folding Bikes');
  assertEquals(cycleCourierBikeType({ bike_type: 'cargo' }), 'Cargo Bike');
  assertEquals(cycleCourierBikeType({ bike_type: 'kids' }), 'Kids Bikes');
});

Deno.test('linked return is not sent without a recognisable type', () => {
  assertEquals(cycleCourierPartExchange({ make: 'Giant', model: 'Defy', bike_type: '', purchase_price: 450 }), null);
  assertEquals(cycleCourierPartExchange(
    { make: 'Giant', model: 'Defy', bike_type: '', purchase_price: 450 },
    'road',
  )?.type, 'Non-Electric - Road Bike');
});

Deno.test('return order is read from the documented create-order response', () => {
  const returned = { id: 'ord_return', tracking_number: 'CC-RETURN' };
  assertEquals(extractPartExchangeReturn({ order: { id: 'ord_out', return_order: returned } }), returned);
  assertEquals(extractPartExchangeReturn({ id: 'ord_out', returnOrder: returned }), returned);
  assertEquals(extractPartExchangeReturn({ id: 'ord_out' }), null);
});
