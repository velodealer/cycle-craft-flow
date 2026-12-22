import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { bikeListPriceSummary, bikePriceEditPayload, canEditBikeAcquisition, type BikePriceRecord, type BikePriceDraft } from '@/lib/bikeListPrices';
import type { InvestorBikeCosts } from '@/lib/investorMetrics';
import { gbp } from '@/lib/gbp';
import { logActivity, priceChangeSummaries } from '@/lib/activity';
import { useAuth } from '@/hooks/useAuth';
import { hidesFinancials } from '@/lib/staffRoles';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';

export default function BikeListPrices({ bike, costs, vatRegistered, loading, unavailable, onSaved }: {
  bike: BikePriceRecord; costs?: InvestorBikeCosts; vatRegistered: boolean; loading: boolean; unavailable: boolean; onSaved: () => Promise<void>;
}) {
  const { hasRole, profile, roles } = useAuth();
  const financialsHidden = hidesFinancials(roles);
  const canSeeCosts = hasRole('admin', 'owner', 'accountant');
  const canEdit = !financialsHidden && hasRole('admin', 'owner', 'accountant', 'customer_service');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BikePriceDraft>({ asking_price: '', purchase_price: '', sale_price: '' });
  const queryClient = useQueryClient();
  const summary = bikeListPriceSummary(bike, costs, vatRegistered);
  const showSold = !financialsHidden && (summary.sold || bike.sale_price != null);
  const format = (value: number | null) => value == null ? '—' : gbp(Number(value));
  const financial = (value: number | null) => loading ? '…' : unavailable ? 'Unavailable' : format(value);
  const mutation = useMutation({
    mutationFn: async () => {
      const patch = bikePriceEditPayload(bike, draft, canSeeCosts);
      if (!Object.keys(patch).length) return patch;
      const { data, error } = await supabase.from('bikes').update(patch).eq('id', bike.id).select('id');
      if (error) throw new Error(error.message);
      if (!data?.length) throw new Error('The bike was not updated. Refresh and try again.');
      for (const change of priceChangeSummaries({ purchase_price: bike.purchase_price, asking_price: bike.asking_price, sale_price: bike.sale_price }, patch, Object.fromEntries(Object.keys(patch).map(field => [field, field === 'purchase_price' ? 'Purchase price' : field === 'asking_price' ? 'Asking price' : 'Sale price'])))) {
        logActivity(bike.id, { kind: 'price_change', action: change.field, summary: change.summary, detail: { from: change.from, to: change.to }, actorId: profile?.id });
      }
      return patch;
    },
    onSuccess: async () => {
      await Promise.all([onSaved(), queryClient.invalidateQueries({ queryKey: ['investor-reports'] })]);
      setEditing(false);
      toast({ title: 'Prices updated' });
    },
  });
  const begin = () => {
    setDraft({ asking_price: bike.asking_price == null ? '' : String(bike.asking_price), purchase_price: bike.purchase_price == null ? '' : String(bike.purchase_price), sale_price: bike.sale_price == null ? '' : String(bike.sale_price) });
    mutation.reset(); setEditing(true);
  };
  return <div className="min-w-0 space-y-1 text-sm tabular-nums" aria-label={`Prices for ${bike.reference ?? `${bike.make} ${bike.model}`}`}>
    <div className="flex flex-wrap justify-between gap-x-2"><span className="text-muted-foreground">Ask</span><span>{format(bike.asking_price)}</span></div>
    {canSeeCosts && <><div className="flex flex-wrap justify-between gap-x-2"><span className="text-muted-foreground" title="Acquisition, parts, labour, collection and delivery">Cost</span><span>{financial(summary.totalCost)}</span></div><div className="flex flex-wrap justify-between gap-x-2"><span className="text-muted-foreground" title={summary.sold ? 'Realised net profit after VAT' : 'Estimated net profit after VAT'}>Profit{summary.sold ? '' : ' (est.)'}</span><span className={!loading && !unavailable && summary.profit != null && summary.profit < 0 ? 'text-destructive' : 'font-medium'}>{financial(summary.profit)}</span></div></>}
    {showSold && <div className="flex flex-wrap justify-between gap-x-2"><span className="text-muted-foreground">Sold</span><span>{format(bike.sale_price)}</span></div>}
    {canEdit && !editing && <Button type="button" variant="ghost" size="sm" className="h-7 px-1 text-xs" onClick={begin}>Edit prices</Button>}
    {editing && <form className="space-y-2 rounded-md border bg-muted/20 p-2 text-left" onSubmit={e => { e.preventDefault(); if (!mutation.isPending) mutation.mutate(); }}>
      <div><Label className="text-xs" htmlFor={`ask-${bike.id}`}>Asking price (£)</Label><Input id={`ask-${bike.id}`} type="number" min="0" step="0.01" inputMode="decimal" value={draft.asking_price} disabled={mutation.isPending} onChange={e => setDraft({ ...draft, asking_price: e.target.value })} className="h-8" /></div>
      {canSeeCosts && <div><Label className="text-xs" htmlFor={`purchase-${bike.id}`}>Acquisition cost (£)</Label><Input id={`purchase-${bike.id}`} type="number" min="0" step="0.01" inputMode="decimal" value={draft.purchase_price} disabled={mutation.isPending || !canEditBikeAcquisition(bike)} onChange={e => setDraft({ ...draft, purchase_price: e.target.value })} className="h-8" /><p className="mt-1 text-xs text-muted-foreground">{!canEditBikeAcquisition(bike) ? 'Calculated from consignment terms or component build costs.' : 'Total cost also includes parts, labour and logistics.'}</p></div>}
      {showSold && <div><Label className="text-xs" htmlFor={`sale-${bike.id}`}>Sold price (£)</Label><Input id={`sale-${bike.id}`} type="number" min="0" step="0.01" inputMode="decimal" value={draft.sale_price} disabled={mutation.isPending} onChange={e => setDraft({ ...draft, sale_price: e.target.value })} className="h-8" /><p className="mt-1 text-xs text-muted-foreground">Unpaid invoices update automatically; paid invoices stay unchanged.</p></div>}
      {mutation.error && <p role="alert" className="text-xs text-destructive">{mutation.error.message}</p>}
      <div className="flex flex-wrap gap-1"><Button type="submit" size="sm" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save prices'}</Button><Button type="button" variant="ghost" size="sm" disabled={mutation.isPending} onClick={() => setEditing(false)}>Cancel</Button></div>
    </form>}
  </div>;
}
