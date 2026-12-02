import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { formatHours, hoursToMinutes, summariseHours } from '../../../src/lib/staffHours.ts';

Deno.test('day total adds every task book time and counts bikes once', () => {
  const s = summariseHours([
    { task_type: 'intake', book_minutes: 15, bike_id: 'a' },
    { task_type: 'cleaning', book_minutes: 45, bike_id: 'a' },
    { task_type: 'photos', book_minutes: 20, bike_id: 'a' },
    { task_type: 'repair', book_minutes: 90, bike_id: 'b' },
  ], 480);
  assertEquals(s.totalMinutes, 170);
  assertEquals(s.byTask.repair, 90);
  assertEquals(s.bikes, 2);
  assertEquals(s.shiftPercent, 35);
});

Deno.test('no shift length means no shift percentage', () => {
  assertEquals(summariseHours([{ task_type: 'repair', book_minutes: 60, bike_id: null }], null).shiftPercent, null);
});

Deno.test('hours format and parse', () => {
  assertEquals(formatHours(170), '2h 50m');
  assertEquals(formatHours(45), '45m');
  assertEquals(formatHours(120), '2h');
  assertEquals(hoursToMinutes('1.5'), 90);
  assertEquals(hoursToMinutes(''), null);
  assertEquals(hoursToMinutes('-1'), null);
});
