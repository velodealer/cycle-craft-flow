import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { failedStatus, offerState } from './ebay-offer-state.ts';

Deno.test('published and active stays live; out of stock is not ended', () => {
  assertEquals(offerState({ status: 'PUBLISHED', listing: { listingStatus: 'ACTIVE' } }), 'live');
  assertEquals(offerState({ status: 'PUBLISHED', listing: { listingStatus: 'OUT_OF_STOCK' } }), 'live');
});

Deno.test('ended on eBay, withdrawn or deleted counts as ended', () => {
  assertEquals(offerState({ status: 'PUBLISHED', listing: { listingStatus: 'ENDED' } }), 'ended');
  assertEquals(offerState({ status: 'UNPUBLISHED' }), 'ended');
  assertEquals(offerState(null, 404), 'ended');
});

Deno.test('an eBay error or odd reply never ends a listing', () => {
  assertEquals(offerState(null, failedStatus('eBay request failed [429]: Too many requests')), 'unknown');
  assertEquals(offerState(null, failedStatus('eBay had a temporary problem')), 'unknown');
  assertEquals(offerState(null), 'unknown');
  assertEquals(offerState({}), 'unknown');
});
