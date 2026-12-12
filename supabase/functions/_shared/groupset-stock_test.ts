import { assert, assertFalse } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { isGroupsetStockItem } from '../../../src/lib/groupsetStock.ts';

Deno.test('a stripped SRAM drivetrain can be fitted as a groupset', () => {
  assert(isGroupsetStockItem('Drivetrain: SRAM (Crank, Cassette, Chain, Front Derailleur, Rear Derailleur, Shifters, Brakes)'));
});

Deno.test('a single part is not offered as a complete groupset', () => {
  assertFalse(isGroupsetStockItem('Wheelset: ZIPP 303S'));
});
