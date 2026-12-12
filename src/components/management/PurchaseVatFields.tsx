import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { purchaseVat, purchaseVatLabels, type PurchaseVatTreatment } from '@/lib/purchaseVat';
import { useVatRegistered } from '@/hooks/useVatRegistered';
export default function PurchaseVatFields({ value, onChange, gross, disabled = false, label = 'Purchase VAT treatment' }: { value?: string | null; onChange: (v: PurchaseVatTreatment) => void; gross: number; disabled?: boolean; label?: string }) {
  const { vatRegistered } = useVatRegistered();
  const amounts = purchaseVat(gross, value, vatRegistered);
  return <div className="space-y-2">
    <Label>{label}</Label><Select value={value || 'unrecorded'} onValueChange={onChange} disabled={disabled}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger><SelectContent>
      {!value && <SelectItem value="unrecorded" disabled>Not recorded — no reclaim assumed</SelectItem>}
      {Object.entries(purchaseVatLabels).map(([key, text]) => <SelectItem key={key} value={key}>{text}</SelectItem>)}
    </SelectContent></Select>
    <p className="text-xs text-muted-foreground">Cost / allowance includes VAT. Reclaimable purchase VAT: £{amounts.inputVat.toFixed(2)} · Net cost: £{amounts.netCost.toFixed(2)}.</p>
    <p className="text-xs text-muted-foreground">Select standard VAT only with a valid VAT invoice. No VAT on purchase does not make resale VAT-free.</p>
  </div>;
}