import { type InvestorPayout } from '@/lib/investorPayouts';
import { type LegacyImport } from '@/lib/legacyInvestments';
import { purchaseVat } from '@/lib/purchaseVat';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAll';
import { summariseInvestor, type InvestorBikeCosts, type InvestorMetricBike, type InvestorSummary } from '@/lib/investorMetrics';
import { useAuth } from '@/hooks/useAuth';
import { useVatRegistered } from '@/hooks/useVatRegistered';
import { INVESTOR_REPORT_ROLES } from '@/lib/investorAccess';
import { loadInvestorDirectory } from '@/lib/investorDirectory';

export interface InvestorDirectoryProfile {
  user_id: string;
  name: string;
  email: string;
}

export interface InvestorAccount {
  investor_id: string;
  opening_balance: number;
  notes: string | null;
  updated_at: string;
}

export interface InvestorReport extends InvestorSummary {
  investor: InvestorDirectoryProfile;
  account: InvestorAccount | null;
  openingBalance: number | null;
  isActive: boolean;
}

const BIKE_SELECT = 'id, investor_id, reference, make, model, year, status, sold_at, purchase_date, purchase_price, purchase_cost, purchase_price_from_components, component_parts_cost, asking_price, sale_price, collection_cost, delivery_cost, profit_share_pct, finance_scheme, purchase_vat_treatment, is_export, intake_date, photos, listing_photos';

export function useInvestorReports() {
  const { businessId, hasRole } = useAuth();
  const { vatRegistered, loading: vatLoading } = useVatRegistered();
  const allowed = hasRole(...INVESTOR_REPORT_ROLES);

  return useQuery({
    queryKey: ['investor-reports', businessId, vatRegistered],
    enabled: Boolean(businessId) && allowed && !vatLoading,
    queryFn: async (): Promise<InvestorReport[]> => {
      const [investors, accounts, bikes, jobs, parts, legacyImports, payouts, statuses] = await Promise.all([
        loadInvestorDirectory(),
        fetchAllRows<InvestorAccount>((from, to) => supabase
          .from('investor_accounts')
          .select('investor_id, opening_balance, notes, updated_at')
          .range(from, to)),
        fetchAllRows<InvestorMetricBike>((from, to) => supabase
          .from('bikes')
          .select(BIKE_SELECT)
          .eq('source', 'investor')
          .order('intake_date', { ascending: false })
          .range(from, to)),
        fetchAllRows<{ bike_id: string | null; actual_cost: number | null; estimated_cost: number | null }>((from, to) => supabase
          .from('jobs')
          .select('bike_id, actual_cost, estimated_cost')
          .not('bike_id', 'is', null)
          .range(from, to)),
        fetchAllRows<{ bike_id: string | null; cost_price: number | null; quantity: number | null; purchase_vat_treatment?: string | null }>((from, to) => supabase
          .from('parts')
          .select('bike_id, cost_price, quantity, purchase_vat_treatment')
          .not('bike_id', 'is', null)
          .range(from, to)),
        fetchAllRows<LegacyImport>((from, to) => supabase.from('investor_legacy_imports').select('id, investor_id, source_name, entries, removed_indices, balance_adjustment, created_at').order('created_at', { ascending: false }).order('id').range(from, to).returns<LegacyImport[]>()),
        fetchAllRows<InvestorPayout>((from, to) => supabase.from('investor_payouts').select('id, investor_id, amount, paid_on, note, created_at').order('paid_on', { ascending: false }).order('id').range(from, to)),
        fetchAllRows<{ investor_id: string; is_active: boolean }>((from, to) => supabase.from('investor_status').select('investor_id, is_active').order('investor_id').range(from, to)),
      ]);

      const costsByBike: Record<string, InvestorBikeCosts> = {};
      for (const job of jobs) {
        if (!job.bike_id) continue;
        const costs = costsByBike[job.bike_id] ?? { partsCost: 0, jobsCost: 0 };
        costs.jobsCost += Number(job.actual_cost ?? job.estimated_cost ?? 0);
        costsByBike[job.bike_id] = costs;
      }
      for (const part of parts) {
        if (!part.bike_id) continue;
        const costs = costsByBike[part.bike_id] ?? { partsCost: 0, jobsCost: 0 };
        costs.partsCost += purchaseVat(Number(part.cost_price ?? 0), part.purchase_vat_treatment, vatRegistered).netCost * Number(part.quantity ?? 1);
        costsByBike[part.bike_id] = costs;
      }

      return investors.map((investor) => {
        const account = accounts.find((item) => item.investor_id === investor.user_id) ?? null;
        const openingBalance = account == null ? null : Number(account.opening_balance);
        const investorBikes = bikes.filter((bike) => (bike as InvestorMetricBike & { investor_id?: string }).investor_id === investor.user_id);
        return {
          investor,
          isActive: statuses.find(status => status.investor_id === investor.user_id)?.is_active ?? true,
          account,
          openingBalance,
          ...summariseInvestor(investorBikes, costsByBike, openingBalance, vatRegistered, legacyImports.filter(i => i.investor_id === investor.user_id), payouts.filter(p => p.investor_id === investor.user_id)),
        };
      });
    },
  });
}
