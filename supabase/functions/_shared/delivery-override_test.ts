import { assertEquals } from 'jsr:@std/assert@1';
import { deliveryOverrideProfile } from './delivery-override.ts';
import { handoverAllowed } from './handover.ts';

function clientFor(profile: any, roles = [{ role: 'owner' }]) {
  const calls: unknown[][] = [];
  const client = { from(table: string) {
    const chain: any = {
      select() { return chain; },
      eq(column: string, value: string) { calls.push([table, column, value]); return chain; },
      is(column: string, value: unknown) { calls.push([table, column, value]); return chain; },
      maybeSingle() { return Promise.resolve({ data: profile, error: null }); },
      then(resolve: any) { return Promise.resolve({ data: roles, error: null }).then(resolve); },
    };
    return chain;
  } };
  return { client, calls };
}

Deno.test('booking resolves distinct Auth and profile IDs, and honours secondary manager role', async () => {
  const { client, calls } = clientFor({ id: 'profile-id', role: 'mechanic' });
  const result = await deliveryOverrideProfile(client, 'auth-user-id', 'dealer-id');
  assertEquals(calls, [
    ['profiles', 'user_id', 'auth-user-id'], ['profiles', 'business_id', 'dealer-id'], ['profiles', 'deleted_at', null],
    ['staff_roles', 'profile_id', 'profile-id'], ['staff_roles', 'business_id', 'dealer-id'],
  ]);
  assertEquals(result?.id, 'profile-id');
  assertEquals(handoverAllowed(1, result?.roles, 'Buyer agrees to outstanding work'), true);
});

Deno.test('missing or removed dealership profile cannot override', async () => {
  const { client } = clientFor(null);
  const result = await deliveryOverrideProfile(client, 'auth-user-id', 'dealer-id');
  assertEquals(result, null);
  assertEquals(handoverAllowed(1, result?.roles, 'Buyer agrees'), false);
});