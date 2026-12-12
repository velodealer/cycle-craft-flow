import { assertEquals } from 'jsr:@std/assert@1';
import { handoverAllowed } from './handover.ts';

Deno.test('no deferred jobs: handover allowed', () => assertEquals(handoverAllowed(0, 'mechanic', ''), true));
Deno.test('deferred job without reason blocks even owner', () => assertEquals(handoverAllowed(1, 'owner', '  '), false));
Deno.test('deferred job: mechanic cannot override', () => assertEquals(handoverAllowed(2, 'mechanic', 'customer agreed'), false));
Deno.test('deferred job: admin with reason overrides', () => assertEquals(handoverAllowed(1, 'admin', 'customer agreed'), true));
Deno.test('deferred job: owner with reason overrides', () => assertEquals(handoverAllowed(1, 'owner', 'customer agreed'), true));
Deno.test('secondary owner role can override with a reason', () => assertEquals(handoverAllowed(1, ['mechanic', 'owner'], 'customer agreed'), true));
Deno.test('multiple non-manager roles cannot override', () => assertEquals(handoverAllowed(1, ['mechanic', 'accountant'], 'customer agreed'), false));
Deno.test('manager roles still require a nonblank reason', () => assertEquals(handoverAllowed(1, ['admin', 'owner'], '  '), false));
