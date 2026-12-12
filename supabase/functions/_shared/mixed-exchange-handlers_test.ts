import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';

// Capture handlers without starting servers; every request below stays in-memory.
const serve = Deno.serve;
let captured: (req: Request) => Promise<Response>;
Deno.serve = ((handler: typeof captured) => { captured = handler; return {} as any; }) as any;
await import('../reverse-sale/index.ts');
const reverse = captured!;
await import('../quickbooks-sync-purchase/index.ts');
const qboPurchase = captured!;
await import('../xero-sync-purchase/index.ts');
const xeroPurchase = captured!;
Deno.serve = serve;

const USER = '00000000-0000-4000-8000-000000000001';
const BUSINESS = '00000000-0000-4000-8000-000000000002';
const INVOICE = '00000000-0000-4000-8000-000000000003';
const INCOMING = '00000000-0000-4000-8000-000000000004';
const OUTGOING = '00000000-0000-4000-8000-000000000005';

async function withStockMock(stockStatus: string, run: (writes: { path: string; method: string; body: any }[]) => Promise<void>) {
  const oldFetch = globalThis.fetch;
  const keys = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
  const previous = keys.map((key) => Deno.env.get(key));
  Deno.env.set('SUPABASE_URL', 'https://stock-test.invalid');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-key');
  const writes: { path: string; method: string; body: any }[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    assertEquals(url.hostname, 'stock-test.invalid', 'No live service or ledger may be called');
    let data: any = [];
    if (req.method !== 'GET') {
      writes.push({ path: url.pathname, method: req.method, body: req.body ? await req.json() : null });
    } else if (url.pathname.endsWith('/user')) data = { id: USER };
    else if (url.pathname.endsWith('/profiles')) data = { id: USER, user_id: USER, role: 'admin', business_id: BUSINESS };
    else if (url.pathname.endsWith('/super_admins')) data = null;
    else if (url.pathname.endsWith('/invoices')) data = url.searchParams.has('part_id') ? [] : { id: INVOICE, business_id: BUSINESS, type: 'part_sale', status: 'issued', part_id: OUTGOING };
    else if (url.pathname.endsWith('/parts')) {
      const part = { id: INCOMING, business_id: BUSINESS, description: 'Incoming wheels', cost_price: 250, stock_status: stockStatus, bike_id: null, part_exchange_invoice_id: INVOICE, quickbooks_purchase_journal_id: 'qbo-existing', xero_purchase_journal_id: 'CN:xero-existing' };
      // Reversal fixture has no ledger records. Purchase retries do have stored IDs.
      const select = url.searchParams.get('select') ?? '';
      const reversalList = url.searchParams.has('part_exchange_invoice_id');
      data = reversalList ? [{ ...part, quickbooks_purchase_journal_id: null, xero_purchase_journal_id: null }] : part;
      if (select === 'business_id') data = { business_id: BUSINESS };
    }
    const single = req.headers.get('accept')?.includes('vnd.pgrst.object');
    if (!single && data && !Array.isArray(data) && url.pathname.startsWith('/rest/')) data = [data];
    return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  try { await run(writes); }
  finally {
    globalThis.fetch = oldFetch;
    keys.forEach((key, index) => previous[index] === undefined ? Deno.env.delete(key) : Deno.env.set(key, previous[index]!));
  }
}
const request = (body: any) => new Request('https://stock-test.invalid/function', { method: 'POST', headers: { Authorization: 'Bearer test-user-token', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

Deno.test('part sale reversal removes untouched incoming parts and restores the outgoing part', async () => {
  await withStockMock('in_stock', async (writes) => {
    const res = await reverse(request({ invoice_id: INVOICE }));
    assertEquals(res.status, 200);
    const result = await res.json();
    assertEquals(result.part_exchange_parts_deleted, 1);
    assertEquals(writes.filter((w) => w.method === 'DELETE').map((w) => w.path), ['/rest/v1/parts', '/rest/v1/invoices']);
    assert(writes.some((w) => w.path === '/rest/v1/parts' && w.method === 'PATCH' && w.body.stock_status === 'in_stock'));
  });
});
Deno.test('sold incoming parts block reversal before any ledger or stock write', async () => {
  await withStockMock('sold', async (writes) => {
    const res = await reverse(request({ invoice_id: INVOICE }));
    assertEquals(res.status, 409);
    assertEquals(writes, []);
  });
});
Deno.test('QuickBooks and Xero incoming-part retries preserve recorded stock postings', async () => {
  await withStockMock('in_stock', async (writes) => {
    for (const handler of [qboPurchase, xeroPurchase]) {
      const res = await handler(request({ part_id: INCOMING }));
      assertEquals(res.status, 200);
      assertEquals((await res.json()).skipped, 'Stock posting already recorded');
    }
    assertEquals(writes, []);
  });
});
Deno.test('purchase posting rejects ambiguous bike and part IDs before any write', async () => {
  await withStockMock('in_stock', async (writes) => {
    for (const handler of [qboPurchase, xeroPurchase]) assertEquals((await handler(request({ part_id: INCOMING, bike_id: OUTGOING }))).status, 400);
    assertEquals(writes, []);
  });
});
