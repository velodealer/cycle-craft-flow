import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { bikeStatusFilter, DEFAULT_BIKE_STATUS_FILTER, isBikeInStock } from '../../../src/lib/bikeStockFilter.ts';

Deno.test('bike list defaults to unsold stock rather than all bikes', () => {
  assertEquals(DEFAULT_BIKE_STATUS_FILTER, 'in_stock');
  assertEquals(bikeStatusFilter(DEFAULT_BIKE_STATUS_FILTER), {
    unsoldOnly: true, excludedStatuses: '(sold,collected,delivered,split_for_parts)', exactStatus: null,
  });
});

Deno.test('in-stock filter includes every unsold preparation stage, not just in_stock', () => {
  const filter = bikeStatusFilter('in_stock');
  for (const stage of ['pending_intake', 'intake', 'cleaning', 'inspection', 'pending_approval', 'repair', 'photos', 'ready', 'listed', 'in_stock']) {
    assertEquals(filter.exactStatus, null);
    assertEquals(filter.excludedStatuses!.slice(1, -1).split(',').includes(stage), false);
  }
});

Deno.test('all statuses remains unrestricted and individual stages remain exact', () => {
  assertEquals(bikeStatusFilter('all'), { unsoldOnly: false, excludedStatuses: null, exactStatus: null });
  for (const stage of ['sold', 'collected', 'delivered', 'repair', 'listed', 'split_for_parts']) {
    assertEquals(bikeStatusFilter(stage), { unsoldOnly: false, excludedStatuses: null, exactStatus: stage });
  }
});

Deno.test('split bikes are archived, not stock or sold; Photos stays stock', () => {
  assertEquals(isBikeInStock({ status: 'split_for_parts', sold_at: null }), false);
  assertEquals(isBikeInStock({ status: 'photos', sold_at: null }), true);
  assertEquals(isBikeInStock({ status: 'delivered', sold_at: null }), false);
  assertEquals(isBikeInStock({ status: 'listed', sold_at: '2026-12-12' }), false);
});