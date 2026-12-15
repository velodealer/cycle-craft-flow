import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { renewedElsewhere, tokenStillValid } from './inspectabike-token.ts';

const now = Date.parse('2026-12-15T15:23:10Z');
const inAnHour = '2026-12-15T16:23:09Z';

Deno.test('a sign-in renewed by another request is reused instead of disconnecting the dealer', () => {
  const attempted = { access_token: 'old', refresh_token: 'r1', access_token_expires_at: '2026-12-15T15:23:00Z' };
  assertEquals(renewedElsewhere(attempted, { access_token: 'new', refresh_token: 'r2', access_token_expires_at: inAnHour }, now), true);
});

Deno.test('an unchanged or expired sign-in is not treated as renewed', () => {
  const attempted = { access_token: 'old', refresh_token: 'r1', access_token_expires_at: '2026-12-15T15:23:00Z' };
  assertEquals(renewedElsewhere(attempted, attempted, now), false);
  assertEquals(renewedElsewhere(attempted, { access_token: 'new', refresh_token: 'r2', access_token_expires_at: '2026-12-15T15:23:05Z' }, now), false);
  assertEquals(renewedElsewhere(attempted, null, now), false);
});

Deno.test('a stored token is usable only while it has time left', () => {
  assertEquals(tokenStillValid({ access_token: 'a', refresh_token: 'r', access_token_expires_at: inAnHour }, now), true);
  assertEquals(tokenStillValid({ access_token: 'a', refresh_token: 'r', access_token_expires_at: '2026-12-15T15:23:40Z' }, now), false);
  assertEquals(tokenStillValid({ access_token: null, refresh_token: 'r', access_token_expires_at: inAnHour }, now), false);
});
