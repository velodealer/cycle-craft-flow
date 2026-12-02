export const ALLOWED_STAFF_ROLES = ['owner', 'admin', 'mechanic', 'detailer', 'accountant', 'customer_service', 'social_manager', 'investor'];
const MANAGER = ['admin', 'owner'];

export interface StaffMember { profileId: string; roles: string[]; removed?: boolean }

/** Returns an error message when the change would leave the dealership without an owner/admin, or the caller locked out. */
export function checkStaffChange(
  staff: StaffMember[],
  callerProfileId: string,
  targetProfileId: string,
  change: { roles?: string[]; remove?: boolean },
): string | null {
  if (targetProfileId === callerProfileId && change.remove) return "You can't remove yourself.";
  if (change.roles) {
    if (change.roles.length === 0) return 'Pick at least one role.';
    if (change.roles.some((r) => !ALLOWED_STAFF_ROLES.includes(r))) return 'Unknown role.';
    if (targetProfileId === callerProfileId && !change.roles.some((r) => MANAGER.includes(r))) {
      return "You can't take away your own owner/admin role.";
    }
  }
  const after = staff
    .filter((s) => !s.removed)
    .filter((s) => !(change.remove && s.profileId === targetProfileId))
    .map((s) => (s.profileId === targetProfileId && change.roles ? { ...s, roles: change.roles } : s));
  if (!after.some((s) => s.roles.some((r) => MANAGER.includes(r)))) {
    return 'The dealership must keep at least one Dealership Owner or Administrator.';
  }
  return null;
}

export function primaryStaffRole(roles: string[]): string {
  return ALLOWED_STAFF_ROLES.find((r) => roles.includes(r)) ?? 'mechanic';
}
