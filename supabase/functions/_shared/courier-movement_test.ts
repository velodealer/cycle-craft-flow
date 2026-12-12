import { assertEquals } from 'jsr:@std/assert@1';
import { saveCourierMovement } from './courier-movement.ts';

function clientFor(rows: any[]) {
  const writes: any[] = [];
  let index = 0;
  const client = { from() {
    const chain: any = {};
    for (const name of ['select', 'eq', 'is', 'in', 'order', 'limit']) chain[name] = () => chain;
    chain.maybeSingle = () => Promise.resolve({ data: rows[index++] ?? null, error: null });
    chain.update = (fields: any) => { writes.push({ update: fields }); return chain; };
    chain.insert = (fields: any) => { writes.push({ insert: fields }); return chain; };
    chain.single = () => Promise.resolve({ data: { id: 'restored-row' }, error: null });
    return chain;
  } };
  return { client, writes };
}
Deno.test('accepted return attaches to the restored pending leg instead of inserting another', async () => {
  const { client, writes } = clientFor([null, { id: 'restored-row', status: 'pending' }]);
  const fields = { bike_id: 'incoming-bike', business_id: 'dealer', direction: 'inbound', order_id: 'return-order', status: 'scheduled' };
  const result = await saveCourierMovement(client, fields);
  assertEquals(result.data.id, 'restored-row');
  assertEquals(writes, [{ update: fields }]);
});
Deno.test('retry reuses a failed unbooked outbound leg', async () => {
  const { client, writes } = clientFor([{ id: 'restored-row', status: 'failed' }]);
  const fields = { bike_id: 'sold-bike', business_id: 'dealer', direction: 'outbound', status: 'pending' };
  await saveCourierMovement(client, fields);
  assertEquals(writes, [{ update: fields }]);
});
Deno.test('delivered or cancelled courier legs remain exactly unchanged', async () => {
  for (const status of ['delivered', 'cancelled']) {
    const existing = { id: 'closed-row', status, order_id: 'original-order' };
    const { client, writes } = clientFor([existing]);
    const result = await saveCourierMovement(client, { bike_id: 'bike', business_id: 'dealer', direction: 'inbound', order_id: 'original-order', status: 'scheduled' });
    assertEquals(result.data, existing);
    assertEquals(writes, []);
  }
});