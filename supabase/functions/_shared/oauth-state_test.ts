import { assertEquals } from 'jsr:@std/assert';
import { signState, verifyState } from './oauth-state.ts';

Deno.test('a signed state returns the dealership that started the connection', async () => {
  const s = await signState('secret', { b: 'biz-1' });
  assertEquals((await verifyState<{ b: string }>('secret', s))?.b, 'biz-1');
});

Deno.test('swapping the dealership inside a state is refused', async () => {
  const mine = await signState('secret', { b: 'biz-1' });
  const theirs = await signState('secret', { b: 'biz-2' });
  assertEquals(await verifyState('secret', `${theirs.split('.')[0]}.${mine.split('.')[1]}`), null);
});

Deno.test('expired, unsigned and wrong-secret states are refused', async () => {
  const s = await signState('secret', { b: 'biz-1' }, 1000, 0);
  assertEquals(await verifyState('secret', s, 2000), null);
  assertEquals(await verifyState('other', await signState('secret', { b: 'biz-1' })), null);
  assertEquals(await verifyState('secret', 'abc'), null);
  assertEquals(await verifyState('', s), null);
});
