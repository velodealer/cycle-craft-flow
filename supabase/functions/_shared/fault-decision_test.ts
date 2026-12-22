// Approving an issue added by hand must do all the local work without contacting InspectABike.
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { applyFaultDecision } from './fault-decision.ts';
import { manualFaultId } from './manual-fault.ts';

// Minimal stand-in for the database client: records writes and answers reads from `rows`.
function fakeDb(rows: Record<string, unknown>) {
  const writes: { table: string; op: string; values?: any }[] = [];
  const from = (table: string) => {
    let op = 'select';
    let values: any;
    const b: any = {};
    for (const m of ['select', 'eq', 'neq', 'in', 'is', 'order', 'limit']) b[m] = () => b;
    for (const m of ['insert', 'update', 'delete']) b[m] = (v?: any) => { op = m; values = v; writes.push({ table, op, values }); return b; };
    const result = () => {
      if (op === 'insert') return { data: { id: `${table}-new`, ...values }, error: null };
      if (op === 'update') return { data: { ...(rows[table] as object ?? {}), ...values }, error: null };
      return { data: rows[table] ?? null, error: null };
    };
    b.single = () => Promise.resolve(result());
    b.maybeSingle = () => Promise.resolve(result());
    b.then = (ok: any, bad: any) => Promise.resolve(result()).then(ok, bad);
    return b;
  };
  return { db: { from }, writes };
}

const baseFault = {
  id: 'f1', bike_id: 'b1', inspection_id: 'i1', business_id: 'biz', title: 'Worn chain', component: 'Drivetrain',
  description: null, parts_cost: 25, labour_cost: 15, status: 'reported', part_id: null, job_id: null,
};

async function withFetchSpy<T>(run: () => Promise<T>) {
  const real = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = ((input: any) => {
    calls.push(String(input?.url ?? input));
    return Promise.resolve(new Response(JSON.stringify({ status: 'approved' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  }) as typeof fetch;
  try { return { result: await run(), calls: calls.filter((u) => u.includes('partner-fault-decision')) }; }
  finally { globalThis.fetch = real; }
}

Deno.test({ name: 'approving a hand-added issue creates the part and job without contacting InspectABike', sanitizeOps: false, sanitizeResources: false, fn: async () => {
  const { db, writes } = fakeDb({ jobs: null, inspections: { status: 'completed' }, bikes: null, inspection_faults: [] });
  const fault = { ...baseFault, external_fault_id: manualFaultId('abc') };
  const { result, calls } = await withFetchSpy(() => applyFaultDecision(db, fault, 'approved', undefined, 'Sam — Eveloce', 'p1'));
  assertEquals(calls.length, 0);
  assertEquals(result.status, 'approved');
  const part = writes.find((w) => w.table === 'parts' && w.op === 'insert')!;
  const job = writes.find((w) => w.table === 'jobs' && w.op === 'insert')!;
  assertEquals([part.values.cost_price, part.values.bike_id], [25, 'b1']);
  assertEquals([job.values.actual_cost, job.values.inspection_fault_id, job.values.type], [15, 'f1', 'workshop']);
} });

Deno.test({ name: 'declining a hand-added issue creates no costs and contacts nobody', sanitizeOps: false, sanitizeResources: false, fn: async () => {
  const { db, writes } = fakeDb({ inspections: { status: 'completed' }, bikes: null, inspection_faults: [] });
  const { result, calls } = await withFetchSpy(() => applyFaultDecision(db, { ...baseFault, external_fault_id: manualFaultId('abc') }, 'declined', 'Not worth it', 'Sam', 'p1'));
  assertEquals(calls.length, 0);
  assertEquals([result.status, result.decision_note], ['declined', 'Not worth it']);
  assertEquals(writes.some((w) => (w.table === 'parts' || w.table === 'jobs') && w.op === 'insert'), false);
} });

Deno.test({ name: 'an InspectABike issue still sends the decision to InspectABike', sanitizeOps: false, sanitizeResources: false, fn: async () => {
  Deno.env.set('INSPECTABIKE_API_KEY', 'test-key');
  const { db } = fakeDb({ jobs: null, inspectabike_connections: null, inspections: { status: 'completed' }, bikes: null, inspection_faults: [] });
  const { calls } = await withFetchSpy(() => applyFaultDecision(db, { ...baseFault, external_fault_id: 'iab-77' }, 'approved', undefined, 'Sam', 'p1'));
  assertEquals(calls.length, 1);
} });

Deno.test({ name: 'approving a fault on the walkthrough demo bike creates the job but no stock part', sanitizeOps: false, sanitizeResources: false, fn: async () => {
  const { db, writes } = fakeDb({ jobs: null, inspections: { status: 'completed' }, bikes: { is_demo: true }, inspection_faults: [] });
  const fault = { ...baseFault, external_fault_id: manualFaultId('demo') };
  const { result, calls } = await withFetchSpy(() => applyFaultDecision(db, fault, 'approved', undefined, 'Sam', 'p1'));
  assertEquals(calls.length, 0);
  assertEquals(result.status, 'approved');
  assertEquals(writes.some((w) => w.table === 'parts' && w.op === 'insert'), false);
  assertEquals(writes.some((w) => w.table === 'jobs' && w.op === 'insert'), true);
} });
