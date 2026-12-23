import { assertEquals, assertThrows } from 'jsr:@std/assert';
import { additionalComponentPartsCost, componentBuildCostPayload, componentBuildCostsForSlots, summariseComponentBuildCosts } from '../../../src/lib/componentBuildCosts.ts';

Deno.test('component build total adds every entered component cost', () => {
  assertEquals(summariseComponentBuildCosts(['1250', '800.50', '49.99']), {
    enteredCount: 3,
    total: 2100.49,
  });
});

Deno.test('blank component costs are not counted in the running total', () => {
  assertEquals(summariseComponentBuildCosts(['', '  ', '250']), { enteredCount: 1, total: 250 });
});

Deno.test('saving sends a null for a blank cost so its saved value is cleared', () => {
  assertEquals(componentBuildCostPayload([
    { bikeComponentId: 'frame-id', value: '1200.25' },
    { bikeComponentId: 'fork-id', value: '' },
  ]), { 'frame-id': 1200.25, 'fork-id': null });
});

Deno.test('one drivetrain cost saves independently of the individual fitted component IDs', () => {
  assertEquals(componentBuildCostPayload([{ bikeComponentId: 'drivetrain', value: '500' }]), { drivetrain: 500 });
  assertEquals(componentBuildCostPayload([{ bikeComponentId: 'drivetrain', value: '' }]), { drivetrain: null });
});

Deno.test('negative component costs are rejected', () => {
  assertThrows(() => componentBuildCostPayload([{ bikeComponentId: 'frame-id', value: '-0.01' }]));
});

Deno.test('non-numeric and non-finite component costs are rejected', () => {
  assertThrows(() => componentBuildCostPayload([{ bikeComponentId: 'frame-id', value: 'unknown' }]));
  assertThrows(() => componentBuildCostPayload([{ bikeComponentId: 'frame-id', value: 'Infinity' }]));
});

Deno.test('Save frame includes the £1750 frame cost, not other section drafts', () => {
  assertEquals(componentBuildCostsForSlots(
    { frame: '1750', headset: '', wheelset: '250' },
    { frame: { id: 'frame-id' }, headset: { id: 'headset-id' }, wheelset: { id: 'wheel-id' } },
    ['frame', 'headset'],
  ), { 'frame-id': 1750, 'headset-id': null });
});

Deno.test('section save skips unlinked slots and rejects invalid costs only in its own section', () => {
  assertEquals(componentBuildCostsForSlots(
    { frame: '1750', fork: '50', wheelset: '-250' },
    { frame: { id: 'frame-id' }, wheelset: { id: 'wheel-id' } },
    ['frame', 'fork'],
  ), { 'frame-id': 1750 });
  assertThrows(() => componentBuildCostsForSlots({ frame: '-1' }, { frame: { id: 'frame-id' } }, ['frame']));
});

Deno.test('BPS-SPE-009R keeps £708.91 acquisition and adds £325 wheels to total costs', () => {
  const extras = additionalComponentPartsCost({ purchase_price_from_components: false, component_parts_cost: 325 });
  assertEquals(extras, 325);
  assertEquals(Math.round((708.91 + extras) * 100) / 100, 1033.91);
});

Deno.test('component-only builds never count their acquisition components as additional parts', () => {
  assertEquals(additionalComponentPartsCost({ purchase_price_from_components: true, component_parts_cost: 1750 }), 0);
});

Deno.test('a bike without additional component costs has zero additional cost', () => {
  assertEquals(additionalComponentPartsCost({}), 0);
});
