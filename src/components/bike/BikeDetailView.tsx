import { bikeTrackingAgeLabel } from '@/lib/purchaseAge';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { useEffect, useState } from 'react';
import { hidesFinancials } from '@/lib/staffRoles';
import { bikeRef } from '@/lib/bikeReference';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { ArrowRight, ArrowLeft, Edit, ChevronLeft, Wrench, Copy, Printer, Loader2, Trash2, Truck, Camera, RefreshCw } from 'lucide-react';
import StatusProgressBar from './StatusProgressBar';
import { StageFlap } from '@/components/velo/StageFlap';
import { MarginTriple } from '@/components/velo/MarginTriple';
import BreakBikeDialog from './BreakBikeDialog';
import DeleteBikeDialog from './DeleteBikeDialog';
import AdvanceStageDialog from './AdvanceStageDialog';
import RecordSaleDialog from './RecordSaleDialog';
import DemoBikePanel from '@/components/walkthrough/DemoBikePanel';
import DemoBadge from '@/components/DemoBadge';
import { useSearchParams, Link } from 'react-router-dom';
import CleaningTask from './CleaningTask';
import InspectionTask from './InspectionTask';
import IntakeTask from './IntakeTask';
import BikePhotoGallery from './BikePhotoGallery';
import { effectiveListingImages } from '@/lib/listingImages';
import PhotoUpload from '@/components/PhotoUpload';
import BikeActivity from './BikeActivity';
import { logActivity, priceChangeSummaries } from '@/lib/activity';
import { publicPhotoUrl, removeGuidedPhotosDropped } from '@/lib/photoGuide';
import AdminStatusSelect from './AdminStatusSelect';
import HandoverButton from './HandoverButton';
import ShopifyListingCard from './ShopifyListingCard';
import SquarespaceListingCard from './SquarespaceListingCard';
import EbayListingCard from './EbayListingCard';
import EbayPriceCheck from '@/components/EbayPriceCheck';
import { defaultSearch } from '../../../supabase/functions/_shared/ebay-price-check';
import FixListingProblemsDialog from './FixListingProblemsDialog';
import { missingListingFields } from '@/lib/listingReadiness';



import { downloadBikeLabelsPdf } from '@/lib/bikeLabelPdf';


import { CollectionStatus } from './CollectionStatus';
import { useAuth } from '@/hooks/useAuth';
import { useVatRegistered } from '@/hooks/useVatRegistered';
import { supabase } from '@/integrations/supabase/client';
import BikeCostsSection from './BikeCostsSection';
import BikeCostBreakdown from './BikeCostBreakdown';
import BikeSpecificationSection from './BikeSpecificationSection';
import { purchaseVat } from '@/lib/purchaseVat';
import PurchaseVatFields from '@/components/management/PurchaseVatFields';
import ConsignmentPanel from './ConsignmentPanel';
import BikeInvoicesCard from './BikeInvoicesCard';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { copyListing, PLATFORMS, type ListingPlatform } from '@/lib/listingTemplate';
import { toast } from '@/hooks/use-toast';
import { fetchBikeComponents } from '../../../supabase/functions/_shared/bike-components';
import { stockInDocNumber, stockOutDocNumber } from '@/lib/quickbooks';



interface BikeDetailViewProps {
  bike: any;
  onEdit: () => void;
  onBack: () => void;
  onUpdate: () => void;
  showPhotos?: boolean;
  showPricing?: boolean;
  showDescriptions?: boolean;
  inspectionMode?: boolean;
}

export default function BikeDetailView({ 
  bike, 
  onEdit, 
  onBack, 
  onUpdate,
  showPhotos = true,
  showPricing = true,
  showDescriptions = true,
  inspectionMode = false
}: BikeDetailViewProps) {
  const [dialogDirection, setDialogDirection] = useState<'forward' | 'back' | null>(null);
  const [showBreak, setShowBreak] = useState(false);
  const [showFixDetails, setShowFixDetails] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [labelBusy, setLabelBusy] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const handleRegenerateId = async () => {
    setRegenBusy(true);
    try {
      const { data, error } = await supabase.rpc('regenerate_bike_reference', { _bike_id: bike.id });
      if (error) throw error;
      toast({
        title: data === bike.reference ? 'Bike ID already up to date' : 'Bike ID updated',
        description: data === bike.reference ? `${data} already matches the frame number.` : `Now ${data}. Reprint the label if one is on the bike.`,
      });
      onUpdate();
    } catch (error) {
      toast({
        title: 'Bike ID not changed',
        description: error instanceof Error ? error.message : (error as { message?: string })?.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setRegenBusy(false);
    }
  };
  const { profile, hasRole, roles } = useAuth();
  const { vatRegistered } = useVatRegistered();
  const isMechanic = hidesFinancials(roles);
  const isAdmin = hasRole('admin');
  const isCustomerService = hasRole('customer_service') && !hasRole('admin', 'owner', 'accountant');
  const canSeePricing = showPricing && !isMechanic;
  /** Purchase cost, profit and margin — hidden from customer service and mechanic-only staff. */
  const canSeeCosts = canSeePricing && !isCustomerService;
  const [partsCost, setPartsCost] = useState(0);
  const [jobsCost, setJobsCost] = useState(0);
  const [strippedInventoryValue, setStrippedInventoryValue] = useState(0);
  const [bikeComponents, setBikeComponents] = useState<any[]>([]);
  const [saleDraft, setSaleDraft] = useState<any | null>(null);
  const [forceSaleDialog, setForceSaleDialog] = useState(false);
  const walkthrough = useWalkthrough();
  const [buildCustomerId, setBuildCustomerId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [salePrefill] = useState(() => {
    const px = searchParams.get('pxBike');
    if (!px) return undefined;
    return {
      partExBikeId: px,
      customerId: searchParams.get('customer'),
      make: searchParams.get('pxMake') ?? '',
      model: searchParams.get('pxModel') ?? '',
      value: Number(searchParams.get('pxValue')) || 0,
    };
  });
  useEffect(() => {
    if (salePrefill || searchParams.get('sale') === '1') {
      setForceSaleDialog(true);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!bike?.id) return;
    supabase.from('quotes').select('customer_id').eq('bike_id', bike.id).not('customer_id', 'is', null)
      .order('updated_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => setBuildCustomerId(data?.customer_id ?? null));
  }, [bike?.id]);
  const [editingPrices, setEditingPrices] = useState(false);
  const [savingPrices, setSavingPrices] = useState(false);
  const [priceDraft, setPriceDraft] = useState({ purchase_price: '', asking_price: '', sale_price: '' });

  const [listingPhotos, setListingPhotos] = useState<string[]>(() => effectiveListingImages(bike));
  useEffect(() => { setListingPhotos(effectiveListingImages(bike)); }, [bike.id, bike.listing_photos]);

  // Guided photos reach listing_photos only on "Continue to listing"; show them here as soon as they're taken.
  const [guidedPhotos, setGuidedPhotos] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    setGuidedPhotos([]);
    supabase.from('bike_photos' as any).select('shot_number, storage_path, updated_at')
      .eq('bike_id', bike.id).eq('status', 'captured').order('shot_number')
      .then(({ data }) => { if (live) setGuidedPhotos(((data ?? []) as any[]).map(publicPhotoUrl).filter(Boolean) as string[]); });
    return () => { live = false; };
  }, [bike.id, bike.updated_at]);

  const saveListingPhotos = async (next: string[]) => {
    const prev = listingPhotos;
    setListingPhotos(next);
    const { data, error } = await supabase.from('bikes').update({ listing_photos: next } as any).eq('id', bike.id).select('id');
    if (error || !data?.length) {
      setListingPhotos(prev);
      toast({ title: 'Could not save listing images', description: error?.message || 'The bike was not updated. Please try again.', variant: 'destructive' });
      return;
    }
    logActivity(bike.id, {
      kind: 'listing', action: 'listing_photos_updated',
      summary: `Listing images updated (${prev.length} → ${next.length})`,
      detail: { before: prev.length, after: next.length },
    } as any);
    // A guided photo deleted here is deleted from Guided photos too, so its step needs taking again.
    try {
      const removed = await removeGuidedPhotosDropped(bike, prev, next);
      if (removed) toast({ title: `${removed} guided photo${removed === 1 ? '' : 's'} deleted`, description: 'Those steps now need taking again in Guided photos.' });
    } catch (e: any) {
      toast({ title: 'Removed from the listing, but not from Guided photos', description: e?.message || 'Please try again.', variant: 'destructive' });
    }
    onUpdate();
  };

  const startEditPrices = () => {
    setPriceDraft({
      purchase_price: bike.purchase_price != null ? String(bike.purchase_price) : '',
      asking_price: bike.asking_price != null ? String(bike.asking_price) : '',
      sale_price: bike.sale_price != null ? String(bike.sale_price) : '',
    });
    setEditingPrices(true);
  };

  const savePrices = async () => {
    const parse = (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return null;
      const num = parseFloat(trimmed);
      return Number.isFinite(num) ? num : NaN;
    };
    const payload = {
      purchase_price: bike.source === 'customer_consignment' || bike.purchase_price_from_components ? bike.purchase_price ?? null : parse(priceDraft.purchase_price),
      asking_price: parse(priceDraft.asking_price),
      sale_price: parse(priceDraft.sale_price),
    };
    const invalid = Object.values(payload).some((v) => v !== null && (Number.isNaN(v as number) || (v as number) < 0));
    if (invalid) {
      toast({ title: 'Check the prices', description: 'Enter a number of 0 or more, or leave the box empty.', variant: 'destructive' });
      return;
    }
    setSavingPrices(true);
    const { error } = await supabase.from('bikes').update(payload).eq('id', bike.id);
    setSavingPrices(false);
    if (error) {
      toast({ title: 'Could not save the prices', description: error.message, variant: 'destructive' });
      return;
    }
    for (const change of priceChangeSummaries(bike, payload as any, {
      purchase_price: 'Purchase price',
      asking_price: 'Asking price',
      sale_price: 'Sale price',
    })) {
      logActivity(bike.id, {
        kind: 'price_change',
        action: change.field,
        summary: change.summary,
        detail: { from: change.from, to: change.to },
        actorId: profile?.id ?? null,
      });
    }
    setEditingPrices(false);
    toast({ title: 'Prices updated' });
    onUpdate();
    refreshCosts();
  };

  useEffect(() => {
    if (!bike?.id || inspectionMode || isMechanic) return;
    let active = true;
    supabase
      .from('sale_drafts')
      .select('payload, updated_at')
      .eq('bike_id', bike.id)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setSaleDraft(data ?? null);
      });
    return () => { active = false; };
  }, [bike?.id, inspectionMode, bike?.status, isMechanic]);

  const discardSaleDraft = async () => {
    const { error } = await supabase.from('sale_drafts').delete().eq('bike_id', bike.id);
    if (error) {
      toast({ title: 'Could not discard the draft', description: error.message, variant: 'destructive' });
      return;
    }
    setSaleDraft(null);
    toast({ title: 'Sale draft discarded' });
  };

  const handleDownloadLabel = async () => {
    setLabelBusy(true);
    try {
      await downloadBikeLabelsPdf(
        [
          {
            id: bike.id,
            reference: bike.reference,
            make: bike.make,
            model: bike.model,
            size: bike.size,
            colour: bike.colour,
            frame_number: bike.frame_number,
          },
        ],
        window.location.origin,
      );
      // Walkthrough step 6: the demo bike's label has been printed.
      if (bike.is_demo && bike.acquired_via !== 'part_exchange' && walkthrough.state.active) void walkthrough.save('flag', 'label_printed');
    } catch (e) {
      console.error(e);
      toast({ title: 'Could not generate the label PDF', variant: 'destructive' });
    } finally {
      setLabelBusy(false);
    }
  };

  const refreshCosts = async () => {

    if (!bike?.id) return;
    const [{ data: jobs }, { data: parts }, { data: stripped }] = await Promise.all([
      supabase.from('jobs').select('actual_cost, estimated_cost').eq('bike_id', bike.id),
      supabase.from('parts').select('cost_price, quantity, purchase_vat_treatment').eq('bike_id', bike.id),
      supabase.from('parts').select('cost_price, quantity').eq('stripped_from_bike_id', bike.id).eq('stock_status', 'in_stock'),
    ]);

    setJobsCost((jobs || []).reduce((s: number, j: any) => s + Number(j.actual_cost ?? j.estimated_cost ?? 0), 0));
    setPartsCost((parts || []).reduce((s: number, p: any) => s + purchaseVat(Number(p.cost_price ?? 0), p.purchase_vat_treatment, vatRegistered).netCost * Number(p.quantity ?? 1), 0));
    setStrippedInventoryValue((stripped || []).reduce((s: number, p: any) => s + Math.max(0, Number(p.cost_price ?? 0)) * Number(p.quantity ?? 1), 0));
  };

  useEffect(() => {
    if (!canSeePricing || !bike?.id) return;
    refreshCosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSeePricing, bike?.id, bike?.updated_at, vatRegistered]);

  useEffect(() => {
    if (!bike?.id) return;
    (async () => {
      try {
        setBikeComponents(await fetchBikeComponents(supabase, bike.id));
      } catch (e) {
        setBikeComponents([]);
        toast({ title: 'Fitted parts could not be loaded', description: (e as Error).message, variant: 'destructive' });
      }
    })();
  }, [bike?.id]);

  const handleCopyListing = async (platform: ListingPlatform) => {
    const res = await copyListing(platform, bike, bikeComponents);
    if (res.ok) {
      toast({ title: `Copied ${platform} listing`, description: res.format === 'html' ? 'Rich HTML on clipboard' : 'Plain text on clipboard' });
    } else {
      toast({ title: 'Copy failed', description: res.reason, variant: 'destructive' });
    }
  };


  const allStages = (hasCollection: boolean = true) => {
    // Build a single ordered list; we don't know if a collection exists here without a query,
    // but status values are unique across both lists so reverse-lookup works on the union.
    return [
      'awaiting_collection', 'in_transit', 'pending_intake',
      'intake', 'cleaning', 'inspection', 'pending_approval',
      'repair', 'photos', 'ready', 'listed', 'sold',
    ];
  };

  const getNextStage = (currentStatus: string) => {
    const stages = allStages();
    const i = stages.indexOf(currentStatus);
    if (i >= 0 && i < stages.length - 1) return stages[i + 1];
    return null;
  };

  const getPreviousStage = (currentStatus: string) => {
    const stages = allStages();
    const i = stages.indexOf(currentStatus);
    if (i > 0) return stages[i - 1];
    return null;
  };

  const getStageLabel = (stage: string) => {
    const labels: Record<string, string> = {
      'awaiting_collection': 'Awaiting Collection',
      'in_transit': 'Collected',
      'pending_intake': 'Delivered',
      'intake': 'Intake',
      'cleaning': 'Cleaning', 
      'inspection': 'Inspection',
      'pending_approval': 'Awaiting Owner Approval',
      'repair': 'Repair',
      'photos': 'Photos',
      'ready': 'Awaiting listing',
      'listed': 'Listed',
      'sold': 'Sold',
      'split_for_parts': 'Split for parts'
    };
    return labels[stage] || stage;
  };

  // Bikes that already have listing photos skip the Photos stage.
  const hasListingPhotos = Array.isArray(bike.listing_photos) && bike.listing_photos.length > 0;
  const rawNext = getNextStage(bike.status);
  const nextStage = rawNext === 'photos' && hasListingPhotos ? 'ready' : rawNext;
  // Photos can be taken once the bike is clean (past the cleaning stage).
  const canTakePhotos = ['inspection', 'pending_approval', 'repair', 'ready', 'listed'].includes(bike.status);
  const previousStage = getPreviousStage(bike.status);

  const formatCurrency = (amount: number | null) => {
    return amount ? `£${amount.toFixed(2)}` : '-';
  };

  const getSourceBadge = (source: string) => {
    const label = source === 'owned' ? 'Owned by us' : source === 'investor' ? 'Investor bike' : 'Customer consignment';
    const variant: 'default' | 'outline' | 'secondary' = source === 'owned' ? 'default' : source === 'investor' ? 'secondary' : 'outline';
    return <Badge variant={variant}>{label}</Badge>;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-4">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
          <Button variant="ghost" size="sm" onClick={onBack} className="w-fit">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to List
          </Button>
          <div className="min-w-0 space-y-1">
            <h1 className="break-words font-display text-[28px] font-bold leading-tight">
              {bike.year ? `${bike.year} ` : ''}{bike.make} {bike.model}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <span className="id-text">{bikeRef(bike as any)}</span>
              <DemoBadge show={bike.is_demo === true} />
              {!inspectionMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={handleRegenerateId}
                  disabled={regenBusy}
                  title="Rebuild the bike ID from the frame number"
                >
                  {regenBusy ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
                  Regenerate ID
                </Button>
              )}
              <StageFlap stage={bike.status} />
              <span className="text-xs text-muted-foreground">{bikeTrackingAgeLabel(bike)}</span>
            </div>
          </div>
        </div>
        {!inspectionMode && (
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button variant="outline" onClick={onEdit} className="w-full sm:w-auto">
              <Edit className="h-4 w-4 mr-2" />
              Edit Bike
            </Button>
            <Button
              variant="outline"
              onClick={handleDownloadLabel}
              data-tour={walkthrough.mark(bike.id, 'bike-label')}
              disabled={labelBusy}
              className="w-full sm:w-auto"
            >
              {labelBusy ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Printer className="h-4 w-4 mr-2" />
              )}
              Label (4x6 PDF)
            </Button>


            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full sm:w-auto">
                  <Copy className="h-4 w-4 mr-2" />
                  Copy listing
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {PLATFORMS.map((p) => (
                  <DropdownMenuItem key={p.value} onClick={() => handleCopyListing(p.value)}>
                    {p.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {!isMechanic && !isCustomerService && bike.status !== 'sold' && bike.status !== 'split_for_parts' && (
              <Button variant="outline" onClick={() => setShowBreak(true)} className="w-full sm:w-auto">
                <Wrench className="h-4 w-4 mr-2" />
                Break bike
              </Button>
            )}
            {isAdmin && (
              <Button
                variant="destructive"
                onClick={() => setShowDelete(true)}
                className="min-w-0"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete bike
              </Button>
            )}
            {previousStage && (
              <Button
                variant="outline"
                onClick={() => setDialogDirection('back')}
                className="min-w-0"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Move back to {getStageLabel(previousStage)}
              </Button>
            )}
            {bike.status === 'photos' && (
              <Button asChild className="w-full sm:w-auto">
                <Link to={`/bikes/${bike.id}/photos`}><Camera className="h-4 w-4 mr-2" />Take guided photos</Link>
              </Button>
            )}
            {canTakePhotos && (
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link to={`/bikes/${bike.id}/photos`}><Camera className="h-4 w-4 mr-2" />Guided photos</Link>
              </Button>
            )}
            {nextStage && !(isMechanic && nextStage === 'sold') && (bike.status !== 'photos' || hasListingPhotos) && (
              <Button onClick={() => setDialogDirection('forward')} className="w-full sm:w-auto">
                <ArrowRight className="h-4 w-4 mr-2" />
                Move to {getStageLabel(nextStage)}
              </Button>
            )}
          </div>
        )}
      </div>

      {bike.is_demo && !isMechanic && (
        <DemoBikePanel bike={bike} components={bikeComponents} sold={bike.sale_price != null} onRecordSale={() => setForceSaleDialog(true)} />
      )}

      {!inspectionMode && (
        <>
          {isAdmin && <AdminStatusSelect bike={bike} onUpdate={onUpdate} />}

          {/* Status Progress */}
          <StatusProgressBar currentStatus={bike.status} bikeId={bike.id} deliveryMethod={bike.delivery_method} />
          {!isMechanic && <HandoverButton bike={bike} onUpdate={onUpdate} />}

          <Separator />
        </>
      )}


      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Details */}
        <div className="lg:col-span-2 space-y-6">
          {/* Photos */}
          {showPhotos && (
            <BikePhotoGallery
              photos={Array.from(new Set([...(bike.listing_photos?.length ? bike.listing_photos : guidedPhotos), ...(bike.photos ?? [])]))}
              alt={`${bike.make} ${bike.model}`}
            />
          )}


          <Card>
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Make</label>
                  <p className="text-base">{bike.make}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Model</label>
                  <p className="text-base">{bike.model}</p>
                </div>
                {bike.year && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Year</label>
                    <p className="text-base">{bike.year}</p>
                  </div>
                )}
                {bike.size && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Size</label>
                    <p className="text-base">{bike.size}</p>
                  </div>
                )}
                {bike.colour && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Colour</label>
                    <p className="text-base">{bike.colour}</p>
                  </div>
                )}
                {bike.condition && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Condition</label>
                    <p className="text-base">{bike.condition}</p>
                  </div>
                )}
              </div>
              
              {bike.frame_number && (
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Frame Number</label>
                  <p className="text-base font-mono">{bike.frame_number}</p>
                </div>
              )}
              
              <div>
                <label className="text-sm font-medium text-muted-foreground">Source</label>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {getSourceBadge(bike.source)}
                  {bike.acquired_via === 'part_exchange' && (
                    <Badge variant="outline" data-tour={bike.is_demo ? 'part-exchange-badge' : undefined}>Taken in part exchange</Badge>
                  )}
                </div>
              </div>


              {bike.accessories_included && (
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Accessories Included</label>
                  <p className="text-base">{bike.accessories_included}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Full bike specification */}
          {!inspectionMode && (
            <BikeSpecificationSection
              bike={bike}
              onUpdate={onUpdate}
              canSeeCosts={hasRole('admin', 'owner', 'accountant')}
            />
          )}

          {!inspectionMode && bike.source === 'customer_consignment' && bike.external_owner_id && hasRole('admin', 'accountant') && (
            <ConsignmentPanel bikeId={bike.id} ownerId={bike.external_owner_id} onUpdate={onUpdate} />
          )}

          {/* Parts & Labour */}
          {canSeeCosts && !inspectionMode && (
            <BikeCostsSection bikeId={bike.id} onChange={refreshCosts} />
          )}

          {/* Pricing & finance lives in the rail (see below) */}

          {!isMechanic && !inspectionMode && bike.status !== 'sold' && (() => {
            const miss = missingListingFields(bike as any);
            return miss.length ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-warning/50 bg-warning/10 p-3 text-sm">
                <span>Listing details: {miss.length} missing ({miss.map((m) => m.label.replace(/ \(.*\)$/, '')).join(', ')})</span>
                <Button size="sm" variant="outline" onClick={() => setShowFixDetails(true)}>Fill in</Button>
              </div>
            ) : null;
          })()}
          <FixListingProblemsDialog bikeId={bike.id} open={showFixDetails} onOpenChange={setShowFixDetails} saveOnly onDone={onUpdate} />
          {!isMechanic && !inspectionMode && (
            <Card id="listing-images-section">
              <CardHeader>
                <CardTitle className="text-xl">Listing images</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {listingPhotos.length
                    ? `${listingPhotos.length} image${listingPhotos.length === 1 ? '' : 's'} · first image is main`
                    : 'No listing images yet — marketplaces need at least one'}
                </p>
              </CardHeader>
              <CardContent>
                <PhotoUpload
                  bucket="bike-photos"
                  path={`bike-${bike.id}`}
                  photos={listingPhotos}
                  onChange={saveListingPhotos}
                  maxPhotos={24}
                  allowReorder
                  dropzone
                  allowRemoveAll
                />
                <p className="mt-3 text-xs text-muted-foreground">eBay receives up to 24 images. Shopify receives the first 10.</p>
              </CardContent>
            </Card>
          )}
          {!isMechanic && !inspectionMode && !bike.is_demo && <ShopifyListingCard bikeId={bike.id} />}
          {!isMechanic && !inspectionMode && !bike.is_demo && <SquarespaceListingCard bikeId={bike.id} />}

          {!isMechanic && !inspectionMode && !bike.is_demo && <EbayListingCard bikeId={bike.id} refreshKey={`${bike.updated_at ?? ''}|${JSON.stringify(bike.listing_photos ?? [])}|${bike.make ?? ''}|${bike.model ?? ''}|${bike.year ?? ''}|${bike.asking_price ?? ''}`} />}


          {bike.source === 'investor' && canSeeCosts && !inspectionMode && (
            <Card>
              <CardHeader>
                <CardTitle>Investor</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Investor ID</label>
                    <p className="text-base font-mono text-xs break-all">{bike.investor_id || '-'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Profit share</label>
                    <p className="text-base">{bike.profit_share_pct != null ? `${bike.profit_share_pct}%` : '-'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Purchase cost (investor)</label>
                    <p className="text-base">{formatCurrency(bike.purchase_cost)}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-3">See the Cost & profit breakdown above for the investor's calculated return.</p>
              </CardContent>
            </Card>
          )}




          {/* Descriptions */}
          {showDescriptions && (bike.description || bike.listing_description) && (
            <Card>
              <CardHeader>
                <CardTitle>Descriptions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {bike.description && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Internal Notes</label>
                    <p className="text-base whitespace-pre-wrap">{bike.description}</p>
                  </div>
                )}
                {bike.listing_description && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Listing Description</label>
                    <p className="text-base whitespace-pre-wrap">{bike.listing_description}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Rail: money, logistics, history */}
        <div className="space-y-6">
          {/* Mechanics see the advertised asking price, never acquisition, sale or profit values. */}
          {isMechanic && !inspectionMode && (
            <Card>
              <CardHeader><CardTitle className="text-xl">Asking price</CardTitle></CardHeader>
              <CardContent><p className="text-lg font-medium tabular">{formatCurrency(bike.asking_price)}</p></CardContent>
            </Card>
          )}

          {/* Pricing & finance */}
          {canSeePricing && !inspectionMode && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-xl">Pricing &amp; finance</CardTitle>
                <div className="flex flex-wrap justify-end gap-2">
                {/* The demo bike must never reach eBay; the server refuses it too. */}
                {!bike.is_demo && <EbayPriceCheck query={defaultSearch([bike.year, bike.make, bike.model])} bikeId={bike.id} condition="used" />}
                {!editingPrices && (
                  <Button variant="outline" size="sm" onClick={startEditPrices}>
                    <Edit className="h-4 w-4 mr-2" />
                    Edit
                  </Button>
                )}
                </div>
              </CardHeader>
              <CardContent>
                {canSeeCosts && (
                  <div className="flex flex-wrap items-baseline gap-2">
                    <MarginTriple cost={bike.purchase_price} asking={bike.asking_price} className="text-lg" />
                  </div>
                )}
                {editingPrices ? (
                  <div className="mt-4 space-y-3">
                    <div className={`grid gap-3 ${canSeeCosts ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
                      {canSeeCosts && (
                      <div className="space-y-1">
                        <Label htmlFor="price-purchase" className="label-text">Purchase</Label>
                        <Input
                          id="price-purchase"
                          type="number"
                          min="0"
                          step="0.01"
                          value={priceDraft.purchase_price}
                          onChange={(e) => setPriceDraft((d) => ({ ...d, purchase_price: e.target.value }))}
                          disabled={bike.source === 'customer_consignment' || bike.purchase_price_from_components}
                        />
                        {bike.source === 'customer_consignment' ? (
                          <p className="text-xs text-muted-foreground">Calculated from asking price less all bike costs and agreed commission.</p>
                        ) : bike.purchase_price_from_components && (
                          <p className="text-xs text-muted-foreground">Calculated from fitted component build costs.</p>
                        )}
                      </div>
                      )}
                      <div className="space-y-1">
                        <Label htmlFor="price-asking" className="label-text">Asking</Label>
                        <Input
                          id="price-asking"
                          type="number"
                          min="0"
                          step="0.01"
                          value={priceDraft.asking_price}
                          onChange={(e) => setPriceDraft((d) => ({ ...d, asking_price: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="price-sale" className="label-text">Sale</Label>
                        <Input
                          id="price-sale"
                          type="number"
                          min="0"
                          step="0.01"
                          value={priceDraft.sale_price}
                          onChange={(e) => setPriceDraft((d) => ({ ...d, sale_price: e.target.value }))}
                        />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">Changing the sale price also updates unpaid sale invoices. Paid invoices stay unchanged.</p>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={savePrices} disabled={savingPrices}>
                        {savingPrices && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingPrices(false)} disabled={savingPrices}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                <div className={`mt-4 grid gap-4 ${canSeeCosts ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
                  {canSeeCosts && (
                  <div>
                    <p className="label-text">Purchase</p>
                    <p className="text-base font-medium tabular">{formatCurrency(bike.purchase_price)}</p>
                    {bike.source === 'customer_consignment' ? (
                      <p className="text-xs text-muted-foreground">Asking price − all bike costs − agreed commission. Requires an asking price and agreement.</p>
                    ) : bike.purchase_price_from_components && (
                      <p className="text-xs text-muted-foreground">Synced from component build costs</p>
                    )}
                  </div>
                  )}
                  <div>
                    <p className="label-text">Asking</p>
                    <p className="text-base font-medium tabular">{formatCurrency(bike.asking_price)}</p>
                  </div>
                  <div>
                    <p className="label-text">Sale</p>
                    <p className="text-base font-medium tabular">{formatCurrency(bike.sale_price)}</p>
                  </div>
                </div>
                )}


                <div className="mt-4"><PurchaseVatFields value={bike.purchase_vat_treatment} gross={Number(bike.purchase_price || 0)} disabled={!!bike.quickbooks_purchase_journal_id || !!bike.xero_purchase_journal_id || bike.source === 'customer_consignment'} onChange={async treatment => {
                  const { error } = await supabase.from('bikes').update({ purchase_vat_treatment: treatment, ...(treatment === 'standard_20' ? { finance_scheme: 'vat_qualifying' as const } : {}) }).eq('id', bike.id);
                  if (error) toast({ title: 'Could not save purchase VAT', description: error.message, variant: 'destructive' }); else onUpdate();
                }} /></div>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  {vatRegistered && (
                  <div>
                    <p className="label-text">VAT scheme</p>
                    <p className="text-base">{bike.is_export ? 'No VAT (Export)' : bike.finance_scheme?.replaceAll('_', ' ') || '-'}</p>
                  </div>
                  )}
                  {(bike.source === 'customer_consignment' ? bike.consigned_on : bike.purchase_date) && (
                    <div>
                      <p className="label-text">{bike.source === 'customer_consignment' ? 'Consigned on' : 'Purchase date'}</p>
                      <p className="text-base tabular">{new Date(bike.source === 'customer_consignment' ? `${bike.consigned_on}T00:00:00` : bike.purchase_date).toLocaleDateString('en-GB')}</p>
                    </div>
                  )}
                </div>

                {canSeeCosts && (
                <div className="mt-4 rounded-md border p-3">
                  <div className="label-text">QuickBooks postings</div>
                  <div className="mt-2 space-y-1 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-muted-foreground">
                        Stock in {stockInDocNumber(bike.reference) ? `· ${stockInDocNumber(bike.reference)}` : ''}
                      </span>
                      <Badge
                        variant={
                          bike.purchase_sync_status === 'synced'
                            ? 'success'
                            : bike.purchase_sync_status === 'failed'
                              ? 'destructive'
                              : 'secondary'
                        }
                      >
                        {bike.purchase_sync_status === 'synced'
                          ? 'Posted'
                          : bike.purchase_sync_status === 'failed'
                            ? 'Failed'
                            : bike.purchase_sync_status === 'skipped'
                              ? 'No purchase price'
                              : 'Not posted'}
                      </Badge>
                    </div>
                    {bike.purchase_sync_error && (
                      <p className="text-xs text-destructive">{bike.purchase_sync_error}</p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-muted-foreground">
                        Stock out {stockOutDocNumber(bike.reference) ? `· ${stockOutDocNumber(bike.reference)}` : ''}
                      </span>
                      <Badge variant={bike.status === 'sold' ? 'success' : 'secondary'}>
                        {bike.status === 'sold' ? 'Posted on sale' : 'Pending sale'}
                      </Badge>
                    </div>
                  </div>
                </div>
                )}

                {canSeeCosts && (
                <BikeCostBreakdown
                  bike={bike}
                  partsCost={partsCost}
                  jobsCost={jobsCost}
                  strippedInventoryValue={strippedInventoryValue}
                />
                )}
              </CardContent>
            </Card>
          )}

          {canSeePricing && !inspectionMode && (
            <BikeInvoicesCard
              bikeId={bike.id}
              canRaise={hasRole('admin', 'owner', 'accountant') && !['sold', 'collected', 'delivered', 'split_for_parts'].includes(bike.status)}
              onRaise={() => setForceSaleDialog(true)}
              refreshKey={bike.updated_at}
            />
          )}

          {/* Saved sale draft */}
          {!inspectionMode && saleDraft && hasRole('admin', 'owner', 'accountant') && !['sold', 'collected', 'delivered'].includes(bike.status) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Sale draft saved</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                  Nothing has been invoiced yet. Sale price £{Number(saleDraft.payload?.salePrice || 0).toFixed(2)}
                  {saleDraft.payload?.newCustomer?.name ? ` · ${saleDraft.payload.newCustomer.name}` : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setForceSaleDialog(true)}>Continue sale</Button>
                  <Button size="sm" variant="outline" onClick={discardSaleDraft}>Discard draft</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {!inspectionMode && !bike.is_demo && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Truck className="h-5 w-5" />
                  Logistics
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y">
                <CollectionStatus bikeId={bike.id} onUpdate={onUpdate} embedded />
                <CollectionStatus bikeId={bike.id} direction="outbound" onUpdate={onUpdate} embedded />
              </CardContent>
            </Card>
          )}

          {/* Intake */}
          {!inspectionMode && <IntakeTask bike={bike} onUpdate={onUpdate} />}

          
          {/* Show cleaning task if bike is in cleaning status */}
          {bike.status === 'cleaning' && (
            <CleaningTask bike={bike} onUpdate={onUpdate} />
          )}

          {/* Inspection record */}
          <InspectionTask bike={bike} onUpdate={onUpdate} />

          {/* Stage notes & photos history */}
          {!inspectionMode && <BikeActivity bikeId={bike.id} canSeePricing={canSeeCosts} />}



        </div>
      </div>

      {/* Record sale */}
      {!isMechanic && (forceSaleDialog || (dialogDirection === 'forward' && nextStage === 'sold')) && (
        <RecordSaleDialog
          isOpen={true}
          onClose={() => { setDialogDirection(null); setForceSaleDialog(false); }}
          bike={bike}
          prefill={forceSaleDialog && !bike.is_demo ? salePrefill : undefined}
          initialCustomerId={buildCustomerId}
          onSuccess={() => {
            supabase.from('sale_drafts').select('payload, updated_at').eq('bike_id', bike.id).maybeSingle()
              .then(({ data }) => setSaleDraft(data ?? null));
            onUpdate();
          }}
        />
      )}

      {/* Advance/Revert Stage Dialog */}
      {dialogDirection &&
        !(dialogDirection === 'forward' && nextStage === 'sold') &&
        (dialogDirection === 'forward' ? nextStage : previousStage) && (
        <AdvanceStageDialog
          isOpen={true}
          onClose={() => setDialogDirection(null)}
          bike={bike}
          nextStage={(dialogDirection === 'forward' ? nextStage : previousStage) as string}
          nextStageLabel={
            dialogDirection === 'forward'
              ? getStageLabel(nextStage as string)
              : `${getStageLabel(previousStage as string)} (revert)`
          }
          onSuccess={onUpdate}
        />
      )}

      <BreakBikeDialog open={showBreak} onOpenChange={setShowBreak} bike={bike} onDone={onUpdate} />

      {isAdmin && (
        <DeleteBikeDialog
          bike={bike}
          open={showDelete}
          onOpenChange={setShowDelete}
          onDeleted={() => {
            onUpdate();
            onBack();
          }}
        />
      )}
    </div>
  );
}