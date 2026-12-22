import { assertEquals } from 'jsr:@std/assert';
import { summariseInvestor } from '../../../src/lib/investorMetrics.ts';
import type { InvestorPayout } from '../../../src/lib/investorPayouts.ts';
const payout = (amount: number): InvestorPayout => ({ id: crypto.randomUUID(), investor_id: 'test', amount, paid_on: '2026-12-13', note: null, created_at: '2026-12-13' });
Deno.test('manual payouts reduce current balance but never opening capital or ROI', () => {
  const legacy = [{ id: 'legacy', investor_id: 'test', source_name: 'test.csv', entries: [{ bike: 'Historic', purchase: 2000, sale: 3000, investor_return: 500, net_profit: null }], balance_adjustment: 0, created_at: '2026-12-13' }];
  const before = summariseInvestor([], {}, 2500, false, legacy);
  const after = summariseInvestor([], {}, 2500, false, legacy, [payout(300), payout(200)]);
  assertEquals(after.remainingBalance, 2500);
  assertEquals(after.totalPayouts, 500);
  assertEquals(after.realisedReturn, before.realisedReturn);
  assertEquals(after.realisedRoi, before.realisedRoi);
  assertEquals(after.projectedRoi, before.projectedRoi);
});
Deno.test('payouts retain penny precision', () => {
  assertEquals(summariseInvestor([], {}, 100, false, [], [payout(0.1), payout(0.2)]).remainingBalance, 99.7);
});
Deno.test('payouts can show negative available funds without changing contribution', () => {
  assertEquals(summariseInvestor([], {}, 100, false, [], [payout(150)]).remainingBalance, -50);
});
Deno.test('unset opening capital remains unknown even with recorded payouts', () => {
  const summary = summariseInvestor([], {}, null, false, [], [payout(100)]);
  assertEquals(summary.remainingBalance, null);
  assertEquals(summary.totalPayouts, 100);
});
