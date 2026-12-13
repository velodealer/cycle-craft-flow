import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { bikeOwnershipSummary, combinedBikeOwnershipSummary } from '../../../src/lib/bikeOwnershipSummary.ts';

Deno.test('ownership summaries count and value each source separately', () => {
  const result = bikeOwnershipSummary([
    { source: 'owned', asking_price: 1000.10 },
    { source: 'owned', asking_price: 2000.20 },
    { source: 'customer_consignment', asking_price: 4000 },
    { source: 'investor', asking_price: 5000 },
  ]);
  assertEquals(result.map(({ count, value }) => ({ count, value })), [
    { count: 2, value: 3000.30 }, { count: 1, value: 4000 }, { count: 1, value: 5000 },
  ]);
});

Deno.test('missing prices count as unpriced without treating zero as missing', () => {
  const result = bikeOwnershipSummary([{ source: 'owned', asking_price: null }, { source: 'owned', asking_price: 0 }]);
  assertEquals(result[0].count, 2);
  assertEquals(result[0].value, 0);
  assertEquals(result[0].unpricedCount, 1);
  assertEquals(result[1].count, 0);
  assertEquals(result[1].value, 0);
});

Deno.test('totals include more than one page of bikes', () => {
  const result = bikeOwnershipSummary(Array.from({ length: 30 }, () => ({ source: 'investor', asking_price: 100 })));
  assertEquals(result[2].count, 30);
  assertEquals(result[2].value, 3000);
});

Deno.test('purchase totals use acquisition price with cost-basis fallback, not asking value', () => {
  const result = bikeOwnershipSummary([
    { source: 'owned', asking_price: 2000, purchase_price: 1000.10, purchase_cost: 9999 },
    { source: 'owned', asking_price: 3000, purchase_price: 2000.20 },
    { source: 'customer_consignment', asking_price: 4000, purchase_price: 2500 },
    { source: 'investor', asking_price: 5000, purchase_price: null, purchase_cost: 3500 },
  ]);
  assertEquals(result.map((group) => group.purchaseValue), [3000.30, 2500, 3500]);
  assertEquals(result.map((group) => group.value), [5000, 4000, 5000]);
});

Deno.test('missing acquisition prices are flagged and zero does not fall back to another cost', () => {
  const result = bikeOwnershipSummary([
    { source: 'owned', asking_price: 100, purchase_price: 0, purchase_cost: 50 },
    { source: 'owned', asking_price: 200, purchase_price: null, purchase_cost: null },
  ]);
  assertEquals(result[0].purchaseValue, 0);
  assertEquals(result[0].missingPurchaseCount, 1);
  assertEquals(result[0].count, 2);
});

Deno.test('combined ownership total includes all three groups and missing values', () => {
  const total = combinedBikeOwnershipSummary(bikeOwnershipSummary([
    {source:'owned', asking_price:1000.10,purchase_price:600.10},
    {source:'customer_consignment',asking_price:2000.20,purchase_price:1500.20},
    {source:'investor',asking_price:3000.30,purchase_cost:2200.30},
    {source:'investor',asking_price:null,purchase_price:null},
  ]));
  assertEquals(total.count,4); assertEquals(total.value,6000.60); assertEquals(total.purchaseValue,4300.60);
  assertEquals(total.unpricedCount,1); assertEquals(total.missingPurchaseCount,1);
});
Deno.test('combined ownership total covers every page and respects an empty filtered list', () => {
 const bikes=Array.from({length:30},(_,i)=>({source:i%3===0?'owned':i%3===1?'customer_consignment':'investor',asking_price:100,purchase_price:50}));
 const total=combinedBikeOwnershipSummary(bikeOwnershipSummary(bikes));
 assertEquals(total.count,30);assertEquals(total.value,3000);assertEquals(total.purchaseValue,1500);
 const empty=combinedBikeOwnershipSummary(bikeOwnershipSummary([]));assertEquals(empty.count,0);assertEquals(empty.value,0);assertEquals(empty.purchaseValue,0);
});
