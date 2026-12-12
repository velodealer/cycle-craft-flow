import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { emptyExchangeItem, exchangeAllowance, exchangeItemError, exchangePayload } from '../../../src/lib/mixedPartExchange.ts';
import { invoiceBalance } from './invoice-balance.ts';
import { partExchangeAutofill } from '../../../src/lib/partExchangeSpokes.ts';

Deno.test('incoming bike against a part sale retains manual frame details and purchase treatment', () => {
  const item = { ...emptyExchangeItem('bike'), make: ' Giant ', model: ' TCR ', year: '2025', frame_number: ' FRAME-123 ', size: ' M ', colour: ' Blue ', bike_type: 'road', value: '1000', purchase_vat_treatment: 'no_vat' as const };
  const { bike, value } = exchangePayload([item]).bikes[0];
  assertEquals(value, 1000);
  assertEquals(bike.make, 'Giant');
  assertEquals(bike.model, 'TCR');
  assertEquals(bike.year, '2025');
  assertEquals(bike.frame_number, 'FRAME-123');
  assertEquals(bike.size, 'M');
  assertEquals(bike.colour, 'Blue');
  assertEquals(bike.bike_type, 'road');
  assertEquals(bike.purchase_vat_treatment, 'no_vat');
  assertEquals(bike.finance_scheme, 'vat_qualifying');
});

Deno.test('99spokes fills an incoming bike without replacing its frame number allowance or VAT choice', () => {
  const raw = { id: 'giant-tcr-2025' };
  const mapped = { bikeFields: { make: 'Giant', model: 'TCR', year: 2025, colour: 'Blue', bike_type: 'road', frame_material: 'Carbon' }, specValues: { frame: { material: 'Carbon' } }, components: [], sizes: ['M'] };
  const item = { ...emptyExchangeItem('bike'), frame_number: 'MY-FRAME', value: '500', purchase_vat_treatment: 'standard_20' as const, ...partExchangeAutofill(mapped.bikeFields, 'M'), spokesFill: { raw, mapped, size: 'M' } };
  const payload = exchangePayload([item]).bikes[0];
  assertEquals(payload.value, 500);
  assertEquals(payload.bike.frame_number, 'MY-FRAME');
  assertEquals(payload.bike.year, '2025');
  assertEquals(payload.bike.size, 'M');
  assertEquals(payload.bike.purchase_vat_treatment, 'standard_20');
  assertEquals(payload.bike.catalog_source_id, raw.id);
  assertEquals(payload.bike.spec_values, mapped.specValues);
});

Deno.test('parts and bikes retain individual allowances and share one combined allowance', () => {
  const items = [{ ...emptyExchangeItem('part'), description: 'Wheelset', value: '250.50' }, { ...emptyExchangeItem('bike'), make: 'Giant', model: 'TCR', value: '1000' }];
  assertEquals(exchangeAllowance(items), 1250.50);
  assertEquals(exchangePayload(items).parts[0].value, 250.50);
  assertEquals(exchangePayload(items).bikes[0].value, 1000);
  assertEquals(exchangeItemError(items, [], 2000), null);
});
Deno.test('parts count alongside existing bike allowances against the sale price', () => {
  assertEquals(exchangeItemError([{ ...emptyExchangeItem('part'), description: 'Wheels', value: '500' }], ['1000'], 1499), 'The total part exchange allowance cannot exceed the sale price');
});
Deno.test('incoming parts require descriptions and incoming bikes require make and model', () => {
  const message = 'Enter a description for each incoming part and a make and model for each incoming bike';
  assertEquals(exchangeItemError([{ ...emptyExchangeItem('part'), value: '100' }], [], 1000), message);
  assertEquals(exchangeItemError([{ ...emptyExchangeItem('bike'), make: 'Giant', value: '100' }], [], 1000), message);
});
Deno.test('zero negative nonfinite and sub-penny allowances are rejected', () => {
  for (const value of ['0', '-1', 'Infinity', 'NaN', '0.001']) assertEquals(exchangeItemError([{ ...emptyExchangeItem('part'), description: 'Wheels', value }], [], 1000), 'Enter an allowance greater than zero for every incoming item');
});
Deno.test('mixed allowance reduces cash due without changing full VAT sale value or double subtracting', () => {
  assertEquals(invoiceBalance({ total: 2000, providerBalance: 2000, partExchange: 1250.50, cashPayments: 0, markedPaid: false }).balance, 749.50);
  assertEquals(invoiceBalance({ total: 2000, providerBalance: 749.50, partExchange: 1250.50, cashPayments: 0, markedPaid: false }).balance, 749.50);
});
Deno.test('no exchange keeps a standard sale balance and empty acquisitions', () => {
  assertEquals(exchangeItemError([], [], 1000), null);
  assertEquals(exchangePayload([]), { parts: [], bikes: [] });
  assertEquals(exchangeAllowance([]), 0);
});