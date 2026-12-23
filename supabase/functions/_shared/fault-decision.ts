// Applies an approve/decline decision to an inspection fault: tells InspectABike,
// creates the linked part/job on approval, mirrors the status and moves the bike stage.
// Shared by staff decisions (inspectabike-decision) and consignor decisions (consignor-portal).
import { iabFetch, syncBikeStatusFromFaults } from './inspectabike.ts';
import { logBikeActivity } from './activity.ts';
import { isManualFault } from './manual-fault.ts';
import { isDemo } from './demo.ts';

/**
 * Makes sure an approved issue has exactly one workshop job (never a duplicate).
 * Every approved repair is actionable work, including parts-only and zero-cost
 * faults, so every approval must produce a workshop job.
 */
// deno-lint-ignore no-explicit-any
export async function ensureFaultJob(supabase: any, fault: any): Promise<{ jobId: string; created: boolean }> {
  if (fault.job_id) {
    const { error } = await supabase.from('jobs').update({ inspection_fault_id: fault.id }).eq('id', fault.job_id);
    if (error) throw new Error(`Could not link the approved repair job: ${error.message}`);
    return { jobId: fault.job_id, created: false };
  }
  const { data: existing, error: existingError } = await supabase
    .from('jobs').select('id').eq('inspection_fault_id', fault.id).maybeSingle();
  if (existingError) throw new Error(`Could not check the approved repair job: ${existingError.message}`);
  if (existing) return { jobId: existing.id, created: false };

  const label = fault.component ? `${fault.component} — ${fault.title}` : fault.title;
  const { data: job, error: jobError } = await supabase
    .from('jobs')
    .insert({
      bike_id: fault.bike_id,
      type: 'workshop',
      title: `${label} (inspection)`,
      description: fault.description,
      estimated_cost: Number(fault.labour_cost || 0),
      actual_cost: Number(fault.labour_cost || 0),
      status: 'pending',
      business_id: fault.business_id,
      inspection_fault_id: fault.id,
    })
    .select('id')
    .single();
  if (jobError || !job) throw new Error(`Could not create the approved repair job: ${jobError?.message || 'no row returned'}`);
  return { jobId: job.id, created: true };
}

// deno-lint-ignore no-explicit-any
export async function applyFaultDecision(supabase: any, fault: any, decision: 'approved' | 'declined', note: string | undefined, actorName: string, actorId: string | null) {
    // Tell InspectABike first — they own the pricing and fault state.
    // Issues added by hand live only here, so there is nobody to tell.
    const remote = isManualFault(fault) ? null : await iabFetch('/partner-fault-decision', {
      method: 'POST',
      body: JSON.stringify({
        fault_id: fault.external_fault_id,
        decision,
        ...(note ? { note } : {}),
        actor_name: actorName,
      }),
    }, { supabase, businessId: (fault as any).business_id });

    // Adopt the status InspectABike returns when it supplies one, so both sides agree.
    const remoteStatus = String(
      remote?.status ?? remote?.fault?.status ?? decision,
    ).toLowerCase();
    const effectiveStatus = ['approved', 'declined', 'awaiting_part', 'repaired', 'reported']
      .includes(remoteStatus) ? remoteStatus : decision;

    const update: Record<string, unknown> = {
      status: effectiveStatus,
      decision_note: note ?? null,
      decided_by: actorId,
      decided_at: new Date().toISOString(),
      ...(effectiveStatus === 'repaired' ? { repaired_at: new Date().toISOString() } : {}),
    };

    if (decision === 'approved') {
      const label = fault.component ? `${fault.component} — ${fault.title}` : fault.title;
      let createdPartId: string | null = null;
      let createdJobId: string | null = null;

      try {
        // The demo bike's practice repair creates a job but never a stock part.
        if (!fault.part_id && Number(fault.parts_cost) > 0 && !(await isDemo(supabase, 'bikes', fault.bike_id))) {
          const { data: part, error: partError } = await supabase
            .from('parts')
            .insert({
              type: 'new_fitted',
              description: `${label} (inspection)`,
              cost_price: Number(fault.parts_cost),
              quantity: 1,
              stock_status: 'in_stock',
              bike_id: fault.bike_id,
              business_id: (fault as any).business_id,
            })
            .select('id')
            .single();
          if (partError || !part) throw new Error(`Could not create the approved part: ${partError?.message || 'no row returned'}`);
          createdPartId = part.id;
          update.part_id = part.id;
        }

        const ensured = await ensureFaultJob(supabase, fault);
        if (ensured.created) createdJobId = ensured.jobId;
        if (!fault.job_id) update.job_id = ensured.jobId;
      } catch (localError) {
        // Avoid leaving unlinked cost rows behind when a later local write fails.
        if (createdJobId) {
          const { error } = await supabase.from('jobs').delete().eq('id', createdJobId);
          if (error) console.error('Failed to roll back repair job:', error.message);
        }
        if (createdPartId) {
          const { error } = await supabase.from('parts').delete().eq('id', createdPartId);
          if (error) console.error('Failed to roll back repair part:', error.message);
        }
        throw localError;
      }
    }

    const { data: updated, error: updateError } = await supabase
      .from('inspection_faults')
      .update(update)
      .eq('id', fault.id)
      .select()
      .single();
    if (updateError) throw new Error(updateError.message);

    const { data: inspection } = await supabase
      .from('inspections')
      .select('status')
      .eq('id', fault.inspection_id)
      .maybeSingle();

    await logBikeActivity(fault.bike_id, {
      kind: 'inspection',
      action: decision,
      summary: `Fault ${decision}: ${fault.title}`,
      detail: { note: note ?? null, status: effectiveStatus },
      actorId,
      actorLabel: actorName,
    }, (fault as any).business_id);

    await syncBikeStatusFromFaults(supabase, fault.bike_id, inspection?.status === 'completed');
  return updated;
}
