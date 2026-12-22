import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { demoBlock, isDemo, rowIsDemo } from './demo.ts';

const client = (row: unknown, error: unknown = null) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: row, error }) }) }) }),
});

Deno.test('demo bikes and invoices are recognised, real ones are not', () => {
  assertEquals(rowIsDemo('bikes', { is_demo: true }), true);
  assertEquals(rowIsDemo('bikes', { is_demo: false }), false);
  assertEquals(rowIsDemo('invoices', { is_demo: true }), true);
  assertEquals(rowIsDemo('bikes', null), false);
});

Deno.test('a part or fault on a demo bike counts as demo', () => {
  assertEquals(rowIsDemo('parts', { bike: { is_demo: true }, stripped: null }), true);
  assertEquals(rowIsDemo('parts', { bike: null, stripped: { is_demo: true } }), true);
  assertEquals(rowIsDemo('parts', { bike: { is_demo: false }, stripped: null }), false);
  assertEquals(rowIsDemo('inspection_faults', { bike: { is_demo: true } }), true);
});

Deno.test('a demo bike is refused before any outside call is made', async () => {
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string) => { calls.push(String(url)); return Promise.resolve(new Response('{}')); }) as typeof fetch;
  try {
    const blocked = await demoBlock(client({ is_demo: true }), 'bikes', 'b1', {});
    assertEquals(blocked?.status, 409);
    assertEquals((await blocked!.json()).code, 'DEMO_BIKE');
    const quiet = await demoBlock(client({ is_demo: true }), 'invoices', 'i1', {}, true);
    assertEquals(quiet?.status, 200);
    assertEquals((await quiet!.json()).skipped, true);
    assertEquals(await demoBlock(client({ is_demo: false }), 'bikes', 'b2', {}), null);
    assertEquals(calls.length, 0);
  } finally { globalThis.fetch = realFetch; }
});

Deno.test('if the demo check cannot be read, nothing is sent', async () => {
  let threw = false;
  try { await isDemo(client(null, { message: 'boom' }), 'bikes', 'b1'); } catch { threw = true; }
  assertEquals(threw, true);
});
