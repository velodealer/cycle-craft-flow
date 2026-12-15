import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { partExchangeAutofill, partExchangeCatalogFields, submissionBikeFields, submissionSpokesQuery } from '../../../src/lib/partExchangeSpokes.ts';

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

const submission = {
  bike_make: 'Customer Bianchi text',
  bike_model: 'Customer Bianchi text',
  bike_year: 2021,
};

Deno.test('Submission search avoids duplicate bike names and an already included year', () => {
  assertEquals(submissionSpokesQuery(submission), 'Customer Bianchi text 2021');
  assertEquals(submissionSpokesQuery({ ...submission, bike_make: '2021 Customer Bianchi text', bike_model: '2021 Customer Bianchi text' }), '2021 Customer Bianchi text');
  assertEquals(submissionSpokesQuery({ ...submission, bike_make: 'Bianchi', bike_model: 'Oltre XR4', bike_year: 2022 }), 'Bianchi Oltre XR4 2022');
});

Deno.test('Submission conversion without a catalogue match preserves the customer bike details', () => {
  assertEquals(submissionBikeFields(submission), {
    make: 'Customer Bianchi text', model: 'Customer Bianchi text', year: 2021,
  });
});

Deno.test('Selected 99 Spokes details replace submission details without mutating the original submission', () => {
  const original = { ...submission };
  const raw = { id: 'oltre-2022', maker: 'Bianchi', model: 'Oltre XR4 Disc', year: 2022 };
  const result = submissionBikeFields(submission, {
    raw,
    mapped: {
      bikeFields: { make: 'Bianchi', model: 'Oltre XR4 Disc', year: 2022, size: '55', colour: 'Black', bike_type: 'road', weight_kg: 7.8 },
      specValues: { frame: { material: 'Carbon' } },
      components: [{ slot: 'frame', brand: 'Bianchi' }],
      sizes: ['55'],
    },
    size: '55',
  });
  assertEquals(result.make, 'Bianchi');
  assertEquals(result.model, 'Oltre XR4 Disc');
  assertEquals(result.year, 2022);
  assertEquals(result.size, '55');
  assertEquals(result.colour, 'Black');
  assertEquals(result.bike_type, 'road');
  assertEquals(result.weight_kg, 7.8);
  assertEquals(result.spec_values, { frame: { material: 'Carbon' } });
  assertEquals(result.catalog_data, raw);
  assertEquals(result.catalog_source_id, 'oltre-2022');
  assertEquals(submission, original);
});
