import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from './fetchAll';

export interface DirectoryInvestor {
  user_id: string;
  name: string;
  email: string;
}

/** Server resolves all roles and tenant scope; never infer membership from primary role. */
export function loadInvestorDirectory(): Promise<DirectoryInvestor[]> {
  return fetchAllRows<DirectoryInvestor>((from, to) =>
    supabase.rpc('dealership_investors').range(from, to),
  );
}