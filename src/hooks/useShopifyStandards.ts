import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { loadShopifyStandards } from '../../supabase/functions/_shared/shopify-data';
import { standardsKey, type ShopifyStandardsSettings } from '../../supabase/functions/_shared/shopify-standards';

export function useShopifyStandards() {
  const { businessId, hasRole } = useAuth();
  const qc = useQueryClient();
  const queryKey = ['shopify-standards', businessId];
  const query = useQuery({ queryKey, enabled: !!businessId, queryFn: () => loadShopifyStandards(supabase, businessId!) });
  const mutation = useMutation({
    mutationFn: async (settings: ShopifyStandardsSettings) => {
      if (!businessId || !hasRole('admin', 'owner')) throw new Error('Only an admin or owner can save Shopify settings.');
      const { error } = await supabase.from('app_settings').upsert({ key: standardsKey(businessId), value: settings as any, business_id: businessId });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  });
  return { ...query, save: mutation.mutateAsync, saving: mutation.isPending, canManage: hasRole('admin', 'owner') };
}
