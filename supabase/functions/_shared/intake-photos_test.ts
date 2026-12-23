import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { splitIntakePhotos } from '../../../src/lib/intakePhotos.ts';

Deno.test('saved intake photos are sorted back into their sections and other photos are kept', () => {
  const base = 'https://x/storage/v1/object/public/bike-photos';
  const got = splitIntakePhotos('b1', [
    `${base}/bike-new-9/a.jpg`, `${base}/intake-b1/b.jpg`, `${base}/serial-b1/c.jpg`,
    `${base}/register-check-b1/d.jpg`, `${base}/intake-b2/e.jpg`,
  ]);
  assertEquals(got.intake, [`${base}/intake-b1/b.jpg`]);
  assertEquals(got.serial, [`${base}/serial-b1/c.jpg`]);
  assertEquals(got.register, [`${base}/register-check-b1/d.jpg`]);
  assertEquals(got.other, [`${base}/bike-new-9/a.jpg`, `${base}/intake-b2/e.jpg`]);
  assertEquals(splitIntakePhotos('b1', null).other, []);
});
