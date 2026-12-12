import { assertEquals, assertThrows } from 'jsr:@std/assert';
import { componentBuildCostPayload, componentBuildCostsForSlots, summariseComponentBuildCosts } from '../../../src/lib/componentBuildCosts.ts';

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
