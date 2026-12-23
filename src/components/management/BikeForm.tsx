import { loadInvestorDirectory } from '@/lib/investorDirectory';
import { useEffect, useState } from 'react';
import PurchaseVatFields from './PurchaseVatFields';
import { hidesFinancials } from '@/lib/staffRoles';
import { bikeFormPayloadForRoles } from '@/lib/bikeFormPrivacy';
import { bookingFailure } from '@/lib/bookingError';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { format } from 'date-fns';
import { CalendarIcon, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import PhotoUpload from '@/components/PhotoUpload';
import { usePhotoUploading } from '@/utils/photoUpload';
import { tryPostPurchase } from '@/lib/quickbooks';
import { tryPostXeroPurchase } from '@/lib/xero';
import OwnerForm from '@/components/management/OwnerForm';
import AddInvestorDialog from '@/components/management/AddInvestorDialog';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activity';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useVatRegistered } from '@/hooks/useVatRegistered';
import { useStorageBays } from '@/hooks/useStorageBays';
import LocationSelect from '@/components/bike/LocationSelect';
import BikeCatalogLookup from '@/components/management/BikeCatalogLookup';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { DEMO_SAMPLE } from '@/lib/walkthroughContent';
import { Progress } from '@/components/ui/progress';
import { BIKE_TYPES } from '@/lib/bikeSpec';
import { FRAME_MATERIALS, readinessScore } from '@/lib/listingReadiness';
import { saveCatalogBike, spokesCatalogColumns, upsertComponentsForBike, describeLinkResult, type MappedBike } from '@/lib/spokes';




const bikeSchema = z.object({
  make: z.string().min(1, 'Make is required'),
  model: z.string().min(1, 'Model is required'),
  year: z.number().optional(),
  size: z.string().optional(),
  colour: z.string().optional(),
  storage_bay_id: z.string().optional(),
  condition: z.string().optional(),
  bike_type: z.string().optional(),
  frame_material: z.string().max(65).optional(),
  condition_notes: z.string().max(1000).optional(),
  frame_number: z.string().optional(),
  mpn: z.string().trim().max(65).optional(),
  accessories_included: z.string().optional(),
  source: z.enum(['owned', 'customer_consignment', 'investor']),
  external_owner_id: z.string().uuid().optional(),
  investor_id: z.string().uuid().optional(),
  profit_share_pct: z.number().min(0).max(100).optional(),
  purchase_cost: z.number().optional(),
  purchase_vat_treatment: z.enum(['standard_20', 'margin_scheme', 'no_vat']).nullable().optional(),
  
  purchase_price: z.number().optional(),
  asking_price: z.number().optional(),
  collection_cost: z.number().optional(),
  delivery_cost: z.number().optional(),
  purchase_date: z.date().optional(),
  consigned_on: z.date().optional(),
  finance_scheme: z.enum(['vat_qualifying', 'margin_scheme', 'commercial_vat']),
  is_export: z.boolean().default(false),
  description: z.string().optional(),
  listing_description: z.string().optional(),

  // Collection fields
  arrange_collection: z.boolean().default(false),
  collection_sender_name: z.string().optional(),
  collection_sender_email: z.string().email().optional().or(z.literal('')),
  collection_sender_phone: z.string().optional(),
  collection_address_street: z.string().optional(),
  collection_address_city: z.string().optional(),
  collection_address_postcode: z.string().optional(),
  collection_instructions: z.string().optional(),
}).refine(
  (data) => {
    if (data.arrange_collection) {
      return (
        data.collection_sender_name &&
        data.collection_sender_email &&
        data.collection_sender_phone &&
        data.collection_address_street &&
        data.collection_address_city &&
        data.collection_address_postcode
      );
    }
    return true;
  },
  {
    message: 'All collection details are required when arranging collection',
    path: ['arrange_collection']
  }
).refine(
  (data) => data.source !== 'customer_consignment' || !!data.external_owner_id,
  {
    message: 'Please select an owner for a customer consignment bike',
    path: ['external_owner_id'],
  }
).refine(
  (data) => data.source !== 'investor' || !!data.investor_id,
  {
    message: 'Please select an investor for an investor bike',
    path: ['investor_id'],
  }
).refine(
  (data) => data.source !== 'investor' || (data.profit_share_pct !== undefined && data.profit_share_pct >= 0 && data.profit_share_pct <= 100),
  {
    message: 'Profit share % is required for investor bikes (0-100)',
    path: ['profit_share_pct'],
  }
);

interface BikeFormProps {
  bike?: any;
  onSuccess: () => void;
  onCancel: () => void;
}

export default function BikeForm({ bike, onSuccess, onCancel }: BikeFormProps) {
  const walkthrough = useWalkthrough();
  // Step 4 of the walkthrough: the bike being added is the demo bike.
  const demo = !bike && walkthrough.state.active && walkthrough.state.stage === 'add_bike';
  const { vatRegistered } = useVatRegistered();
  const [photos, setPhotos] = useState<string[]>(bike?.photos || []);
  const [listingPhotos, setListingPhotos] = useState<string[]>(bike?.listing_photos || []);
  const [photosDirty, setPhotosDirty] = useState(false);
  const [listingPhotosDirty, setListingPhotosDirty] = useState(false);
  const [uploadPath] = useState(() => `bike-${bike?.id || `new-${crypto.randomUUID()}`}`);
  const [submitting, setSubmitting] = useState(false);
  const uploadingPhoto = usePhotoUploading();
  const { bays: storageBays } = useStorageBays();
  const [owners, setOwners] = useState<Array<{ id: string; name: string; email: string | null; phone: string | null; address: string | null }>>([]);
  const [investors, setInvestors] = useState<Array<{ user_id: string; name: string; email: string }>>([]);
  const [showOwnerDialog, setShowOwnerDialog] = useState(false);
  const [showInvestorDialog, setShowInvestorDialog] = useState(false);
  const [spokesFill, setSpokesFill] = useState<{ raw: any; mapped: MappedBike; size: string | null } | null>(null);
  const { profile, hasRole, roles } = useAuth();
  const isMechanic = hidesFinancials(roles);


  const loadOwners = async () => {
    const { data, error } = await supabase
      .from('external_owners')
      .select('id, name, email, phone, address')
      .eq('is_demo', false)
      .order('name');
    if (!error && data) setOwners(data as any);
  };

  const loadInvestors = async () => {
    try {
      setInvestors(await loadInvestorDirectory());
    } catch (error) {
      toast({ title: 'Could not load investors', description: (error as Error).message, variant: 'destructive' });
    }
  };

  useEffect(() => {
    loadOwners();
    loadInvestors();
  }, []);

  const form = useForm<z.infer<typeof bikeSchema>>({
    resolver: zodResolver(bikeSchema),
    defaultValues: {
      make: bike?.make || '',
      model: bike?.model || '',

      year: bike?.year || undefined,
      size: bike?.size || '',
      colour: bike?.colour || '',
      storage_bay_id: bike?.storage_bay_id || '',
      condition: bike?.condition || '',
      bike_type: (bike as any)?.bike_type || '',
      frame_material: (bike as any)?.frame_material || '',
      condition_notes: (bike as any)?.condition_notes || '',
      frame_number: bike?.frame_number || '',
      mpn: (bike as any)?.mpn || '',
      accessories_included: bike?.accessories_included || '',
      source: bike?.source || 'owned',
      external_owner_id: bike?.external_owner_id || undefined,
      investor_id: bike?.investor_id || undefined,
      profit_share_pct: bike?.profit_share_pct ?? undefined,
      purchase_cost: bike?.purchase_cost ?? undefined,
      purchase_vat_treatment: bike?.purchase_vat_treatment ?? null,
      
      purchase_price: bike?.purchase_price || (demo ? DEMO_SAMPLE.purchasePrice : undefined),
      asking_price: bike?.asking_price || (demo ? DEMO_SAMPLE.askingPrice : undefined),
      collection_cost: bike?.collection_cost ?? undefined,
      delivery_cost: bike?.delivery_cost ?? undefined,
      purchase_date: bike?.source !== 'customer_consignment' && bike?.purchase_date ? new Date(bike.purchase_date) : undefined,
      consigned_on: bike?.consigned_on ? new Date(`${bike.consigned_on}T00:00:00`) : undefined,
      finance_scheme: bike?.is_export ? 'vat_qualifying' : bike?.finance_scheme || 'margin_scheme',
      is_export: Boolean(bike?.is_export),
      description: bike?.description || '',
      listing_description: bike?.listing_description || '',

      arrange_collection: false,
      collection_sender_name: '',
      collection_sender_email: '',
      collection_sender_phone: '',
      collection_address_street: '',
      collection_address_city: '',
      collection_address_postcode: '',
      collection_instructions: '',
    },
  });

  const onSubmit = async (submitted: z.infer<typeof bikeSchema>) => {
    if (demo && !spokesFill) {
      toast({ title: 'Fill in the bike details first', description: `Search “${DEMO_SAMPLE.search}” under Fill in bike details and pick the match.`, variant: 'destructive' });
      return;
    }
    // The demo bike is always ours and is never collected by a courier.
    const values = demo ? { ...submitted, source: 'owned' as const, arrange_collection: false } : submitted;
    setSubmitting(true);
    try {
      const { arrange_collection, collection_sender_name, collection_sender_email, 
              collection_sender_phone, collection_address_street, collection_address_city,
              collection_address_postcode, collection_instructions, purchase_date, consigned_on, ...bikeFields } = values;

      // Spec/flags pulled from a 99spokes lookup (make/model/size/year already
      // live in the form fields, so they are stripped out here).
      const spokesExtras: Record<string, any> = {};
      if (spokesFill) {
        const { make, model, year, size, ...rest } = spokesFill.mapped.bikeFields;
        Object.assign(spokesExtras, rest);
        spokesExtras.spec_values = {
          ...(bike?.spec_values || {}),
          ...spokesFill.mapped.specValues,
        };
        // Store the complete 99spokes record alongside the mapped values.
        Object.assign(spokesExtras, spokesCatalogColumns(spokesFill.raw, spokesFill.size));
      }

      for (const k of ['bike_type', 'frame_material', 'condition_notes'] as const) {
        if ((bikeFields as any)[k]) delete spokesExtras[k];
        else delete (bikeFields as any)[k];
      }
      const bikeData = bikeFormPayloadForRoles({
        ...bikeFields,
        finance_scheme: bikeFields.is_export ? 'vat_qualifying' : bikeFields.finance_scheme,
        ...spokesExtras,
        mpn: bikeFields.mpn?.trim() || null,
        external_owner_id: bikeFields.source === 'customer_consignment' ? bikeFields.external_owner_id : null,
        investor_id: bikeFields.source === 'investor' ? bikeFields.investor_id : null,
        profit_share_pct: bikeFields.source === 'investor' ? bikeFields.profit_share_pct : null,
        purchase_cost: bikeFields.source === 'investor' ? bikeFields.purchase_cost : (bikeFields as any).purchase_cost ?? null,
        ...(bikeFields.source === 'customer_consignment' ? { consigned_on: consigned_on ? format(consigned_on, 'yyyy-MM-dd') : null } : { purchase_date: purchase_date ? `${format(purchase_date, 'yyyy-MM-dd')}T00:00:00.000Z` : null, consigned_on: null }),
        fulfillment_type: 'stocked_by_me',
        // Only set status on create, or when arranging collection for a bike
        // still awaiting intake. Plain edits never change the stage.
        ...(!bike
          ? { status: arrange_collection ? 'awaiting_collection' : 'pending_intake' }
          : arrange_collection && bike.status === 'pending_intake'
            ? { status: 'awaiting_collection' }
            : {}),
        storage_bay_id: bikeFields.storage_bay_id || null,
        ...(!bike || photosDirty ? { photos } : {}),
        ...(!bike || listingPhotosDirty ? { listing_photos: listingPhotos } : {}),
      }, roles, !!bike);
      if (demo) (bikeData as any).is_demo = true;


      let bikeId = bike?.id;

      if (bike) {
        const { data: saved, error } = await supabase
          .from('bikes')
          .update(bikeData as any)
          .eq('id', bike.id)
          .select('reference')
          .maybeSingle();
        if (error) throw error;
        if (!saved) throw new Error('Bike not found or you cannot edit it.');
        const newRef = saved.reference;
        const refChanged = !!newRef && newRef !== bike.reference;
        const changed = Object.keys(bikeData).filter((key) => {
          const before = (bike as any)[key];
          const after = (bikeData as any)[key];
          return JSON.stringify(before ?? null) !== JSON.stringify(after ?? null);
        });
        if (changed.length) {
          logActivity(bike.id, {
            kind: 'detail_change',
            action: 'edited',
            summary: `Bike details edited (${changed.map((c) => c.replace(/_/g, ' ')).join(', ')})`,
            detail: { fields: changed },
          });
        }
        toast(refChanged
          ? { title: 'Bike updated successfully', description: `Bike ID updated to ${newRef} from the frame number. Reprint the label if one is on the bike.` }
          : { title: 'Bike updated successfully' });
      } else {
        const { data, error } = await supabase
          .from('bikes')
          .insert(bikeData as any)
          .select('id')
          .single();
        if (error) throw error;
        bikeId = data.id;
        logActivity(bikeId as string, {
          kind: 'bike',
          action: 'created',
          summary: `Bike added: ${bikeData.make ?? ''} ${bikeData.model ?? ''}`.trim(),
          detail: {},
        });
        toast({ title: 'Bike created successfully' });

        // Post the purchase to Xero stock too (skipped when Xero isn't connected).
        // The demo bike never goes to accounting (the server refuses it as well).
        if (!demo) void tryPostXeroPurchase(bikeId).then((r) => {
          if (!r.ok) toast({ title: 'Xero purchase not posted', description: r.error, variant: 'destructive' });
        });
        // Post the purchase to QuickBooks stock (purchase price only).
        const posted = demo ? { ok: true as const } : await tryPostPurchase(bikeId);
        if (!posted.ok) {
          toast({
            title: 'QuickBooks purchase not posted',
            description: posted.error,
            variant: 'destructive',
          });
        }
      }

      // Grow our own catalogue + components library from the 99spokes record.
      if (spokesFill && bikeId) {
        try {
          await saveCatalogBike(spokesFill.raw, spokesFill.mapped);
          const link = await upsertComponentsForBike(bikeId, spokesFill.mapped.components);
          toast({
            title: link.failed.length ? 'Some parts were not added' : `${link.linked} parts added to the bike`,
            description: describeLinkResult(link),
            variant: link.failed.length ? 'destructive' : undefined,
          });
        } catch (e: any) {
          toast({ title: 'Spec saved, components not linked', description: e.message, variant: 'destructive' });
        }
      }



      // Arrange collection if requested
      if (arrange_collection && bikeId) {
        const { data: collectionData, error: collectionError } = await supabase.functions.invoke('create-collection-order', {
          body: {
            bike_id: bikeId,
            sender_name: collection_sender_name,
            sender_email: collection_sender_email,
            sender_phone: collection_sender_phone,
            address_street: collection_address_street,
            address_city: collection_address_city,
            address_postcode: collection_address_postcode,
            delivery_instructions: collection_instructions
          }
        });

        const failure = await bookingFailure(collectionData, collectionError);
        if (failure) {
          toast({
            title: 'Collection booking failed',
            description: `Bike saved but collection not arranged: ${failure.message} Retry from bike details.`,
            variant: 'destructive'
          });
        } else {
          toast({
            title: 'Collection arranged',
            description: collectionData.tracking_number ? `Tracking: ${collectionData.tracking_number}` : 'Collection order created successfully'
          });
        }
      }
      
      onSuccess();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {demo && (
                <p className="rounded-md border border-primary bg-secondary p-3 text-sm">
                  <span className="font-semibold">Demo bike.</span> Search “{DEMO_SAMPLE.search}” below and pick the match. Sample prices are filled in for you. Nothing about this bike is sent to eBay, your website, your accounts or a courier.
                </p>
              )}
              <div data-tour={spokesFill ? undefined : 'bike-lookup'}>
              <BikeCatalogLookup
                onApply={({ make, model, size, summary }) => {
                  const existing = [form.getValues('make'), form.getValues('model'), form.getValues('size')].filter(
                    (v) => v && String(v).trim(),
                  );
                  if (existing.length > 0 && !window.confirm('Overwrite the make, model and size already entered?')) {
                    return;
                  }
                  form.setValue('make', make, { shouldDirty: true, shouldValidate: true });
                  form.setValue('model', model, { shouldDirty: true, shouldValidate: true });
                  if (size) form.setValue('size', size, { shouldDirty: true });
                  if (summary && !form.getValues('description')?.trim()) {
                    form.setValue('description', summary, { shouldDirty: true });
                  }
                  toast({ title: 'Bike details filled from catalog' });
                }}
                onSpokesSelect={(payload) => {
                  const { mapped, size } = payload;
                  const f = mapped.bikeFields;
                  if (f.make) form.setValue('make', f.make, { shouldDirty: true, shouldValidate: true });
                  if (f.model) form.setValue('model', f.model, { shouldDirty: true, shouldValidate: true });
                  if (f.year) form.setValue('year', f.year, { shouldDirty: true });
                  if (size) form.setValue('size', size, { shouldDirty: true });
                  if ((f as any).bike_type && !form.getValues('bike_type')) form.setValue('bike_type', (f as any).bike_type, { shouldDirty: true });
                  if ((f as any).frame_material && !form.getValues('frame_material')) form.setValue('frame_material', (f as any).frame_material, { shouldDirty: true });
                  if (f.colour && !form.getValues('colour')?.trim()) {
                    form.setValue('colour', f.colour, { shouldDirty: true });
                  }
                  setSpokesFill(payload);
                  toast({
                    title: 'Bike details found',
                    description: `${mapped.components.length} components will be added when you save.`,
                  });
                }}
              />
              </div>

              {spokesFill && (
                <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground flex items-center justify-between gap-2">
                  <span>
                    Bike details attached — {spokesFill.mapped.components.length} components will be linked on save.
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setSpokesFill(null)}>
                    Remove
                  </Button>
                </div>
              )}


              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                <FormField
                  control={form.control}
                  name="make"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Make *</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Trek, Specialized" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="model"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Model *</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Domane, Tarmac" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="year"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Year</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          placeholder="2023" 
                          value={field.value ?? ''}
                          onChange={e => field.onChange(e.target.value ? parseInt(e.target.value) : undefined)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="size"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Size</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Medium, 54cm" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="colour"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Colour</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Blue, Black" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="condition"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Condition</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select condition" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="new">New</SelectItem>
                        <SelectItem value="as_new">As New</SelectItem>
                        <SelectItem value="excellent">Excellent</SelectItem>
                        <SelectItem value="good">Good</SelectItem>
                        <SelectItem value="fair">Fair</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="storage_bay_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Storage location</FormLabel>
                    <FormControl>
                      <LocationSelect
                        value={field.value || null}
                        onChange={(bayId) => field.onChange(bayId ?? '')}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />


              <FormField
                control={form.control}
                name="frame_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Frame Number</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., WTU123456789" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />


              <FormField
                control={form.control}
                name="mpn"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Manufacturer part number (MPN)</FormLabel>
                    <FormControl>
                      <Input placeholder="Leave blank if unknown" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="accessories_included"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Accessories Included</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="List any accessories, parts, or extras included..."
                        {...field} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="source"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Source</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select source" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="owned">Owned by us</SelectItem>
                        <SelectItem value="customer_consignment">Customer consignment</SelectItem>
                        <SelectItem value="investor">Investor bike</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {form.watch('source') === 'customer_consignment' && (
                <FormField
                  control={form.control}
                  name="external_owner_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Owner *</FormLabel>
                      <div className="flex gap-2">
                        <Select
                          onValueChange={(val) => {
                            field.onChange(val);
                            const o = owners.find((x) => x.id === val);
                            if (o && form.getValues('arrange_collection')) {
                              if (!form.getValues('collection_sender_name')) form.setValue('collection_sender_name', o.name);
                              if (!form.getValues('collection_sender_email') && o.email) form.setValue('collection_sender_email', o.email);
                              if (!form.getValues('collection_sender_phone') && o.phone) form.setValue('collection_sender_phone', o.phone);
                            }
                          }}
                          value={field.value || ''}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder={owners.length ? 'Select owner' : 'No owners yet — add one'} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {owners.map((o) => (
                              <SelectItem key={o.id} value={o.id}>
                                {o.name}{o.email ? ` — ${o.email}` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button type="button" variant="outline" size="icon" onClick={() => setShowOwnerDialog(true)}>
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                      <FormDescription>Customer who owns this consigned bike</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {form.watch('source') === 'investor' && (
                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                  <FormField
                    control={form.control}
                    name="investor_id"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Investor *</FormLabel>
                        <div className="flex gap-2">
                          <Select onValueChange={field.onChange} value={field.value || ''}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder={investors.length ? 'Select investor' : 'No investors yet — add one'} />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {investors.map((i) => (
                                <SelectItem key={i.user_id} value={i.user_id}>
                                  {i.name} — {i.email}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button type="button" variant="outline" size="icon" onClick={() => setShowInvestorDialog(true)}>
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                        <FormDescription>Investor who funded this bike</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {!isMechanic && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="profit_share_pct"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Profit share % *</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              placeholder="50"
                              value={field.value ?? ''}
                              onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                            />
                          </FormControl>
                          <FormDescription>Investor's share of net profit (0–100)</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="purchase_cost"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Purchase cost</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              step="0.01"
                              placeholder="0.00"
                              value={field.value ?? ''}
                              onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                            />
                          </FormControl>
                          <FormDescription>Investor's cost basis for net profit calc</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {!isMechanic && (
          <Card>
            <CardHeader>
              <CardTitle>Pricing & Finance</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <PurchaseVatFields value={form.watch('purchase_vat_treatment')} gross={Number(form.watch('purchase_price') || 0)} disabled={!!bike?.quickbooks_purchase_journal_id || !!bike?.xero_purchase_journal_id || form.watch('source') === 'customer_consignment'} onChange={value => { form.setValue('purchase_vat_treatment', value); if (value === 'standard_20') form.setValue('finance_scheme', 'vat_qualifying'); }} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="purchase_price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Purchase Price</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          step="0.01" 
                          placeholder="0.00" 
                          value={field.value ?? ''}
                          onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                          disabled={form.watch('source') === 'customer_consignment' || bike?.purchase_price_from_components}
                        />
                      </FormControl>
                      <FormDescription>
                        {form.watch('source') === 'customer_consignment'
                          ? 'Calculated automatically from asking price less all bike costs and agreed commission. An asking price and agreement are required.'
                          : bike?.purchase_price_from_components
                          ? 'Calculated from fitted component build costs on the bike specification'
                          : 'Cost to acquire the bike'}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="asking_price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Asking Price</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          step="0.01" 
                          placeholder="0.00" 
                          value={field.value ?? ''}
                          onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                        />
                      </FormControl>
                      <FormDescription>Listed sale price</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="collection_cost"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Collection Cost</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={field.value ?? ''}
                          onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                        />
                      </FormControl>
                      <FormDescription>Cost to collect the bike (inbound shipping)</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="delivery_cost"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Delivery Cost</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={field.value ?? ''}
                          onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                        />
                      </FormControl>
                      <FormDescription>Cost to deliver to buyer (outbound shipping)</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name={form.watch('source') === 'customer_consignment' ? 'consigned_on' : 'purchase_date'}
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>{form.watch('source') === 'customer_consignment' ? 'Consigned on' : 'Purchase Date'}</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-[240px] pl-3 text-left font-normal",
                              !field.value && "text-muted-foreground"
                            )}
                          >
                            {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          disabled={(date) => date > new Date()}
                          initialFocus
                          className={cn("p-3 pointer-events-auto")}
                        />
                      </PopoverContent>
                    </Popover>
                    <FormDescription>{form.watch('source') === 'customer_consignment' ? 'When the consigned bike came to us. No purchase date is needed.' : 'When the bike was purchased (optional, for retrospective entries)'}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />


              {vatRegistered && (
              <>
              <FormField
                control={form.control}
                name="is_export"
                render={({ field }) => (
                  <FormItem className="flex items-start gap-3 rounded-md border p-3">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked === true);
                          if (checked === true) form.setValue('finance_scheme', 'vat_qualifying');
                        }}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>No VAT (Export)</FormLabel>
                      <FormDescription>Zero-rate the customer invoice. Keep proof of export for HMRC.</FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="finance_scheme"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>VAT Scheme</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value} disabled={form.watch('is_export')}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select VAT scheme" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="margin_scheme">Margin Scheme</SelectItem>
                        <SelectItem value="vat_qualifying">VAT Qualifying</SelectItem>
                        <SelectItem value="commercial_vat">Commercial VAT</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              </>
              )}
            </CardContent>
          </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Bike Collection (Optional)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="arrange_collection"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>
                        Arrange bike collection via Cycle Courier Co
                      </FormLabel>
                      <FormDescription>
                        We'll automatically book collection from the owner's address
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />

              {form.watch('arrange_collection') && (
                <div className="space-y-4 pl-6 border-l-2 border-muted">
                  <h4 className="text-sm font-medium">Sender Details</h4>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="collection_sender_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Sender Name *</FormLabel>
                          <FormControl>
                            <Input placeholder="John Smith" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="collection_sender_phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone *</FormLabel>
                          <FormControl>
                            <Input placeholder="+44 7700 900000" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="collection_sender_email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email *</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="john@example.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <h4 className="text-sm font-medium pt-2">Pickup Address</h4>

                  <FormField
                    control={form.control}
                    name="collection_address_street"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Street Address *</FormLabel>
                        <FormControl>
                          <Input placeholder="123 Main Street" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="collection_address_city"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>City *</FormLabel>
                          <FormControl>
                            <Input placeholder="Brighton" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="collection_address_postcode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Postcode *</FormLabel>
                          <FormControl>
                            <Input placeholder="BN1 1AA" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="collection_instructions"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Delivery Instructions</FormLabel>
                        <FormControl>
                          <Textarea 
                            placeholder="Any special instructions for the courier..."
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Descriptions & Photos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notes</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Internal notes about the bike..."
                        {...field} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="listing_description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Listing Description</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Public description for listings..."
                        {...field} 
                      />
                    </FormControl>
                    <FormDescription>This will be shown to customers</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div>
                <FormLabel>Photos</FormLabel>
                <PhotoUpload
                  bucket="bike-photos"
                  path={uploadPath}
                  photos={photos}
                  onChange={(p) => { setPhotos(p); setPhotosDirty(true); }}
                  maxPhotos={10}
                />
              </div>

              <Separator />

              <div className="space-y-2">
                <div>
                  <FormLabel>Listing images</FormLabel>
                  <FormDescription>
                    Uploaded separately for Shopify and eBay. The first image is the main listing image.
                  </FormDescription>
                </div>
                <PhotoUpload
                  bucket="bike-photos"
                  path={`${uploadPath}/listings`}
                  photos={listingPhotos}
                  onChange={(p) => { setListingPhotos(p); setListingPhotosDirty(true); }}
                  maxPhotos={24}
                  uploadLabel="Upload listing images"
                  emptyLabel="No separate listing images yet. Existing bike photos will be used until you add some."
                  allowReorder
                />
                <p className="text-xs text-muted-foreground">eBay uses up to 24 images. Shopify uses the first 10.</p>
              </div>
            </CardContent>
          </Card>

          {(() => {
            const w = form.watch();
            const score = readinessScore({ ...w, photos, listing_photos: listingPhotos });
            return (
              <Card>
                <CardHeader>
                  <CardTitle>Ready to list</CardTitle>
                  <FormDescription>
                    {score.filled} of {score.total} listing details filled. Filling these now means the bike can go on eBay, Shopify and Squarespace in one click later. You can still save with gaps.
                  </FormDescription>
                  <Progress value={(score.filled / score.total) * 100} className="h-2" />
                </CardHeader>
                <CardContent className="space-y-4">
                  {score.missing.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Everything needed for listing is filled in.</p>
                  ) : (
                    <p className="text-sm text-muted-foreground">Still missing: {score.missing.map((m) => m.label).join(', ')}</p>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="bike_type" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Bike type</FormLabel>
                        <Select value={field.value || undefined} onValueChange={field.onChange}>
                          <FormControl><SelectTrigger><SelectValue placeholder="Choose…" /></SelectTrigger></FormControl>
                          <SelectContent>{BIKE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="frame_material" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Frame material</FormLabel>
                        <Select value={field.value || undefined} onValueChange={field.onChange}>
                          <FormControl><SelectTrigger><SelectValue placeholder="Choose…" /></SelectTrigger></FormControl>
                          <SelectContent>{FRAME_MATERIALS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>
                  <FormField control={form.control} name="condition_notes" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Condition notes</FormLabel>
                      <FormControl><Textarea maxLength={1000} placeholder="Marks, wear, recent servicing — shown in eBay's condition box." {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </CardContent>
              </Card>
            );
          })()}

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || uploadingPhoto} data-tour={demo && spokesFill ? 'create-bike' : undefined}>
              {submitting ? 'Saving...' : uploadingPhoto ? 'Uploading photo…' : bike ? 'Update Bike' : 'Create Bike'}
            </Button>
          </div>
        </form>
      </Form>

      <Dialog open={showOwnerDialog} onOpenChange={setShowOwnerDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Owner</DialogTitle>
          </DialogHeader>
          <OwnerForm
            onSuccess={async () => {
              setShowOwnerDialog(false);
              const { data } = await supabase
                .from('external_owners')
                .select('id, name, email, phone, address')
                .order('created_at', { ascending: false })
                .limit(1);
              await loadOwners();
              if (data && data[0]) {
                form.setValue('external_owner_id', data[0].id, { shouldValidate: true });
              }
            }}
            onCancel={() => setShowOwnerDialog(false)}
          />
        </DialogContent>
      </Dialog>

      <AddInvestorDialog
        open={showInvestorDialog}
        onOpenChange={setShowInvestorDialog}
        onCreated={async (inv) => {
          await loadInvestors();
          form.setValue('investor_id', inv.user_id, { shouldValidate: true });
        }}
      />
    </div>
  );
}