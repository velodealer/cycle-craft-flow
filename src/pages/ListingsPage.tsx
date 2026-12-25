import ShopifyCsvPreview from '@/components/bike/ShopifyCsvPreview';
import SaleDraftActions from '@/components/bike/SaleDraftActions';
import { useSaleDrafts } from '@/hooks/useSaleDrafts';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { generateMissingListingDescription } from '@/services/listingDescriptions';
import { Link, useNavigate } from 'react-router-dom';
import { loadGuidedPhotoProgress } from '@/lib/photoGuide';
import { supabase } from '@/integrations/supabase/client';
import { PageHeader } from '@/components/velo/PageShell';
import { StageFlap, stageLabel } from '@/components/velo/StageFlap';
import { bikeRef } from '@/lib/bikeReference';
import BikeThumbnail from '@/components/bike/BikeThumbnail';
import { ListCard, ListCardRow, ListEmpty } from '@/components/ui/list-card';
import { Badge } from '@/components/ui/badge';
import FixListingProblemsDialog from '@/components/bike/FixListingProblemsDialog';
import { missingListingFields } from '@/lib/listingReadiness';
import { isPostCleaningListingStage, POST_CLEANING_LISTING_STAGES } from '@/lib/listingEligibility';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Globe, ChevronLeft, ChevronRight, ExternalLink, CheckCircle2, RefreshCw, Wand2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { listBikeOnEbay, getEbayStatus, type EbayStatus } from '@/services/ebay';
import { listBikeOnSquarespace, getSquarespaceStatus, type SquarespaceStatus } from '@/services/squarespace';
import { listBikeOnShopify, getShopifyStatus, type ShopifyStatus, type ShopifyListing } from '@/services/shopify';
import { Checkbox } from '@/components/ui/checkbox';
import { Download } from 'lucide-react';
import { useListingChannels } from '@/hooks/useListingChannels';
import { useShopifyTemplate } from '@/hooks/useShopifyTemplate';
import { applyChannelMarkup } from '@/lib/channelPricing';
import { buildListingCsv, downloadCsv, type CsvChannel, type CsvResult } from '@/lib/listingCsv';
import { SHOPIFY_MANUAL_FIELDS, shopifyManualStatus, needsShopifyExport, markShopifyListed, unmarkShopifyListed, markShopifyRemoved } from '@/lib/shopifyManual';

interface Bike {
  id: string;
  reference: string | null;
  make: string;
  model: string;
  year: number | null;
  status: string;
  source: string;
  asking_price: number | null;
  photos: string[] | null;
  listing_photos: string[];
  storage_bay_id: string | null;
  frame_number: string | null;
  bike_type?: string | null;
  size?: string | null;
  colour?: string | null;
  frame_material?: string | null;
  condition?: string | null;
  condition_notes?: string | null;
  mpn?: string | null;
  listing_description?: string | null;
  serial_number?: string | null;
}

interface PlatformRow {
  bike_id: string;
  url: string | null;
  status: string;
  last_synced_at: string | null;
  last_error: string | null;
}

type Platform = 'ebay' | 'shopify' | 'squarespace';

interface BikeWithPlatforms extends Bike {
  ebay: PlatformRow | null;
  shopify: PlatformRow | null;
  squarespace: PlatformRow | null;
}

const PAGE_SIZE = 25;

const isActive = (row: PlatformRow | null) => !!row && row.status === 'listed';

export default function ListingsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [bikes, setBikes] = useState<BikeWithPlatforms[]>([]);
  const [incompletePhotos, setIncompletePhotos] = useState(0);
  const [ebayStatus, setEbayStatus] = useState<EbayStatus | null>(null);
  const [shopifyStatus, setShopifyStatus] = useState<ShopifyStatus | null>(null);
  const [sqsStatus, setSqsStatus] = useState<SquarespaceStatus | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState(() => { const s = new URLSearchParams(window.location.search).get('status'); return s === 'ready' || s === 'listed' ? s : 'all'; });
  const [listingIds, setListingIds] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [bulk, setBulk] = useState<{ kind: 'list' | 'sync' | 'descriptions'; done: number; total: number } | null>(null);
  const queryClient = useQueryClient();
  const [reloadKey, setReloadKey] = useState(0);
  const [fixQueue, setFixQueue] = useState<string[]>([]);
  const [fixIndex, setFixIndex] = useState(0);
  const [fixOpen, setFixOpen] = useState(false);
  const [fixSaveOnly, setFixSaveOnly] = useState(false);
  const [needsFixing, setNeedsFixing] = useState<string[]>([]);
  const { settings: channelSettings } = useListingChannels();
  const { template: shopifyTemplate } = useShopifyTemplate();
  const [csvSelected, setCsvSelected] = useState<Set<string>>(new Set());
  const [exporting, setExporting] = useState<CsvChannel | null>(null);
  const manualAny = channelSettings.manual.ebay || channelSettings.manual.shopify;
  const manualShopify = channelSettings.manual.shopify && !shopifyStatus?.connected;
  const [shopifyNeedsOnly, setShopifyNeedsOnly] = useState(false);
  const [toRemove, setToRemove] = useState<{ id: string; reference: string | null; make: string; model: string }[]>([]);
  const patchBike = (ids: string[], patch: Record<string, unknown>) =>
    setBikes((prev) => prev.map((b) => (ids.includes(b.id) ? ({ ...b, ...patch } as any) : b)));
  const setShopifyTick = async (id: string, on: boolean) => {
    try {
      if (on) { await markShopifyListed([id]); patchBike([id], { shopify_manual_listed_at: new Date().toISOString(), shopify_manual_stale: false }); }
      else { await unmarkShopifyListed(id); patchBike([id], { shopify_manual_listed_at: null, shopify_manual_stale: false }); }
    } catch (e: any) { toast({ title: 'Could not update', description: e?.message, variant: 'destructive' }); }
  };
  const confirmRemoved = async (id: string) => {
    try { await markShopifyRemoved(id); setToRemove((l) => l.filter((b) => b.id !== id)); toast({ title: 'Marked as removed from Shopify' }); }
    catch (e: any) { toast({ title: 'Could not update', description: e?.message, variant: 'destructive' }); }
  };
  const toggleCsv = (id: string, on: boolean) => setCsvSelected((prev) => { const n = new Set(prev); if (on) n.add(id); else n.delete(id); return n; });
  const [csvPreview, setCsvPreview] = useState<{ result: CsvResult; ids: string[]; bulk: boolean } | null>(null);
  const confirmCsvDownload = () => {
    if (!csvPreview) return;
    downloadCsv(csvPreview.result.csv, csvPreview.result.filename);
    const { ids, bulk } = csvPreview;
    setCsvPreview(null);
    toast({ title: 'Shopify CSV downloaded', description: 'Import it in Shopify Admin → Products → Import.' });
    if (bulk && manualShopify && window.confirm(`Tick ${ids.length === 1 ? 'this bike' : `all ${ids.length} bikes`} as listed on Shopify? Do this once the import has gone through.`)) {
      markShopifyListed(ids).then(() => patchBike(ids, { shopify_manual_listed_at: new Date().toISOString(), shopify_manual_stale: false }))
        .catch((e: Error) => toast({ title: 'Could not tick as listed', description: e.message, variant: 'destructive' }));
    }
  };
  const exportCsv = async (channel: CsvChannel) => {
    const ids = csvSelected.size ? Array.from(csvSelected) : filteredBikes.map((b) => b.id);
    const label = channel === 'ebay' ? 'eBay' : 'Shopify';
    setExporting(channel);
    try {
      const res = await buildListingCsv(channel, ids, channelSettings.markups[channel], channelSettings.affixes[channel], channel === 'shopify' ? shopifyTemplate : null);
      if (channel === 'shopify') { setCsvPreview({ result: res, ids, bulk: true }); return; }
      downloadCsv(res.csv, res.filename);
      toast({ title: `${label} CSV downloaded (${ids.length} bike${ids.length === 1 ? '' : 's'})`,
        description: res.warnings.length ? res.warnings.slice(0, 6).join(' · ') + (res.warnings.length > 6 ? ` · +${res.warnings.length - 6} more` : '') : `Upload it in ${channel === 'ebay' ? 'eBay Seller Hub → Reports → Uploads' : 'Shopify Admin → Products → Import'}.` });
    } catch (e: any) {
      toast({ title: `Could not export ${label} CSV`, description: e?.message || 'Unknown error', variant: 'destructive' });
    } finally { setExporting(null); }
  };
  const [manualBusy, setManualBusy] = useState<string | null>(null);
  const exportShopifyOne = async (bikeId: string) => {
    setManualBusy(bikeId);
    try {
      const res = await buildListingCsv('shopify', [bikeId], channelSettings.markups.shopify, channelSettings.affixes.shopify, shopifyTemplate);
      setCsvPreview({ result: res, ids: [bikeId], bulk: false });
    } catch (e: any) {
      toast({ title: 'Could not export Shopify CSV', description: e?.message || 'Unknown error', variant: 'destructive' });
    } finally { setManualBusy(null); }
  };
  const openFix = (ids: string[]) => { if (!ids.length) return; setFixSaveOnly(false); setFixQueue(ids); setFixIndex(0); setFixOpen(true); };

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const { data: bikeRows, error } = await supabase
          .from('bikes')
          .select('id, reference, make, model, year, status, source, asking_price, photos, listing_photos, storage_bay_id, frame_number, serial_number, bike_type, size, colour, frame_material, condition, condition_notes, mpn, listing_description, ' + SHOPIFY_MANUAL_FIELDS)
          .in('status', [...POST_CLEANING_LISTING_STAGES, 'listed'])
          // Walkthrough demo bikes are never listed anywhere.
          .eq('is_demo', false)
          .order('created_at', { ascending: false });
        if (error) throw error;
        const rows = ((bikeRows as unknown) as Bike[]) || [];
        supabase.from('bikes').select('id, reference, make, model').not('shopify_delist_required_at' as any, 'is', null)
          .then(({ data }) => { if (!cancelled) setToRemove((data as any) ?? []); });

        const ids = rows.map((b) => b.id);
        const candidates = rows.filter((b) => isPostCleaningListingStage(b.status));
        const progress = await loadGuidedPhotoProgress(candidates.map((b) => b.id));
        const incomplete = candidates.filter((b) => !progress.get(b.id)?.complete);
        const [ebayRows, shopifyRows, ebaySt, shopifySt, sqsRows, sqsSt] = await Promise.all([
          ids.length
            ? supabase
                .from('ebay_listings')
                .select('bike_id, listing_url, status, last_synced_at, last_error, environment')
                .in('bike_id', ids)
            : Promise.resolve({ data: [], error: null } as any),
          ids.length
            ? supabase
                .from('shopify_listings')
                .select('bike_id, product_url, status, last_synced_at, last_error')
                .in('bike_id', ids)
            : Promise.resolve({ data: [], error: null } as any),
          getEbayStatus().catch(() => null),
          getShopifyStatus().catch(() => null),
          ids.length
            ? (supabase as any).from('squarespace_listings').select('bike_id, url, status, last_synced_at, last_error').in('bike_id', ids)
            : Promise.resolve({ data: [], error: null } as any),
          getSquarespaceStatus().catch(() => null),
        ]);
        if (ebayRows.error) throw ebayRows.error;
        if (shopifyRows.error) throw shopifyRows.error;

        if (cancelled) return;

        const ebayById = new Map<string, PlatformRow>();
        const ebayMode = ebaySt?.environment ?? 'sandbox';
        ((ebayRows.data as any[]) || [])
          // Only listings on the eBay site currently in use (test or live) count here.
          .filter((r) => (r.environment ?? 'sandbox') === ebayMode)
          .forEach((r) =>
          ebayById.set(r.bike_id, {
            bike_id: r.bike_id,
            url: r.listing_url ?? null,
            status: r.status,
            last_synced_at: r.last_synced_at,
            last_error: r.last_error,
          }),
        );
        const shopifyById = new Map<string, PlatformRow>();
        ((shopifyRows.data as any[]) || []).forEach((r) =>
          shopifyById.set(r.bike_id, {
            bike_id: r.bike_id,
            url: r.product_url ?? null,
            status: r.status,
            last_synced_at: r.last_synced_at,
            last_error: r.last_error,
          }),
        );

        const sqsById = new Map<string, PlatformRow>();
        ((sqsRows?.data as any[]) || []).forEach((r) => sqsById.set(r.bike_id, r as PlatformRow));

        setBikes(
          rows.filter((b) => b.status === 'listed' || progress.get(b.id)?.complete).map((b) => ({
            ...b,
            ebay: ebayById.get(b.id) ?? null,
            shopify: shopifyById.get(b.id) ?? null,
            squarespace: sqsById.get(b.id) ?? null,
          })),
        );
        setIncompletePhotos(incomplete.length);
        setEbayStatus(ebaySt);
        setShopifyStatus(shopifySt);
        setSqsStatus(sqsSt);
      } catch (error: any) {
        toast({ title: 'Error loading listings', description: error.message, variant: 'destructive' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, statusFilter, shopifyNeedsOnly]);

  const filteredBikes = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return bikes.filter((bike) => {
      const matchesSearch =
        term === '' ||
        bike.make.toLowerCase().includes(term) ||
        bike.model.toLowerCase().includes(term) ||
        `${bike.make} ${bike.model}`.toLowerCase().includes(term) ||
        bike.frame_number?.toLowerCase().includes(term) ||
        bike.serial_number?.toLowerCase().includes(term) ||
        bike.reference?.toLowerCase().includes(term) ||
        bike.id.toLowerCase().includes(term);
      const matchesStatus = statusFilter === 'all' || (statusFilter === 'ready' ? isPostCleaningListingStage(bike.status) : bike.status === statusFilter);
      const matchesShopify = !shopifyNeedsOnly || needsShopifyExport(bike as any);
      return matchesSearch && matchesStatus && matchesShopify;
    });
  }, [bikes, searchTerm, statusFilter, shopifyNeedsOnly]);

  const pageCount = Math.max(1, Math.ceil(filteredBikes.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleBikes = filteredBikes.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const saleDrafts = useSaleDrafts(visibleBikes.map((bike) => bike.id));

  const ebayConnected = !!ebayStatus?.connected;
  const ebayNeedsReconnect = ebayConnected && !!ebayStatus?.needs_reconnect;
  const ebaySandbox = ebayConnected && ebayStatus?.environment === 'sandbox';
  const shopifyConnected = !!shopifyStatus?.connected;
  const sqsConnected = !!sqsStatus?.connected;
  const anyConnected = ebayConnected || shopifyConnected || sqsConnected;

  const isBusy = (bikeId: string, platform: Platform) => listingIds.has(`${bikeId}:${platform}`);

  const listTargets = (bike: BikeWithPlatforms) => {
    const targets: { platform: Platform }[] = [];
    if (ebayConnected && !isActive(bike.ebay)) targets.push({ platform: 'ebay' });
    if (shopifyConnected && !isActive(bike.shopify)) targets.push({ platform: 'shopify' });
    if (sqsConnected && !isActive(bike.squarespace)) targets.push({ platform: 'squarespace' });
    return targets;
  };

  const applyResult = (bikeId: string, platform: Platform, url: string | null) => {
    setBikes((prev) =>
      prev.map((b) =>
        b.id === bikeId
          ? {
              ...b,
              [platform]: {
                bike_id: bikeId,
                url,
                status: 'listed',
                last_synced_at: new Date().toISOString(),
                last_error: null,
              } as PlatformRow,
            }
          : b,
      ),
    );
  };

  const setBusy = (key: string, on: boolean) =>
    setListingIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const labelOf = (p: Platform) => (p === 'ebay' ? 'eBay' : p === 'shopify' ? 'Shopify' : 'Squarespace');

  // Lists (or, when already live, updates) a bike on one platform. Returns an error message or null.
  const listOn = async (
    bike: BikeWithPlatforms,
    platform: Platform,
    opts: { quiet?: boolean; sync?: boolean } = {},
  ): Promise<string | null> => {
    const key = `${bike.id}:${platform}`;
    setBusy(key, true);
    const label = labelOf(platform);
    const done = opts.sync ? `Synced on ${label}` : `Listed on ${label}`;
    try {
      if (platform === 'ebay') {
        const res = await listBikeOnEbay(bike.id);
        applyResult(bike.id, 'ebay', res.url ?? bike.ebay?.url ?? null);
        if (!opts.quiet) {
          toast(res.warnings?.length
            ? { title: `${done}, with notes`, description: res.warnings.join(' ') }
            : { title: done, description: `${bike.make} ${bike.model} is ${opts.sync ? 'up to date' : 'now live'}.` });
        }
      } else if (platform === 'squarespace') {
        const res = await listBikeOnSquarespace(bike.id);
        applyResult(bike.id, 'squarespace', res.url ?? bike.squarespace?.url ?? null);
        if (!opts.quiet) toast({ title: done, description: `${bike.make} ${bike.model} is ${opts.sync ? 'up to date' : 'now live'}.` });
      } else {
        const res = await listBikeOnShopify(bike.id);
        applyResult(bike.id, 'shopify', res.url ?? bike.shopify?.url ?? null);
        if (!opts.quiet) toast({ title: done, description: `${bike.make} ${bike.model} is ${opts.sync ? 'up to date' : 'now live'}.` });
      }
      return null;
    } catch (error: any) {
      const msg = error?.message || 'Unknown error';
      if (!opts.quiet) toast({ title: `Could not ${opts.sync ? 'sync' : 'list'} on ${label}`, description: msg, variant: 'destructive' });
      return msg;
    } finally {
      setBusy(key, false);
    }
  };

  const handleList = async (bike: BikeWithPlatforms, only?: (Platform)[]) => {
    const targets = listTargets(bike).filter((t) => !only || only.includes(t.platform));
    for (const { platform } of targets) {
      await listOn(bike, platform);
    }
  };

  const liveTargets = (bike: BikeWithPlatforms) => {
    const t: (Platform)[] = [];
    if (ebayConnected && isActive(bike.ebay)) t.push('ebay');
    if (shopifyConnected && isActive(bike.shopify)) t.push('shopify');
    if (sqsConnected && isActive(bike.squarespace)) t.push('squarespace');
    return t;
  };

  const handleSync = async (bike: BikeWithPlatforms) => {
    for (const p of liveTargets(bike)) await listOn(bike, p, { sync: true });
  };

  const toListCount = filteredBikes.filter((b) => listTargets(b).length > 0).length;
  const toSyncCount = filteredBikes.filter((b) => liveTargets(b).length > 0).length;

  const runBulk = async (kind: 'list' | 'sync') => {
    const jobs = filteredBikes.flatMap((b) =>
      (kind === 'list' ? listTargets(b).map((t) => t.platform) : liveTargets(b)).map((p) => ({ bike: b, p })),
    );
    if (jobs.length === 0) return;
    const bikeCount = new Set(jobs.map((j) => j.bike.id)).size;
    const sites = Array.from(new Set(jobs.map((j) => labelOf(j.p)))).join(' and ');
    if (!window.confirm(`${kind === 'list' ? 'List' : 'Sync'} ${bikeCount} bike${bikeCount === 1 ? '' : 's'} on ${sites}?`)) return;
    setBulk({ kind, done: 0, total: jobs.length });
    const failures: string[] = [];
    const ebayFailed: string[] = [];
    for (let i = 0; i < jobs.length; i++) {
      const { bike, p } = jobs[i];
      const err = await listOn(bike, p, { quiet: true, sync: kind === 'sync' });
      if (err && p === 'ebay') ebayFailed.push(bike.id);
      if (err) failures.push(`${bikeRef(bike as any)} (${labelOf(p)}): ${err}`);
      setBulk({ kind, done: i + 1, total: jobs.length });
    }
    setBulk(null);
    setNeedsFixing(Array.from(new Set(ebayFailed)));
    if (ebayFailed.length) setReloadKey((k) => k + 1);
    const ok = jobs.length - failures.length;
    toast({
      title: `${kind === 'list' ? 'Listed' : 'Synced'} ${ok} of ${jobs.length}`,
      description: failures.length ? failures.slice(0, 5).join(' · ') + (failures.length > 5 ? ` · +${failures.length - 5} more` : '') : 'All done.',
      variant: failures.length && ok === 0 ? 'destructive' : undefined,
    });
  };
  const runListAll = () => runBulk('list');
  const runSyncAll = () => runBulk('sync');

  const descriptionBikes = filteredBikes.filter((b) =>
    (!csvSelected.size || csvSelected.has(b.id)) && (b.listing_description == null || b.listing_description === ''));
  const descriptions = useMutation({
    mutationFn: async (targets: BikeWithPlatforms[]) => {
      let saved = 0;
      setBulk({ kind: 'descriptions', done: 0, total: targets.length });
      try {
        for (let i = 0; i < targets.length; i++) {
          const bike = targets[i];
          try {
            if (await generateMissingListingDescription(supabase, bike.id)) saved++;
          } catch (error: any) {
            throw new Error(`${saved} saved. Stopped at ${bikeRef(bike)}: ${error.message || 'Could not save'}. Retry to fill the remaining descriptions.`);
          }
          setBulk({ kind: 'descriptions', done: i + 1, total: targets.length });
        }
        return saved;
      } finally {
        setBulk(null);
        setReloadKey((k) => k + 1);
        queryClient.invalidateQueries();
      }
    },
    onSuccess: (saved) => toast({ title: `Generated ${saved} listing description${saved === 1 ? '' : 's'}`, description: 'Existing descriptions were kept. Nothing was published or synced.' }),
    onError: (error: Error) => toast({ title: 'Description generation stopped', description: error.message, variant: 'destructive' }),
  });
  const runDescriptions = () => {
    if (!descriptionBikes.length || bulk) return;
    if (window.confirm(`Generate and save ${descriptionBikes.length} missing bike listing descriptions? Existing descriptions will be kept. Nothing will be published or synced.`)) {
      descriptions.mutate(descriptionBikes);
    }
  };

  const renderPlatformButton = (bike: BikeWithPlatforms, platform: Platform) => {
    const row = bike[platform];
    const live = isActive(row);
    const busyP = isBusy(bike.id, platform);
    const label = labelOf(platform);
    const tag = platform === 'ebay' && ebaySandbox
      ? <span className="ml-1 text-[10px] uppercase text-warning">test</span>
      : null;
    if (live && row?.url) {
      return (
        <Button key={platform} size="sm" variant="outline" className="flex-1 min-w-[8rem]" asChild>
          <a href={row.url} target="_blank" rel="noopener noreferrer">
            <CheckCircle2 className="h-4 w-4 mr-1" /> Listed on {label} <ExternalLink className="h-3 w-3 ml-1" />{tag}
          </a>
        </Button>
      );
    }
    return (
      <Button
        key={platform}
        size="sm"
        variant="outline"
        className="flex-1 min-w-[8rem]"
        disabled={live || busyP || !!bulk}
        onClick={() => handleList(bike, [platform])}
      >
        {busyP ? 'Working…' : live ? `Listed on ${label}` : `List on ${label}`}
        {tag}
      </Button>
    );
  };

  const platformBadges = (bike: BikeWithPlatforms) => {
    const badges: React.ReactNode[] = [];
    if (bike.ebay) {
      if (isActive(bike.ebay)) {
        badges.push(
          bike.ebay.url ? (
            <a
              key="ebay"
              href={bike.ebay.url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
            >
              eBay <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <Badge key="ebay" variant="default">eBay</Badge>
          ),
        );
      } else if (bike.ebay.status === 'ended') {
        badges.push(
          <Badge key="ebay" variant="outline" className="text-muted-foreground">eBay · ended</Badge>,
        );
      }
    }
    if (bike.shopify) {
      if (isActive(bike.shopify)) {
        badges.push(
          bike.shopify.url ? (
            <a
              key="shopify"
              href={bike.shopify.url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
            >
              Shopify <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <Badge key="shopify" variant="default">Shopify</Badge>
          ),
        );
      } else if (bike.shopify.status === 'sold_out') {
        badges.push(
          <Badge key="shopify" variant="outline" className="text-muted-foreground">Shopify · sold out</Badge>,
        );
      }
    }
    if (isActive(bike.squarespace)) {
      badges.push(
        bike.squarespace!.url ? (
          <a key="sqs" href={bike.squarespace!.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20">
            Squarespace <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <Badge key="sqs" variant="default">Squarespace</Badge>
        ),
      );
    } else if (bike.squarespace?.status === 'sold_out') {
      badges.push(<Badge key="sqs" variant="outline" className="text-muted-foreground">Squarespace · sold out</Badge>);
    }
    if (bike.ebay?.last_error && !isActive(bike.ebay)) {
      badges.push(
        <button key="ebay-err" type="button" onClick={(e) => { e.stopPropagation(); openFix([bike.id]); }}>
          <Badge variant="destructive" className="cursor-pointer">eBay error · Fix</Badge>
        </button>,
      );
    }
    return badges;
  };

  if (loading) {
    return (
      <div>
        <PageHeader title="Listings" description="Bikes ready to go live, and what they're listed on." />
        <div className="flex justify-center p-8">Loading listings...</div>
      </div>
    );
  }

  return (
    <div>
      {csvPreview && <ShopifyCsvPreview key={csvPreview.result.filename} result={csvPreview.result} onCancel={() => setCsvPreview(null)} onDownload={confirmCsvDownload} />}
      <PageHeader title="Listings" description="Bikes ready to go live, and what they're listed on." />

      {incompletePhotos > 0 && (
        <p className="mb-4 rounded-md border p-3 text-sm">
          {incompletePhotos} bike{incompletePhotos === 1 ? ' needs' : 's need'} all guided photo steps completed before listing.{' '}
          <Link to="/photos" className="font-medium underline">Complete guided photos</Link>
        </p>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Button
          size="lg"
          className="flex-1 h-14 text-base"
          disabled={!anyConnected || !!bulk || toListCount === 0}
          onClick={runListAll}
        >
          <Globe className="h-5 w-5 mr-2" />
          {bulk?.kind === 'list'
            ? `Listing ${bulk.done + 1 > bulk.total ? bulk.total : bulk.done + 1} of ${bulk.total}…`
            : toListCount === 0
              ? 'All bikes listed'
              : `List all bikes (${toListCount})`}
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="flex-1 h-14 text-base"
          disabled={!!bulk || toSyncCount === 0}
          onClick={runSyncAll}
        >
          <RefreshCw className={`h-5 w-5 mr-2 ${bulk?.kind === 'sync' ? 'animate-spin' : ''}`} />
          {bulk?.kind === 'sync'
            ? `Syncing ${bulk.done + 1 > bulk.total ? bulk.total : bulk.done + 1} of ${bulk.total}…`
            : `Sync all listings (${toSyncCount})`}
        </Button>
      </div>


      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border p-3">
        <Button variant="outline" disabled={!!bulk || descriptions.isPending || !descriptionBikes.length} onClick={runDescriptions}>
          <Wand2 className="h-4 w-4 mr-2" />
          {bulk?.kind === 'descriptions'
            ? `Generating ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}…`
            : `Generate listing descriptions (${descriptionBikes.length})`}
        </Button>
        <p className="text-sm text-muted-foreground">
          Fills missing descriptions for {csvSelected.size ? 'ticked bikes matching your filters' : 'all bikes matching your filters, across every page'}. Existing text is kept.
          {csvSelected.size > 0 && <button type="button" className="ml-2 underline" onClick={() => setCsvSelected(new Set())}>Clear ticks</button>}
        </p>
      </div>

      {manualAny && (
        <div className="mb-4 flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-muted-foreground">
            Manual listing: {csvSelected.size ? `${csvSelected.size} ticked bike${csvSelected.size === 1 ? '' : 's'}` : `all ${filteredBikes.length} bikes shown`} will be exported.
            {csvSelected.size > 0 && <button type="button" className="ml-2 underline" onClick={() => setCsvSelected(new Set())}>Clear ticks</button>}
          </p>
          {channelSettings.manual.ebay && (
            <Button variant="outline" disabled={!!exporting || filteredBikes.length === 0} onClick={() => exportCsv('ebay')}>
              <Download className="h-4 w-4 mr-2" />{exporting === 'ebay' ? 'Exporting…' : 'Export eBay CSV'}
            </Button>
          )}
          {channelSettings.manual.shopify && (
            <Button variant="outline" disabled={!!exporting || filteredBikes.length === 0} onClick={() => exportCsv('shopify')}>
              <Download className="h-4 w-4 mr-2" />{exporting === 'shopify' ? 'Exporting…' : 'Export Shopify CSV'}
            </Button>
          )}
          {manualShopify && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={shopifyNeedsOnly} onCheckedChange={(v) => setShopifyNeedsOnly(v === true)} />
              Needs Shopify export ({bikes.filter((b) => needsShopifyExport(b as any)).length})
            </label>
          )}
        </div>
      )}

      {toRemove.length > 0 && (
        <div className="mb-4 space-y-2 rounded border border-warning/50 bg-warning/10 p-3 text-sm">
          <p className="font-medium">Remove from Shopify — {toRemove.length} sold bike{toRemove.length === 1 ? ' is' : 's are'} still ticked as listed on Shopify</p>
          {toRemove.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{[b.reference, b.make, b.model].filter(Boolean).join(' ')}</span>
              <Button size="sm" variant="outline" onClick={() => confirmRemoved(b.id)}>Removed from Shopify</Button>
            </div>
          ))}
        </div>
      )}

      {needsFixing.length > 0 && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded border border-destructive/50 bg-destructive/10 p-3 text-sm">
          <span>{needsFixing.length} bike{needsFixing.length === 1 ? '' : 's'} need fixing before eBay will take them.</span>
          <Button size="sm" onClick={() => openFix(needsFixing)}>Fix problems</Button>
        </div>
      )}

      <FixListingProblemsDialog
        bikeId={fixQueue[fixIndex] ?? null}
        open={fixOpen}
        saveOnly={fixSaveOnly}
        queueLabel={fixQueue.length > 1 ? `Bike ${fixIndex + 1} of ${fixQueue.length}` : undefined}
        onOpenChange={(o) => {
          if (!o && fixIndex + 1 < fixQueue.length && fixOpen) { setFixIndex((i) => i + 1); return; }
          setFixOpen(o);
          if (!o) setReloadKey((k) => k + 1);
        }}
        onDone={(listed) => {
          const id = fixQueue[fixIndex];
          if (listed) setNeedsFixing((l) => l.filter((x) => x !== id));
        }}
      />

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Bikes ({filteredBikes.length})</CardTitle>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search bikes..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent className="bg-popover z-50">
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="ready">Awaiting listing</SelectItem>
                <SelectItem value="listed">Listed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {!anyConnected && !manualAny && (
            <p className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
              No selling site (eBay, Shopify or Squarespace) is connected. Connect a platform under Settings → Integrations, or turn on manual CSV listing under Settings → Listing Formats.
            </p>
          )}
          {ebayNeedsReconnect && (
            <p className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
              eBay needs reconnecting before bikes can be listed.{' '}
              <button type="button" className="underline font-medium" onClick={() => navigate('/settings?tab=integrations')}>
                Settings → Integrations → eBay
              </button>
            </p>
          )}

          {saleDrafts.isError && <p className="mb-3 text-sm text-destructive">Sale drafts could not be loaded. <Button size="sm" variant="outline" onClick={() => saleDrafts.refetch()}>Retry sale drafts</Button></p>}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleBikes.length === 0 ? (
              <div className="md:col-span-2 xl:col-span-3">
                <ListEmpty message={bikes.length === 0 ? 'No bikes are waiting to be listed or Listed yet' : 'No bikes match your search'} />
              </div>
            ) : (
              visibleBikes.map((bike) => {
                const targets = listTargets(bike);
                const allListed = anyConnected && targets.length === 0;
                const busy = isBusy(bike.id, 'ebay') || isBusy(bike.id, 'shopify');
                return (
                  <ListCard key={bike.id} onClick={() => navigate(`/bikes/${bike.id}`)}>
                    <div className="flex gap-3">
                      <BikeThumbnail photos={bike.photos} listingPhotos={bike.listing_photos} alt={`${bike.make} ${bike.model}`} className="h-16 w-16 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="font-semibold leading-tight break-words">
                          {bike.make} {bike.model}
                          {bike.year ? <span className="text-muted-foreground"> · {bike.year}</span> : null}
                        </div>
                        <div className="id-text">{bikeRef(bike as any)}</div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StageFlap stage={bike.status} size="sm" />
                          {platformBadges(bike)}
                        </div>
                      </div>
                    </div>

                    {(() => {
                      const miss = missingListingFields(bike as any);
                      return miss.length ? (
                        <button type="button" className="w-full text-left text-xs text-warning underline-offset-2 hover:underline"
                          onClick={(e) => { e.stopPropagation(); setFixSaveOnly(true); setFixQueue([bike.id]); setFixIndex(0); setFixOpen(true); }}
                          title={miss.map((m) => m.label).join(', ')}>
                          {miss.length} listing detail{miss.length === 1 ? '' : 's'} missing — fill in
                        </button>
                      ) : null;
                    })()}
                    <ListCardRow label="Asking" value={(() => {
                      if (!bike.asking_price) return '-';
                      const extra = (['ebay', 'shopify', 'squarespace'] as const)
                        .filter((c) => channelSettings.markups[c].pct > 0)
                        .map((c) => `${labelOf(c)} £${applyChannelMarkup(bike.asking_price, channelSettings.markups[c])!.toFixed(2)}`);
                      return [`£${bike.asking_price.toFixed(2)}`, ...extra].join(' · ');
                    })()} />
                    {saleDrafts.data?.has(bike.id) && <SaleDraftActions bikeId={bike.id} onChanged={() => { saleDrafts.refetch(); setReloadKey((value) => value + 1); }} />}
                    {(
                      <label className="flex items-center gap-2 text-sm" onClick={(e) => e.stopPropagation()}>
                        <Checkbox disabled={!!bulk} checked={csvSelected.has(bike.id)} onCheckedChange={(v) => toggleCsv(bike.id, v === true)} />
                        {manualAny ? 'Select for descriptions / CSV' : 'Select for descriptions'}
                      </label>
                    )}
                    {manualShopify && (() => {
                      const st = shopifyManualStatus(bike as any);
                      return (
                        <label className="flex flex-wrap items-center gap-2 text-sm" onClick={(e) => e.stopPropagation()}>
                          <Checkbox checked={st === 'listed'} onCheckedChange={(v) => setShopifyTick(bike.id, v === true)} />
                          Listed on Shopify
                          {st === 'changed' && <Badge variant="outline" className="border-warning text-warning">Changed — re-export</Badge>}
                        </label>
                      );
                    })()}

                    <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                      {!allListed && (
                        <Button
                          className="w-full"
                          disabled={!anyConnected || busy || !!bulk}
                          onClick={() => handleList(bike)}
                          title={!anyConnected ? 'Connect eBay or Shopify in Settings first' : undefined}
                        >
                          <Globe className="h-4 w-4 mr-2" />
                          {busy ? 'Working…' : 'List everywhere'}
                        </Button>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {ebayConnected && renderPlatformButton(bike, 'ebay')}
                        {shopifyConnected ? renderPlatformButton(bike, 'shopify') : (
                          <Button size="sm" variant="outline" disabled={manualBusy === bike.id} onClick={() => exportShopifyOne(bike.id)}>
                            <Download className="h-4 w-4 mr-2" />
                            {manualBusy === bike.id ? 'Preparing…' : 'List on Shopify (manual)'}
                          </Button>
                        )}
                        {sqsConnected && renderPlatformButton(bike, 'squarespace')}
                      </div>
                      {liveTargets(bike).length > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full"
                          disabled={busy || !!bulk}
                          onClick={() => handleSync(bike)}
                        >
                          <RefreshCw className={`h-4 w-4 mr-2 ${busy ? 'animate-spin' : ''}`} />
                          {busy ? 'Syncing…' : 'Sync listing'}
                        </Button>
                      )}
                    </div>
                  </ListCard>
                );
              })
            )}
          </div>

          {filteredBikes.length > 0 && (
            <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredBikes.length)} of {filteredBikes.length}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage((v) => Math.max(1, v - 1))}>
                  <ChevronLeft className="mr-1 h-4 w-4" /> Previous
                </Button>
                <span className="text-sm tabular">Page {currentPage} of {pageCount}</span>
                <Button variant="outline" size="sm" disabled={currentPage === pageCount} onClick={() => setPage((v) => Math.min(pageCount, v + 1))}>
                  Next <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
