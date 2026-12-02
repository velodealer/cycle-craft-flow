import { supabase } from '@/integrations/supabase/client';

export interface StaffPerson {
  id: string;
  user_id: string;
  name: string;
  email: string;
  roles: string[];
  created_at: string;
  last_sign_in_at: string | null;
  active: boolean;
}

/** Calls the manage-staff-user function and surfaces its error text. */
export async function staffRequest<T = { ok: true }>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('manage-staff-user', { body });
  if (data?.error) throw new Error(typeof data.error === 'string' ? data.error : 'Please check the details and try again.');
  if (error) {
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      const j = await ctx.json().catch(() => null);
      if (j?.error) throw new Error(typeof j.error === 'string' ? j.error : 'Please check the details and try again.');
    }
    throw error;
  }
  return data as T;
}
