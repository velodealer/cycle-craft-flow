/** Pure staff-role rules shared by screens; server repeats the manager rule in _shared/staff-roles.ts. */
export const STAFF_ROLES = [
  { value: 'owner', label: 'Dealership Owner' },
  { value: 'admin', label: 'Administrator' },
  { value: 'mechanic', label: 'Mechanic' },
  { value: 'detailer', label: 'Detailer' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'customer_service', label: 'Customer Service' },
  { value: 'social_manager', label: 'Social Manager' },
  { value: 'investor', label: 'Investor' },
] as const;

export const MANAGER_ROLES = ['admin', 'owner'];

export function roleLabel(role: string): string {
  return STAFF_ROLES.find((r) => r.value === role)?.label ?? role;
}

export function hasAnyRole(roles: readonly string[] | null | undefined, wanted: readonly string[]): boolean {
  return !!roles && roles.some((r) => wanted.includes(r));
}

/** Mechanics don't see money unless another role they hold may. */
export function hidesFinancials(roles: readonly string[]): boolean {
  return roles.includes('mechanic') && !hasAnyRole(roles, ['admin', 'owner', 'accountant']);
}

/** Order roles so the most senior becomes the primary one kept on the profile. */
export function primaryRole(roles: readonly string[]): string {
  return STAFF_ROLES.find((r) => roles.includes(r.value))?.value ?? 'mechanic';
}
