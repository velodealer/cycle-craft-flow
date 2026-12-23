import { bikeTrackingAgeLabel } from '@/lib/purchaseAge';
import BikeListPrices from '@/components/bike/BikeListPrices';
import { preparationCosts, type BikePriceRecord, type PricePart, type PriceJob } from '@/lib/bikeListPrices';
import { type InvestorBikeCosts } from '@/lib/investorMetrics';
import { useAuth } from '@/hooks/useAuth';
import { useVatRegistered } from '@/hooks/useVatRegistered';
import SaleDraftActions from '@/components/bike/SaleDraftActions';
import { useSaleDrafts } from '@/hooks/useSaleDrafts';
import { useDebounce } from '@/hooks/useDebounce';
import { Checkbox } from '@/components/ui/checkbox';
import PrintLabelsButton from '@/components/bike/PrintLabelsButton';
import { withoutDemo } from '@/lib/walkthroughRules';
import DemoBadge from '@/components/DemoBadge';
import { useLabelSelection } from '@/hooks/useLabelSelection';
import { bikeRef } from '@/lib/bikeReference';
import { useState, useEffect, useMemo } from 'react';
import { inRange, matchesMissing, buyPrice, sellPrice, type MissingField } from '@/lib/bikeListFilters';
import { fetchAllRows } from '@/lib/fetchAll';
import { bikeStatusFilter, DEFAULT_BIKE_STATUS_FILTER } from '@/lib/bikeStockFilter';
import { bikeOwnershipSummary, combinedBikeOwnershipSummary } from '@/lib/bikeOwnershipSummary';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Search, Plus, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import BikeThumbnail from '@/components/bike/BikeThumbnail';
import LocationSelect from '@/components/bike/LocationSelect';
import { ListCard, ListCardRow, ListEmpty } from '@/components/ui/list-card';
import { useStorageBays } from '@/hooks/useStorageBays';
import { StageFlap } from '@/components/velo/StageFlap';
import { hidesFinancials } from '@/lib/staffRoles';

interface Bike extends BikePriceRecord {
  id: string;
  reference: string | null;
  make: string;
  model: string;
  year: number | null;
  status: string;
  source: string;
  asking_price: number | null;
  purchase_price: number | null;
  purchase_cost: number | null;
  sale_price: number | null;
  created_at: string;
  photos: string[] | null;
  listing_photos: string[] | null;
  storage_bay_id: string | null;
  frame_number: string | null;
  serial_number?: string | null;
  size?: string | null;
  purchase_date?: string | null;
  consigned_on?: string | null;
}

// Sizes are stored as free text in mixed formats ("54cm", "54", "M - 54", "Large").
// Reduce each to a canonical key so equivalent formats group together:
// frame sizes match on their two-digit number, letter sizes on their letter/word form.
const canonicalSize = (raw: string | null | undefined): string | null => {
  const s = (raw || '').toLowerCase().trim();
  if (!s) return null;
  const num = s.match(/\d{2}/);
  if (num) return `num:${num[0]}`;
  if (/3xs|xxxs/.test(s)) return 'l:3xs';
  if (/2xs|xxs/.test(s)) return 'l:2xs';
  if (/\bxs\b|extra small|x-small/.test(s)) return 'l:xs';
  if (/\bs\b|small/.test(s)) return 'l:s';
  if (/\bm\b|medium/.test(s)) return 'l:m';
  if (/2xl|xxl/.test(s)) return 'l:2xl';
  if (/\bxl\b|x-large|extra large/.test(s)) return 'l:xl';
  if (/\bl\b|\blg\b|large/.test(s)) return 'l:l';
  return `raw:${s}`;
};


interface BikeListProps {
  onEdit: (bike: Bike) => void;
  onAdd: () => void;
}

export default function BikeList({ onEdit, onAdd }: BikeListProps) {
  const PAGE_SIZE = 25;
  const bikeHref = (id: string) => `/bikes/${id}`;
  const openInNewTab = (bike: Bike) => {
    window.open(bikeHref(bike.id), '_blank', 'noopener');
  };
  // Plain click navigates in-app; Cmd/Ctrl/Shift/Alt clicks and middle-click fall
  // through to the browser so the link can be opened in a new tab natively.
  const handleTitleClick = (e: React.MouseEvent, bike: Bike) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onEdit(bike);
  };
  const [bikes, setBikes] = useState<Bike[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const searchTerm = useDebounce(searchInput, 200);
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || DEFAULT_BIKE_STATUS_FILTER;
  const setStatusFilter = (status: string) => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    next.set('status', status);
    return next;
  });
  const [sourceFilter, setSourceFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [sizeFilter, setSizeFilter] = useState('all');
  const [missingFilter, setMissingFilter] = useState<MissingField>('all');
  const [buyMin, setBuyMin] = useState('');
  const [buyMax, setBuyMax] = useState('');
  const [sellMin, setSellMin] = useState('');
  const [sellMax, setSellMax] = useState('');
  const [page, setPage] = useState(1);
  const { bays } = useStorageBays();
  const { hasRole, roles } = useAuth();
  const financialsHidden = hidesFinancials(roles);
  const canSeeCosts = hasRole('admin', 'owner', 'accountant');
  const { vatRegistered, loading: vatLoading } = useVatRegistered();
  const [costsByBike, setCostsByBike] = useState<Record<string, InvestorBikeCosts>>({});
  const [exportBikeIds, setExportBikeIds] = useState<Set<string>>(new Set());
  const [pricesLoading, setPricesLoading] = useState(true);
  const [pricesError, setPricesError] = useState('');

  const loadBikes = async () => {
    try {
      const data = await fetchAllRows<Bike>((from, to) => {
        let query = (supabase.from('bikes') as any)
          .select(financialsHidden
            ? 'id, is_demo, reference, make, model, year, status, source, asking_price, created_at, photos, listing_photos, storage_bay_id, frame_number, serial_number, size, colour, purchase_date, consigned_on, sold_at, intake_date'
            : 'id, is_demo, reference, make, model, year, status, source, asking_price, purchase_price, purchase_cost, sale_price, created_at, photos, listing_photos, storage_bay_id, frame_number, serial_number, size, colour, purchase_date, consigned_on, sold_at, purchase_price_from_components, component_parts_cost, collection_cost, delivery_cost, profit_share_pct, finance_scheme, purchase_vat_treatment, is_export, intake_date')
          .order('created_at', { ascending: false })
          .order('id');
        const filter = bikeStatusFilter(statusFilter);
        if (filter.unsoldOnly) query = query.is('sold_at', null).not('status', 'in', filter.excludedStatuses!);
        if (filter.exactStatus) query = query.eq('status', filter.exactStatus as any);
        if (sourceFilter !== 'all') query = query.eq('source', sourceFilter as any);
        return query.range(from, to) as any;
      });
      setBikes(data);
      if (canSeeCosts) {
        setPricesLoading(true);
        setPricesError('');
        try {
          const [parts, jobs, exports] = data.length ? await Promise.all([
            fetchAllRows<PricePart>((from, to) => supabase.from('parts').select('bike_id, cost_price, quantity, purchase_vat_treatment').not('bike_id', 'is', null).order('id').range(from, to)),
            fetchAllRows<PriceJob>((from, to) => supabase.from('jobs').select('bike_id, actual_cost, estimated_cost').not('bike_id', 'is', null).order('id').range(from, to)),
            fetchAllRows<{ bike_id: string | null }>((from, to) => supabase.from('invoices').select('bike_id').eq('type', 'sale').eq('is_export', true).neq('status', 'cancelled').not('bike_id', 'is', null).order('id').range(from, to)),
          ]) : [[], [], []];
          setCostsByBike(preparationCosts(parts, jobs, vatRegistered));
          setExportBikeIds(new Set(exports.flatMap(invoice => invoice.bike_id ? [invoice.bike_id] : [])));
        } catch (error: unknown) {
          setPricesError(error instanceof Error ? error.message : 'Could not load bike costs.');
        } finally { setPricesLoading(false); }
      } else { setPricesLoading(false); }
    } catch (error: any) {
      toast({
        title: 'Error loading bikes',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!canSeeCosts || !vatLoading) loadBikes();
  }, [statusFilter, sourceFilter, canSeeCosts, financialsHidden, vatRegistered, vatLoading]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, statusFilter, sourceFilter, locationFilter, sizeFilter, missingFilter, buyMin, buyMax, sellMin, sellMax]);

  const bayName = (id: string | null) => {
    if (!id) return null;
    const bay = bays.find((b) => b.id === id);
    if (!bay) return null;
    return bay.zone ? `${bay.zone} · ${bay.name}` : bay.name;
  };

  const sizeOptions = useMemo(() => {
    const byKey = new Map<string, { label: string; count: number }>();
    bikes.forEach((b) => {
      const raw = (b.size || '').trim();
      if (!raw) return;
      const key = canonicalSize(raw);
      if (!key) return;
      const existing = byKey.get(key);
      if (existing) existing.count += 1;
      else byKey.set(key, { label: raw, count: 1 });
    });
    return Array.from(byKey.entries())
      .map(([key, v]) => ({ key, label: v.label, count: v.count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [bikes]);

  const filteredBikes = bikes.filter((bike) => {
    if (financialsHidden && (missingFilter === 'purchase_price' || buyMin || buyMax || sellMin || sellMax)) return false;
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      searchTerm === '' ||
      bike.make.toLowerCase().includes(term) ||
      bike.model.toLowerCase().includes(term) ||
      bike.id.toLowerCase().includes(term) ||
      `${bike.make} ${bike.model}`.toLowerCase().includes(term) ||
      bike.frame_number?.toLowerCase().includes(term) ||
      (bike as any).serial_number?.toLowerCase().includes(term) ||
      (bike as any).reference?.toLowerCase().includes(term);

    const matchesLocation =
      locationFilter === 'all' ||
      (locationFilter === 'unassigned' ? !bike.storage_bay_id : bike.storage_bay_id === locationFilter);

    const matchesSize =
      sizeFilter === 'all' ||
      (sizeFilter === 'none'
        ? !(bike.size || '').trim()
        : canonicalSize(bike.size) === sizeFilter);

    return matchesSearch && matchesLocation && matchesSize
      && matchesMissing(bike, missingFilter)
      && inRange(buyPrice(bike), buyMin, buyMax)
      && inRange(sellPrice(bike), sellMin, sellMax);
  });

  // The walkthrough's demo bikes are shown in the list but never counted in any total.
  const ownershipGroups = bikeOwnershipSummary(withoutDemo(filteredBikes as any[]) as typeof filteredBikes);
  const ownershipSummary = [combinedBikeOwnershipSummary(ownershipGroups), ...ownershipGroups];
  const formatValue = (value: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value);
  const pageCount = Math.max(1, Math.ceil(filteredBikes.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleBikes = filteredBikes.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const saleDrafts = useSaleDrafts(visibleBikes.map((bike) => bike.id));
  const draftActions = (bike: Bike) => saleDrafts.data?.has(bike.id)
    ? <SaleDraftActions bikeId={bike.id} onChanged={() => { saleDrafts.refetch(); loadBikes(); }} /> : null;

  const labelSel = useLabelSelection(filteredBikes.map((b: any) => b.id));

  const handleLocationChange = (bikeId: string, bayId: string | null) => {
    setBikes((prev) => prev.map((b) => (b.id === bikeId ? { ...b, storage_bay_id: bayId } : b)));
  };

  const prices = (bike: Bike) => <BikeListPrices bike={{ ...bike, is_export: Boolean(bike.is_export) || exportBikeIds.has(bike.id) }} costs={costsByBike[bike.id]} vatRegistered={vatRegistered} loading={pricesLoading || vatLoading} unavailable={Boolean(pricesError)} onSaved={loadBikes} />;

  const getStatusBadge = (status: string) => <StageFlap stage={status} />;

  const getSourceBadge = (source: string) => {
    const label = source === 'owned' ? 'Owned' : source === 'investor' ? 'Investor' : 'Consignment';
    const variant: 'default' | 'outline' | 'secondary' = source === 'owned' ? 'default' : source === 'investor' ? 'secondary' : 'outline';
    return <Badge variant={variant}>{label}</Badge>;
  };

  if (loading) {
    return <div className="flex justify-center p-8">Loading bikes...</div>;
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
          <CardTitle>Bikes ({filteredBikes.length})</CardTitle>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox checked={labelSel.allSelected} onCheckedChange={labelSel.toggleAll} />
              Select all
            </label>
            <PrintLabelsButton bikes={filteredBikes as any} selectedIds={labelSel.selected} />
          </div>
          <Button onClick={onAdd} className="w-full sm:w-auto" data-tour="add-bike">
            <Plus className="h-4 w-4 mr-2" />
            Add Bike
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <section aria-label="Bike ownership summary" className="mb-6 space-y-2">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {ownershipSummary.map((group) => (
              <section key={group.source} aria-label={group.label} className="rounded-lg border bg-muted/30 p-4">
                <h3 className="text-sm font-medium text-muted-foreground">{group.label}</h3>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{group.count} <span className="text-sm font-normal text-muted-foreground">{group.count === 1 ? 'bike' : 'bikes'}</span></p>
                <dl className="mt-3 space-y-2">
                  {!financialsHidden && <div>
                    <dt className="text-xs text-muted-foreground">Total purchase cost</dt>
                    <dd className="text-lg font-semibold tabular-nums">{formatValue(group.purchaseValue)}</dd>
                  </div>}
                  <div>
                    <dt className="text-xs text-muted-foreground">Total asking value</dt>
                    <dd className="text-lg font-semibold tabular-nums">{formatValue(group.value)}</dd>
                  </div>
                </dl>
                {!financialsHidden && group.source === 'customer_consignment' && <p className="mt-2 text-xs text-muted-foreground">Cost price = asking price − all bike costs − agreed commission.</p>}
                {!financialsHidden && group.missingPurchaseCount > 0 && <p className="mt-2 text-xs text-muted-foreground">{group.missingPurchaseCount} {group.missingPurchaseCount === 1 ? 'bike has' : 'bikes have'} no purchase cost</p>}
                {group.unpricedCount > 0 && <p className="mt-2 text-xs text-muted-foreground">{group.unpricedCount} {group.unpricedCount === 1 ? 'bike has' : 'bikes have'} no asking price</p>}
              </section>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Totals cover all bikes matching your filters, across every page.</p>
        </section>
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <div className="relative sm:col-span-2 xl:col-span-2">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search bike ID, make, model or serial"
              aria-label="Search bikes"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="intake">Intake</SelectItem>
              <SelectItem value="cleaning">Cleaning</SelectItem>
              <SelectItem value="inspection">Inspection</SelectItem>
              <SelectItem value="pending_approval">Awaiting Approval</SelectItem>
              <SelectItem value="repair">Repair</SelectItem>
              <SelectItem value="ready">Ready for Sale</SelectItem>
              <SelectItem value="listed">Listed</SelectItem>
              <SelectItem value="in_stock">In stock</SelectItem>
              <SelectItem value="sold">Sold</SelectItem>
              <SelectItem value="delivered">Delivered</SelectItem>
              <SelectItem value="collected">Collected</SelectItem>
              <SelectItem value="split_for_parts">Archived — split for parts</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Filter by source" />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              <SelectItem value="all">All Sources</SelectItem>
              <SelectItem value="owned">Owned</SelectItem>
              <SelectItem value="customer_consignment">Consignment</SelectItem>
              <SelectItem value="investor">Investor</SelectItem>
            </SelectContent>
          </Select>
          <Select value={locationFilter} onValueChange={setLocationFilter}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Filter by location" />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              <SelectItem value="all">All Locations</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {bays.map((bay) => (
                <SelectItem key={bay.id} value={bay.id}>
                  {bay.zone ? `${bay.zone} · ${bay.name}` : bay.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sizeFilter} onValueChange={setSizeFilter}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Filter by size" />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              <SelectItem value="all">All Sizes</SelectItem>
              <SelectItem value="none">Not recorded</SelectItem>
              {sizeOptions.map((opt) => (
                <SelectItem key={opt.key} value={opt.key}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={missingFilter} onValueChange={(v) => setMissingFilter(v as MissingField)}>
            <SelectTrigger className="w-full" aria-label="Missing details">
              <SelectValue placeholder="Missing details" />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              <SelectItem value="all">Any details</SelectItem>
              <SelectItem value="any">Missing anything</SelectItem>
              <SelectItem value="purchase_date">Missing purchase date</SelectItem>
              {!financialsHidden && <SelectItem value="purchase_price">Missing purchase price</SelectItem>}
              <SelectItem value="asking_price">Missing asking price</SelectItem>
              <SelectItem value="photos">Missing photos</SelectItem>
              <SelectItem value="serial">Missing serial number</SelectItem>
              <SelectItem value="size">Missing size</SelectItem>
            </SelectContent>
          </Select>
          {!financialsHidden && <>
          <fieldset className="grid grid-cols-2 gap-2 sm:col-span-1 xl:col-span-2">
            <legend className="sr-only">Buy price range</legend>
            <Input type="number" inputMode="decimal" min="0" aria-label="Buy price from (£)" placeholder="Buy £ from" value={buyMin} onChange={(e) => setBuyMin(e.target.value)} />
            <Input type="number" inputMode="decimal" min="0" aria-label="Buy price to (£)" placeholder="Buy £ to" value={buyMax} onChange={(e) => setBuyMax(e.target.value)} />
          </fieldset>
          <fieldset className="grid grid-cols-2 gap-2 sm:col-span-1 xl:col-span-2">
            <legend className="sr-only">Sell price range</legend>
            <Input type="number" inputMode="decimal" min="0" aria-label="Sell price from (£)" placeholder="Sell £ from" value={sellMin} onChange={(e) => setSellMin(e.target.value)} />
            <Input type="number" inputMode="decimal" min="0" aria-label="Sell price to (£)" placeholder="Sell £ to" value={sellMax} onChange={(e) => setSellMax(e.target.value)} />
          </fieldset>
          </>}
          {(missingFilter !== 'all' || buyMin || buyMax || sellMin || sellMax || searchInput || sourceFilter !== 'all' || locationFilter !== 'all' || sizeFilter !== 'all') && (
            <Button variant="ghost" className="w-full" onClick={() => { setMissingFilter('all'); setBuyMin(''); setBuyMax(''); setSellMin(''); setSellMax(''); setSearchInput(''); setSourceFilter('all'); setLocationFilter('all'); setSizeFilter('all'); }}>Clear filters</Button>
          )}
        </div>

        {!financialsHidden && pricesError && <div role="alert" className="mb-3 text-sm text-destructive">Cost and profit are unavailable; asking and sold prices are still shown. <Button size="sm" variant="outline" onClick={loadBikes}>Retry prices</Button></div>}
        {saleDrafts.isError && <p className="mb-3 text-sm text-destructive">Sale drafts could not be loaded. <Button size="sm" variant="outline" onClick={() => saleDrafts.refetch()}>Retry sale drafts</Button></p>}
        {/* Mobile cards */}
        <div className="space-y-3 md:hidden">
          {filteredBikes.length === 0 ? (
            <ListEmpty message="No bikes found" />
          ) : (
            visibleBikes.map((bike) => (
              <ListCard key={bike.id}>
                <div className="flex gap-3">
                  <Checkbox
                    className="mt-1"
                    checked={labelSel.selected.has(bike.id)}
                    onCheckedChange={() => labelSel.toggle(bike.id)}
                  />
                   <button type="button" className="shrink-0" onClick={() => onEdit(bike)} aria-label={`Open ${bike.make} ${bike.model}`}>
                     <BikeThumbnail photos={bike.photos} listingPhotos={(bike as any).listing_photos} alt={`${bike.make} ${bike.model}`} className="h-20 w-20" />
                   </button>
                  <div className="min-w-0 flex-1 space-y-2">
                   <div className="flex min-w-0 items-start gap-1">
                     <a href={bikeHref(bike.id)} onClick={(e) => handleTitleClick(e, bike)} className="block text-left font-semibold leading-tight break-words hover:underline">
                      {bike.make} {bike.model}
                      {bike.year ? <span className="text-muted-foreground"> · {bike.year}</span> : null}
                     </a>
                     <DemoBadge show={(bike as any).is_demo === true} />
                     <button
                       type="button"
                       aria-label={`Open ${bike.make} ${bike.model} in a new tab`}
                       title="Open in new tab"
                       className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                       onClick={() => openInNewTab(bike)}
                     >
                       <ExternalLink className="h-3.5 w-3.5" />
                     </button>
                   </div>
                    <div className="id-text">{bikeRef(bike as any)}</div>
                    <p className="text-xs text-muted-foreground">{bikeTrackingAgeLabel(bike)}</p>
                    <div className="flex flex-wrap gap-2">
                      {getStatusBadge(bike.status)}
                      {getSourceBadge(bike.source)}
                      <Badge variant="outline">{bayName(bike.storage_bay_id) || 'Unassigned'}</Badge>
                    </div>
                  </div>
                </div>

                {prices(bike)}
                {draftActions(bike)}
                <ListCardRow label="Added" value={new Date(bike.created_at).toLocaleDateString()} />

                <div className="space-y-1">
                  <span className="text-xs text-muted-foreground">Location</span>
                  <LocationSelect
                    bikeId={bike.id}
                    value={bike.storage_bay_id}
                    onChange={(bayId) => handleLocationChange(bike.id, bayId)}
                    size="sm"
                  />
                </div>

              </ListCard>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden lg:block rounded-md border overflow-hidden">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-10"></TableHead>
                <TableHead className="w-[38%]">Bike</TableHead>
                <TableHead className="w-[17%]">Stage</TableHead>
                <TableHead className="w-[25%]">Location</TableHead>
                <TableHead className="w-[20%] text-right">Prices</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBikes.length === 0 ? (
                <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    No bikes found
                  </TableCell>
                </TableRow>
              ) : (
                visibleBikes.map((bike) => (
                  <TableRow key={bike.id}>
                    <TableCell>
                      <Checkbox
                        checked={labelSel.selected.has(bike.id)}
                        onCheckedChange={() => labelSel.toggle(bike.id)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-3">
                        <button type="button" className="shrink-0" onClick={() => onEdit(bike)} aria-label={`Open ${bike.make} ${bike.model}`}>
                          <BikeThumbnail photos={bike.photos} listingPhotos={(bike as any).listing_photos} alt={`${bike.make} ${bike.model}`} className="h-12 w-12" />
                        </button>
                        <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1">
                          <a href={bikeHref(bike.id)} onClick={(e) => handleTitleClick(e, bike)} className="block text-left font-medium break-words hover:underline">
                            {bike.year ? `${bike.year} ` : ''}{bike.make} {bike.model}
                          </a>
                          <DemoBadge show={(bike as any).is_demo === true} />
                          <button
                            type="button"
                            aria-label={`Open ${bike.make} ${bike.model} in a new tab`}
                            title="Open in new tab"
                            className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            onClick={() => openInNewTab(bike)}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="id-text">{bikeRef(bike as any)}</div>
                    <p className="text-xs text-muted-foreground">{bikeTrackingAgeLabel(bike)}</p>
                        <div className="mt-1">{getSourceBadge(bike.source)}</div>
                        {draftActions(bike)}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{getStatusBadge(bike.status)}</TableCell>
                    <TableCell>
                      <LocationSelect
                        bikeId={bike.id}
                        value={bike.storage_bay_id}
                        onChange={(bayId) => handleLocationChange(bike.id, bayId)}
                        size="sm"
                      />
                    </TableCell>
                    <TableCell className="text-sm tabular">{prices(bike)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="hidden space-y-3 md:block lg:hidden">
          {visibleBikes.map((bike) => (
            <ListCard key={bike.id}>
              <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(9rem,0.8fr)] items-start gap-4">
                <Checkbox checked={labelSel.selected.has(bike.id)} onCheckedChange={() => labelSel.toggle(bike.id)} />
                <div className="flex min-w-0 gap-3">
                  <button type="button" className="shrink-0" onClick={() => onEdit(bike)}><BikeThumbnail photos={bike.photos} listingPhotos={(bike as any).listing_photos} alt={`${bike.make} ${bike.model}`} className="h-14 w-14" /></button>
                  <div className="min-w-0"><div className="flex min-w-0 items-center gap-1"><a href={bikeHref(bike.id)} onClick={(e) => handleTitleClick(e, bike)} className="text-left font-semibold hover:underline">{bike.year ? `${bike.year} ` : ''}{bike.make} {bike.model}</a><DemoBadge show={(bike as any).is_demo === true} /><button type="button" aria-label={`Open ${bike.make} ${bike.model} in a new tab`} title="Open in new tab" className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => openInNewTab(bike)}><ExternalLink className="h-3.5 w-3.5" /></button></div><div className="id-text">{bikeRef(bike as any)}</div>
                    <p className="text-xs text-muted-foreground">{bikeTrackingAgeLabel(bike)}</p><div className="mt-1 flex flex-wrap gap-2">{getStatusBadge(bike.status)}{getSourceBadge(bike.source)}</div></div>
                </div>
                <div>{draftActions(bike)}<LocationSelect bikeId={bike.id} value={bike.storage_bay_id} onChange={(bayId) => handleLocationChange(bike.id, bayId)} size="sm" /></div>
              </div>
              {prices(bike)}
            </ListCard>
          ))}
        </div>

        {filteredBikes.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredBikes.length)} of {filteredBikes.length}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
                <ChevronLeft className="mr-1 h-4 w-4" /> Previous
              </Button>
              <span className="text-sm tabular">Page {currentPage} of {pageCount}</span>
              <Button variant="outline" size="sm" disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>
                Next <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
