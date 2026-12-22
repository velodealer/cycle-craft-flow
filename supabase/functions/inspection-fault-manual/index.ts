// Adds, edits or removes an inspection issue typed in by staff (no InspectABike involved).
// Writes use the service role, so the caller's dealership and role are checked here.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { serviceClient, requireUser, syncBikeStatusFromFaults } from '../_shared/inspectabike.ts';
import { assertTenantRow } from '../_shared/tenant.ts';
import { logBikeActivity } from '../_shared/activity.ts';
import { notifyFaultsAwaitingApproval } from '../_shared/email.ts';
import { canEditManualFault, cleanManualFault, manualFaultId, MANUAL_FAULT_STAGES, manualFaultCostsForRole, manualFaultForCaller } from '../_shared/manual-fault.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const fields = {
  title: z.string().max(500),
  component: z.string().max(500).nullish(),
  description: z.string().max(5000).nullish(),
  parts_cost: z.union([z.number(), z.string()]).nullish(),
  labour_cost: z.union([z.number(), z.string()]).nullish(),
};
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('add'), bike_id: z.string().uuid(), ...fields }),
  z.object({ action: z.literal('update'), fault_row_id: z.string().uuid(), ...fields }),
  z.object({ action: z.literal('remove'), fault_row_id: z.string().uuid() }),
]);

const ALLOWED_ROLES = ['admin', 'owner', 'mechanic'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // deno-lint-ignore no-explicit-any
  const supabase: any = serviceClient();

  // deno-lint-ignore no-explicit-any
  let profile: any;
  let roles: string[] = [];
  try {
    const user = await requireUser(req, supabase);
    const { data } = await supabase.from('profiles')
      .select('id, name, role, business_id').eq('user_id', user.id).is('deleted_at', null).maybeSingle();
    profile = data;
    if (!profile) return json({ error: 'Forbidden' }, 403);
    const { data: extra } = await supabase.from('staff_roles')
      .select('role').eq('profile_id', profile.id).eq('business_id', profile.business_id);
    // deno-lint-ignore no-explicit-any
    roles = [profile.role, ...((extra ?? []) as any[]).map((r) => r.role)];
    if (!roles.some((r) => ALLOWED_ROLES.includes(r))) return json({ error: 'Only mechanics and managers can add issues' }, 403);
  } catch (e) {
    return json({ error: (e as Error).message }, 401);
  }

  try {
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: 'Invalid request', fields: parsed.error.flatten().fieldErrors }, 400);
    const p = parsed.data;

    try {
      if (p.action === 'add') await assertTenantRow(supabase, req, 'bikes', p.bike_id);
      else await assertTenantRow(supabase, req, 'inspection_faults', p.fault_row_id);
    } catch (e) {
      return json({ error: (e as Error).message }, (e as { status?: number }).status ?? 403);
    }

    const inspectionDone = async (inspectionId: string) => {
      const { data } = await supabase.from('inspections').select('status').eq('id', inspectionId).maybeSingle();
      return data?.status === 'completed';
    };

    if (p.action === 'add') {
      const clean = cleanManualFault(p);
      if (!clean.ok) return json({ error: clean.error }, 400);
      const value = { ...clean.value, ...manualFaultCostsForRole(roles, clean.value) };

      const { data: bike, error: bikeError } = await supabase.from('bikes')
        .select('id, status, business_id').eq('id', p.bike_id).maybeSingle();
      if (bikeError) throw new Error(bikeError.message);
      if (!bike) return json({ error: 'Bike not found' }, 404);
      if (!MANUAL_FAULT_STAGES.includes(bike.status)) {
        return json({ error: 'Issues can only be added before the bike is listed or sold' }, 409);
      }

      let { data: inspection } = await supabase.from('inspections')
        .select('id, status').eq('bike_id', bike.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!inspection) {
        const created = await supabase.from('inspections')
          .insert({ bike_id: bike.id, business_id: bike.business_id, inspected_by: profile.id, status: 'in_progress' })
          .select('id, status').single();
        if (created.error) throw new Error(created.error.message);
        inspection = created.data;
      }

      const { data: fault, error } = await supabase.from('inspection_faults').insert({
        inspection_id: inspection.id, bike_id: bike.id, business_id: bike.business_id,
        external_fault_id: manualFaultId(crypto.randomUUID()),
        ...value, status: 'reported',
        raw: { source: 'manual', added_by: profile.id },
      }).select().single();
      if (error) throw new Error(error.message);

      await supabase.from('inspections').update({ has_issues: true }).eq('id', inspection.id);
      await logBikeActivity(bike.id, {
        kind: 'inspection', action: 'fault_added', summary: `Issue added: ${value.title}`,
        detail: { parts_cost: value.parts_cost, labour_cost: value.labour_cost },
        actorId: profile.id, actorLabel: profile.name ?? null,
      }, bike.business_id);

      // While the inspection is still open the mechanic may add more; the bike moves to
      // Awaiting Approval when they complete it. Afterwards a new issue needs a decision now.
      if (inspection.status === 'completed') await syncBikeStatusFromFaults(supabase, bike.id, true);
      // Managers hear about it the same way as for InspectABike issues (never throws).
      await notifyFaultsAwaitingApproval(supabase, bike.id, [fault]);
      return json({ success: true, fault: manualFaultForCaller(fault, roles) });
    }

    const { data: fault, error: faultError } = await supabase.from('inspection_faults')
      .select('*').eq('id', p.fault_row_id).maybeSingle();
    if (faultError) throw new Error(faultError.message);
    if (!fault) return json({ error: 'Issue not found' }, 404);
    if (!canEditManualFault(fault)) {
      return json({ error: 'Only issues added by hand that are still awaiting approval can be changed' }, 409);
    }

    if (p.action === 'update') {
      const clean = cleanManualFault(p);
      if (!clean.ok) return json({ error: clean.error }, 400);
      const value = { ...clean.value, ...manualFaultCostsForRole(roles, clean.value, fault) };
      // The status filter stops an edit landing after someone approved it meanwhile.
      const { data: updated, error } = await supabase.from('inspection_faults')
        .update(value).eq('id', fault.id).eq('status', 'reported').select().maybeSingle();
      if (error) throw new Error(error.message);
      if (!updated) return json({ error: 'This issue has just been decided and can no longer be changed' }, 409);
      await logBikeActivity(fault.bike_id, {
        kind: 'inspection', action: 'fault_edited', summary: `Issue edited: ${value.title}`,
        detail: { parts_cost: value.parts_cost, labour_cost: value.labour_cost },
        actorId: profile.id, actorLabel: profile.name ?? null,
      }, fault.business_id);
      return json({ success: true, fault: manualFaultForCaller(updated, roles) });
    }

    const { data: removed, error } = await supabase.from('inspection_faults')
      .delete().eq('id', fault.id).eq('status', 'reported').select('id');
    if (error) throw new Error(error.message);
    if (!removed?.length) return json({ error: 'This issue has just been decided and can no longer be removed' }, 409);
    const { count } = await supabase.from('inspection_faults')
      .select('id', { count: 'exact', head: true }).eq('inspection_id', fault.inspection_id);
    if (!count) await supabase.from('inspections').update({ has_issues: false }).eq('id', fault.inspection_id);
    await logBikeActivity(fault.bike_id, {
      kind: 'inspection', action: 'fault_removed', summary: `Issue removed: ${fault.title}`,
      actorId: profile.id, actorLabel: profile.name ?? null,
    }, fault.business_id);
    if (await inspectionDone(fault.inspection_id)) await syncBikeStatusFromFaults(supabase, fault.bike_id, true);
    return json({ success: true });
  } catch (e) {
    console.error('inspection-fault-manual failed:', (e as Error).message);
    return json({ error: (e as Error).message }, 500);
  }
});
