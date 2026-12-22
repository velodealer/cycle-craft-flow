import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { hidesFinancials } from '@/lib/staffRoles';

/** Keeps mechanic-only staff out of financial pages even when they type the URL. */
export default function FinancialAccessGuard({ children }: { children: ReactNode }) {
  const { roles, loading, user } = useAuth();
  if (loading || (user && roles.length === 0)) return null;
  if (hidesFinancials(roles)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
