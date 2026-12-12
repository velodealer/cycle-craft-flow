export const INVESTOR_REPORT_ROLES = ['admin', 'owner', 'accountant'];
export const INVESTOR_MANAGER_ROLES = ['admin', 'owner'];

export function canViewInvestorReports(roles: readonly string[]) {
  return roles.some((role) => INVESTOR_REPORT_ROLES.includes(role));
}

export function canManageInvestors(roles: readonly string[]) {
  return roles.some((role) => INVESTOR_MANAGER_ROLES.includes(role));
}

/** Only investor-only accounts should be redirected away from staff screens. */
export function isInvestorOnly(roles: readonly string[]) {
  return roles.includes('investor') && roles.every(role => role === 'investor');
}
