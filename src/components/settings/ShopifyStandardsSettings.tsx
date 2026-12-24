import { useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useShopifyStandards } from '@/hooks/useShopifyStandards';
import { supabase } from '@/integrations/supabase/client';
import { parseHandleExport } from '../../../supabase/functions/_shared/shopify-standards';
import { toast } from 'sonner';

export default function ShopifyStandardsSettings() {
  const { data, isPending, error, refetch, save, saving, canManage } = useShopifyStandards();
  const file = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState<string[]>([]);
  const change = async (patch: Partial<typeof data>) => {
    if (!data) return;
    try { await save({ ...data, ...patch }); toast.success('Shopify settings saved'); }
    catch (e) { toast.error((e as Error).message); }
  };
  const importHandles = async (f?: File) => {
    if (!f || !canManage) return;
    setImporting(true); setReport([]);
    try {
      if (f.size > 20_000_000) throw new Error('Upload a CSV smaller than 20 MB.');
      const parsed = parseHandleExport(await f.text());
      const { data: result, error: importError } = await supabase.rpc('import_shopify_handles', { _handles: parsed.handles as any });
      if (importError) throw new Error(importError.message);
      const r = result as any;
      setReport([`Saved ${r.imported} existing handles.`, ...parsed.warnings, ...(r.unmatched ?? []).map((s: string) => `SKU ${s}: no matching bike in your dealership; skipped`)]);
      toast.success(`Saved ${r.imported} Shopify handles`);
    } catch (e) { toast.error((e as Error).message); }
    finally { setImporting(false); if (file.current) file.current.value = ''; }
  };
  return <Card>
    <CardHeader><CardTitle>Shopify</CardTitle><CardDescription>Store standards apply to your dealership only. Costs and saved product handles apply to every Shopify export.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      {error ? <div role="alert">Could not load Shopify settings. <Button variant="outline" onClick={() => refetch()}>Retry</Button></div> : <>
        <div className="flex items-center justify-between gap-4"><Label htmlFor="shopify-standards">Use store standards</Label><Switch id="shopify-standards" checked={data?.enabled ?? false} disabled={isPending || saving || !canManage} onCheckedChange={enabled => change({ enabled })} /></div>
        <p className="text-sm text-muted-foreground">Consistent types, brands, condition text, categories and collection tags.</p>
        <Label htmlFor="shopify-cost-basis">Cost per item</Label>
        <Select value={data?.cost_basis ?? 'total'} disabled={isPending || saving || !canManage} onValueChange={v => change({ cost_basis: v as 'total' | 'purchase' })}>
          <SelectTrigger id="shopify-cost-basis"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="total">Total cost (purchase, transport, parts and labour)</SelectItem><SelectItem value="purchase">Purchase price only</SelectItem></SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">Only admins, owners and accountants can export costs. Other staff get no cost column.</p>
        <form key={`${data?.stock_quantity}:${data?.inventory_location}`} className="border-t pt-4 space-y-2" onSubmit={async e => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          await change({ stock_quantity: Number(fields.get('quantity')), inventory_location: String(fields.get('location') ?? '').trim() });
        }}>
          <Label htmlFor="shopify-stock-quantity">Default CSV stock quantity per bike</Label>
          <Input id="shopify-stock-quantity" name="quantity" type="number" min={0} max={999} step={1} required defaultValue={data?.stock_quantity ?? 1} disabled={isPending || saving || !canManage} />
          <Label htmlFor="shopify-inventory-location">Shopify inventory location name</Label>
          <Input id="shopify-inventory-location" name="location" maxLength={255} defaultValue={data?.inventory_location ?? ''} disabled={isPending || saving || !canManage} />
          <p className="text-sm text-muted-foreground">Copy the exact name from Shopify → Settings → Locations. Product CSVs always include the stock quantity. Save a location to also download an Inventory CSV for existing products or stores with multiple locations. Sold bikes export zero stock.</p>
          <Button type="submit" disabled={isPending || saving || !canManage}>{saving ? 'Saving…' : 'Save stock defaults'}</Button>
        </form>
      </>}
      <div className="border-t pt-4 space-y-2">
        <p className="font-medium">Match existing Shopify products</p><p className="text-sm text-muted-foreground">Upload a Shopify product export to save existing handles by Variant SKU before re-exporting. This replaces the saved handle for matching bikes. Duplicate SKUs are skipped; no customer data is saved.</p>
        <input ref={file} aria-label="Shopify handles file" type="file" accept=".csv,text/csv" className="hidden" onChange={e => importHandles(e.target.files?.[0])} />
        <Button variant="outline" disabled={importing || !canManage} onClick={() => file.current?.click()}>{importing ? 'Matching handles…' : 'Import existing Shopify handles'}</Button>
        {report.length > 0 && <ul className="max-h-64 overflow-y-auto text-sm space-y-1" aria-label="Handle import results">{report.map((line, i) => <li key={i}>{line}</li>)}</ul>}
      </div>
    </CardContent>
  </Card>;
}
