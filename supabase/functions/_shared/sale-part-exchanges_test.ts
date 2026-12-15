import { assertEquals } from 'jsr:@std/assert';
import { partExchangeAllowanceTotal, validatePartExchangeAllowances, restorePartExchangeEntries, standalonePartExchangeIds } from '../../../src/lib/salePartExchanges.ts';

Deno.test('two incoming bikes at £500 and £750 deduct £1250 once from a £4000 sale', () => {
  const total = partExchangeAllowanceTotal(['500', '750']);
  assertEquals(total, 1250);
  assertEquals(4000 - total, 2750);
});
Deno.test('combined allowances cannot exceed the sale price, including a valid individual allowance', () => {
  assertEquals(validatePartExchangeAllowances(['750', '500'], 1000), 'The total part exchange allowance cannot exceed the sale price');
  assertEquals(validatePartExchangeAllowances(['750', '250'], 1000), null);
});
Deno.test('each incoming bike needs a positive finite allowance', () => {
  for (const value of ['', '0', '-1', 'NaN', 'Infinity', '0.001']) assertEquals(validatePartExchangeAllowances(['500', value], 1000), 'Enter an allowance greater than zero for every part-exchange bike');
});
Deno.test('allowance totals use pennies rather than floating point fractions', () => {
  assertEquals(partExchangeAllowanceTotal(['0.10', '0.20']), 0.30);
});
Deno.test('legacy sale drafts retain their single bike and attached specification', () => {
  assertEquals(restorePartExchangeEntries({ partEx: { make: 'Trek', value: '500' }, spokesFill: { raw: 'saved' } }, () => ({ make: '', value: '', spokesFill: null as unknown })), [{ make: 'Trek', value: '500', spokesFill: { raw: 'saved' } }]);
});
Deno.test('new sale drafts restore all bikes and their individual allowances', () => {
  assertEquals(restorePartExchangeEntries({ partExchanges: [{ make: 'Trek', value: '500' }, { make: 'Giant', value: '750' }] }, () => ({ make: '', value: '' })), [{ make: 'Trek', value: '500' }, { make: 'Giant', value: '750' }]);
});

Deno.test('only additional bikes are separately collected alongside a linked swap', () => {
  assertEquals(standalonePartExchangeIds(['first', 'second', 'third'], true, true), ['second', 'third']);
  assertEquals(standalonePartExchangeIds(['first', 'second'], true, false), ['first', 'second']);
  assertEquals(standalonePartExchangeIds(['first', 'second'], false, false), []);
});
import { consignorCredit, consignorCreditTotal, consignorCreditError, consignorSaleSplit, consignorValuePayload } from '../../../src/lib/salePartExchanges.ts';
Deno.test('a £3000 consigned sale with £1000 allowed to the buyer and £800 credited to the consignor is worth £2800 to the consignor', () => {
  const credit = consignorCreditTotal([{ value: '1000', consignorValue: '800' }]);
  assertEquals(credit, 800);
  assertEquals(consignorSaleSplit(3000, 1000, credit), { credit: 800, proceeds: 2800, dealerFunded: 200 });
});
Deno.test('a blank consignor amount matches the buyer allowance and sends nothing extra', () => {
  assertEquals(consignorCredit({ value: '1000', consignorValue: ' ' }), 1000);
  assertEquals(consignorSaleSplit(3000, 1000, consignorCreditTotal([{ value: '1000' }])), { credit: 1000, proceeds: 3000, dealerFunded: 0 });
  assertEquals(consignorValuePayload({ value: '1000', consignorValue: '' }, true), {});
});
Deno.test('the consignor amount is only sent for consigned bikes and may be zero or above the allowance', () => {
  assertEquals(consignorValuePayload({ value: '1000', consignorValue: '800' }, true), { consignor_value: 800 });
  assertEquals(consignorValuePayload({ value: '1000', consignorValue: '800' }, false), {});
  assertEquals(consignorValuePayload({ value: '1000', consignorValue: '0' }, true), { consignor_value: 0 });
  assertEquals(consignorSaleSplit(3000, 1000, 1200), { credit: 1200, proceeds: 3200, dealerFunded: -200 });
});
Deno.test('several incoming items each keep their own consignor amount', () => {
  assertEquals(consignorCreditTotal([{ value: '500', consignorValue: '400.10' }, { value: '250.20' }]), 650.30);
});
Deno.test('negative or unreadable consignor amounts are rejected', () => {
  for (const bad of ['-1', 'abc', 'Infinity']) assertEquals(consignorCreditError([{ value: '500', consignorValue: bad }]) !== null, true);
  assertEquals(consignorCreditError([{ value: '500', consignorValue: '0' }, { value: '500' }]), null);
});
