import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { readLegacyCsv, legacyTotals, activeLegacyEntries, type LegacyImport, type parseLegacyInvestments } from '@/lib/legacyInvestments';
import { gbp } from '@/lib/gbp';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';

type Preview = ReturnType<typeof parseLegacyInvestments>;
interface Props { investorId: string; imports: LegacyImport[]; openingBalance: number | null; canManage?: boolean }
export default function LegacyInvestments({ investorId, imports, openingBalance, canManage = false }: Props) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [opening, setOpening] = useState('');
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState('');
  const [page, setPage] = useState(1);
  const [removal, setRemoval] = useState<{ importId: string; index: number; bike: string; investorReturn: number; last: boolean; adjustment: number } | null>(null);
  const queryClient = useQueryClient();
  const refresh = () => Promise.all(['investor-reports', 'investor-legacy'].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
  const save = useMutation({
    mutationFn: async () => {
      if (!preview) throw new Error('Choose and review a CSV first.');
      const amount = openingBalance ?? Number(opening);
      if ((openingBalance == null && !opening.trim()) || !Number.isFinite(amount) || amount < 0) throw new Error('Enter original starting funds of zero or more.');
      const { error } = await supabase.rpc('import_investor_legacy', { _investor_id: investorId, _source_name: sourceName, _entries: preview.entries.map(e => ({ ...e })), _opening_balance: openingBalance == null ? amount : null, _balance_adjustment: preview.roundingAdjustment });
      if (error) throw error;
    },
    onSuccess: async () => { await refresh(); toast({ title: 'Legacy investments imported', description: 'History and investor balance updated. No stock bikes were created.' }); setOpen(false); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('investor_legacy_imports').delete().eq('id', id).eq('investor_id', investorId).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('This import could not be removed. Refresh and check your access.');
    }, onSuccess: async () => { await refresh(); toast({ title: 'Legacy import removed', description: 'Its returns are removed from the balance; opening funds are unchanged.' }); },
  });
  const total = legacyTotals(imports);
  const removeBike = useMutation({
    mutationFn: async () => {
      if (!removal) throw new Error('Choose a legacy bike to remove.');
      const { error } = await supabase.rpc('remove_legacy_investment', { _import_id: removal.importId, _investor_id: investorId, _index: removal.index });
      if (error) throw error;
    },
    onSuccess: async () => { await refresh(); setRemoval(null); toast({ title: 'Legacy bike removed', description: 'Investor history and balance updated. Opening funds and stock bikes are unchanged.' }); },
  });
  const allEntries = imports.flatMap(i => activeLegacyEntries(i).map(({ entry, index }) => ({ entry, index, batch: i, key: `${i.id}-${index}` })));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(allEntries.length / 25)));
  const visibleEntries = allEntries.slice((currentPage - 1) * 25, currentPage * 25);
  const upload = async (file?: File) => {
    setPreview(null); setReadError(''); save.reset();
    if (!file) return;
    setReading(true);
    try { const parsed = await readLegacyCsv(file); setPreview(parsed); setSourceName(file.name.slice(0, 200)); setOpening(parsed.openingBalance == null ? '' : String(parsed.openingBalance)); }
    catch (error) { setReadError(error instanceof Error ? error.message : 'Could not read this CSV.'); }
    finally { setReading(false); }
  };
  return <>
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><CardTitle className="text-base">Legacy investments</CardTitle><p className="mt-1 text-sm text-muted-foreground">Historical bikes only — not stock, listings or invoices.</p></div>
        {canManage && <Button variant="outline" onClick={() => { setPreview(null); setReadError(''); save.reset(); setOpen(true); }}><Upload className="mr-2 h-4 w-4" />Import legacy CSV</Button>}
      </CardHeader>
      <CardContent className="space-y-4">
        {!total.count ? <p className="text-sm text-muted-foreground">No legacy investments imported yet.</p> : <>
          <p className="text-sm"><strong>{total.count} historic bikes</strong> · {gbp(total.investorReturn)} recorded investor returns · {gbp(total.adjustment)} balance adjustments</p>
          <div className="grid gap-3 sm:grid-cols-2">{visibleEntries.map(({ entry, key, index, batch }) => <div key={key} className="rounded-md border p-3 text-sm">
            <p className="font-medium break-words">{entry.bike}</p><dl className="mt-2 space-y-1">
              <Row label="Purchase" value={gbp(entry.purchase)} /><Row label="Sale" value={gbp(entry.sale)} />
              <Row label="Recorded net profit" value={entry.net_profit == null ? 'Not recorded' : gbp(entry.net_profit)} /><Row label="Investor return" value={gbp(entry.investor_return)} />
            </dl>{canManage && <Button size="sm" variant="ghost" className="mt-2" aria-label={`Remove legacy bike ${entry.bike}`} disabled={removeBike.isPending || remove.isPending} onClick={() => { removeBike.reset(); setRemoval({ importId: batch.id, index, bike: entry.bike, investorReturn: entry.investor_return, last: activeLegacyEntries(batch).length === 1, adjustment: Number(batch.balance_adjustment) }); }}><Trash2 className="mr-1 h-3 w-3" />Remove bike</Button>}</div>)}</div>
          {allEntries.length > 25 && <div className="flex justify-between items-center gap-2"><Button variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage-1)}>Previous</Button><span className="text-sm">Page {currentPage} of {Math.ceil(allEntries.length/25)}</span><Button variant="outline" disabled={currentPage*25 >= allEntries.length} onClick={() => setPage(currentPage+1)}>Next</Button></div>}
          <div className="space-y-2">{imports.map(i => <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span className="break-all">{i.source_name} · {activeLegacyEntries(i).length} bikes · {new Date(i.created_at).toLocaleDateString('en-GB')}</span>{canManage && <Button size="sm" variant="ghost" aria-label={`Remove import ${i.source_name}`} disabled={remove.isPending || removeBike.isPending} onClick={() => { if (window.confirm('Remove this legacy import and its balance contribution? Opening funds and stock bikes will not change.')) remove.mutate(i.id); }}><Trash2 className="mr-1 h-3 w-3" />Remove import</Button>}</div>)}</div>
          <p className="text-xs text-muted-foreground">Recorded historic figures are not recalculated under today’s VAT rules. Historic purchases are not deducted again from available funds.</p>
        </>}
        {remove.error && <p role="alert" className="text-sm text-destructive">{remove.error.message}</p>}
      </CardContent>
    </Card>
    <Dialog open={Boolean(removal)} onOpenChange={value => { if (!value && !removeBike.isPending) setRemoval(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Remove legacy bike?</DialogTitle><DialogDescription>Remove {removal?.bike} from active legacy history? Its recorded investor return of {gbp(removal?.investorReturn ?? 0)} will no longer contribute to balance or ROI. Opening funds and live stock stay unchanged. The original import is retained for audit.</DialogDescription></DialogHeader>
        {removal?.last && removal.adjustment !== 0 && <p className="text-sm">This is the last bike in this import, so its {gbp(removal.adjustment)} rounding adjustment will also stop contributing.</p>}
        {removeBike.error && <p role="alert" className="text-sm text-destructive">{removeBike.error.message}</p>}
        <DialogFooter><Button variant="outline" disabled={removeBike.isPending} onClick={() => setRemoval(null)}>Cancel</Button><Button variant="destructive" disabled={removeBike.isPending} onClick={() => removeBike.mutate()}>{removeBike.isPending ? 'Removing…' : 'Remove legacy bike'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={open} onOpenChange={value => { if (!save.isPending && !reading) setOpen(value); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Import legacy investments</DialogTitle><DialogDescription>Review historic bikes and returns before updating this investor. No bikes will be added to inventory.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2"><Label htmlFor="legacy-csv">Legacy CSV file</Label><Input id="legacy-csv" type="file" accept=".csv,text/csv" disabled={reading || save.isPending} onChange={e => void upload(e.target.files?.[0])} /><p className="text-xs text-muted-foreground">Supports the old investment worksheet, or columns: Bike, Purchase, Sale, Investor Return, Net Profit (optional). Up to 500 bikes, 2 MB.</p></div>
          {reading && <p role="status">Reading CSV…</p>}
          {preview && <>
            <div className="rounded-md border bg-muted/30 p-3 text-sm space-y-1"><p>{preview.entries.length} historic bikes · {gbp(preview.total.investorReturn)} investor returns</p><p>Balance increase: {gbp(preview.total.investorReturn + preview.roundingAdjustment)}</p>{preview.closingBalance != null && <p>CSV closing balance: {gbp(preview.closingBalance)} (before current bikes)</p>}</div>
            {openingBalance == null ? <div className="space-y-2"><Label htmlFor="legacy-opening">Original starting funds (£)</Label><Input id="legacy-opening" type="number" min="0" step="0.01" value={opening} onChange={e => setOpening(e.target.value)} /><p className="text-xs text-muted-foreground">Use the original contribution, not the closing balance — returns are added separately.</p></div> : <p className="text-sm">Existing opening balance {gbp(openingBalance)} will not be changed.{preview.openingBalance != null && openingBalance !== preview.openingBalance && <span className="block mt-1 text-destructive">The CSV starts at {gbp(preview.openingBalance)}. If existing funds already include these returns, correct the opening balance before importing to avoid counting profits twice.</span>}</p>}
            {preview.warnings.map(w => <p key={w} className="text-sm text-muted-foreground">{w}</p>)}
            <div className="max-h-60 overflow-y-auto space-y-2">{preview.entries.map((e,index) => <div key={index} className="rounded-md border p-3 text-sm"><p className="font-medium">{e.bike}</p><p className="text-muted-foreground">Purchase {gbp(e.purchase)} · Sale {gbp(e.sale)} · Investor return {gbp(e.investor_return)}</p></div>)}</div>
            <p className="text-xs text-muted-foreground">Profits remain invested. Available funds include realised returns and only deduct current unsold bike purchases. Check these bikes have not already been recorded in the live system. Reimporting the same history is blocked.</p>
          </>}
          {(readError || save.error) && <p role="alert" className="text-sm text-destructive">{readError || save.error?.message}</p>}
        </div>
        <DialogFooter><Button variant="outline" disabled={save.isPending || reading} onClick={() => setOpen(false)}>Cancel</Button><Button disabled={!preview || reading || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Importing…' : 'Confirm import'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
function Row({ label, value }: { label: string; value: string }) { return <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>; }
