import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { isInvestorOnly } from "@/lib/investorAccess";

/**
 * Investor-only accounts use their portal. Staff with an additional investor
 * role retain their normal staff routes.
 */
export default function InvestorGuard({ children }: { children: ReactNode }) {
  const { roles, loading, user } = useAuth();
  // Roles arrive just after the session. Fail closed so a mechanic never gets
  // one unrestricted page load (or a flash of financial values) on refresh.
  if (loading || (user && roles.length === 0)) return null;
  if (isInvestorOnly(roles)) {
    return <Navigate to="/investor" replace />;
  }
  return <>{children}</>;
}
