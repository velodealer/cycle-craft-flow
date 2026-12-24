// Which stage a bike's inspection issues call for. Pure, so it is tested as it runs.
export type StageFault = { status: string; deferred?: boolean };

// Inspection sync may update workshop stages, but never Ready, Photos or Listed.
export function canSyncFaultStage(status: string): boolean {
  return ['inspection', 'pending_approval', 'repair'].includes(status);
}

export function stageFromFaults(
  faults: StageFault[],
  inspectionCompleted: boolean,
): 'pending_approval' | 'repair' | 'ready' | null {
  if (faults.some((f) => f.status === 'reported')) return 'pending_approval';
  // Deferred jobs never block Ready/Listed, so they are not work in progress.
  if (faults.some((f) => (f.status === 'approved' || f.status === 'awaiting_part') && !f.deferred)) return 'repair';
  return inspectionCompleted ? 'ready' : null;
}
