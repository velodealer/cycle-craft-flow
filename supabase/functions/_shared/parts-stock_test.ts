import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { barcodeKey, groupLots, lowStockKeys, productKey, scanCandidates, scanOutcome, type StockLot } from '../../../src/lib/partsStock.ts';

const lot = (o: Partial<StockLot>): StockLot => ({ id: 'a', brand: null, description: 'Tube', part_number: null, quantity: 1, created_at: '2026-01-01', ...o });

Deno.test('a UPC and its EAN form are the same packet', () => {
  assertEquals(barcodeKey('0 12345-678905'), '12345678905');
  assertEquals(barcodeKey('012345678905'), barcodeKey('12345678905'));
  assertEquals(barcodeKey('  '), null);
});

Deno.test('deliveries of one product are grouped and totalled, newest first', () => {
  const g = groupLots([lot({ id: 'old', barcode: '5021646001003', quantity: 2, created_at: '2026-01-01' }), lot({ id: 'new', barcode: '05021646001003', quantity: 3, created_at: '2026-02-01' }), lot({ id: 'other', description: 'Tyre' })]);
  assertEquals(g.map((p) => [p.lots.map((l) => l.id), p.total]), [[['new', 'old'], 5], [['other'], 1]]);
});

Deno.test('a scan offers stock first and never repeats a supplier product already on the shelf', () => {
  const stock = [lot({ id: 's', supplier_price_id: 'p1', part_number: 'A-1' })];
  const c = scanCandidates(stock, [{ id: 'p1', product_code: 'A-1' }, { id: 'p2', product_code: 'a1' }, { id: 'p3', product_code: 'B2' }]);
  assertEquals(c.map((x) => (x.type === 'stock' ? x.product.key : x.part.id)), ['s:p1', 'p3']);
});

Deno.test('receiving adds to stock and a count replaces it, whole numbers only', () => {
  assertEquals(scanOutcome('receive', 4, 6), { after: 10, error: null });
  assertEquals(scanOutcome('receive', 4, 0).error, 'Enter how many arrived');
  assertEquals(scanOutcome('count', 4, 2), { after: 2, error: null });
  assertEquals(scanOutcome('count', 4, 0).error, 'If none are left, edit the part and mark it damaged');
  assertEquals(scanOutcome('receive', 4, 1.5).error, 'Enter a whole number');
  assertEquals(scanOutcome('receive', 4, NaN).error, 'Enter a whole number');
});

Deno.test("low stock is judged on a product's total across its deliveries", () => {
  const a = lot({ id: 'a', supplier_price_id: 'p', quantity: 2, low_stock_level: 3 }), b = lot({ id: 'b', supplier_price_id: 'p', quantity: 2 });
  assertEquals(lowStockKeys([a, b]).has(productKey(a)), false);
  assertEquals(lowStockKeys([a]).has(productKey(a)), true);
  assertEquals(lowStockKeys([lot({ quantity: 0 })]).size, 0);
});
