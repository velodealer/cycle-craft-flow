import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
import BikeThumbnail from '@/components/bike/BikeThumbnail';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAll';
import { investorBikeMetrics, type InvestorMetricBike, type InvestorBikeCosts } from '@/lib/investorMetrics';
import { purchaseVat } from '@/lib/purchaseVat';
import { useVatRegistered } from '@/hooks/useVatRegistered';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';

interface OwnedBike extends InvestorMetricBike {
  totalCost: number;
  partsCost: number;
  jobsCost: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  investorId: string;
  investorName: string;
  /** Opening balance less purchase costs already allocated; null when no balance is set. */
  remainingBalance: number | null;
}

const gbp = (value: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value);
const money = (value: number | null, empty: string) => value == null ? empty : gbp(value);

export default function AllocateBikeDialog({ open, onOpenChange, investorId, investorName, remainingBalance }: Props) {
  const [search, setSearch] = useState('');
  const [bikeId, setBikeId] = useState('');
  const [share, setShare] = useState('50');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();
  const { vatRegistered, loading: vatLoading } = useVatRegistered();
  const bikesQuery = useQuery({
    queryKey: ['allocatable-owned-bikes', vatRegistered],
    enabled: open && !vatLoading,
    queryFn: async (): Promise<OwnedBike[]> => {
      const bikes = await fetchAllRows<InvestorMetricBike>((from, to) => supabase
        .from('bikes')
        .select('id, reference, make, model, year, status, sold_at, asking_price, sale_price, purchase_price, purchase_cost, purchase_price_from_components, component_parts_cost, collection_cost, delivery_cost, profit_share_pct, finance_scheme, purchase_vat_treatment, is_export, intake_date, photos, listing_photos')
        .eq('source', 'owned')
        .is('sold_at', null)
        .not('status', 'in', '(sold,collected,delivered,split_for_parts)')
        .order('created_at', { ascending: false })
        .range(from, to));
      if (!bikes.length) return [];
      const [jobs, parts] = await Promise.all([
        fetchAllRows<{ bike_id: string | null; actual_cost: number | null; estimated_cost: number | null }>((from, to) => supabase.from('jobs').select('bike_id, actual_cost, estimated_cost').not('bike_id', 'is', null).range(from, to)),
        fetchAllRows<{ bike_id: string | null; cost_price: number | null; quantity: number | null; purchase_vat_treatment: string | null }>((from, to) => supabase.from('parts').select('bike_id, cost_price, quantity, purchase_vat_treatment').not('bike_id', 'is', null).range(from, to)),
      ]);
      const costs: Record<string, InvestorBikeCosts> = {};
      for (const job of jobs) {
        if (!job.bike_id) continue;
        const value = costs[job.bike_id] ?? { partsCost: 0, jobsCost: 0 };
        value.jobsCost += Number(job.actual_cost ?? job.estimated_cost ?? 0);
        costs[job.bike_id] = value;
      }
      for (const part of parts) {
        if (!part.bike_id) continue;
        const value = costs[part.bike_id] ?? { partsCost: 0, jobsCost: 0 };
        value.partsCost += purchaseVat(Number(part.cost_price ?? 0), part.purchase_vat_treatment, vatRegistered).netCost * Number(part.quantity ?? 1);
        costs[part.bike_id] = value;
      }
      return bikes.map(bike => {
        const metric = investorBikeMetrics(bike, costs[bike.id], vatRegistered);
        return { ...bike, totalCost: metric.totalCost, partsCost: metric.partsCost, jobsCost: metric.jobsCost };
      });
    },
  });

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setBikeId('');
    setShare('50');
    setError('');
  }, [open]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (bikesQuery.data ?? []).filter((bike) => !term || `${bike.reference ?? ''} ${bike.make} ${bike.model} ${bike.year ?? ''}`.toLowerCase().includes(term));
  }, [bikesQuery.data, search]);

  const selected = (bikesQuery.data ?? []).find((bike) => bike.id === bikeId);
  const balanceAfter = remainingBalance == null || !selected ? null : Math.round((remainingBalance - Number(selected.purchase_price ?? selected.purchase_cost ?? 0)) * 100) / 100;

  const allocate = async (event: React.FormEvent) => {
    event.preventDefault();
    const sharePct = Number(share);
    if (!bikeId) { setError('Choose a bike to allocate.'); return; }
    if (!Number.isFinite(sharePct) || sharePct < 0 || sharePct > 100) { setError('Profit share must be between 0 and 100.'); return; }
    setSaving(true);
    setError('');
    const { error: allocationError } = await supabase.rpc('allocate_bike_to_investor', {
      _bike_id: bikeId,
      _investor_id: investorId,
      _profit_share_pct: sharePct,
    });
    setSaving(false);
    if (allocationError) {
      setError(allocationError.message);
      toast({ title: 'Bike not allocated', description: allocationError.message, variant: 'destructive' });
      return;
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['investor-reports'] }),
      queryClient.invalidateQueries({ queryKey: ['allocatable-owned-bikes'] }),
    ]);
    toast({ title: 'Bike allocated', description: `The bike now belongs to ${investorName}'s investor stock.` });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col overflow-hidden sm:max-w-xl">
        <DialogHeader className="shrink-0">
          <DialogTitle>Allocate a bike</DialogTitle>
          <DialogDescription>Move an unsold bike from dealership-owned stock to {investorName}. Its prices and workflow stage stay unchanged.</DialogDescription>
        </DialogHeader>
        <form onSubmit={allocate} className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1" role="region" aria-label="Allocation details" tabIndex={0}>
          <div className="space-y-2">
            <Label htmlFor="bike-search">Dealership-owned bike</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="bike-search" className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search bike ID, make or model" />
            </div>
            <div className="max-h-64 overflow-y-auto rounded-md border" role="radiogroup" aria-label="Bikes available to allocate">
              {(bikesQuery.isLoading || vatLoading) && <p className="p-4 text-sm text-muted-foreground">Loading available bikes…</p>}
              {bikesQuery.error && <p role="alert" className="p-4 text-sm text-destructive">{bikesQuery.error.message}</p>}
              {!bikesQuery.isLoading && !bikesQuery.error && filtered.length === 0 && <p className="p-4 text-sm text-muted-foreground">No matching dealership-owned unsold bikes.</p>}
              {filtered.map((bike) => (
                <button key={bike.id} type="button" role="radio" aria-checked={bikeId === bike.id} onClick={() => setBikeId(bike.id)} className={`flex w-full items-center gap-3 border-b p-3 text-left last:border-b-0 ${bikeId === bike.id ? 'bg-accent' : 'hover:bg-muted/50'}`}>
                  <BikeThumbnail photos={bike.photos} listingPhotos={bike.listing_photos} alt={`${bike.reference ? `${bike.reference} · ` : ''}${bike.make} ${bike.model}`} className="h-14 w-14 sm:h-16 sm:w-16" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{bike.reference ? `${bike.reference} · ` : ''}{bike.make} {bike.model}</span>
                    <span className="text-xs text-muted-foreground">{bike.year ?? 'Year not recorded'} · Asking {money(bike.asking_price, 'not set')}</span>
                    <span className="block text-xs text-muted-foreground">Acquisition cost {money(bike.purchase_price ?? bike.purchase_cost, 'not recorded')}</span>
                    <span className="block text-xs font-semibold">Total build cost {gbp(bike.totalCost)}</span>
                  </span>
                  <Badge variant="outline">{bike.status.replace(/_/g, ' ')}</Badge>
                </button>
              ))}
            </div>
          </div>
          {selected && <div className="rounded-md border p-3 text-sm space-y-1" aria-label="Selected bike build costs">
            <div className="flex justify-between gap-2"><span>Acquisition cost</span><span>{money(selected.purchase_price ?? selected.purchase_cost, 'not recorded')}</span></div>
            <div className="flex justify-between gap-2"><span>Parts and components</span><span>{gbp(selected.partsCost)}</span></div>
            <div className="flex justify-between gap-2"><span>Labour</span><span>{gbp(selected.jobsCost)}</span></div>
            <div className="flex justify-between gap-2"><span>Collection and delivery</span><span>{gbp(Number(selected.collection_cost ?? 0) + Number(selected.delivery_cost ?? 0))}</span></div>
            <div className="flex justify-between gap-2 border-t pt-1 font-semibold"><span>Total build cost</span><span>{gbp(selected.totalCost)}</span></div>
          </div>}
          <div className="rounded-md border bg-muted/30 p-3 text-sm" aria-live="polite">
            {remainingBalance == null ? (
              <p className="text-muted-foreground">No opening balance set, so the purchase cost can't be taken from a balance yet.</p>
            ) : (
              <>
                <div className="flex justify-between gap-2"><span>Balance available</span><span className="font-medium">{gbp(remainingBalance)}</span></div>
                {selected && <div className="flex justify-between gap-2"><span>Less acquisition cost</span><span className="font-medium">−{gbp(Number(selected.purchase_price ?? selected.purchase_cost ?? 0))}</span></div>}
                {balanceAfter != null && <div className="mt-1 flex justify-between gap-2 border-t pt-1"><span>Balance after allocation</span><span className={`font-semibold ${balanceAfter < 0 ? 'text-destructive' : ''}`}>{gbp(balanceAfter)}</span></div>}
                {balanceAfter != null && balanceAfter < 0 && <p role="alert" className="mt-1 text-xs text-destructive">This bike costs more than {investorName}'s remaining balance.</p>}
              </>
            )}
            <p className="mt-2 text-xs text-muted-foreground">The balance currently deducts acquisition cost only; total build cost includes preparation costs too.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="allocation-share">Investor's profit share (%)</Label>
            <Input id="allocation-share" type="number" min="0" max="100" step="0.01" inputMode="decimal" value={share} onChange={(event) => setShare(event.target.value)} required />
            <p className="text-xs text-muted-foreground">Their percentage of positive net profit after costs and VAT.</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter className="shrink-0 border-t pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving || !bikeId || bikesQuery.isFetching || Boolean(bikesQuery.error)}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Allocate bike</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
