import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { exchangeStockPurchase, exchangeStockAccount, incomingPartReversalBlocked } from './exchange-stock.ts';

Deno.test('incoming part stock posting uses its own saved allowance and sale link', () => {
  const part = exchangeStockPurchase({ id: 'part', cost_price: 250.50, description: 'Wheels', part_exchange_invoice_id: 'invoice' }, 'parts');
  assertEquals(part.purchase_price, 250.50);
  assertEquals(part.part_exchange_invoice_id, 'invoice');
  assertEquals(part.acquired_via, 'part_exchange');
});
Deno.test('incoming parts post to parts stock or main stock while bikes remain main stock', () => {
  assertEquals(exchangeStockAccount('parts', { stock: 'main', parts_stock: 'parts' }), 'parts');
  assertEquals(exchangeStockAccount('parts', { stock: 'main' }), 'main');
  assertEquals(exchangeStockAccount('bikes', { stock: 'main', parts_stock: 'parts' }), 'main');
});
Deno.test('reversal blocks an incoming part after fitting reservation sale or damage', () => {
  assertEquals(incomingPartReversalBlocked([{ bike_id: null, stock_status: 'in_stock' }]), false);
  assertEquals(incomingPartReversalBlocked([{ bike_id: 'bike', stock_status: 'in_stock' }]), true);
  for (const stock_status of ['sold', 'reserved', 'damaged']) assertEquals(incomingPartReversalBlocked([{ stock_status }]), true);
});