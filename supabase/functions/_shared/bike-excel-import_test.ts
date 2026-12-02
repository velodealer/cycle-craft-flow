import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { parseBikeSheet, importBikeValues, importProblem } from '../../../src/lib/bikeExcelImport.ts';

function sample() {
  const bike = parseBikeSheet('Trek Crockett', [[], ['Trek Crockett, 2020'], [], ['Part type', 'Specification'], ['Frame', 'Trek Crockett, lightweight Aluminum, Black, Size 52'], ['Crank', 'Shimano 105'], ['Chainring', '50/34T'], ['Front Wheel', 'Bontrager Affinity'], ['Rear Wheel', 'Bontrager Affinity'], ['Tires', 'Bontrager R1'], ['Stem', '-']]);
  if (!bike) throw new Error('Sheet not parsed');
  return bike;
}
Deno.test('Excel bikes start in Intake, regardless of ownership', () => {
  const bike = sample();
  for (const source of ['owned', 'customer_consignment', 'investor'] as const) assertEquals(importBikeValues({ ...bike, source, ownerId: 'person', profitShare: '25' }, 'dealer').status, 'intake');
});
Deno.test('Excel import ownership maps to the correct owner field', () => {
  const bike = sample();
  const consignment = importBikeValues({ ...bike, source: 'customer_consignment', ownerId: 'customer' }, 'dealer');
  assertEquals([consignment.source, consignment.external_owner_id, consignment.investor_id], ['customer_consignment', 'customer', null]);
  const investor = importBikeValues({ ...bike, source: 'investor', ownerId: 'investor', profitShare: '25' }, 'dealer');
  assertEquals([investor.investor_id, investor.external_owner_id, investor.profit_share_pct], ['investor', null, 25]);
  assertEquals(importProblem({ ...bike, source: 'customer_consignment' }), 'Select a consignment owner.');
});
Deno.test('Excel specification parsing preserves wheels, chainring and tyre text', () => {
  const bike = sample();
  assertEquals([bike.make, bike.model, bike.year, bike.size], ['Trek', 'Crockett', 2020, '52']);
  assertEquals(bike.parts.find(p => p.slot === 'crank')?.attributes?.chainring, '50/34T');
  assertEquals(bike.parts.find(p => p.slot === 'wheelset')?.description, 'Front: Bontrager Affinity\nRear: Bontrager Affinity');
  assertEquals(bike.parts.filter(p => p.categorySlug === 'tyres').length, 2);
  assertEquals(bike.parts.some(p => p.slot === 'stem'), false);
});
Deno.test('Missing bike brand needs review, not an invented make', () => {
  const bike = parseBikeSheet('Super EVO', [['Super EVO'], ['Part type', 'Specification'], ['Frame', 'PD-FB-58-M-SL, size M, Gloss White']]);
  if (!bike) throw new Error('Sheet not parsed');
  assertEquals(bike.make, '');
  assertEquals(importProblem(bike), 'Make and model are required.');
  assertEquals(bike.parts[0].description, 'PD-FB-58-M-SL, size M, Gloss White');
});