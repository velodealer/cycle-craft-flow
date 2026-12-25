import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { liveEbayEnvironment } from './ebay-environment.ts';
import { loadSettings, saveSettings } from './ebay.ts';

Deno.test('new connections and omitted modes use live eBay', () => {
  assertEquals(liveEbayEnvironment(undefined), 'production');
  assertEquals(liveEbayEnvironment('production'), 'production');
});

Deno.test('sandbox connections, old callbacks and invalid modes are refused', () => {
  for (const mode of ['sandbox', '', null, {}, 'test']) {
    assertThrows(() => liveEbayEnvironment(mode), Error, 'Connect your live eBay account.');
  }
});

Deno.test('saved sandbox credentials never become a live connection', async () => {
  for (const settings of [
    {},
    { environment: 'sandbox', refresh_token: 'old-test-token' },
    { environment: 'sandbox', tokens: {
      sandbox: { refresh_token: 'test-token' },
      production: { refresh_token: 'live-token' },
    } },
  ]) {
    const q = { select: () => q, eq: () => q,
      maybeSingle: () => Promise.resolve({ data: { settings }, error: null }) };
    const result = await loadSettings({ from: () => q } as any, 'dealer');
    assertEquals(result.environment, 'production');
    assertEquals(result.refresh_token, 'tokens' in settings ? 'live-token' : undefined);
  }
});

Deno.test('saving settings preserves both credential slots but activates only live', async () => {
  let saved: any;
  const settings = { environment: 'sandbox', tokens: {
    sandbox: { refresh_token: 'test-token' }, production: { refresh_token: 'live-token' },
  } };
  const q = { select: () => q, eq: () => q,
    maybeSingle: () => Promise.resolve({ data: { id: 'integration', settings }, error: null }),
    update: (value: any) => { saved = value.settings; return q; } };
  await saveSettings({ from: () => q } as any, 'dealer', { auto_list: false });
  assertEquals(saved.environment, 'production');
  assertEquals(saved.tokens, settings.tokens);
});