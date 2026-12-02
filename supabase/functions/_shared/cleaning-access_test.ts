import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { canCleanBike } from '../../../src/lib/cleaningAccess.ts';

Deno.test('mechanics can open and complete bike cleaning', () => {
  assertEquals(canCleanBike('mechanic'), true);
});

Deno.test('existing cleaning staff retain access', () => {
  for (const role of ['admin', 'owner', 'detailer']) {
    assertEquals(canCleanBike(role), true);
  }
});

Deno.test('cleaning access is not granted to unrelated roles or signed-out visitors', () => {
  for (const role of ['accountant', 'investor', 'customer_service', 'social_manager', undefined, null]) {
    assertEquals(canCleanBike(role), false);
  }
});