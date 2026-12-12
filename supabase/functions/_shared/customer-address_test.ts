import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { addressLines, parseCustomerAddress } from '../../../src/lib/customerAddress.ts';

Deno.test('Buyer address copies street, city, postcode and country separately', () => {
  assertEquals(parseCustomerAddress('10 High Street\nFlat 2\nLeeds\nLS1 4DY\nUK'), {
    street: '10 High Street, Flat 2', city: 'Leeds', postcode: 'LS1 4DY', country: 'UK',
  });
});

Deno.test('Address without a saved country uses the courier default', () => {
  assertEquals(parseCustomerAddress('1 King Road, Manchester, M1 2AB'), {
    street: '1 King Road', city: 'Manchester', postcode: 'M1 2AB', country: 'UK',
  });
});

Deno.test('New buyer address fields round-trip through the saved address', () => {
  const address = addressLines({ line1: '5 Queen Street', line2: '', city: 'York', postcode: 'YO1 8ET', country: 'United Kingdom' });
  assertEquals(parseCustomerAddress(address), { street: '5 Queen Street', city: 'York', postcode: 'YO1 8ET', country: 'United Kingdom' });
});
