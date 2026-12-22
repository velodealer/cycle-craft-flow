import { assertEquals } from 'jsr:@std/assert';
import { hidesFinancials } from '../../../src/lib/staffRoles.ts';
import { hidesManualFaultCosts, manualFaultCostsForRole, manualFaultForCaller } from './manual-fault.ts';
import { bikeFormPayloadForRoles } from '../../../src/lib/bikeFormPrivacy.ts';

Deno.test('mechanic-only staff lose every financial value while other staff roles retain access', () => {
  assertEquals(hidesFinancials(['mechanic']), true);
  assertEquals(hidesFinancials(['mechanic', 'detailer']), true);
  for (const roles of [['owner'], ['admin'], ['accountant'], ['mechanic', 'owner'], ['mechanic', 'admin'], ['mechanic', 'accountant']]) {
    assertEquals(hidesFinancials(roles), false);
    assertEquals(hidesManualFaultCosts(roles), false);
  }
  assertEquals(hidesManualFaultCosts(['mechanic']), true);
});

Deno.test('mechanic issue costs are zero on add and preserved on edit', () => {
  const requested = { parts_cost: 25, labour_cost: 40 };
  assertEquals(manualFaultCostsForRole(['mechanic'], requested), { parts_cost: 0, labour_cost: 0 });
  assertEquals(manualFaultCostsForRole(['mechanic'], requested, { parts_cost: 30, labour_cost: 50 }), { parts_cost: 30, labour_cost: 50 });
  assertEquals(manualFaultCostsForRole(['owner'], requested), requested);
});

Deno.test('mechanic bike edits preserve hidden finance and purchase details', () => {
  const payload = {
    make: 'Trek', asking_price: 4499, purchase_price: null, sale_price: null,
    purchase_cost: null, profit_share_pct: null, purchase_date: null,
    consigned_on: null, collection_cost: null, delivery_cost: null,
  };
  assertEquals(bikeFormPayloadForRoles(payload, ['mechanic'], true), { make: 'Trek', asking_price: 4499 });
  assertEquals(bikeFormPayloadForRoles(payload, ['owner'], true), payload);
  assertEquals(bikeFormPayloadForRoles(payload, ['mechanic'], false), payload);
});

Deno.test('mechanic issue responses omit costs and provider payloads', () => {
  const fault = { id: 'fault-1', title: 'Worn chain', parts_cost: 30, labour_cost: 50, raw: { private: true } };
  assertEquals(manualFaultForCaller(fault, ['mechanic']), { id: 'fault-1', title: 'Worn chain' });
  assertEquals(manualFaultForCaller(fault, ['admin']), fault);
});
