import { assertEquals } from 'jsr:@std/assert';
import { investorOverview, matchesInvestorStatus } from '../../../src/lib/investorOverview.ts';
import { summariseInvestor, type InvestorMetricBike } from '../../../src/lib/investorMetrics.ts';
const bike = (changes: Partial<InvestorMetricBike> = {}): InvestorMetricBike => ({ id: 'bike', reference: null, make: 'Test', model: 'Bike', year: null, status: 'listed', sold_at: null, purchase_price: 1000, purchase_cost: null, asking_price: 1500, sale_price: null, collection_cost: 0, delivery_cost: 0, profit_share_pct: 50, finance_scheme: 'margin_scheme', is_export: false, intake_date: null, ...changes });
Deno.test('overview totals purchase costs, retained legacy bikes and unsold asking values', () => {
 const first = summariseInvestor([bike(), bike({ id: 'sold', status: 'sold', sale_price: 2000 })], {}, 2500, false, [{ id: 'legacy', investor_id: 'a', source_name: 'old', entries: [{bike:'Old',purchase:500,sale:700,investor_return:100,net_profit:200}], balance_adjustment:0,created_at:'' }]);
 const second = summariseInvestor([bike({ purchase_price: 2000, asking_price: 3000 })], {}, 5000, false);
 const totals = investorOverview([first, second]);
 assertEquals(totals.count,2); assertEquals(totals.purchase,4500); assertEquals(totals.bikes,4); assertEquals(totals.potentialSales,4500); assertEquals(totals.avgPurchase,2250); assertEquals(totals.avgPotentialSales,2250); assertEquals(totals.avgBikes,2); assertEquals(totals.saleRevenue,2700);
});
Deno.test('ROI average weights each valid investor equally and excludes unset or zero balances', () => {
 const a = summariseInvestor([bike({ status:'sold',sale_price:2000 })], {}, 1000, false);
 const b = summariseInvestor([bike({ status:'sold',sale_price:2000 })], {}, 5000, false);
 const missing = summariseInvestor([], {}, null, false); const zero = summariseInvestor([], {}, 0, false);
 const totals = investorOverview([a,b,missing,zero]); assertEquals(totals.realisedRoi, {value:30,count:2}); assertEquals(totals.projectedRoi, {value:30,count:2}); assertEquals(totals.avgBikes,0.5);
});
Deno.test('empty overview has no invented averages', () => { const totals=investorOverview([]); assertEquals(totals.purchase,0); assertEquals(totals.avgBikes,null); assertEquals(totals.realisedRoi,{value:null,count:0}); });
Deno.test('all active and inactive filters select exact administrative status', () => { assertEquals(matchesInvestorStatus(true,'all'),true); assertEquals(matchesInvestorStatus(false,'all'),true); assertEquals(matchesInvestorStatus(true,'active'),true); assertEquals(matchesInvestorStatus(false,'active'),false); assertEquals(matchesInvestorStatus(false,'inactive'),true); assertEquals(matchesInvestorStatus(true,'inactive'),false); });
Deno.test('removed legacy entries and missing unsold asking prices never inflate overview', () => {
 const report=summariseInvestor([bike({asking_price:null})], {}, null, false, [{id:'old',investor_id:'a',source_name:'old',entries:[{bike:'Removed',purchase:500,sale:700,investor_return:100,net_profit:200}],removed_indices:[0],balance_adjustment:0,created_at:''}]);
 const totals=investorOverview([report]); assertEquals(totals.purchase,1000); assertEquals(totals.bikes,1); assertEquals(totals.potentialSales,0);
});
