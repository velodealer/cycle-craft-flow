import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import ComponentPicker from '@/components/components/ComponentPicker';
import ComponentAttributes from '@/components/components/ComponentAttributes';
import ComponentSizeEditor from './ComponentSizeEditor';
import { BIKE_COMPONENTS_SELECT, fetchBikeComponents, resolvePart } from '../../../supabase/functions/_shared/bike-components';

import StripComponentDialog from './StripComponentDialog';
import RemoveSlotPartDialog from './RemoveSlotPartDialog';
import AddPartFromInventoryDialog, { type FitSlot } from './AddPartFromInventoryDialog';
import { PackageMinus, PackagePlus, Sparkles } from 'lucide-react';
import SpokesApplyDialog from './SpokesApplyDialog';
import SpokesFullSpec from './SpokesFullSpec';
import { mapSpokesBike, upsertComponentsForBike, describeLinkResult } from '@/lib/spokes';
import { logActivity } from '@/lib/activity';
import { componentBuildCostPayload, componentBuildCostsForSlots, summariseComponentBuildCosts } from '@/lib/componentBuildCosts';
import {
  BIKE_TYPES, FRAME_MATERIALS, GENDERS, CONDITIONS,
  SPEC_SECTIONS, applyTypeDefaults, getAtPath, setAtPath,
  type FieldDef, type SlotDef,
} from '@/lib/bikeSpec';

const drivetrainSlots = SPEC_SECTIONS.find((section) => section.id === 'drivetrain')!.slots!.map((slot) => slot.slot);

interface Props {
  bike: any;
  onUpdate: () => void;
  canSeeCosts?: boolean;
}

export default function BikeSpecificationSection({ bike, onUpdate, canSeeCosts = false }: Props) {
  const [draft, setDraft] = useState<any>(bike);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [bikeComponents, setBikeComponents] = useState<Record<string, string>>({}); // slot -> component_id
  const [componentDetails, setComponentDetails] = useState<Record<string, any>>({}); // slot -> component row
  const [costDrafts, setCostDrafts] = useState<Record<string, string>>({}); // slot -> entered build cost
  const [savingCosts, setSavingCosts] = useState(false);
  const [loadingCosts, setLoadingCosts] = useState(true);
  const [costsLoaded, setCostsLoaded] = useState(false);

  const [stripping, setStripping] = useState<{ slot: string; label: string; componentId: string } | null>(null);
  const [removing, setRemoving] = useState<{ slot: string; label: string; componentId: string } | null>(null);
  const [fitting, setFitting] = useState<FitSlot | null>(null);
  const [spokesOpen, setSpokesOpen] = useState(false);

  const reloadComponents = async () => {
    if (!bike?.id) return;
    setLoadingCosts(true);
    setCostsLoaded(false);
    try {
      const parts = await fetchBikeComponents(supabase, bike.id);
      const map: Record<string, string> = {};
      const details: Record<string, any> = {};
      parts.forEach((p) => {
        if (p.component_id) map[p.slot] = p.component_id;
        details[p.slot] = p;
      });
      setBikeComponents(map);
      setComponentDetails(details);
      if (!canSeeCosts) {
        setCostDrafts({});
        return;
      }
      const nextCosts: Record<string, string> = Object.fromEntries(parts.map((p) => [p.slot, '']));
      const { data: savedCosts, error: costsError } = await supabase
        .from('bike_component_costs')
        .select('bike_component_id, cost_price, cost_scope')
        .eq('bike_id', bike.id);
      if (costsError) throw costsError;
      const drivetrainCosts = savedCosts?.filter((cost) => drivetrainSlots.includes(parts.find((p) => p.id === cost.bike_component_id)?.slot));
      const combined = savedCosts?.find((cost) => cost.cost_scope === 'drivetrain');
      nextCosts.drivetrain = combined ? String(combined.cost_price)
        : drivetrainCosts?.length ? String(drivetrainCosts.reduce((total, cost) => total + Number(cost.cost_price), 0)) : '';
      savedCosts?.forEach((cost) => {
        const slot = parts.find((p) => p.id === cost.bike_component_id)?.slot;
        if (slot && !drivetrainSlots.includes(slot)) nextCosts[slot] = String(cost.cost_price);
      });
      setCostDrafts(nextCosts);
      setCostsLoaded(true);
    } catch (e) {
      toast({ title: 'Fitted parts could not be loaded', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setLoadingCosts(false);
    }
  };


  useEffect(() => { setDraft(bike); }, [bike]);

  useEffect(() => { reloadComponents(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [bike?.id, canSeeCosts]);

  const visibleSections = useMemo(() => SPEC_SECTIONS.filter((s) =>
    !s.show || s.show(draft) || s.slots?.some((slot) => componentDetails[slot.slot]),
  ), [draft, componentDetails]);
  const buildCostSummary = useMemo(() => summariseComponentBuildCosts(Object.values(costDrafts)), [costDrafts]);

  // Parts the stored 99spokes record lists that never made it onto the bike.
  const [retrying, setRetrying] = useState(false);
  const spokesParts = useMemo(
    () => (bike?.catalog_data ? mapSpokesBike(bike.catalog_data, bike.catalog_size).components : []),
    [bike?.catalog_data, bike?.catalog_size],
  );
  const missingParts = spokesParts.filter((p) => !componentDetails[p.slot]).length;
  const retryParts = async () => {
    setRetrying(true);
    const missing = spokesParts.filter((p) => !componentDetails[p.slot]);
    const res = await upsertComponentsForBike(bike.id, missing);
    setRetrying(false);
    toast({
      title: res.failed.length ? 'Parts still not saved' : 'Parts saved',
      description: describeLinkResult(res),
      variant: res.failed.length ? 'destructive' : undefined,
    });
    reloadComponents();
  };

  const updateDraft = (patch: any) => setDraft((d: any) => ({ ...d, ...patch }));
  const updateSpec = (path: string, value: any) =>
    setDraft((d: any) => ({ ...d, spec_values: setAtPath(d.spec_values || {}, path, value) }));

  const saveGeneral = async () => {
    setSavingGeneral(true);
    const payload = {
      bike_type: draft.bike_type || null,
      gender: draft.gender || null,
      weight_kg: draft.weight_kg ?? null,
      frame_material: draft.frame_material || null,
      serial_number: draft.serial_number || null,
      barcode: draft.barcode || null,
      sku: draft.sku || null,
      size: draft.size || null,
      colour: draft.colour || null,
      condition: draft.condition || null,
      description: draft.description || null,
      has_rear_shock: !!draft.has_rear_shock,
      has_suspension_fork: !!draft.has_suspension_fork,
      has_dropper: !!draft.has_dropper,
      is_electric: !!draft.is_electric,
      has_accessories: !!draft.has_accessories,
    };
    const { error } = await supabase.from('bikes').update(payload).eq('id', bike.id);
    setSavingGeneral(false);
    if (error) { toast({ title: 'Save failed', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'General specification saved' });
    onUpdate();
  };

  const saveSection = async (sectionId: string) => {
    let costs: Record<string, number | null> = {};
    try {
      if (canSeeCosts) {
        const slots = SPEC_SECTIONS.find((section) => section.id === sectionId)?.slots || [];
        costs = sectionId === 'drivetrain'
          ? componentBuildCostPayload([{ bikeComponentId: 'drivetrain', value: costDrafts.drivetrain ?? '' }])
          : componentBuildCostsForSlots(costDrafts, componentDetails, slots.map((slot) => slot.slot));
      }
    } catch (error) {
      toast({ title: 'Check the component costs', description: (error as Error).message, variant: 'destructive' });
      return;
    }
    setSavingSection(sectionId);
    let specificationSaved = false;
    try {
      const { error } = await supabase
        .from('bikes')
        .update({ spec_values: draft.spec_values || {} })
        .eq('id', bike.id);
      if (error) throw error;
      specificationSaved = true;
      const hasCosts = Object.keys(costs).length > 0;
      const purchasePrice = hasCosts ? await persistBuildCosts(costs) : undefined;
      toast({
        title: hasCosts ? 'Specification and build costs saved' : 'Specification saved',
        description: hasCosts ? purchasePriceMessage(purchasePrice) : undefined,
      });
      onUpdate();
    } catch (error) {
      toast({
        title: specificationSaved ? 'Specification saved, but build costs could not be saved' : 'Save failed',
        description: `${(error as Error).message}${specificationSaved ? ' Your cost entries are still here. Press Save again to retry.' : ''}`,
        variant: 'destructive',
      });
    } finally {
      setSavingSection(null);
    }
  };

  const purchasePriceMessage = (purchasePrice: number | null) => {
    if (bike.source === 'customer_consignment') return 'Component costs saved. Consignment cost price recalculated.';
    if (!bike.purchase_price_from_components && (bike.purchase_price ?? bike.purchase_cost) != null) {
      return `Component costs saved as additional parts costs. Purchase price remains ${formatGbp(Number(purchasePrice ?? bike.purchase_price ?? bike.purchase_cost))}.`;
    }
    return purchasePrice == null
      ? 'All costs cleared. Purchase price can now be edited manually.'
      : `Purchase price synced to ${formatGbp(Number(purchasePrice))}.`;
  };

  const persistBuildCosts = async (costs: Record<string, number | null>) => {
    const { data: purchasePrice, error } = await supabase.rpc('save_bike_component_costs', {
      _bike_id: bike.id,
      _costs: costs,
    });
    if (error) throw error;
    logActivity(bike.id, {
      kind: 'cost',
      action: 'component_build_costs_updated',
      summary: 'Component build costs saved',
      detail: { component_costs: costs, purchase_price: purchasePrice },
    });
    return purchasePrice;
  };

  const saveBuildCosts = async () => {
    let costs: Record<string, number | null>;
    try {
      costs = {
        ...componentBuildCostsForSlots(costDrafts, componentDetails, Object.keys(costDrafts).filter((slot) => !drivetrainSlots.includes(slot))),
        ...componentBuildCostPayload([{ bikeComponentId: 'drivetrain', value: costDrafts.drivetrain ?? '' }]),
      };
    } catch (error) {
      toast({ title: 'Check the component costs', description: (error as Error).message, variant: 'destructive' });
      return;
    }
    if (!Object.keys(costs).length) {
      toast({ title: 'Link a component before entering its build cost', variant: 'destructive' });
      return;
    }
    setSavingCosts(true);
    try {
      const purchasePrice = await persistBuildCosts(costs);
      toast({ title: 'Component build costs saved', description: purchasePriceMessage(purchasePrice) });
      onUpdate();
    } catch (error) {
      toast({ title: 'Could not save component build costs', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setSavingCosts(false);
    }
  };

  const onSlotChange = async (slot: SlotDef, componentId: string | null) => {
    if (!bike?.id) return;
    if (!componentId) {
      const current = bikeComponents[slot.slot];
      if (current) setRemoving({ slot: slot.slot, label: slot.label, componentId: current });
      return;
    }
    // Swapping to a different component: clear the per-bike override fields left by the
    // previous part so the new component's own library details show through.
    const isSwap = bikeComponents[slot.slot] !== componentId;
    const { data: fitted, error } = await supabase
      .from('bike_components')
      .upsert(
        {
          bike_id: bike.id,
          slot: slot.slot,
          component_id: componentId,
          position: slot.position || null,
          ...(isSwap ? { brand: null, model: null, mpn: null, attributes: null, spec_overrides: null, notes: null, description: null, weight_g: null, spec_frozen: false } : {}),
        },
        { onConflict: 'bike_id,slot' },
      )
      .select(BIKE_COMPONENTS_SELECT)
      .single();
    if (error) { toast({ title: 'Could not link component', description: error.message, variant: 'destructive' }); return; }
    setBikeComponents((m) => ({ ...m, [slot.slot]: componentId }));
    setComponentDetails((details) => ({ ...details, [slot.slot]: resolvePart(fitted) }));
    if (isSwap) {
      // The database clears the old component's cost; reflect that immediately.
      setCostDrafts((drafts) => ({ ...drafts, [slot.slot]: '' }));
      onUpdate();
    }
    if (slot.slot === 'wheelset' && isSwap) await clearWheelSubparts();
  };

  // A complete wheelset replaces the old wheel's hubs and spokes.
  const WHEEL_SUBSLOTS = ['front_hub', 'rear_hub', 'spokes'];
  const clearWheelSubparts = async () => {
    if (!bike?.id) return;
    const present = WHEEL_SUBSLOTS.filter((s) => componentDetails[s]);
    if (!present.length) return;
    const { error } = await supabase.from('bike_components').delete().eq('bike_id', bike.id).in('slot', present);
    if (error) { toast({ title: 'Old hubs/spokes not cleared', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Old hubs and spokes removed', description: 'They belonged to the previous wheelset.' });
    await reloadComponents();
    onUpdate();
  };

  const renderField = (sectionPath: string, f: FieldDef) => {
    const path = sectionPath ? `${sectionPath}.${f.key}` : f.key;
    const val = getAtPath(draft.spec_values, path);
    if (f.type === 'checkbox') {
      return (
        <div className="flex items-center gap-2 pt-6">
          <Checkbox id={path} checked={!!val} onCheckedChange={(c) => updateSpec(path, !!c)} />
          <Label htmlFor={path} className="cursor-pointer">{f.label}</Label>
        </div>
      );
    }
    if (f.type === 'textarea') {
      return (
        <div className="col-span-2">
          <Label>{f.label}</Label>
          <Textarea value={val ?? ''} onChange={(e) => updateSpec(path, e.target.value)} rows={3} />
        </div>
      );
    }
    if (f.type === 'select') {
      return (
        <div>
          <Label>{f.label}</Label>
          <Select value={val ?? ''} onValueChange={(v) => updateSpec(path, v)}>
            <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
            <SelectContent>
              {(f.options || []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      );
    }
    return (
      <div>
        <Label>{f.label}</Label>
        <Input
          type={f.type === 'number' ? 'number' : 'text'}
          placeholder={f.placeholder}
          value={val ?? ''}
          onChange={(e) => updateSpec(path, f.type === 'number' ? (e.target.value ? Number(e.target.value) : null) : e.target.value)}
        />
      </div>
    );
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle>Specification</CardTitle>
        <Button variant="outline" size="sm" onClick={() => setSpokesOpen(true)}>
          <Sparkles className="h-4 w-4 mr-2" />
          Fill in bike details
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <SpokesApplyDialog
          bike={bike}
          open={spokesOpen}
          onOpenChange={setSpokesOpen}
          onApplied={() => { reloadComponents(); onUpdate(); }}
        />

        {canSeeCosts && (
          <div className="rounded-md border bg-muted/30 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Component build costs</p>
                <p className="text-sm text-muted-foreground">
                  {buildCostSummary.enteredCount
                    ? `${buildCostSummary.enteredCount} ${buildCostSummary.enteredCount === 1 ? 'cost' : 'costs'} entered · ${formatGbp(buildCostSummary.total)}`
                    : 'No component costs entered'}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={saveBuildCosts}
                disabled={!costsLoaded || loadingCosts || savingCosts || savingSection !== null}
              >
                {savingCosts ? 'Saving…' : 'Save build costs'}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Enter one cost for the whole drivetrain and separate costs for other fitted components below. Save each section to save its costs too, or use Save build costs to save all costs. {bike.source === 'customer_consignment'
                ? 'Saved costs are deducted when calculating the consignment cost price.'
                : !bike.purchase_price_from_components && (bike.purchase_price ?? bike.purchase_cost) != null
                  ? 'Saved costs add to parts costs; the original purchase price stays unchanged.'
                  : 'For this component-only build, saved costs automatically set the bike’s purchase price.'}
            </p>
            {!loadingCosts && !costsLoaded && <Button variant="outline" size="sm" onClick={reloadComponents}>Retry loading costs</Button>}
          </div>
        )}

        {missingParts > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <span>
              Parts not saved — the bike details list {spokesParts.length} parts but only{' '}
              {Object.keys(componentDetails).length} are on this bike.
            </span>
            <Button size="sm" variant="outline" disabled={retrying} onClick={retryParts}>
              {retrying ? 'Saving…' : 'Retry'}
            </Button>
          </div>
        )}


        {/* General */}
        <div className="rounded-md border p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>Bike type</Label>
              <Select
                value={draft.bike_type || ''}
                onValueChange={(v) => updateDraft({ bike_type: v, ...applyTypeDefaults(v) })}
              >
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  {BIKE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Frame material</Label>
              <Select value={draft.frame_material || ''} onValueChange={(v) => updateDraft({ frame_material: v })}>
                <SelectTrigger><SelectValue placeholder="Select material" /></SelectTrigger>
                <SelectContent>
                  {FRAME_MATERIALS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Gender</Label>
              <Select value={draft.gender || ''} onValueChange={(v) => updateDraft({ gender: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  {GENDERS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Condition</Label>
              <Select value={draft.condition || ''} onValueChange={(v) => updateDraft({ condition: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  {CONDITIONS.map((c) => <SelectItem key={c} value={c}>{c.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Size</Label>
              <Input value={draft.size || ''} onChange={(e) => updateDraft({ size: e.target.value })} />
            </div>
            <div>
              <Label>Colour</Label>
              <Input value={draft.colour || ''} onChange={(e) => updateDraft({ colour: e.target.value })} />
            </div>
            <div>
              <Label>Weight (kg)</Label>
              <Input type="number" step="0.01" value={draft.weight_kg ?? ''}
                     onChange={(e) => updateDraft({ weight_kg: e.target.value ? Number(e.target.value) : null })} />
            </div>
            <div>
              <Label>Serial number</Label>
              <Input value={draft.serial_number || ''} onChange={(e) => updateDraft({ serial_number: e.target.value })} />
            </div>
            <div>
              <Label>Barcode</Label>
              <Input value={draft.barcode || ''} onChange={(e) => updateDraft({ barcode: e.target.value })} />
            </div>
            <div>
              <Label>SKU</Label>
              <Input value={draft.sku || ''} onChange={(e) => updateDraft({ sku: e.target.value })} />
            </div>
            <div className="md:col-span-3">
              <Label>Description</Label>
              <Textarea rows={2} value={draft.description || ''} onChange={(e) => updateDraft({ description: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-2 border-t">
            <ToggleRow label="Suspension fork" checked={!!draft.has_suspension_fork}
              onChange={(v) => updateDraft({ has_suspension_fork: v })} />
            <ToggleRow label="Rear shock" checked={!!draft.has_rear_shock}
              onChange={(v) => updateDraft({ has_rear_shock: v })} />
            <ToggleRow label="Dropper post" checked={!!draft.has_dropper}
              onChange={(v) => updateDraft({ has_dropper: v })} />
            <ToggleRow label="Electric" checked={!!draft.is_electric}
              onChange={(v) => updateDraft({ is_electric: v })} />
            <ToggleRow label="Accessories" checked={!!draft.has_accessories}
              onChange={(v) => updateDraft({ has_accessories: v })} />
          </div>

          <div className="flex justify-end">
            <Button onClick={saveGeneral} disabled={savingGeneral}>
              {savingGeneral ? 'Saving…' : 'Save general'}
            </Button>
          </div>
        </div>

        {/* Per-section accordion */}
        <Accordion type="multiple" className="w-full">
          {visibleSections.map((s) => (
            <AccordionItem value={s.id} key={s.id}>
              <AccordionTrigger>{s.title}</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-4">
                  {s.slots && s.slots.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {s.slots.map((slot) => {
                        const linkedId = bikeComponents[slot.slot] || null;
                        const detail = componentDetails[slot.slot];
                        return (
                          <div key={slot.slot}>
                            <Label>{slot.label}</Label>
                            <div className="flex gap-1 items-start">
                              <div className="flex-1">
                                <ComponentPicker
                                  categorySlug={slot.categorySlug}
                                  value={linkedId}
                                  onChange={(id) => onSlotChange(slot, id)}
                                />
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                title="Fit from parts stock"
                                aria-label={`Fit ${slot.label} from parts stock`}
                                onClick={() => setFitting({
                                  slot: slot.slot, label: slot.label, categorySlug: slot.categorySlug, position: slot.position || null,
                                  currentComponent: linkedId ? { id: linkedId, brand: detail?.brand, model: detail?.model, mpn: detail?.mpn } : null,
                                })}
                              >
                                <PackagePlus className="h-4 w-4" />
                              </Button>
                              {linkedId && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  title="Strip to inventory"
                                  onClick={() => setStripping({ slot: slot.slot, label: slot.label, componentId: linkedId })}
                                >
                                  <PackageMinus className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                            {linkedId && detail && (
                              <div className="mt-1 space-y-1">
                                {(detail.notes || detail.description) && (
                                  <p className="text-xs text-muted-foreground">{detail.notes || detail.description}</p>
                                )}
                                {(detail.mpn || detail.weight_g) && (
                                  <p className="text-xs text-muted-foreground">
                                    {[detail.mpn && `MPN ${detail.mpn}`, detail.weight_g && `${detail.weight_g} g`]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                                <ComponentAttributes attributes={detail.attributes} />
                                <ComponentSizeEditor key={`${bike.id}-${detail.id}-${linkedId}`} bikeId={bike.id} part={detail}
                                  onSaved={(attributes) => {
                                    setComponentDetails((current) => ({ ...current, [slot.slot]: { ...current[slot.slot], attributes } }));
                                    onUpdate();
                                  }} />
                                {canSeeCosts && detail.id && s.id !== 'drivetrain' && (
                                  <div className="pt-2">
                                    <Label htmlFor={`component-cost-${slot.slot}`}>Build cost (£)</Label>
                                    <Input
                                      id={`component-cost-${slot.slot}`}
                                      type="number"
                                      inputMode="decimal"
                                      min="0"
                                      step="0.01"
                                      placeholder="Not entered"
                                      value={costDrafts[slot.slot] ?? ''}
                                      disabled={!costsLoaded || loadingCosts || savingCosts || savingSection !== null}
                                      onChange={(event) => setCostDrafts((drafts) => ({
                                        ...drafts,
                                        [slot.slot]: event.target.value,
                                      }))}
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}

                    </div>
                  )}
                  {s.fields && s.fields.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {s.fields.map((f) => <div key={f.key}>{renderField(s.path, f)}</div>)}
                    </div>
                  )}
                  {s.id === 'drivetrain' && canSeeCosts && (
                    <div>
                      <Label htmlFor="drivetrain-build-cost">Drivetrain build cost (£)</Label>
                      <Input
                        id="drivetrain-build-cost"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        placeholder="Not entered"
                        value={costDrafts.drivetrain ?? ''}
                        disabled={!costsLoaded || loadingCosts || savingCosts || savingSection !== null}
                        onChange={(event) => setCostDrafts((drafts) => ({ ...drafts, drivetrain: event.target.value }))}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">One cost for the whole drivetrain, counted once. Saving replaces separate drivetrain build costs without changing the fitted parts. Brakes have their own cost in the Brakes section.</p>
                    </div>
                  )}
                  <div className="flex justify-end">
                    <Button onClick={() => saveSection(s.id)} disabled={(canSeeCosts && (!costsLoaded || loadingCosts)) || savingSection !== null || savingCosts}>
                      {savingSection === s.id ? 'Saving…' : `Save ${s.title.toLowerCase()}`}
                    </Button>
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        {bike?.catalog_data && <SpokesFullSpec bike={bike} />}
      </CardContent>
      {fitting && (
        <AddPartFromInventoryDialog
          open={!!fitting}
          onOpenChange={(v) => !v && setFitting(null)}
          bikeId={bike.id}
          slot={fitting}
          onSaved={async () => { if (fitting.slot === 'wheelset') await clearWheelSubparts(); reloadComponents(); onUpdate(); }}
        />
      )}
      {removing && (
        <RemoveSlotPartDialog
          open={!!removing}
          onOpenChange={(v) => !v && setRemoving(null)}
          bikeId={bike.id}
          slot={removing.slot}
          slotLabel={removing.label}
          componentId={removing.componentId}
          onDone={() => { reloadComponents(); onUpdate(); }}
        />
      )}
      {stripping && (
        <StripComponentDialog
          open={!!stripping}
          onOpenChange={(v) => !v && setStripping(null)}
          bikeId={bike.id}
          slot={stripping.slot}
          slotLabel={stripping.label}
          componentId={stripping.componentId}
          onDone={() => { reloadComponents(); onUpdate(); }}
        />
      )}
    </Card>
  );
}

const formatGbp = (value: number) => new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
}).format(value);

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Label className="cursor-pointer">{label}</Label>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
