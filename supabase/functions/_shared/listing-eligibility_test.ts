import { assert, assertEquals } from 'jsr:@std/assert';
import { isPostCleaningListingStage, POST_CLEANING_LISTING_STAGES } from '../../../src/lib/listingEligibility.ts';
import { canContinueToListing, guidedPhotoProgress } from '../../../src/lib/photoGuideRules.ts';

Deno.test('every post-cleaning workshop stage can become listable', () => {
  for (const stage of POST_CLEANING_LISTING_STAGES) assert(isPostCleaningListingStage(stage), stage);
  for (const stage of ['pending_intake', 'intake', 'cleaning', 'listed', 'sold']) {
    assertEquals(isPostCleaningListingStage(stage), false, stage);
  }
});

Deno.test('listing requires every guided step, with permitted skips', () => {
  const shots = [
    { n: 1, id: 'side' },
    { n: 2, id: 'front' },
    { n: 3, id: 'rear' },
    { n: 4, id: 'mech', skip_reasons: ['Not fitted'] },
  ];
  const complete = [
    { shot_id: 'side', status: 'captured' as const },
    { shot_id: 'front', status: 'captured' as const },
    { shot_id: 'rear', status: 'captured' as const },
    { shot_id: 'mech', status: 'skipped' as const },
  ];
  assert(canContinueToListing(shots, complete));
  assertEquals(guidedPhotoProgress(shots, complete), { done: 4, total: 4, complete: true });
  assertEquals(canContinueToListing(shots, complete.slice(0, 3)), false);
  assertEquals(canContinueToListing(shots, [...complete.slice(0, 3), { shot_id: 'extra.full.1.x', status: 'captured' as const }]), false);
});
