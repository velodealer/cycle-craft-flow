import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Loader2, Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAll';
import { parseBikeSheet, importProblem, importBikeValues, type ExcelBike, type ImportSource } from '@/lib/bikeExcelImport';
import { upsertComponentsForBike } from '@/lib/spokes';
import { tryPostPurchase } from '@/lib/quickbooks';
import { tryPostXeroPurchase } from '@/lib/xero';
import { logActivity } from '@/lib/activity';
import OwnerForm from '@/components/management/OwnerForm';

const sources: { value: ImportSource; label: string }[] = [
  { value: 'owned', label: 'Owned by us' }, { value: 'customer_consignment', label: 'Customer consignment' }, { value: 'investor', label: 'Investor' },
];
type Person = { id: string; name: string };
export default function BikeExcelImportDialog({ open, onOpenChange, onImported }: { open: boolean; onOpenChange: (open: boolean) => void; onImported: () => void }) {
  const { businessId, profile, isSuperAdmin, hasRole } = useAuth();
  const picker = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ExcelBike[]>([]);
  const [owners, setOwners] = useState<Person[]>([]);
  const [investors, setInvestors] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [batchSource, setBatchSource] = useState<ImportSource>('owned');
  const [batchOwner, setBatchOwner] = useState('');
  const [batchShare, setBatchShare] = useState('');
  const [ignored, setIgnored] = useState<string[]>([]);
  const [consignorTarget, setConsignorTarget] = useState<'batch' | { rowId: string } | null>(null);
  const consignorSaved = (person?: Person) => {
    if (!person) return;
    setOwners(current => [...current.filter(p => p.id !== person.id), person].sort((a, b) => a.name.localeCompare(b.name)));
    if (consignorTarget === 'batch') setBatchOwner(person.id);
    else if (consignorTarget) {
      const rowId = consignorTarget.rowId;
      setRows(current => current.map(row => row.id === rowId ? { ...row, ownerId: person.id } : row));
    }
    setConsignorTarget(null);
  };
  const allowed = !isSuperAdmin && hasRole('admin', 'accountant');
  useEffect(() => {
    if (!open || !businessId || !allowed) return;
    let active = true;
    Promise.all([
      fetchAllRows<Person>((from, to) => supabase.from('external_owners').select('id, name').eq('business_id', businessId).order('name').order('id').range(from, to)),
      fetchAllRows<{ user_id: string; name: string }>((from, to) => supabase.from('profiles').select('user_id, name').eq('business_id', businessId).eq('role', 'investor').is('deleted_at', null).order('name').order('id').range(from, to)),
    ]).then(([o, i]) => { if (active) { setOwners(o); setInvestors(i.map(p => ({ id: p.user_id, name: p.name }))); } })
      .catch(() => { if (active) setError('Could not load owners and investors. Close and reopen to retry.'); });
    return () => { active = false; };
  }, [open, businessId, allowed]);
  const update = (index: number, patch: Partial<ExcelBike>) => setRows(current => current.map((r, i) => i === index ? { ...r, ...patch } : r));
  const readFile = async (file: File) => {
    setError('');
    if (!/\.xlsx$/i.test(file.name)) { setError('Choose an Excel .xlsx file.'); return; }
    if (file.size > 10 * 1024 * 1024) { setError('Choose a file smaller than 10 MB.'); return; }
    setBusy(true);
    try {
      const { Workbook } = await import('exceljs');
      const workbook = new Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const detected: ExcelBike[] = [], skipped: string[] = [];
      workbook.eachSheet(sheet => {
        if (sheet.rowCount > 1000 || sheet.columnCount > 100) throw new Error(`Sheet ${sheet.name} is too large for a bike specification sheet.`);
        const cells: unknown[][] = [];
        sheet.eachRow({ includeEmpty: true }, row => cells.push([row.getCell(1).text, row.getCell(2).text]));
        const bike = parseBikeSheet(sheet.name, cells);
        if (bike) detected.push({ ...bike, id: crypto.randomUUID(), source: batchSource, ownerId: batchOwner, profitShare: batchShare });
        else skipped.push(sheet.name);
      });
      if (!detected.length) throw new Error('No bike sheets found. Each sheet needs a Part type / Specification table.');
      if (detected.length > 100) throw new Error('Import up to 100 bikes at a time.');
      setRows(detected); setIgnored(skipped); setFileName(file.name);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read this spreadsheet.'); }
    finally { setBusy(false); if (picker.current) picker.current.value = ''; }
  };
  const applyBatch = () => setRows(current => current.map(r => r.reference || r.complete ? r : { ...r, source: batchSource, ownerId: batchSource === 'owned' ? '' : batchOwner, profitShare: batchShare }));
  const selected = rows.filter(r => r.selected && !r.complete);
  const invalid = selected.some(r => !r.reference && importProblem(r));
  const save = async () => {
    if (!businessId || !allowed || !selected.length || invalid) return;
    setBusy(true); setError('');
    let saved = false;
    try {
      for (const [index, row] of rows.entries()) {
        if (!row.selected || row.complete || !row.id) continue;
        try {
          let reference = row.reference;
          if (!reference) {
            // Stable UUID also recovers an insert whose response was lost before Retry.
            const { data: existing, error: lookupError } = await supabase.from('bikes').select('reference').eq('id', row.id).eq('business_id', businessId).maybeSingle();
            if (lookupError) throw lookupError;
            if (existing) reference = existing.reference || row.id;
            else {
              const { data, error: insertError } = await supabase.from('bikes').insert({ ...importBikeValues(row, businessId), id: row.id }).select('reference').single();
              if (insertError) throw insertError;
              reference = data.reference || row.id;
              logActivity(row.id, { kind: 'bike', action: 'created', summary: `Bike imported from Excel: ${row.make} ${row.model}`, detail: { sheet: row.sheet, file: fileName } });
            }
            update(index, { reference, result: 'Bike saved — adding parts…' });
          }
          saved = true;
          const result = await upsertComponentsForBike(row.id, row.parts);
          if (result.failed.length || result.linked !== row.parts.length) throw new Error(result.failed.map(p => p.reason).join('; ') || 'Not every part was saved.');
          update(index, { complete: true, result: `${reference} · ${result.linked} parts saved · Intake` });
          void Promise.all([tryPostPurchase(row.id), tryPostXeroPurchase(row.id)]).then(results => results.forEach(r => { if (!r.ok) toast({ title: 'Purchase accounting needs attention', description: r.error, variant: 'destructive' }); })).catch(() => toast({ title: 'Purchase accounting needs attention', variant: 'destructive' }));
        } catch (e) { update(index, { result: `Retry needed: ${e instanceof Error ? e.message : (e as { message?: string })?.message || 'Import failed'}` }); }
      }
    } finally { setBusy(false); if (saved) onImported(); }
  };
  const close = (value: boolean) => {
    if (busy) return;
    if (!value && rows.some(r => r.reference && !r.complete) && !window.confirm('Some bikes are saved but their parts need Retry. Close anyway? Their original specifications are saved on the bikes.')) return;
    onOpenChange(value);
  };
  return <><Dialog open={open} onOpenChange={close}>
    <DialogContent className="max-w-5xl max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>Import bikes from Excel</DialogTitle><DialogDescription>{fileName || 'Excel .xlsx'} · Starting stage: Intake</DialogDescription></DialogHeader>
      <input ref={picker} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={e => { const file = e.target.files?.[0]; if (file) void readFile(file); }} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={busy || rows.some(r => !!r.reference)} onClick={() => picker.current?.click()}><FileSpreadsheet className="mr-2 h-4 w-4" />Choose Excel file</Button>
        {rows.length > 0 && <Badge variant="secondary">{rows.length} bikes · {rows.filter(r => r.complete).length} imported</Badge>}
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-label="Working" />}
      </div>
      {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
      {ignored.length > 0 && <p className="text-sm text-muted-foreground">Sheets without bike tables: {ignored.join(', ')}</p>}
      {rows.length > 0 && <>
        <div className="border-y border-border py-4 space-y-3">
          <h3 className="text-sm font-semibold">Batch ownership</h3>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="w-full sm:w-52"><Label>Ownership</Label><Select value={batchSource} disabled={busy} onValueChange={v => { setBatchSource(v as ImportSource); setBatchOwner(''); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{sources.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>
            {batchSource !== 'owned' && <div className="w-full sm:w-52"><Label>{batchSource === 'investor' ? 'Investor' : 'Consignment owner'}</Label><Select value={batchOwner} disabled={busy} onValueChange={setBatchOwner}><SelectTrigger><SelectValue placeholder="Select person" /></SelectTrigger><SelectContent>{(batchSource === 'investor' ? investors : owners).map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>}
            {batchSource === 'customer_consignment' && <Button type="button" variant="outline" disabled={busy} onClick={() => setConsignorTarget('batch')}><Plus className="mr-2 h-4 w-4" />New consignor</Button>}
            {batchSource === 'investor' && <div className="w-32"><Label>Profit share (%)</Label><Input type="number" min="0" max="100" value={batchShare} disabled={busy} onChange={e => setBatchShare(e.target.value)} /></div>}
            <Button variant="outline" disabled={busy} onClick={applyBatch}>Apply to unsaved bikes</Button>
          </div>
        </div>
        <div className="divide-y divide-border">
          {rows.map((row, index) => <section key={row.id} className="py-4 space-y-3">
            <div className="flex items-start gap-3"><Checkbox aria-label={`Import ${row.sheet}`} checked={row.selected} disabled={busy || !!row.reference} onCheckedChange={v => update(index, { selected: v === true })} /><div className="min-w-0"><h3 className="font-semibold break-words">{row.sheet}</h3>{row.result && <p role="status" className={`text-sm break-words ${row.complete ? 'text-muted-foreground' : 'text-destructive'}`}>{row.result}</p>}</div></div>
            <fieldset disabled={busy || !!row.reference} className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
              {(['make', 'model', 'size', 'colour', 'frame_number'] as const).map(field => <div key={field} className="min-w-0"><Label htmlFor={`${index}-${field}`}>{({ make: 'Make', model: 'Model', size: 'Size', colour: 'Colour', frame_number: 'Frame / serial number' })[field]}</Label><Input id={`${index}-${field}`} value={row[field]} onChange={e => update(index, { [field]: e.target.value })} /></div>)}
              <div><Label>Ownership</Label><Select disabled={busy || !!row.reference} value={row.source} onValueChange={v => update(index, { source: v as ImportSource, ownerId: '' })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{sources.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>
              {row.source !== 'owned' && <div><Label>{row.source === 'investor' ? 'Investor' : 'Consignment owner'}</Label><Select disabled={busy || !!row.reference} value={row.ownerId} onValueChange={v => update(index, { ownerId: v })}><SelectTrigger><SelectValue placeholder="Select person" /></SelectTrigger><SelectContent>{(row.source === 'investor' ? investors : owners).map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>}
              {row.source === 'customer_consignment' && <div className="flex items-end"><Button type="button" variant="outline" disabled={busy || !!row.reference} onClick={() => setConsignorTarget({ rowId: row.id })}><Plus className="mr-2 h-4 w-4" />New consignor</Button></div>}
              {row.source === 'investor' && <div><Label>Profit share (%)</Label><Input type="number" min="0" max="100" value={row.profitShare} onChange={e => update(index, { profitShare: e.target.value })} /></div>}
              {(['purchasePrice', 'askingPrice'] as const).map(field => <div key={field}><Label htmlFor={`${index}-${field}`}>{field === 'purchasePrice' ? 'Purchase price (£)' : 'Asking price (£)'}</Label><Input id={`${index}-${field}`} type="number" min="0" step="0.01" value={row[field]} onChange={e => update(index, { [field]: e.target.value })} /></div>)}
              <div><Label>VAT scheme</Label><Select disabled={busy || !!row.reference} value={row.financeScheme} onValueChange={v => update(index, { financeScheme: v as ExcelBike['financeScheme'] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="margin_scheme">Margin scheme</SelectItem><SelectItem value="vat_qualifying">VAT qualifying</SelectItem><SelectItem value="commercial_vat">Commercial VAT</SelectItem></SelectContent></Select></div>
            </fieldset>
            {!row.reference && row.selected && importProblem(row) && <p className="text-sm text-destructive">{importProblem(row)}</p>}
            <details><summary className="cursor-pointer text-sm text-muted-foreground">Specifications · {Object.keys(row.specs).length} rows · {row.parts.length} fitted parts</summary><dl className="mt-2 space-y-2">{Object.entries(row.specs).map(([label, value]) => <div key={label} className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-1 text-sm"><dt className="font-medium">{label}</dt><dd className="break-words">{value}</dd></div>)}</dl></details>
          </section>)}
        </div>
      </>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4"><Button variant="outline" disabled={busy} onClick={() => close(false)}>Close</Button><Button disabled={busy || invalid || !selected.length || !allowed} onClick={() => void save()}>{busy ? 'Working…' : `Import / retry ${selected.length} bikes`}</Button></div>
    </DialogContent>
  </Dialog>
  <Dialog open={open && consignorTarget !== null} onOpenChange={value => { if (!value) setConsignorTarget(null); }}>
    <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>New consignor</DialogTitle><DialogDescription>Consignment contact details</DialogDescription></DialogHeader>
      <OwnerForm compact onSuccess={consignorSaved} onCancel={() => setConsignorTarget(null)} />
    </DialogContent>
  </Dialog></>;
}
