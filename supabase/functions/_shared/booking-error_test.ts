import { assertEquals } from 'jsr:@std/assert@1';
import { bookingFailure } from '../../../src/lib/bookingError.ts';

Deno.test('non-2xx booking response shows the returned deferred-job reason', async () => {
  const response = new Response(JSON.stringify({ error: 'Delivery blocked: deferred inspection job. Enter a reason.', code: 'DEFERRED_JOBS_BLOCK_DELIVERY' }), { status: 409 });
  assertEquals(await bookingFailure(null, { message: 'Edge Function returned a non-2xx status code', context: response }), {
    message: 'Delivery blocked: deferred inspection job. Enter a reason.', deferredJobs: true,
  });
  assertEquals(response.bodyUsed, false);
});
Deno.test('provider rejection retains the useful provider message', async () => {
  assertEquals(await bookingFailure(null, { context: new Response(JSON.stringify({ error: 'Cycle Courier is not connected. Connect it in Settings.' }), { status: 400 }) }), {
    message: 'Cycle Courier is not connected. Connect it in Settings.', deferredJobs: false,
  });
});
Deno.test('expired session explains how to retry', async () => {
  const result = await bookingFailure(null, { context: new Response('', { status: 401 }) });
  assertEquals(result?.message, 'Your session has expired. Sign in again, then retry the booking from Logistics.');
});
Deno.test('successful booking has no failure', async () => assertEquals(await bookingFailure({ ok: true }, null), null));
Deno.test('200 response carrying an error is still a failure', async () => assertEquals(await bookingFailure({ error: 'Delivery address is incomplete' }, null), { message: 'Delivery address is incomplete', deferredJobs: false }));