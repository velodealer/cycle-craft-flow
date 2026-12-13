import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  conditionDescription,
  containsInspectABikeGrade,
  stripInspectABikeGrade,
} from '../_shared/ebay-condition-description.ts';

Deno.test('seller condition details contain dealer notes without an InspectABike grade', () => {
  assertEquals(
    conditionDescription('Used but Good Condition. Contact for any details'),
    'Used but Good Condition. Contact for any details',
  );
  assertEquals(conditionDescription(null), '');
});

Deno.test('eBay condition mapping note is retained without adding an inspection grade', () => {
  assertEquals(
    conditionDescription('Small mark on the top tube.', 'Used – very good'),
    'Condition: Used – very good. Small mark on the top tube.',
  );
});

Deno.test('cleanup removes the exact generated grade and preserves the seller notes', () => {
  const existing = 'InspectABike grade: 2/5. Used but Good Condition. Contact for any details';
  assertEquals(containsInspectABikeGrade(existing), true);
  assertEquals(
    stripInspectABikeGrade(existing),
    'Used but Good Condition. Contact for any details',
  );
});

Deno.test('cleanup handles decimal grades and an empty remaining description', () => {
  assertEquals(stripInspectABikeGrade('InspectABike grade: 2.5 / 5.'), '');
  assertEquals(stripInspectABikeGrade('Condition: Used. InspectABike grade: 4/5. Minor wear.'), 'Condition: Used. Minor wear.');
});

Deno.test('cleanup leaves unrelated condition details unchanged', () => {
  const notes = 'Used. Two small paint chips; see photos. Inspection report available on request.';
  assertEquals(containsInspectABikeGrade(notes), false);
  assertEquals(stripInspectABikeGrade(notes), notes);
});
