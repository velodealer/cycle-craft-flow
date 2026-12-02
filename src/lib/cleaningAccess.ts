/** Shared UI eligibility; database policies enforce dealership-scoped writes. */
export const CLEANING_ROLES = ['admin', 'owner', 'detailer', 'mechanic'];

export function canCleanBike(role: string | null | undefined): boolean {
  return typeof role === 'string' && CLEANING_ROLES.includes(role);
}