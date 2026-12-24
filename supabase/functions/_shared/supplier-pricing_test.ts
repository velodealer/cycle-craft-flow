import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { customerPrice, guessColumns, importChunks, isPriceOnlyFile, joinPriceFiles, looksTruncated, nearest99p, parseCsv, pictureUrl, priceProblem, readPriceList, stockLabel, withRetry, withShownExtras } from '../../../src/lib/supplierPricing.ts';

const VAT = { trade_includes_vat: false, srp_includes_vat: true };

Deno.test('prices round to the nearest .99', () => {
  for (const [amount, expected] of [[12.30, 11.99], [12.60, 12.99], [12.49, 12.99], [0.20, 0.99]]) assertEquals(nearest99p(amount), expected);
});

Deno.test('suggested selling price is halfway between trade (with VAT) and retail', () => {
  assertEquals(customerPrice({ trade_price: 76.53, srp: 142, vat_exempt: false }, VAT), 116.99);
  assertEquals(customerPrice({ trade_price: 10, srp: 20, vat_exempt: true }, VAT), 14.99);
  assertEquals(customerPrice({ trade_price: 12, srp: 20, vat_exempt: false }, { trade_includes_vat: true, srp_includes_vat: true }), 15.99);
});

Deno.test('no retail price, or retail below trade, leaves the selling price to be set by hand', () => {
  assertEquals(customerPrice({ trade_price: 10, srp: null, vat_exempt: false }, VAT), null);
  assertEquals(priceProblem({ trade_price: 10, srp: 0, vat_exempt: false }, VAT), 'no_retail');
  assertEquals(priceProblem({ trade_price: 10, srp: 11, vat_exempt: false }, VAT), 'retail_below_trade');
});

Deno.test('a supplier file is read by its columns and unreadable rows are listed, never guessed', () => {
  const csv = '\uFEFF' + [
    '"ProductCode","Name","BarCode","SRP","VATNotes","Price1","Brand","Weight"',
    '"5095","Clarks ""Universal"" Brake Cable","5021646001003","3.99","","1.00","Clarks","20g"',
    '"BK1","Book","","10.00","No Vat","6.00","",""',
    '"NOPRICE","Thing","","10.00","","","",""',
    '"","Nameless","","10.00","","5.00","",""',
  ].join('\r\n');
  const table = parseCsv(csv);
  const map = guessColumns(table[0]);
  assertEquals(map, { product_code: 'ProductCode', name: 'Name', barcode: 'BarCode', srp: 'SRP', trade_price: 'Price1', vat_notes: 'VATNotes', brand: 'Brand' });
  const { rows, skipped } = readPriceList(table, map);
  assertEquals(rows.map((r) => [r.product_code, r.name, r.barcode, r.trade_price, r.srp, r.vat_exempt, r.brand]), [
    ['5095', 'Clarks "Universal" Brake Cable', '5021646001003', 1, 3.99, false, 'Clarks'],
    ['BK1', 'Book', null, 6, 10, true, null],
  ]);
  assertEquals(rows[0].details, { Brand: 'Clarks', Weight: '20g' });
  assertEquals(skipped, [{ line: 4, reason: 'NOPRICE: no trade price' }, { line: 5, reason: 'No part code' }]);
});

Deno.test('a lone price file protects catalogue details even with part names', () => {
  assertEquals(isPriceOnlyFile(['ProductCode', 'Your Price']), true);
  assertEquals(isPriceOnlyFile(['ProductCode', 'Name', 'Your Price']), true);
  assertEquals(isPriceOnlyFile(['ProductCode', 'Name', 'Price1', 'BarCode', 'BoxQuantity', 'QuantityBreak1']), true);
  assertEquals(isPriceOnlyFile(['ProductCode', 'Name', 'Your Price', 'ImageUrl', 'StockIndicator']), false);
  assertEquals(isPriceOnlyFile(['ProductCode', 'Name', 'Your Price', 'Brand'], { image: 'ImageUrl' }), true);
  assertEquals(isPriceOnlyFile(['ProductCode', 'Name', 'Brand']), false);
});

Deno.test('Zyro stock is detected on first upload and remembered maps', () => {
  const headers = ['ProductCode', 'Name', 'Price1', 'ImageUrl', 'StockIndicator'];
  const map = guessColumns(headers);
  assertEquals(map.stock, 'StockIndicator');
  assertEquals(withShownExtras({ product_code: 'ProductCode', name: 'Name', trade_price: 'Price1' }, headers).stock, 'StockIndicator');
  const { rows } = readPriceList([headers, ['A', 'Tyre', '10', 'https://example.com/tyre.jpg', 'IS'], ['B', 'Tube', '2', '', 'OOS']], map);
  assertEquals(rows.map((r) => [r.stock, stockLabel(r.stock)?.out]), [['IS', false], ['OOS', true]]);
  assertEquals(rows[0].image_url, 'https://example.com/tyre.jpg');
  assertEquals(guessColumns(['BoxQuantity', 'QuantityBreak1']).stock, undefined);
});

Deno.test('a catalogue and a separate price file are matched by part code', () => {
  const j = joinPriceFiles([['Code', 'Name'], ['A', 'Tube'], ['B', 'Tyre']], [['Code', 'Trade'], ['A', '2.00'], ['Z', '9.00']]);
  assertEquals(j.table, [['Code', 'Name', 'Trade'], ['A', 'Tube', '2.00']]);
  assertEquals([j.matched, j.noPrice, j.noCatalogue], [1, 1, 1]);
});

Deno.test('a new file under half the current list is flagged as probably cut short', () => {
  assertEquals(looksTruncated(400, 1000), true);
  assertEquals(looksTruncated(600, 1000), false);
});

Deno.test('pictures need a full https link or a supplier picture address', () => {
  assertEquals(pictureUrl('http://x.com/a.jpg'), 'https://x.com/a.jpg');
  assertEquals(pictureUrl('a b.jpg', 'https://x.com/img'), null);
  assertEquals(pictureUrl('3011_fc.jpg', 'https://x.com/img/'), 'https://x.com/img/3011_fc.jpg');
  assertEquals(pictureUrl('3011_fc.jpg'), null);
});

Deno.test("supplier stock reads as in or out", () => {
  assertEquals(stockLabel('0')?.out, true);
  assertEquals(stockLabel('12')?.out, false);
  assertEquals(stockLabel('No')?.out, true);
  assertEquals(stockLabel(''), null);
});

Deno.test('an upload is sent in groups of at most 250 parts and about 250k characters', () => {
  assertEquals(importChunks(Array.from({ length: 600 }, (_, i) => ({ i }))).map((c) => c.length), [250, 250, 100]);
  const big = { d: 'x'.repeat(100_000) };
  assertEquals(importChunks([big, big, big, big, big]).map((c) => c.length), [2, 2, 1]);
});

Deno.test('a failed group is tried again up to three times, but a refusal is final', async () => {
  let calls = 0;
  assertEquals(await withRetry(() => (++calls < 3 ? Promise.reject(new Error('slow')) : Promise.resolve('ok')), [0, 0, 0]), 'ok');
  assertEquals(calls, 3);
  calls = 0;
  let failed = '';
  try { await withRetry(() => { calls++; return Promise.reject(new Error('down')); }, [0, 0, 0]); } catch (e) { failed = (e as Error).message; }
  assertEquals([failed, calls], ['down', 4]);
  calls = 0;
  try { await withRetry(() => { calls++; return Promise.reject(Object.assign(new Error('no'), { final: true })); }, [0, 0, 0]); } catch { /* expected */ }
  assertEquals(calls, 1);
});
