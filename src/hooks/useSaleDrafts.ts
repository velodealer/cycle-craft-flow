import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

/** Batch the current page only; do not pull buyer details into stock/marketplace lists. */
export function useSaleDrafts(bikeIds: string[]) {
  const { businessId, hasRole } = useAuth();
  const ids = [...bikeIds].sort();
  return useQuery({
    queryKey: ['sale-drafts', businessId, ids],
    enabled: ids.length > 0 && hasRole('admin', 'owner', 'accountant'),
    queryFn: async () => {
      const { data, error } = await supabase.from('sale_drafts').select('bike_id, updated_at').in('bike_id', ids);
      if (error) throw error;
      return new Set((data ?? []).map((draft) => draft.bike_id));
    },
  });
}