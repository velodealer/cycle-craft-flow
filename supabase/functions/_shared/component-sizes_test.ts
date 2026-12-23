import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { componentSizeValues, componentSizeAttributes } from '../../../src/lib/componentSizes.ts';

Deno.test('shows known crank and cassette sizes, leaving unknown sizes empty', () => {
  assertEquals(componentSizeValues('crank', {}, 'SRAM RIVAL AXS 46-33T'), { crank_length_mm: '', chainring: '46-33T' });
  assertEquals(componentSizeValues('cassette', {}, 'SRAM RIVAL XG-1250 10-36T'), { gear_range: '10-36T', speeds: '' });
  assertEquals(componentSizeValues('chain', {}, 'SRAM Rival'), { links: '', speeds: '' });
  assertEquals(componentSizeValues('crank', {}, '172.5mm crank, 50/34T'), { crank_length_mm: '172.5', chainring: '50/34T' });
  assertEquals(componentSizeValues('chain', {}, '114 links, 12 speed'), { links: '114', speeds: '12' });
});

Deno.test('bike sizes override catalogue and description without mutating shared attributes', () => {
  const library = { crank_length_mm: 175, chainring: '50/34T', finish: 'black' };
  const fitted = componentSizeAttributes('crank', { crank_length_mm: '170', chainring: '46/33T' }, library);
  assertEquals(library.crank_length_mm, 175);
  assertEquals(fitted, { crank_length_mm: 170, chainring: '46/33T', finish: 'black' });
  assertEquals(componentSizeValues('crank', fitted, '175mm, 50/34T'), { crank_length_mm: '170', chainring: '46/33T' });
});

Deno.test('clearing a size prevents its catalogue or description fallback reappearing', () => {
  const fitted = componentSizeAttributes('cassette', { gear_range: '', speeds: '' }, { gear_range: '11-34T', speeds: 12 });
  assertEquals(componentSizeValues('cassette', fitted, '11-34T, 12 speed'), { gear_range: '', speeds: '' });
});

Deno.test('invalid dimensions are rejected and decimal crank lengths are allowed', () => {
  for (const links of ['-1', '0', '12.5', 'bad']) {
    assertThrows(() => componentSizeAttributes('chain', { links, speeds: '12' }, {}));
  }
  assertEquals(componentSizeAttributes('crank', { crank_length_mm: '172.5', chainring: '' }, {}).crank_length_mm, 172.5);
});