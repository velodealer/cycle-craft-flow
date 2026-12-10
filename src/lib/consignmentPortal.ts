import { supabase } from '@/integrations/supabase/client';
import type { Agreement, publicBike, publicFault } from '../../supabase/functions/_shared/consignment';
export { portalStage } from '../../supabase/functions/_shared/consignment';
export type { Agreement };
export type PortalFault = ReturnType<typeof publicFault>;
export type ConsignorBike = ReturnType<typeof publicBike> & { faults?: PortalFault[]; spec_parts?: SpecItem[]; spec_submission?: { items: SpecItem[]; status: 'pending' | 'applied' | 'dismissed'; submitted_at: string } | null };
export type SpecItem = { slot: string; brand: string; model: string };
export type PortalSlot = { slot: string; label: string; category_slug: string };
export type PortalData = { owner: { name: string }; dealer: { name: string; email: string | null }; bikes: ConsignorBike[]; portal?: { token: string; enabled: boolean } | null; slots?: PortalSlot[] };
export async function portalRequest<T = PortalData>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('consignor-portal', { body });
  if (error) {
    let message = error.message;
    try { const response = await error.context?.json(); message = response?.error || message; } catch { /* Fall back to transport error. */ }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
export const portalMoney = (n: number | null | undefined) => n == null ? 'Not agreed' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(n);