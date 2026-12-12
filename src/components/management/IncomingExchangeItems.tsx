import PurchaseVatFields from './PurchaseVatFields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { emptyExchangeItem, exchangeAllowance, type IncomingExchangeItem } from '@/lib/mixedPartExchange';

export default function IncomingExchangeItems({ items, onChange, allowBikes = true, disabled = false }: { items: IncomingExchangeItem[]; onChange: (items: IncomingExchangeItem[]) => void; allowBikes?: boolean; disabled?: boolean }) {
  const update = (index: number, field: keyof IncomingExchangeItem, value: string) => onChange(items.map((item, i) => i === index ? { ...item, [field]: value } : item));
  return <section className="space-y-3 rounded-md border p-3" aria-label="Incoming part-exchange items">
    <div><p className="text-sm font-medium">Incoming {allowBikes ? 'parts or bikes' : 'parts'}</p><p className="text-xs text-muted-foreground">Each allowance becomes that item's stock cost and reduces the amount due. Parts are recorded individually; bikes start at Intake.</p></div>
    {items.map((item, index) => <fieldset key={index} disabled={disabled} className="space-y-2 rounded-md bg-muted/40 p-3">
      <legend className="text-sm font-medium">Incoming {item.kind} {index + 1}</legend>
      {item.kind === 'part' ? <>
        <Label htmlFor={`exchange-description-${index}`}>Part description</Label><Input id={`exchange-description-${index}`} value={item.description} maxLength={2000} onChange={(e) => update(index, 'description', e.target.value)} />
        <div className="grid gap-2 sm:grid-cols-2"><div><Label htmlFor={`exchange-brand-${index}`}>Brand (optional)</Label><Input id={`exchange-brand-${index}`} value={item.brand} onChange={(e) => update(index, 'brand', e.target.value)} /></div><div><Label htmlFor={`exchange-number-${index}`}>Part number (optional)</Label><Input id={`exchange-number-${index}`} value={item.part_number} onChange={(e) => update(index, 'part_number', e.target.value)} /></div></div>
      </> : <div className="grid gap-2 sm:grid-cols-2"><div><Label htmlFor={`exchange-make-${index}`}>Make</Label><Input id={`exchange-make-${index}`} value={item.make} onChange={(e) => update(index, 'make', e.target.value)} /></div><div><Label htmlFor={`exchange-model-${index}`}>Model</Label><Input id={`exchange-model-${index}`} value={item.model} onChange={(e) => update(index, 'model', e.target.value)} /></div></div>}
      <Label htmlFor={`exchange-value-${index}`}>Allowance (£)</Label><Input id={`exchange-value-${index}`} type="number" min="0.01" step="0.01" value={item.value} onChange={(e) => update(index, 'value', e.target.value)} />
      <PurchaseVatFields value={item.purchase_vat_treatment ?? 'margin_scheme'} gross={Number(item.value) || 0} label={`Purchase VAT for incoming ${item.kind} ${index + 1}`} onChange={value => update(index, 'purchase_vat_treatment', value)} disabled={disabled} />
      <Button type="button" size="sm" variant="ghost" onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove incoming {item.kind} {index + 1}</Button>
    </fieldset>)}
    <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => onChange([...items, emptyExchangeItem('part')])}>Add part exchange part</Button>{allowBikes && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => onChange([...items, emptyExchangeItem('bike')])}>Add part exchange bike</Button>}</div>
    {items.length > 0 && <p className="text-sm">Allowance for these items: £{exchangeAllowance(items).toFixed(2)}</p>}
  </section>;
}