import { assertEquals, assertRejects } from 'jsr:@std/assert';
import { loadIntegration as typeform } from './typeform.ts';
import { loadIntegration as quickbooks } from './quickbooks.ts';
import { loadIntegration as shopify } from './shopify.ts';

for (const [name, load] of [['typeform', typeform], ['quickbooks', quickbooks], ['shopify', shopify]] as const) {
  Deno.test(`${name} loads only the requested dealership and refuses an absent dealership`, async () => {
    const filters: Record<string, string> = {};
    const client = { from: (table: string) => {
      assertEquals(table, 'integrations');
      const q = {
        select: () => q,
        eq: (key: string, value: string) => { filters[key] = value; return q; },
        maybeSingle: () => Promise.resolve({ data: filters.business_id === 'A' ? { business_id: 'A' } : null, error: null }),
      };
      return q;
    }};
    assertEquals(await load(client as any, 'B'), null);
    assertEquals(filters, { name, business_id: 'B' });
    assertEquals(await load(client as any, 'A'), { business_id: 'A' });
    await assertRejects(() => load(client as any, ''), Error, 'missing dealership');
  });
}
