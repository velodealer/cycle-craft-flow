import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { checkStaffChange } from './staff-roles.ts';
import { hidesFinancials, primaryRole } from '../../../src/lib/staffRoles.ts';

const staff = [
  { profileId: 'boss', roles: ['owner'] },
  { profileId: 'alam', roles: ['mechanic'] },
];

Deno.test('a person can hold several roles', () => {
  assertEquals(checkStaffChange(staff, 'boss', 'alam', { roles: ['mechanic', 'detailer'] }), null);
});

Deno.test('you cannot remove yourself', () => {
  assertEquals(checkStaffChange(staff, 'boss', 'boss', { remove: true }), "You can't remove yourself.");
});

Deno.test('you cannot drop your own owner/admin role', () => {
  assertEquals(checkStaffChange(staff, 'boss', 'boss', { roles: ['mechanic'] }), "You can't take away your own owner/admin role.");
});

Deno.test('dealership keeps at least one owner or admin', () => {
  const two = [...staff, { profileId: 'adm', roles: ['admin'] }];
  assertEquals(checkStaffChange(two, 'adm', 'boss', { remove: true }), null);
  assertEquals(
    checkStaffChange([{ profileId: 'boss', roles: ['owner'] }, { profileId: 'adm', roles: ['admin'], removed: true }], 'super', 'boss', { remove: true }),
    'The dealership must keep at least one Dealership Owner or Administrator.',
  );
});

Deno.test('at least one role is required', () => {
  assertEquals(checkStaffChange(staff, 'boss', 'alam', { roles: [] }), 'Pick at least one role.');
});

Deno.test('mechanics with a money role see financials', () => {
  assertEquals(hidesFinancials(['mechanic']), true);
  assertEquals(hidesFinancials(['mechanic', 'accountant']), false);
  assertEquals(primaryRole(['mechanic', 'admin']), 'admin');
});
