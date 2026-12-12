/** Deferred workshop jobs block handover unless an owner/admin gives an override reason. */
export function handoverAllowed(deferredOpenJobs: number, role: string | string[] | null | undefined, overrideReason: unknown): boolean {
  if (deferredOpenJobs <= 0) return true;
  const reason = String(overrideReason ?? '').trim();
  const roles = Array.isArray(role) ? role : [role];
  return reason.length > 0 && roles.some((r) => r === 'admin' || r === 'owner');
}
