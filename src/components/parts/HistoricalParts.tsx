import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { parseHistoricalParts, type HistoricalPart } from '@/lib/historicalParts';
import { fetchAllRows } from '@/lib/fetchAll';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';

export default function HistoricalParts() {
  const { profile, hasRole } = useAuth();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<{ name: string; rows: HistoricalPart[] } | null>(null);
  const [selected, setSelected] = useState<HistoricalPart | null>(null);
  const key = ['historical-parts', profile?.business_id];
  const archive = useQuery({ queryKey: key, queryFn: async () => {
    return fetchAllRows<HistoricalPart>((from, to) => (supabase as any).rpc('read_historical_parts').range(from, to));
  } });
  const upload = useMutation({ mutationFn: async () => {
    if (!preview) throw new Error('Choose a file first');
    const { data, error } = await (supabase as any).rpc('import_historical_parts', { p_rows: preview.rows, p_file: preview.name });
    if (error) throw error;
    return data as number;
  }, onSuccess: (count) => {
    toast({ title: `${count} historical parts imported`, description: 'Existing entries were skipped. Stock and sales totals are unchanged.' });
    setPreview(null); queryClient.invalidateQueries({ queryKey: key });
  }, onError: (error: Error) => toast({ title: 'Could not import archive', description: `${error.message}. Retry safely: duplicates are skipped.`, variant: 'destructive' }) });
  const chooseFile = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 25 * 1024 * 1024) throw new Error('Choose a CSV smaller than 25 MB');
      setPreview({ name: file.name, rows: parseHistoricalParts(await file.text()) });
    } catch (error: any) { toast({ title: 'Could not read file', description: error.message, variant: 'destructive' }); }
  };
  const term = search.trim().toLowerCase();
  const rows = (archive.data ?? []).filter((p) => [p.title, p.brand, p.sku, p.barcode].some((v) => v?.toLowerCase().includes(term)));
  const pages = Math.max(1, Math.ceil(rows.length / 25));
  const current = Math.min(page, pages);
  return <div className="space-y-4">
    <p className="rounded-md border p-3 text-sm text-muted-foreground">Previously sold parts from product exports. Catalogue prices are not confirmed sale prices. These entries never count as stock, revenue or profit and do not create invoices or sync to accounting.</p>
    <div className="flex flex-wrap gap-3 items-center">
      <Input aria-label="Search historical parts" placeholder="Search names, brands or SKUs…" className="max-w-sm" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      {(hasRole('owner', 'admin')) && <>
        <input ref={fileInput} type="file" accept=".csv,text/csv" aria-label="Shopify archive CSV" className="hidden" onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ''; }} />
        <Button onClick={() => fileInput.current?.click()}>Import historical parts</Button>
      </>}
    </div>
    {archive.isPending ? <p>Loading historical parts…</p> : archive.error ? <div role="alert"><p>Could not load the archive. {archive.error.message}</p><Button variant="outline" onClick={() => archive.refetch()}>Retry archive</Button></div> : <>
      <p className="text-sm">{rows.length} historical part{rows.length === 1 ? '' : 's'}</p>
      {!rows.length && <p className="text-muted-foreground">No historical parts found.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.slice((current - 1) * 25, current * 25).map((p) => <Card key={`${p.source_handle}:${p.variant_key}`}><CardContent className="p-4 space-y-2">
          {p.photos[0] && <img src={p.photos[0]} alt={p.title} loading="lazy" className="h-36 w-full object-contain rounded-md" />}
          <Badge variant="secondary">Previously sold</Badge><h3 className="font-medium">{p.title}</h3>
          {p.sku && <p className="text-xs text-muted-foreground">SKU: {p.sku}</p>}
          <p className="text-sm">Catalogue price: {p.catalogue_price == null ? 'Not supplied' : `£${Number(p.catalogue_price).toFixed(2)}`}</p>
          <Button variant="outline" size="sm" onClick={() => setSelected(p)}>View historical part</Button>
        </CardContent></Card>)}
      </div>
      <div className="flex items-center gap-3"><Button variant="outline" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</Button><span>Page {current} of {pages}</span><Button variant="outline" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</Button></div>
    </>}
    {preview && <Dialog open onOpenChange={(open) => { if (!open && !upload.isPending) setPreview(null); }}><DialogContent><DialogHeader><DialogTitle>Import historical sold-parts archive</DialogTitle></DialogHeader>
      <p>{preview?.name}</p><p>{preview?.rows.length} variants from {new Set(preview?.rows.map((r) => r.source_handle)).size} products.</p>
      <p className="text-sm text-muted-foreground">Names, pictures, SKUs and catalogue prices will be saved. No sale dates, quantities sold, costs or profit will be invented. Existing entries are skipped.</p>
      <Button disabled={upload.isPending} onClick={() => upload.mutate()}>{upload.isPending ? 'Importing archive…' : 'Confirm archive import'}</Button>
    </DialogContent></Dialog>}
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{selected?.title}</DialogTitle></DialogHeader>
      <Badge variant="secondary">Previously sold</Badge><p>{selected?.brand}</p><p>{selected?.category}</p><p>SKU: {selected?.sku || 'Not supplied'}</p><p>Barcode: {selected?.barcode || 'Not supplied'}</p>
      <p>Catalogue price: {selected?.catalogue_price == null ? 'Not supplied' : `£${Number(selected.catalogue_price).toFixed(2)}`}</p>
      {selected?.photos.map((url) => <img key={url} src={url} alt={selected.title} loading="lazy" className="w-full rounded-md" />)}
    </DialogContent></Dialog>
  </div>;
}