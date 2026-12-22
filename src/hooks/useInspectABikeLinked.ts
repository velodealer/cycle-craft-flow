import { useQuery } from '@tanstack/react-query';
import { getInspectABikeStatus } from '@/services/inspectabike';
import { useAuth } from '@/hooks/useAuth';

/**
 * Whether this dealership has its own InspectABike account linked.
 * `undefined` while loading; dealerships without one inspect by hand.
 */
export function useInspectABikeLinked(): boolean | undefined {
  const { profile } = useAuth();
  const businessId = (profile as any)?.business_id ?? null;
  const { data } = useQuery({
    queryKey: ['inspectabike-linked', businessId],
    queryFn: async () => { const s = await getInspectABikeStatus(); return s.connected || s.needs_reconnect; },
    enabled: !!businessId,
    staleTime: 5 * 60_000,
  });
  return data;
}
