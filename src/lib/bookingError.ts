/** Supabase puts non-2xx function JSON on error.context, not data. */
export async function bookingFailure(data: any, error: any): Promise<{ message: string; deferredJobs: boolean } | null> {
  if (!error && !data?.error) return null;
  let body = data;
  if (error?.context && typeof error.context.json === 'function') {
    try {
      const response = typeof error.context.clone === 'function' ? error.context.clone() : error.context;
      body = await response.json();
    } catch { /* Fall back to a useful connection/session message below. */ }
  }
  const detail = typeof body?.error === 'string' ? body.error : typeof body?.message === 'string' ? body.message : null;
  const status = error?.context?.status;
  const message = detail || (status === 401
    ? 'Your session has expired. Sign in again, then retry the booking from Logistics.'
    : 'The courier booking could not be completed. Check your connection and Cycle Courier settings, then retry from Logistics.');
  return { message, deferredJobs: body?.code === 'DEFERRED_JOBS_BLOCK_DELIVERY' || !!body?.deferred_jobs?.length || /deferred|postponed/i.test(message) };
}