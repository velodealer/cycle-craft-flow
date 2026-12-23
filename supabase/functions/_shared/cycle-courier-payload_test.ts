import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { cycleCourierBikeType, cycleCourierPartExchange } from './cycle-courier-part-exchange.ts';

// Exercise the actual payload expressions without booking or sharing customer details.
function bookingPayload(functionName: string, values: Record<string, unknown>) {
  const source = Deno.readTextFileSync(new URL(`../${functionName}/index.ts`, import.meta.url));
  const start = source.indexOf('const orderPayload = ') + 'const orderPayload = '.length;
  const end = source.indexOf('\n    };', start) + '\n    }'.length;
  return new Function(...Object.keys(values), `return (${source.slice(start, end)});`)(...Object.values(values));
}

Deno.test('collection payload sends the documented road ID without a string type', () => {
  const bike = { id: 'test-bike', reference: 'TEST', make: 'Trek', model: 'Domane', bike_type: 'road' };
  const payload = bookingPayload('create-collection-order', {
    bike, bikeValue: 500, courierBikeType: cycleCourierBikeType(bike),
    sender_name: 'Test', sender_email: '', sender_phone: '', address_street: 'Test',
    address_city: 'Test', address_postcode: 'TEST', address_country: 'UK', delivery_instructions: '',
  });
  assertEquals(payload.bikes[0].type_id, 2);
  assertEquals('type' in payload.bikes[0], false);
});

Deno.test('delivery payload sends electric ID and the linked part-exchange ID', () => {
  const bike = { id: 'test-bike', reference: 'TEST', make: 'Trek', model: 'Test', bike_type: 'electric', weight_kg: 27 };
  const payload = bookingPayload('create-delivery-order', {
    bike, courierBikeType: cycleCourierBikeType(bike), instructions: '',
    receiver: { name: 'Test', email: '', phone: '', street: 'Test', city: 'Test', postcode: 'TEST', country: 'UK' },
    partExchange: cycleCourierPartExchange({ make: 'Giant', model: 'Defy', bike_type: 'road', purchase_price: 500 }),
  });
  assertEquals(payload.bikes[0].type_id, 5);
  assertEquals('type' in payload.bikes[0], false);
  assertEquals(payload.part_exchange, { brand: 'Giant', model: 'Defy', type_id: 2, value: 500 });
  assertEquals(payload.isBikeSwap, true);
});