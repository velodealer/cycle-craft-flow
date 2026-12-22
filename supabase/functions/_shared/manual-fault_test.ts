import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { canEditManualFault, cleanManualFault, isManualFault, manualFaultId } from './manual-fault.ts';
import { canEditManualFault as appCanEdit, isManualFault as appIsManual } from '../../../src/lib/manualFault.ts';

Deno.test('hand-added issues are recognised and InspectABike ones are not', () => {
  const manual = { external_fault_id: manualFaultId('3f0c'), status: 'reported' };
  const remote = { external_fault_id: '8d1e2f', status: 'reported' };
  assertEquals([isManualFault(manual), isManualFault(remote), isManualFault(null)], [true, false, false]);
  assertEquals([appIsManual(manual), appIsManual(remote)], [true, false]);
});

Deno.test('an issue can be edited or removed only until it is approved or declined', () => {
  const id = manualFaultId('a');
  for (const status of ['approved', 'declined', 'awaiting_part', 'repaired']) {
    assertEquals(canEditManualFault({ external_fault_id: id, status }), false);
    assertEquals(appCanEdit({ external_fault_id: id, status }), false);
  }
  assertEquals(canEditManualFault({ external_fault_id: id, status: 'reported' }), true);
  assertEquals(appCanEdit({ external_fault_id: id, status: 'reported' }), true);
  assertEquals(canEditManualFault({ external_fault_id: 'iab-1', status: 'reported' }), false);
});

Deno.test('an issue needs a title; costs default to zero and cannot be negative', () => {
  assertEquals(cleanManualFault({ title: '  ' }).ok, false);
  assertEquals(cleanManualFault({ title: 'Worn chain', parts_cost: -1 }).ok, false);
  assertEquals(cleanManualFault({ title: 'Worn chain', labour_cost: 'abc' }).ok, false);
  assertEquals(cleanManualFault({ title: ' Worn chain ', component: '', parts_cost: '24.999', labour_cost: 15 }), {
    ok: true, value: { title: 'Worn chain', component: null, description: null, parts_cost: 25, labour_cost: 15 },
  });
  assertEquals(cleanManualFault({ title: 'Loose headset' }), {
    ok: true, value: { title: 'Loose headset', component: null, description: null, parts_cost: 0, labour_cost: 0 },
  });
});
