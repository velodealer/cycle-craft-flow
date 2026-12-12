import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { partFormValues } from '../../../src/lib/partFormValues.ts';

Deno.test('stock creation sends null optional UUIDs', () => {
  assertEquals(partFormValues({ type: 'new_resale', bike_id: '', stripped_from_bike_id: '', storage_bay_id: 'unassigned' }), {
    type: 'new_resale', bike_id: null, stripped_from_bike_id: null, storage_bay_id: null,
  });
});
Deno.test('editing a part clears hidden bike links after changing type', () => {
  assertEquals(partFormValues({ type: 'secondhand_bought', bike_id: 'bike', stripped_from_bike_id: 'source', storage_bay_id: '' }).bike_id, null);
  assertEquals(partFormValues({ type: 'secondhand_bought', stripped_from_bike_id: 'source' }).stripped_from_bike_id, null);
});
Deno.test('fitted and stripped parts preserve only their applicable relations', () => {
  assertEquals(partFormValues({ type: 'new_fitted', bike_id: 'bike', storage_bay_id: 'bay' }).bike_id, 'bike');
  assertEquals(partFormValues({ type: 'secondhand_stripped', stripped_from_bike_id: 'source' }).stripped_from_bike_id, 'source');
  assertEquals(partFormValues({ type: 'new_fitted', storage_bay_id: 'bay' }).storage_bay_id, 'bay');
});