// Removes VeloDealer's formerly generated InspectABike grade from eBay inventory items.
// This targeted maintenance never changes offers, prices, photos, titles or listing descriptions.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { isScheduledCall } from '../_shared/scheduled.ts';
import {
  serviceClient,
  requireConnection,
  ebayFetch,
  requireUser,
  requireRole,
  businessIdForUser,
} from '../_shared/ebay.ts';
import {
  containsInspectABikeGrade,
  stripInspectABikeGrade,
} from '../_shared/ebay-condition-description.ts';
import { logSystemError } from '../_shared/system-error.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

const Body = z.object({
  business_id: z.string().uuid().optional(),
  dry_run: z.boolean().default(false),
  offset: z.number().int().min(0).max(10000).default(0),
  limit: z.number().int().min(1).max(50).default(50),
}).strict();

type ListingRow = {
  bike_id: string;
  business_id: string;
  sku: string | null;
  environment: 'production' | 'sandbox' | null;
  status: string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: 'Invalid cleanup request', fields: parsed.error.flatten().fieldErrors }, 400);
  const input = parsed.data;
  const supabase = serviceClient();

  // A manager can clean only their own dealership. The private scheduler token is
  // required for the one-time cross-dealership maintenance run.
  const scheduled = await isScheduledCall(req, supabase);
  let onlyBusiness: string | null = null;
  if (!scheduled) {
    try {
      const user = await requireUser(req, supabase);
      await requireRole(supabase, user.id, ['admin', 'owner']);
      onlyBusiness = await businessIdForUser(supabase, user.id);
      if (input.business_id && input.business_id !== onlyBusiness) return json({ error: 'Not authorised' }, 403);
    } catch {
      return json({ error: 'Not authorised' }, 401);
    }
  } else {
    onlyBusiness = input.business_id ?? null;
  }

  let query = supabase
    .from('ebay_listings')
    .select('bike_id, business_id, sku, environment, status')
    .not('sku', 'is', null)
    .in('status', ['listed', 'ended'])
    .order('bike_id', { ascending: true })
    .range(input.offset, input.offset + input.limit - 1);
  if (onlyBusiness) query = query.eq('business_id', onlyBusiness);
  const { data, error } = await query;
  if (error) return json({ error: `Could not load eBay listings: ${error.message}` }, 500);

  const rows = (data ?? []) as ListingRow[];
  const results: Array<Record<string, unknown>> = [];
  // Small worker pool avoids eBay rate-limit bursts while keeping the maintenance run short.
  let cursor = 0;
  const workers = Array.from({ length: Math.min(3, rows.length) }, async () => {
    while (cursor < rows.length) {
      const row = rows[cursor++];
      const base = { bike_id: row.bike_id, sku: row.sku, status: row.status };
      try {
        if (!row.sku) {
          results.push({ ...base, result: 'skipped_no_sku' });
          continue;
        }
        const conn = await requireConnection(supabase, row.business_id, row.environment ?? 'production');
        const path = `/sell/inventory/v1/inventory_item/${encodeURIComponent(row.sku)}`;
        const current = await ebayFetch<Record<string, unknown>>(conn, path);
        const existing = current?.conditionDescription;
        if (!containsInspectABikeGrade(existing)) {
          results.push({ ...base, result: 'no_grade' });
          continue;
        }
        if (input.dry_run) {
          results.push({ ...base, result: 'grade_found' });
          continue;
        }

        const replacement: Record<string, unknown> = { ...current };
        // Send an explicit empty string when no dealer notes remain. Omitting this
        // field leaves eBay's previous seller condition text in place on some listings.
        replacement.conditionDescription = stripInspectABikeGrade(existing);
        await ebayFetch(conn, path, { method: 'PUT', body: JSON.stringify(replacement) });

        // Read back each changed inventory item; never report a cleanup that eBay did not retain.
        const saved = await ebayFetch<Record<string, unknown>>(conn, path);
        if (containsInspectABikeGrade(saved?.conditionDescription)) {
          throw new Error('eBay still returned the InspectABike grade after the update');
        }
        results.push({ ...base, result: 'cleaned' });
      } catch (e) {
        const message = (e as Error).message;
        results.push({ ...base, result: 'failed', error: message });
        await logSystemError(supabase, {
          source: 'ebay',
          message: `Condition-grade cleanup failed: ${message}`,
          businessId: row.business_id,
          detail: { operation: 'condition_grade_cleanup', bike_id: row.bike_id, sku: row.sku },
        });
      }
    }
  });
  await Promise.all(workers);

  const count = (result: string) => results.filter((r) => r.result === result).length;
  return json({
    ok: count('failed') === 0,
    dry_run: input.dry_run,
    checked: rows.length,
    grade_found: count('grade_found'),
    cleaned: count('cleaned'),
    no_grade: count('no_grade'),
    failed: count('failed'),
    offset: input.offset,
    limit: input.limit,
    results,
  });
});
