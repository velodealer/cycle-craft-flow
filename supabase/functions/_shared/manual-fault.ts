// Pure, import-free rules for inspection issues added by hand (no InspectABike).
// A hand-added issue is an inspection_faults row whose external_fault_id starts
// with "manual:", so InspectABike sync/webhooks (keyed on their own ids) never match it.

export const MANUAL_FAULT_PREFIX = 'manual:';

export const isManualFault = (fault: { external_fault_id?: string | null } | null | undefined) =>
  String(fault?.external_fault_id ?? '').startsWith(MANUAL_FAULT_PREFIX);

export const manualFaultId = (uuid: string) => `${MANUAL_FAULT_PREFIX}${uuid}`;

/** Hand-added issues can be changed or removed only until someone approves or declines them. */
export const canEditManualFault = (fault: { external_fault_id?: string | null; status?: string | null }) =>
  isManualFault(fault) && fault.status === 'reported';

/** Stages where a new issue can still be raised against the bike. */
export const MANUAL_FAULT_STAGES = ['inspection', 'pending_approval', 'repair', 'photos', 'ready'];

export interface ManualFaultInput { title: string; component: string | null; description: string | null; parts_cost: number; labour_cost: number }

/** Mirrors src/lib/staffRoles.ts: mechanic-only staff never supply or receive costs. */
export const hidesManualFaultCosts = (roles: readonly string[]) =>
  roles.includes('mechanic') && !roles.some((role) => ['admin', 'owner', 'accountant'].includes(role));

export function manualFaultCostsForRole(
  roles: readonly string[],
  requested: { parts_cost: number; labour_cost: number },
  existing?: { parts_cost: number; labour_cost: number },
) {
  if (!hidesManualFaultCosts(roles)) return requested;
  return existing
    ? { parts_cost: existing.parts_cost, labour_cost: existing.labour_cost }
    : { parts_cost: 0, labour_cost: 0 };
}

export function manualFaultForCaller<T extends Record<string, unknown>>(fault: T, roles: readonly string[]) {
  if (!hidesManualFaultCosts(roles)) return fault;
  const { parts_cost: _parts, labour_cost: _labour, raw: _raw, ...safe } = fault;
  return safe;
}

const money = (v: unknown) => {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};
const text = (v: unknown, max: number) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, max) : null;
};

/** Validates what staff typed; costs default to £0 and can never be negative. */
export function cleanManualFault(input: Record<string, unknown>): { ok: true; value: ManualFaultInput } | { ok: false; error: string } {
  const title = text(input.title, 200);
  if (!title) return { ok: false, error: 'Give the issue a title' };
  const parts = money(input.parts_cost);
  const labour = money(input.labour_cost);
  if (Number.isNaN(parts) || parts < 0 || parts > 100000) return { ok: false, error: 'Parts cost must be £0 or more' };
  if (Number.isNaN(labour) || labour < 0 || labour > 100000) return { ok: false, error: 'Labour cost must be £0 or more' };
  return { ok: true, value: { title, component: text(input.component, 120), description: text(input.description, 2000), parts_cost: parts, labour_cost: labour } };
}
