import { assertEquals } from 'jsr:@std/assert';
import { canManageInvestors, canViewInvestorReports } from '../../../src/lib/investorAccess.ts';

Deno.test('owners, admins and accountants can view investor reports; other roles cannot', () => {
  assertEquals(canViewInvestorReports(['admin']), true);
  assertEquals(canViewInvestorReports(['owner']), true);
  assertEquals(canViewInvestorReports(['accountant']), true);
  assertEquals(canViewInvestorReports(['mechanic']), false);
  assertEquals(canViewInvestorReports(['investor']), false);
  assertEquals(canViewInvestorReports(['mechanic', 'accountant']), true);
});

Deno.test('only owners and admins can manage balances and allocations', () => {
  assertEquals(canManageInvestors(['admin']), true);
  assertEquals(canManageInvestors(['owner']), true);
  assertEquals(canManageInvestors(['accountant']), false);
  assertEquals(canManageInvestors(['investor']), false);
  assertEquals(canManageInvestors(['mechanic', 'owner']), true);
});
