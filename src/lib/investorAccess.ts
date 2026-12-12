export const INVESTOR_REPORT_ROLES = ['admin', 'owner', 'accountant'];
export const INVESTOR_MANAGER_ROLES = ['admin', 'owner'];

export function canViewInvestorReports(roles: readonly string[]) {
  return roles.some((role) => INVESTOR_REPORT_ROLES.includes(role));
}

export function canManageInvestors(roles: readonly string[]) {
  return roles.some((role) => INVESTOR_MANAGER_ROLES.includes(role));
}
