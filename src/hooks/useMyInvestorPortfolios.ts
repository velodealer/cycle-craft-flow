import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { InvestorMetricBike } from '@/lib/investorMetrics';
import type { InvestorPayout } from '@/lib/investorPayouts';
import type { LegacyImport } from '@/lib/legacyInvestments';

export interface PortfolioBike extends InvestorMetricBike {
  size?: string; listing_description?: string;
  jobs: { title?: string; status?: string; actual_cost: number; estimated_cost: number; completed_at?: string }[];
  parts: { cost_price: number; quantity: number; purchase_vat_treatment?: string }[];
  collections: { status: string; direction: string; created_at: string }[];
  fulfilment: { stage: string; timestamp: string }[];
}
export interface InvestorPortfolio {
  business_id: string; business_name: string; vat_registered: boolean;
  opening_balance: number | null; bikes: PortfolioBike[]; payouts: InvestorPayout[]; legacy: LegacyImport[];
}
export function useMyInvestorPortfolios() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-investor-portfolios', user?.id], enabled: Boolean(user),
    queryFn: async (): Promise<InvestorPortfolio[]> => {
      const { data, error } = await supabase.rpc('my_investor_portfolios');
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as InvestorPortfolio[];
    },
  });
}
