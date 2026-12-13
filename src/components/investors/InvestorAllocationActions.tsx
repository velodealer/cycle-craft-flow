import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { canChangeInvestorAllocation, validInvestorProfitShare } from '@/lib/investorAllocationRules';
import type { InvestorBikeMetric } from '@/lib/investorMetrics';
import { gbp } from '@/lib/gbp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';

export default function InvestorAllocationActions({ metric, investorId }: { metric: InvestorBikeMetric; investorId: string }) {
  const [action, setAction] = useState<'share' | 'remove' | null>(null);
  const [share, setShare] = useState(String(metric.sharePct));
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('manage_investor_bike', {
        _bike_id: metric.bike.id, _investor_id: investorId, _action: action!,
        _profit_share_pct: action === 'share' ? Number(share) : null,
        _expected_share: metric.bike.profit_share_pct,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      setAction(null);
      toast({ title: action === 'share' ? 'Profit split updated' : 'Allocation removed', description: action === 'share' ? 'The investor report has been recalculated.' : 'The bike is back in dealership-owned stock; the investor’s available funds have been updated.' });
    },
  });
  if (!canChangeInvestorAllocation(metric.bike)) return <p className="text-xs text-muted-foreground">Completed investment — locked</p>;
  const start = (next: 'share' | 'remove') => { setShare(String(metric.sharePct)); mutation.reset(); setAction(next); };
  return <>
    <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => start('share')}>Edit profit split</Button><Button type="button" size="sm" variant="outline" onClick={() => start('remove')}>Remove allocation</Button></div>
    <Dialog open={action != null} onOpenChange={open => { if (!open && !mutation.isPending) setAction(null); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{action === 'share' ? 'Edit investor profit split' : 'Remove investor allocation'}</DialogTitle><DialogDescription>{metric.bike.reference ?? `${metric.bike.make} ${metric.bike.model}`}{action === 'share' ? ': update the investor’s percentage of positive net profit after costs and VAT.' : ': return this unsold bike to dealership ownership. The bike is not deleted, and its prices, photos and workflow stage stay unchanged.'}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (!mutation.isPending && (action === 'remove' || validInvestorProfitShare(share))) mutation.mutate(); }}>
          {action === 'share' ? <div className="space-y-2"><Label htmlFor={`investor-share-${metric.bike.id}`}>Investor’s profit share (%)</Label><Input id={`investor-share-${metric.bike.id}`} type="number" min="0" max="100" step="0.01" inputMode="decimal" value={share} disabled={mutation.isPending} onChange={e => setShare(e.target.value)} required /><p className="text-xs text-muted-foreground">Current split: {metric.sharePct}%. Completed sale returns cannot be edited.</p></div> : <p className="rounded-md border p-3 text-sm">This releases {gbp(metric.acquisition)} of purchase cost back into this investor’s available balance, if an opening balance is set. The change stays in bike history.</p>}
          {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error.message} Nothing else needs changing; retry or refresh the report.</p>}
          <DialogFooter><Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setAction(null)}>Cancel</Button><Button type="submit" variant={action === 'remove' ? 'destructive' : 'default'} disabled={mutation.isPending || (action === 'share' && (!validInvestorProfitShare(share) || Number(share) === metric.sharePct))}>{mutation.isPending ? 'Saving…' : action === 'share' ? 'Save profit split' : 'Confirm removal'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
