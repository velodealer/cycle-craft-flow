import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from './fetchAll';

/** Invoice retries enumerate every acquired item; a saved sale is never replayed. */
export async function syncExchangePurchases(invoiceId: string, scope: 'all' | 'parts' = 'all', provider?: 'quickbooks' | 'xero'): Promise<string[]> {
  const notes: string[] = [];
  try {
    const tables = scope === 'parts' ? ['parts'] as const : ['parts', 'bikes'] as const;
    for (const table of tables) {
      const items = await fetchAllRows<{ id: string }>((from, to) => supabase.from(table).select('id').eq('part_exchange_invoice_id', invoiceId).order('id').range(from, to) as any);
      for (const item of items) for (const service of provider ? [provider] : ['quickbooks', 'xero']) {
        const { data, error } = await supabase.functions.invoke(`${service}-sync-purchase`, { body: { [table === 'parts' ? 'part_id' : 'bike_id']: item.id } });
        if (error || data?.error) {
          let detail = data?.error || error?.message || 'Stock posting failed';
          try { const body = await (error as any)?.context?.clone().json(); if (typeof body?.error === 'string') detail = body.error; } catch { /* retain returned message */ }
          notes.push(`Sale saved, but ${service === 'quickbooks' ? 'QuickBooks' : 'Xero'} could not post an incoming ${table === 'parts' ? 'part' : 'bike'}: ${detail}`);
          await supabase.from('invoices').update(service === 'quickbooks' ? { sync_status: 'failed', sync_error: `Incoming stock: ${detail}` } : { xero_sync_status: 'failed', xero_sync_error: `Incoming stock: ${detail}` }).eq('id', invoiceId).neq('status', 'paid').neq('status', 'cancelled');
        }
      }
    }
  } catch (error) { notes.push(`Sale saved, but incoming stock postings could not be loaded: ${(error as Error).message}`); }
  return notes;
}