import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { resolveCourierRetry } from '../../../src/lib/courierRetry.ts';

const delivery = { bike_id: 'sold-bike', direction: 'outbound', status: 'pending', receiver_name: 'Buyer', receiver_street: '1 Test Street', receiver_city: 'Town', receiver_postcode: 'AB1 2CD', receiver_country: 'UK' };
const sale = { bike_id: 'sold-bike', part_exchange_bike_id: 'incoming-bike' };
function clientFor(invoice: any = sale, outgoing: any = delivery) {
  return { from(table: string) {
    const chain: any = {};
    for (const method of ['select', 'eq', 'neq', 'order', 'limit']) chain[method] = () => chain;
    chain.maybeSingle = () => Promise.resolve({ data: table === 'invoices' ? invoice : table === 'bike_collections' ? outgoing : { detail: { reason: 'Will set dates seperately' } }, error: null });
    return chain;
  } };
}
Deno.test('sold-bike retry includes the incoming bike and saved override reason, with no date', async () => {
  const request = await resolveCourierRetry(clientFor(), delivery, '');
  assertEquals(request.functionName, 'create-delivery-order');
  assertEquals(request.body.bike_id, 'sold-bike');
  assertEquals((request.body as any).part_exchange_bike_id, 'incoming-bike');
  assertEquals((request.body as any).override_reason, 'Will set dates seperately');
  assertEquals('scheduled_date' in request.body, false);
});
Deno.test('part-exchange retry submits the same outbound request, not a separate collection', async () => {
  const fromSold = await resolveCourierRetry(clientFor(), delivery, 'Will set dates seperately');
  const fromIncoming = await resolveCourierRetry(clientFor(), { bike_id: 'incoming-bike', direction: 'inbound' }, 'Will set dates seperately');
  assertEquals(fromIncoming, fromSold);
});
Deno.test('entered reason wins over saved request reason', async () => {
  const request = await resolveCourierRetry(clientFor(), delivery, 'New reason');
  assertEquals((request.body as any).override_reason, 'New reason');
});
Deno.test('unrelated inbound collections retain the standalone flow', async () => {
  const request = await resolveCourierRetry(clientFor(null), { bike_id: 'other-bike', direction: 'inbound', sender_name: 'Seller' }, '');
  assertEquals(request.functionName, 'create-collection-order');
  assertEquals(request.body.bike_id, 'other-bike');
});
Deno.test('closed linked delivery is never rebooked from its incoming bike', async () => {
  await assertRejects(() => resolveCourierRetry(clientFor(sale, { ...delivery, status: 'delivered' }), { bike_id: 'incoming-bike', direction: 'inbound' }, 'reason'), Error, 'already closed');
});