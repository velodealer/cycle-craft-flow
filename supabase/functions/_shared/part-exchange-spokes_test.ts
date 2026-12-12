import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { partExchangeAutofill, partExchangeCatalogFields } from '../../../src/lib/partExchangeSpokes.ts';

Deno.test('99spokes fills all visible part-exchange fields including selected size', () => {
  assertEquals(partExchangeAutofill({ make: 'Pinarello', model: 'Dogma F', year: 2026, size: '55', colour: 'Blue', bike_type: 'road' }, '56'), {
    make: 'Pinarello', model: 'Dogma F', year: '2026', size: '56', colour: 'Blue', bike_type: 'road',
  });
});

Deno.test('Catalog payload retains full specification but excludes fields managed by the form', () => {
  const raw = { id: 'bike-99', maker: 'Pinarello' };
  const payload = partExchangeCatalogFields(
    raw,
    { bikeFields: { make: 'Pinarello', model: 'Dogma F', year: 2026, size: '56', colour: 'Blue', bike_type: 'road', weight_kg: 7.2 }, specValues: { frame: { material: 'Carbon' } } },
    '56',
  );
  assertEquals('bike_type' in payload, false);
  assertEquals((payload as Record<string, unknown>).weight_kg, 7.2);
  assertEquals(payload.spec_values, { frame: { material: 'Carbon' } });
  assertEquals(payload.catalog_source_id, 'bike-99');
  assertEquals('make' in payload, false);
  assertEquals('year' in payload, false);
});
