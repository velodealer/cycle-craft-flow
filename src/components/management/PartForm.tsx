import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { useStorageBays } from '@/hooks/useStorageBays';
import { partFormValues } from '@/lib/partFormValues';
import PurchaseVatFields from './PurchaseVatFields';
import { useAuth } from '@/hooks/useAuth';
import { hidesFinancials } from '@/lib/staffRoles';
import EbayPriceCheck from '@/components/EbayPriceCheck';
import { defaultSearch } from '../../../supabase/functions/_shared/ebay-price-check';


const partSchema = z.object({
  type: z.enum(['secondhand_bought', 'secondhand_stripped', 'new_resale', 'new_fitted']),
  brand: z.string().optional(),
  description: z.string().min(1, 'Description is required'),
  listing_description: z.string().max(20000).optional(),
  part_number: z.string().optional(),
  ebay_item_id: z.string().trim().regex(/^\d*$/, 'Numbers only').optional().transform((v) => v || null),
  cost_price: z.number().optional(),
  sale_price: z.number().optional(),
  purchase_vat_treatment: z.enum(['standard_20', 'margin_scheme', 'no_vat']).nullable().optional(),
  finance_scheme: z.enum(['vat_qualifying', 'margin_scheme', 'commercial_vat']).nullable().optional(),
  quantity: z.number().min(1, 'Quantity must be at least 1'),
  stock_status: z.enum(['in_stock', 'reserved', 'sold', 'damaged']),
  bike_id: z.string().optional(),
  stripped_from_bike_id: z.string().optional(),
  storage_bay_id: z.string().optional(),
  barcode: z.string().trim().max(60).optional(),
  low_stock_level: z.number().int().min(0).max(9999).nullable().optional(),
});

interface PartFormProps {
  part?: any;
  onSuccess: () => void;
  onCancel: () => void;
}

export default function PartForm({ part, onSuccess, onCancel }: PartFormProps) {
  const { roles } = useAuth();
  const financialsHidden = hidesFinancials(roles);
  const [submitting, setSubmitting] = useState(false);
  const [bikes, setBikes] = useState<Array<{ id: string; make: string; model: string }>>([]);
  const { bays } = useStorageBays();

  const form = useForm<z.infer<typeof partSchema>>({
    resolver: zodResolver(partSchema),
    defaultValues: {
      type: part?.type || 'new_resale',
      brand: part?.brand || '',
      description: part?.description || '',
      listing_description: part?.listing_description || '',
      part_number: part?.part_number || '',
      ebay_item_id: part?.ebay_item_id || '',
      cost_price: part?.cost_price || undefined,
      sale_price: part?.sale_price || undefined,
      purchase_vat_treatment: part?.purchase_vat_treatment ?? null,
      finance_scheme: part?.finance_scheme ?? null,
      quantity: part?.quantity || 1,
      stock_status: part?.stock_status || 'in_stock',
      bike_id: part?.bike_id || '',
      stripped_from_bike_id: part?.stripped_from_bike_id || '',
      storage_bay_id: part?.storage_bay_id || 'unassigned',
      barcode: part?.barcode || '',
      low_stock_level: part?.low_stock_level ?? null,
    },
  });

  useEffect(() => {
    loadBikes();
  }, []);

  const loadBikes = async () => {
    try {
      const { data, error } = await supabase
        .from('bikes')
        .select('id, make, model')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setBikes(data || []);
    } catch (error: any) {
      console.error('Error loading bikes:', error);
    }
  };

  const selectedType = form.watch('type');

  const syncPurchase = async (partId: string) => {
    for (const service of ['quickbooks', 'xero']) {
      const { data, error } = await supabase.functions.invoke(`${service}-sync-purchase`, { body: { part_id: partId } });
      if (error || data?.error) toast({ title: 'Part saved; accounting needs retry', description: `${service}: ${data?.error || error?.message}`, variant: 'destructive' });
      else toast({ title: data?.skipped || `Purchase synced to ${service === 'quickbooks' ? 'QuickBooks' : 'Xero'}` });
    }
  };

  const onSubmit = async (values: z.infer<typeof partSchema>) => {
    setSubmitting(true);
    try {
      if (!part && !financialsHidden && !values.purchase_vat_treatment) throw new Error('Choose the purchase VAT treatment');
      const payload: Record<string, unknown> = partFormValues(values);
      payload.barcode = values.barcode?.trim() || null;
      payload.low_stock_level = values.low_stock_level ?? null;
      if (financialsHidden) {
        for (const key of ['cost_price', 'sale_price', 'purchase_vat_treatment', 'finance_scheme', 'ebay_item_id']) delete payload[key];
      }
      let savedId = part?.id;
      if (part) {
        const { error } = await supabase
          .from('parts')
          .update(payload as any)
          .eq('id', part.id);
        if (error) throw error;
        toast({ title: 'Part updated successfully' });
      } else {
        const { data, error } = await supabase
          .from('parts')
          .insert(payload as any).select('id').single();
        savedId = data?.id;
        if (error) throw error;
        toast({ title: 'Part created successfully' });
      }
      
      if (savedId && !part && !financialsHidden && values.type !== 'secondhand_stripped') await syncPurchase(savedId);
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
      {!financialsHidden && part && part.type !== 'secondhand_stripped' && <Button type="button" variant="outline" disabled={submitting} onClick={async () => { setSubmitting(true); try { await syncPurchase(part.id); } finally { setSubmitting(false); } }}>Sync purchase to accounting</Button>}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Part Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type *</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select part type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="secondhand_bought">Secondhand (bought)</SelectItem>
                          <SelectItem value="secondhand_stripped">Secondhand (stripped from bike)</SelectItem>
                          <SelectItem value="new_resale">New (for resale)</SelectItem>
                          <SelectItem value="new_fitted">New (to fit on bike)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="stock_status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Stock Status</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="in_stock">In Stock</SelectItem>
                          <SelectItem value="reserved">Reserved</SelectItem>
                          <SelectItem value="sold">Sold</SelectItem>
                          <SelectItem value="damaged">Damaged</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="brand"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Brand</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Shimano, SRAM" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="part_number"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Part Number</FormLabel>
                      <FormControl>
                        <Input placeholder="Manufacturer part number" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="ebay_item_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>eBay item number</FormLabel>
                      <FormControl>
                        <Input inputMode="numeric" placeholder="e.g. 205123456789" {...field} />
                      </FormControl>
                      <FormDescription>When this sells on eBay, it's marked sold and invoiced automatically.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description *</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Describe the part..."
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
                    <FormLabel>Specifications and listing description</FormLabel>
                    <FormControl><Textarea rows={6} placeholder="Add sizes, compatibility, condition and other details..." {...field} /></FormControl>
                    <FormDescription>Saved on this stock part, separately from the supplier's details. Used when listing the part for sale.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="storage_bay_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Location</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Select storage bay" /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="unassigned">Unassigned</SelectItem>
                        {bays.map((bay) => (
                          <SelectItem key={bay.id} value={bay.id}>{bay.zone ? `${bay.zone} · ${bay.name}` : bay.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>Where this part is stored.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {!financialsHidden && <PurchaseVatFields value={form.watch('purchase_vat_treatment')} gross={Number(form.watch('cost_price') || 0)} disabled={!!part?.quickbooks_purchase_journal_id || !!part?.xero_purchase_journal_id} onChange={value => { form.setValue('purchase_vat_treatment', value); form.setValue('finance_scheme', value === 'margin_scheme' ? 'margin_scheme' : 'vat_qualifying'); }} />}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="barcode" render={({ field }) => (
                  <FormItem><FormLabel>Barcode</FormLabel><FormControl><Input inputMode="numeric" maxLength={60} placeholder="Scanned from the packet" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="low_stock_level" render={({ field }) => (
                  <FormItem><FormLabel>Warn me when stock falls to</FormLabel><FormControl>
                    <Input type="number" min="0" step="1" placeholder="No warning" value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value === '' ? null : parseInt(e.target.value))} />
                  </FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="quantity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Quantity *</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          min="1"
                          {...field} 
                          onChange={e => field.onChange(parseInt(e.target.value) || 1)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {!financialsHidden && <FormField
                  control={form.control}
                  name="cost_price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cost Price</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          step="0.01"
                          placeholder="0.00"
                          {...field}
                          value={field.value ?? ''} 
                          onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />}
                {!financialsHidden && <FormField
                  control={form.control}
                  name="sale_price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sale Price</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          step="0.01"
                          placeholder="0.00"
                          {...field}
                          value={field.value ?? ''} 
                          onChange={e => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />}
              </div>
              <EbayPriceCheck query={defaultSearch([form.watch('brand'), form.watch('part_number') || form.watch('description')])} />

              {selectedType === 'secondhand_stripped' && (
                <FormField
                  control={form.control}
                  name="stripped_from_bike_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Stripped from Bike</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select bike" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {bikes.map((bike) => (
                            <SelectItem key={bike.id} value={bike.id}>
                              {bike.make} {bike.model}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>Which bike was this part removed from?</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {(selectedType === 'new_fitted') && (
                <FormField
                  control={form.control}
                  name="bike_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bike to Fit</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select bike" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {bikes.map((bike) => (
                            <SelectItem key={bike.id} value={bike.id}>
                              {bike.make} {bike.model}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>Which bike will this part be fitted to?</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : part ? 'Update Part' : 'Create Part'}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}