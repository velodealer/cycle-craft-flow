// Resyncs every unsold bike's inspection with InspectABike: refreshes issues,
// completes repaired jobs and makes sure each approved issue has its workshop job.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import {
  serviceClient, requireRole, iabFetch, normaliseFault, syncBikeStatusFromFaults, upsertFaults, mergeFaultStatus,
} from '../_shared/inspectabike.ts';
import { ensureFaultJob } from '../_shared/fault-decision.ts';
import { isManualFault } from '../_shared/manual-fault.ts';
import { callerBusiness } from '../_shared/tenant.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Pull the inspection id out of a pasted report link. */
function idFromReportUrl(url: string | null): string | null {
  if (!url) return null;
  const match = UUID_RE.exec(url);
  return match ? match[0] : null;
}

async function tryFetch(query: string, ctx?: { supabase: any; businessId?: string | null }) {
  try {
    return await iabFetch(`/partner-inspection?${query}`, {}, ctx as any);
  } catch (e) {
    if ((e as any).status === 404) return null;
    throw e;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = serviceClient();
  try {
    await requireRole(req, supabase, ['admin', 'owner']);
  } catch (e) {
    return json({ error: (e as Error).message }, (e as any).status === 403 ? 403 : 401);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const offset = Number.isFinite(body.offset) ? Math.max(0, Number(body.offset)) : 0;
    const limit = Number.isFinite(body.limit) ? Math.min(25, Math.max(1, Number(body.limit))) : 8;
    // Only bikes still in the business: never sold, handed over, broken for parts or demo.
    let query = supabase
      .from('bikes')
      .select('id, reference, frame_number, serial_number, business_id', { count: 'exact' })
      .is('sold_at', null)
      .not('status', 'in', '(sold,collected,delivered,split_for_parts)')
      .not('is_demo', 'is', true)
      .order('id', { ascending: true })
      .range(offset, offset + limit - 1);
    const caller = await callerBusiness(supabase, req);
    // Always the caller's own dealership, super admins included.
    if (caller) query = query.eq('business_id', caller.businessId ?? '00000000-0000-0000-0000-000000000000');

    const { data: bikes, count, error } = await query;
    if (error) throw new Error(error.message);

    // Dealerships without their own connection inspect by hand; never look them up on the shared account.
    const { data: connections } = await supabase
      .from('inspectabike_connections').select('business_id').eq('status', 'connected');
    const connected = new Set((connections || []).map((c: any) => c.business_id));

    const summary = {
      processed: 0,
      linked: 0,
      faults_updated: 0,
      jobs_created: 0,
      jobs_completed: 0,
      not_found: [] as string[],
      missing_remotely: [] as string[],
      failed: [] as { reference: string; error: string }[],
    };

    for (const bike of bikes || []) {
      summary.processed++;
      const label = bike.reference || bike.id;

      try {
        const { data: inspection } = await supabase
          .from('inspections')
          .select('*')
          .eq('bike_id', bike.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!inspection || !connected.has(inspection.business_id)) continue;

        let result: any = null;
        const wasLinked = !!inspection.external_inspection_id;

        const ctx = { supabase, businessId: (inspection as any).business_id };
        const knownId = inspection.external_inspection_id || idFromReportUrl(inspection.report_url);
        if (knownId) result = await tryFetch(`id=${encodeURIComponent(knownId)}`, ctx);
        if (!result && bike?.reference) {
          result = await tryFetch(`reference=${encodeURIComponent(bike.reference)}`, ctx);
        }
        if (!result && (bike?.frame_number || bike?.serial_number)) {
          const serial = bike.frame_number || bike.serial_number;
          result = await tryFetch(`serial=${encodeURIComponent(serial)}`, ctx);
        }

        if (!result) {
          summary.not_found.push(label);
          continue;
        }

        const remote = result?.inspection ?? {};
        const faults: any[] = Array.isArray(result?.faults) ? result.faults : [];
        const stolen = result?.stolen_status ?? remote?.stolen_status ?? null;
        const remoteStatus = String(remote?.status ?? '').toLowerCase();
        const completed = ['completed', 'complete', 'finished', 'submitted'].includes(remoteStatus);
        const externalId = remote?.id ? String(remote.id) : knownId;

        const { error: updateError } = await supabase
          .from('inspections')
          .update({
            external_inspection_id: externalId,
            external_reference: inspection.external_reference ?? bike?.reference ?? null,
            report_url: remote?.report_url ?? inspection.report_url,
            overall_grade: remote?.overall_grade ?? inspection.overall_grade,
            inspector_name: remote?.inspector_name ?? inspection.inspector_name,
            stolen_status: typeof stolen === 'string'
              ? stolen
              : stolen ? JSON.stringify(stolen) : inspection.stolen_status,
            has_issues: faults.length > 0 || inspection.has_issues,
            status: completed ? 'completed' : inspection.status,
            completed_at: completed
              ? (inspection.completed_at ?? new Date().toISOString())
              : inspection.completed_at,
            synced_at: new Date().toISOString(),
          })
          .eq('id', inspection.id);
        if (updateError) throw new Error(updateError.message);

        if (!wasLinked && externalId) summary.linked++;

        const { data: before } = await supabase
          .from('inspection_faults')
          .select('external_fault_id, title, status, job_id')
          .eq('inspection_id', inspection.id);
        const local = new Map((before || []).map((f: any) => [f.external_fault_id, f]));

        const rows = faults
          .map((f, i) => normaliseFault(f, inspection.id, inspection.bike_id, undefined, (inspection as any).business_id, `${inspection.external_inspection_id ?? externalId ?? inspection.id}:${i}`))
          .filter((r) => r.external_fault_id);
        // Keeps decisions made here; a remote "repaired" wins and completes its job.
        await upsertFaults(supabase, rows);
        summary.faults_updated += rows.length;
        for (const row of rows) {
          const was: any = local.get(row.external_fault_id);
          if (was?.job_id && was.status !== 'repaired' && mergeFaultStatus(was.status, row.status) === 'repaired') {
            summary.jobs_completed++;
          }
        }

        // Undecided issues InspectABike no longer lists: reported, never deleted here.
        const remoteIds = new Set(rows.map((r) => r.external_fault_id));
        for (const f of before || []) {
          if (f.status === 'reported' && !isManualFault(f) && !remoteIds.has(f.external_fault_id)) {
            summary.missing_remotely.push(`${label}: ${f.title}`);
          }
        }

        // Same rule as approving in the app: every approved issue has one workshop job.
        const { data: jobless } = await supabase
          .from('inspection_faults')
          .select('*')
          .eq('inspection_id', inspection.id)
          .in('status', ['approved', 'awaiting_part'])
          .is('job_id', null);
        for (const fault of jobless || []) {
          if (isManualFault(fault)) continue; // hand-added issues are never touched
          const { jobId, created } = await ensureFaultJob(supabase, fault);
          const { error: linkError } = await supabase.from('inspection_faults').update({ job_id: jobId }).eq('id', fault.id);
          if (linkError) throw new Error(linkError.message);
          if (created) summary.jobs_created++;
        }

        await syncBikeStatusFromFaults(supabase, inspection.bike_id, completed);
      } catch (e) {
        summary.failed.push({ reference: label, error: (e as Error).message });
      }
    }

    const nextOffset = offset + (bikes?.length || 0);
    const done = !bikes?.length || nextOffset >= (count ?? nextOffset);

    return json({ success: true, ...summary, total: count ?? nextOffset, next_offset: nextOffset, done });
  } catch (e) {
    const status = (e as any).status && (e as any).status !== 401 ? (e as any).status : 500;
    console.error('inspectabike-backfill failed:', (e as Error).message);
    return json({ error: (e as Error).message }, status);
  }
});
