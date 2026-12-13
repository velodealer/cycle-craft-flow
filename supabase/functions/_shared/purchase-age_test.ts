import { assertEquals, assertThrows } from 'jsr:@std/assert';
import { daysSincePurchase, purchaseAgeLabel, bikeTrackingAgeLabel, bikeTrackingDatePayload } from '../../../src/lib/purchaseAge.ts';
Deno.test('purchase age counts calendar days not hours', () => {
  assertEquals(daysSincePurchase('2026-12-12', new Date('2026-12-13T00:01:00Z')), 1);
  assertEquals(daysSincePurchase('2026-12-01', '2026-12-13'), 12);
});
Deno.test('same-day purchase is zero not missing', () => {
  assertEquals(daysSincePurchase('2026-12-13', '2026-12-13'), 0);
  assertEquals(purchaseAgeLabel('2026-12-13', '2026-12-13'), '0 days since purchase');
});
Deno.test('purchase age rejects missing invalid and future dates', () => {
  for (const date of [null, '', 'not a date', '2026-02-30', '2026-13-01', '2026-12-14']) assertEquals(daysSincePurchase(date, '2026-12-13'), null);
  assertEquals(purchaseAgeLabel(null), 'Purchase date not recorded');
});
Deno.test('purchase-to-sale stops at sale date rather than today', () => {
  assertEquals(daysSincePurchase('2026-11-01', '2026-12-01T12:30:00Z'), 30);
  assertEquals(daysSincePurchase('2026-12-02', '2026-12-01'), null);
});
Deno.test('calendar dates remain consistent across leap years and daylight saving changes', () => {
  assertEquals(daysSincePurchase('2024-02-28', '2024-03-01'), 2);
  assertEquals(daysSincePurchase('2026-03-28', '2026-03-30'), 2);
});
Deno.test('consignment labels never use purchase or intake dates', () => {
  assertEquals(bikeTrackingAgeLabel({ source: 'customer_consignment', purchase_date: '2020-01-01', consigned_on: '2026-12-01' }, '2026-12-13'), '12 days since consigned');
  assertEquals(bikeTrackingAgeLabel({ source: 'customer_consignment', purchase_date: '2020-01-01' }, '2026-12-13'), 'Consigned on date not recorded');
});
Deno.test('date popup saves only the correct date field, never a stage or purchase date on consignment', () => {
  assertEquals(bikeTrackingDatePayload('customer_consignment', '2026-12-01', '2026-12-13'), { consigned_on: '2026-12-01' });
  assertEquals(bikeTrackingDatePayload('owned', '2026-12-01', '2026-12-13'), { purchase_date: '2026-12-01T00:00:00.000Z' });
  for (const value of ['', '2026-02-30', '2026-12-14']) assertThrows(() => bikeTrackingDatePayload('owned', value, '2026-12-13'));
});
