import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { canContinueToListing, firstMissingIndex, guidedPhotoProgress, isSectionExtraShot, orderedCaptured, photoPath, removedGuidedPaths, sectionExtraShotId, skipReasonsFor, squareCrop, uploadBlocksListing } from '../../../src/lib/photoGuideRules.ts';

const shots = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, id: `s${i + 1}` }));
const all = (status: 'captured' | 'skipped') => shots.map((s) => ({ shot_id: s.id, status }));

Deno.test('awaiting listing requires the complete current guide, not one photo or extras', () => {
  assertEquals(guidedPhotoProgress(shots, all('captured').slice(0, 1)), { done: 1, total: 18, complete: false });
  const partial = [...all('captured').slice(0, 17), { shot_id: 'extra.full.101.x', status: 'captured' as const }];
  assertEquals(guidedPhotoProgress(shots, partial).complete, false);
  assertEquals(guidedPhotoProgress(shots, all('captured')).complete, true);
  assertEquals(guidedPhotoProgress([...shots, { id: 'new-step', n: 19 }], all('captured')).complete, false);
  assertEquals(guidedPhotoProgress([], []).complete, false);
});

Deno.test('readiness permits applicable skips but loses readiness when a required photo is removed', () => {
  const records = all('captured');
  records[3].status = 'skipped';
  assertEquals(guidedPhotoProgress(shots, records).complete, true);
  records[0].status = 'skipped';
  assertEquals(guidedPhotoProgress(shots, records).complete, false);
  assertEquals(guidedPhotoProgress(shots, all('captured').slice(1)).complete, false);
});

Deno.test('continue needs every shot captured or skipped', () => {
  assertEquals(canContinueToListing(shots, all('captured').slice(0, 17)), false);
  assertEquals(canContinueToListing(shots, all('captured')), true);
});

Deno.test('shots 1-3 cannot be skipped, shot 4 can', () => {
  const recs = all('captured');
  recs[2] = { shot_id: 's3', status: 'skipped' };
  assertEquals(canContinueToListing(shots, recs), false);
  const recs2 = all('captured');
  recs2[3] = { shot_id: 's4', status: 'skipped' };
  assertEquals(canContinueToListing(shots, recs2), true);
});

Deno.test('first missing shot and listing order', () => {
  assertEquals(firstMissingIndex(shots, [{ shot_id: 's1', status: 'captured' }]), 1);
  const rows = [{ status: 'captured', shot_number: 5 }, { status: 'skipped', shot_number: 2 }, { status: 'captured', shot_number: 1 }];
  assertEquals(orderedCaptured(rows).map((r) => r.shot_number), [1, 5]);
});

Deno.test('path and square crop', () => {
  assertEquals(photoPath('b', 'k', { n: 8, id: 'top-tube-stem' }), 'b/k/08-top-tube-stem.jpg');
  assertEquals(squareCrop(3840, 2160), { sx: 840, sy: 0, side: 2160, out: 2048 });
});

Deno.test('front derailleur offers "Not fitted (1x)"; other steps keep the standard reasons', () => {
  assertEquals(skipReasonsFor({ n: 15, id: 'front-derailleur', skip_reasons: ['Not fitted (1x)', 'Other'] }), ['Not fitted (1x)', 'Other']);
  assertEquals(skipReasonsFor({ n: 16, id: 'cockpit', skip_reasons: null }), ['Not fitted', 'Not applicable', 'Other']);
});

Deno.test('photos saved before the derailleur step was added keep guide order', () => {
  const guide = [{ n: 14, id: 'chainset-front-mech' }, { n: 15, id: 'front-derailleur' }, { n: 16, id: 'cockpit' }];
  const rows = [
    { status: 'captured', shot_number: 101, shot_id: 'misc-101-x' },
    { status: 'captured', shot_number: 15, shot_id: 'cockpit' }, // saved under the old numbering
    { status: 'captured', shot_number: 15, shot_id: 'front-derailleur' },
    { status: 'captured', shot_number: 14, shot_id: 'chainset-front-mech' },
  ];
  assertEquals(orderedCaptured(rows, guide).map((r) => r.shot_id), ['chainset-front-mech', 'front-derailleur', 'cockpit', 'misc-101-x']);
});

Deno.test('optional section extras do not count as guided steps', () => {
  const extraId = sectionExtraShotId('drive', 101, 'abc');
  assertEquals(isSectionExtraShot(extraId, 'drive'), true);
  assertEquals(isSectionExtraShot(extraId, 'frame'), false);
  assertEquals(canContinueToListing(shots, [...all('captured'), { shot_id: extraId, status: 'captured' }]), true);
  assertEquals(canContinueToListing(shots, [{ shot_id: extraId, status: 'captured' }, ...all('captured').slice(1)]), false);
});

Deno.test('a failed optional extra never blocks listing, but an active upload does', () => {
  const extraId = sectionExtraShotId('full', 101, 'abc');
  assertEquals(uploadBlocksListing(extraId, 'failed'), false);
  assertEquals(uploadBlocksListing(extraId, 'uploading'), true);
  assertEquals(uploadBlocksListing('side-profile', 'failed'), true);
  assertEquals(uploadBlocksListing(extraId, 'saved'), false);
});

Deno.test('section extras stay after their section and before general extras', () => {
  const guide = [
    { n: 1, id: 'side-profile', section: 'full' },
    { n: 4, id: 'top-down', section: 'full' },
    { n: 12, id: 'drivetrain', section: 'drive' },
  ];
  const rows = [
    { status: 'captured', shot_number: 103, shot_id: 'misc-103-x' },
    { status: 'captured', shot_number: 12, shot_id: 'drivetrain' },
    { status: 'captured', shot_number: 102, shot_id: sectionExtraShotId('drive', 102, 'b') },
    { status: 'captured', shot_number: 1, shot_id: 'side-profile' },
    { status: 'captured', shot_number: 101, shot_id: sectionExtraShotId('full', 101, 'a') },
    { status: 'captured', shot_number: 4, shot_id: 'top-down' },
  ];
  assertEquals(orderedCaptured(rows, guide).map((r) => r.shot_id), [
    'side-profile', 'top-down', 'extra.full.101.a', 'drivetrain', 'extra.drive.102.b', 'misc-103-x',
  ]);
});

Deno.test('deleting a guided photo from the listing marks that stored photo for deletion', () => {
  const base = 'https://x.test/storage/v1/object/public/bike-photos/';
  const one = `${base}biz/bike/01-side-profile.jpg?v=1`, two = `${base}biz/bike/02-front-three-quarter.jpg?v=1`;
  assertEquals(removedGuidedPaths([one, two], [two], 'biz', 'bike'), ['biz/bike/01-side-profile.jpg']);
});

Deno.test('reordering, retakes, uploaded images and other bikes are never deleted', () => {
  const base = 'https://x.test/storage/v1/object/public/bike-photos/';
  const one = `${base}biz/bike/01-side-profile.jpg`, two = `${base}biz/bike/02-front-three-quarter.jpg?v=1`;
  assertEquals(removedGuidedPaths([`${one}?v=1`, two], [two, `${one}?v=2`], 'biz', 'bike'), []);
  assertEquals(removedGuidedPaths([`${base}bike-bike/123.jpg`, `${base}biz/other/01-side-profile.jpg`, `${base}other/bike/01-side-profile.jpg`, `${base}biz/bike/../other/01.jpg`], [], 'biz', 'bike'), []);
});
