import PurchaseVatFields from './PurchaseVatFields';
import { useState } from 'react';
import SpokesLookup from './SpokesLookup';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BIKE_TYPES } from '@/lib/bikeSpec';
import { partExchangeAutofill } from '@/lib/partExchangeSpokes';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { emptyExchangeItem, exchangeAllowance, type IncomingExchangeItem } from '@/lib/mixedPartExchange';
import { consignorCredit } from '@/lib/salePartExchanges';

export default function IncomingExchangeItems({ items, onChange, allowBikes = true, disabled = false, consignorAmounts = false }: { items: IncomingExchangeItem[]; onChange: (items: IncomingExchangeItem[]) => void; allowBikes?: boolean; disabled?: boolean; consignorAmounts?: boolean }) {
  const [lookupIndex, setLookupIndex] = useState<number | null>(null);
  const patch = (index: number, values: Partial<IncomingExchangeItem>) => onChange(items.map((item, i) => i === index ? { ...item, ...values } : item));
  const update = (index: number, field: keyof IncomingExchangeItem, value: string) => onChange(items.map((item, i) => i === index ? { ...item, [field]: value } : item));
  return <section className="space-y-3 rounded-md border p-3" aria-label="Incoming part-exchange items">
    <div><p className="text-sm font-medium">Incoming {allowBikes ? 'parts or bikes' : 'parts'}</p><p className="text-xs text-muted-foreground">{consignorAmounts ? 'Each allowance reduces the amount due; the amount credited to the consignor becomes that item\'s stock cost.' : 'Each allowance becomes that item\'s stock cost and reduces the amount due.'} Parts are recorded individually; bikes start at Intake.</p></div>
    {items.map((item, index) => <fieldset key={index} disabled={disabled} className="space-y-2 rounded-md bg-muted/40 p-3">
      <legend className="text-sm font-medium">Incoming {item.kind} {index + 1}</legend>
      {item.kind === 'part' ? <>
        <Label htmlFor={`exchange-description-${index}`}>Part description</Label><Input id={`exchange-description-${index}`} value={item.description} maxLength={2000} onChange={(e) => update(index, 'description', e.target.value)} />
        <div className="grid gap-2 sm:grid-cols-2"><div><Label htmlFor={`exchange-brand-${index}`}>Brand (optional)</Label><Input id={`exchange-brand-${index}`} value={item.brand} onChange={(e) => update(index, 'brand', e.target.value)} /></div><div><Label htmlFor={`exchange-number-${index}`}>Part number (optional)</Label><Input id={`exchange-number-${index}`} value={item.part_number} onChange={(e) => update(index, 'part_number', e.target.value)} /></div></div>
      </> : <>
        {!item.spokesFill && <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setLookupIndex(lookupIndex === index ? null : index)}>{lookupIndex === index ? 'Hide 99spokes search' : 'Search 99spokes & autofill'}</Button>}
        {lookupIndex === index && !item.spokesFill && <SpokesLookup confirmLabel="Fill part-exchange details" onSelect={(payload) => {
          patch(index, { ...partExchangeAutofill(payload.mapped.bikeFields, payload.size), spokesFill: payload });
          setLookupIndex(null);
        }} />}
        {item.spokesFill && <div className="space-y-1 rounded-md bg-muted/50 p-2 text-xs text-muted-foreground"><p>Full 99spokes details attached — {item.spokesFill.mapped.components.length} components will be linked on save.</p><Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => patch(index, { spokesFill: null })}>Remove full details</Button></div>}
        <div className="grid gap-2 sm:grid-cols-2">
          <div><Label htmlFor={`exchange-make-${index}`}>Make</Label><Input id={`exchange-make-${index}`} value={item.make} onChange={(e) => update(index, 'make', e.target.value)} /></div>
          <div><Label htmlFor={`exchange-model-${index}`}>Model</Label><Input id={`exchange-model-${index}`} value={item.model} onChange={(e) => update(index, 'model', e.target.value)} /></div>
          <div><Label htmlFor={`exchange-year-${index}`}>Year (optional)</Label><Input id={`exchange-year-${index}`} type="number" min="1800" max="2200" value={item.year ?? ''} onChange={(e) => update(index, 'year', e.target.value)} /></div>
          <div><Label htmlFor={`exchange-frame-${index}`}>Frame number (optional)</Label><Input id={`exchange-frame-${index}`} value={item.frame_number ?? ''} onChange={(e) => update(index, 'frame_number', e.target.value)} /></div>
          <div><Label htmlFor={`exchange-size-${index}`}>Size (optional)</Label><Input id={`exchange-size-${index}`} value={item.size ?? ''} onChange={(e) => update(index, 'size', e.target.value)} /></div>
          <div><Label htmlFor={`exchange-colour-${index}`}>Colour (optional)</Label><Input id={`exchange-colour-${index}`} value={item.colour ?? ''} onChange={(e) => update(index, 'colour', e.target.value)} /></div>
          <div className="sm:col-span-2"><Label htmlFor={`exchange-type-${index}`}>Bike type (optional)</Label><Select value={item.bike_type ?? ''} onValueChange={(value) => update(index, 'bike_type', value)} disabled={disabled}><SelectTrigger id={`exchange-type-${index}`}><SelectValue placeholder="Choose a bike type" /></SelectTrigger><SelectContent>{BIKE_TYPES.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}</SelectContent></Select></div>
        </div>
      </>}
      <Label htmlFor={`exchange-value-${index}`}>Allowance (£)</Label><Input id={`exchange-value-${index}`} type="number" min="0.01" step="0.01" value={item.value} onChange={(e) => update(index, 'value', e.target.value)} />
      {consignorAmounts && <><Label htmlFor={`exchange-consignor-${index}`}>Credited to consignor (£)</Label><Input id={`exchange-consignor-${index}`} type="number" min="0" step="0.01" placeholder={item.value ? `Same as allowance (${item.value})` : 'Same as allowance'} value={item.consignorValue ?? ''} onChange={(e) => update(index, 'consignorValue', e.target.value)} /></>}
      <PurchaseVatFields value={item.purchase_vat_treatment ?? 'margin_scheme'} gross={consignorAmounts ? consignorCredit(item) : Number(item.value) || 0} label={`Purchase VAT for incoming ${item.kind} ${index + 1}`} onChange={value => update(index, 'purchase_vat_treatment', value)} disabled={disabled} />
      <Button type="button" size="sm" variant="ghost" onClick={() => { setLookupIndex(null); onChange(items.filter((_, i) => i !== index)); }}>Remove incoming {item.kind} {index + 1}</Button>
    </fieldset>)}
    <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => onChange([...items, emptyExchangeItem('part')])}>Add part exchange part</Button>{allowBikes && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => onChange([...items, emptyExchangeItem('bike')])}>Add part exchange bike</Button>}</div>
    {items.length > 0 && <p className="text-sm">Allowance for these items: £{exchangeAllowance(items).toFixed(2)}</p>}
  </section>;
}