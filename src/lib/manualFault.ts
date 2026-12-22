// Browser copy of the hand-added issue rules in supabase/functions/_shared/manual-fault.ts
// (kept in step by manual-fault_test.ts).
type FaultLike = { external_fault_id?: string | null; status?: string | null } | null | undefined;

export const isManualFault = (fault: FaultLike) => String(fault?.external_fault_id ?? '').startsWith('manual:');
export const canEditManualFault = (fault: FaultLike) => isManualFault(fault) && fault?.status === 'reported';
