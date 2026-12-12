import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { consignorContactIds, customerContactIds, showInCustomerDirectory } from '../../../src/lib/contactDirectories.ts';

Deno.test('standard purchasers are customers but not consignors', () => {
  const consignors = consignorContactIds([{ external_owner_id: 'buyer', source: 'owned' }]);
  const customers = customerContactIds([{ external_customer_id: 'buyer', status: 'paid' }], []);
  assertEquals(consignors.has('buyer'), false);
  assertEquals(showInCustomerDirectory('buyer', customers, consignors), true);
});

Deno.test('consignor-only contacts are excluded from customers', () => {
  const consignors = consignorContactIds([{ external_owner_id: 'consignor', source: 'customer_consignment' }]);
  assertEquals(consignors.has('consignor'), true);
  assertEquals(showInCustomerDirectory('consignor', customerContactIds([], []), consignors), false);
});

Deno.test('overlapping buyers and build clients appear in both directories', () => {
  const consignors = consignorContactIds([
    { external_owner_id: 'buyer', source: 'customer_consignment' },
    { external_owner_id: 'builder', source: 'customer_consignment' },
  ]);
  const customers = customerContactIds([{ external_customer_id: 'buyer', status: 'issued' }], [{ customer_id: 'builder' }]);
  for (const id of ['buyer', 'builder']) {
    assertEquals(consignors.has(id), true);
    assertEquals(showInCustomerDirectory(id, customers, consignors), true);
  }
});

Deno.test('cancelled invoices alone do not turn a consignor into a customer', () => {
  assertEquals(showInCustomerDirectory('consignor', customerContactIds([{ external_customer_id: 'consignor', status: 'cancelled' }], []), new Set(['consignor'])), false);
});

Deno.test('unlinked contacts stay available as customers and duplicate bikes count once', () => {
  const consignors = consignorContactIds([
    { external_owner_id: 'consignor', source: 'customer_consignment' },
    { external_owner_id: 'consignor', source: 'customer_consignment' },
    { external_owner_id: null, source: 'customer_consignment' },
  ]);
  assertEquals(consignors.size, 1);
  assertEquals(showInCustomerDirectory('new', new Set(), consignors), true);
});