// Approves or declines an InspectABike fault and mirrors the decision locally.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { serviceClient, requireRole } from '../_shared/inspectabike.ts';
import { applyFaultDecision } from '../_shared/fault-decision.ts';
import { assertTenantRow } from '../_shared/tenant.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = serviceClient();
  let profile;
  try {
    ({ profile } = await requireRole(req, supabase, ['admin', 'owner']));
  } catch (e) {
    return json({ error: (e as Error).message }, (e as any).status === 403 ? 403 : 401);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const faultRowId = typeof body.fault_row_id === 'string' ? body.fault_row_id : '';
    try { await assertTenantRow(supabase, req, 'inspection_faults', faultRowId); } catch (e) { return new Response(JSON.stringify({ error: (e as Error).message }), { status: (e as { status?: number }).status ?? 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }); }
    const decision = body.decision === 'approved' || body.decision === 'declined' ? body.decision : null;
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 1000) : undefined;

    if (!UUID_RE.test(faultRowId)) return json({ error: 'Invalid fault_row_id' }, 400);
    if (!decision) return json({ error: 'decision must be approved or declined' }, 400);

    const { data: fault, error: faultError } = await supabase
      .from('inspection_faults')
      .select('*')
      .eq('id', faultRowId)
      .maybeSingle();
    if (faultError) throw new Error(faultError.message);
    if (!fault) return json({ error: 'Fault not found' }, 404);

    // Who made the decision: staff member plus their dealership.
    let businessName = '';
    if ((fault as any).business_id) {
      const { data: business } = await supabase
        .from('businesses')
        .select('name')
        .eq('id', (fault as any).business_id)
        .maybeSingle();
      businessName = (business as any)?.name?.trim() || '';
    }
    const staffName = (profile as any)?.name?.trim() || '';
    const actorName = staffName && businessName
      ? `${staffName} — ${businessName}`
      : staffName || businessName || 'VeloDealer';

    const updated = await applyFaultDecision(supabase, fault, decision, note, actorName, (profile as any)?.id ?? null);


    return json({ success: true, fault: updated });
  } catch (e) {
    const status = (e as any).status && (e as any).status !== 401 ? (e as any).status : 500;
    console.error('inspectabike-decision failed:', (e as Error).message);
    return json({ error: (e as Error).message }, status);
  }
});
