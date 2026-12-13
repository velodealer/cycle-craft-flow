import { assertEquals } from 'jsr:@std/assert';
import { canChangeInvestorAllocation, validInvestorProfitShare } from '../../../src/lib/investorAllocationRules.ts';
import { summariseInvestor, type InvestorMetricBike } from '../../../src/lib/investorMetrics.ts';
const bike: InvestorMetricBike = { id:'test', reference:'TEST-1', make:'Test', model:'Bike', year:2026, status:'listed', sold_at:null, purchase_price:1000, purchase_cost:1000, asking_price:2000, sale_price:null, collection_cost:0, delivery_cost:0, profit_share_pct:50, finance_scheme:'no_vat', is_export:false, intake_date:'2026-12-13' };
Deno.test('only unsold unarchived investor allocations can change', () => {
  for (const status of ['intake','photos','ready','listed']) assertEquals(canChangeInvestorAllocation({status,sold_at:null}),true);
  for (const status of ['sold','collected','delivered','split_for_parts']) assertEquals(canChangeInvestorAllocation({status,sold_at:null}),false);
});
Deno.test('sale date locks an investment even if stage is not sold', () => {
  assertEquals(canChangeInvestorAllocation({status:'listed',sold_at:'2026-12-13'}),false);
});
Deno.test('profit split accepts zero to one hundred with penny-percentage precision', () => {
  for (const value of ['0','100','37.25']) assertEquals(validInvestorProfitShare(value),true);
  for (const value of ['','-1','101','NaN','1.001']) assertEquals(validInvestorProfitShare(value),false);
});
Deno.test('editing an unsold split changes estimates, not current funds or completed returns', () => {
  const before=summariseInvestor([bike],{},2500,false);
  const after=summariseInvestor([{...bike,profit_share_pct:25}],{},2500,false);
  assertEquals(before.projectedReturn,500);
  assertEquals(after.projectedReturn,250);
  assertEquals(after.remainingBalance,before.remainingBalance);
  assertEquals(after.realisedReturn,0);
});
Deno.test('removing an unsold allocation releases acquisition funds and preserves payouts', () => {
  const payouts=[{id:'payout',investor_id:'investor',amount:200,paid_on:'2026-12-13',note:null,created_at:'2026-12-13'}];
  assertEquals(summariseInvestor([bike],{},2500,false,[],payouts).remainingBalance,1300);
  assertEquals(summariseInvestor([],{},2500,false,[],payouts).remainingBalance,2300);
});
