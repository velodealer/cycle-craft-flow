import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { bikeTrackingDatePayload } from '@/lib/purchaseAge';
import { logActivity } from '@/lib/activity';
import type { BikeRow } from '@/lib/reportMetrics';
import { isConsignmentRow } from '@/lib/reportSummary';
import BikeThumbnail from '@/components/bike/BikeThumbnail';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

interface Props { rows: BikeRow[]; bikes: any[]; onClose: () => void; onSaved: (id: string, patch: { purchase_date?: string; consigned_on?: string }) => void }
export default function BikeDatesDialog({ rows, bikes, onClose, onSaved }: Props) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const matching = rows.filter(row => `${row.reference} ${row.label}`.toLowerCase().includes(search.toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(matching.length / 25));
  const currentPage = Math.min(page, pageCount);
  return <Dialog open onOpenChange={value => { if (!value) onClose(); }}>
    <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-2xl">
      <DialogHeader className="shrink-0"><DialogTitle>Update bike dates</DialogTitle><DialogDescription>Recorded dates only. Consignment bikes use Consigned on, not a purchase date. Each save updates the report without changing the bike’s stage.</DialogDescription></DialogHeader>
      <Input aria-label="Search bikes needing dates" placeholder="Search reference or bike" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
      <div role="region" aria-label="Bike date updates" tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        {matching.slice((currentPage - 1) * 25, currentPage * 25).map(row => <DateRow key={row.id} row={row} bike={bikes.find(b => b.id === row.id)} onSaved={onSaved} />)}
        {!matching.length && <p className="text-sm text-muted-foreground">No matching bikes.</p>}
      </div>
      <DialogFooter className="shrink-0 items-center border-t pt-3">
        {pageCount > 1 && <><Button variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</Button><span className="text-xs">Page {currentPage} of {pageCount}</span><Button variant="outline" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button></>}
        <Button variant="outline" onClick={onClose}>Done</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

function DateRow({ row, bike, onSaved }: Pick<Props, 'onSaved'> & { row: BikeRow; bike: any }) {
  const consigned = isConsignmentRow(row);
  const original = (consigned ? row.consignedOn : row.purchaseDate)?.slice(0, 10) ?? '';
  const [value, setValue] = useState(original);
  const [saved, setSaved] = useState(original);
  const { hasRole } = useAuth();
  const canEdit = hasRole('owner', 'admin', 'accountant');
  const queryClient = useQueryClient();
  const asOf = row.isSold && row.saleDate ? row.saleDate : new Date();
  const latest = new Date(asOf).toISOString().slice(0, 10);
  const fieldLabel = consigned ? 'Consigned on' : 'Purchase date';
  const save = useMutation({
    mutationFn: async () => {
      const patch = bikeTrackingDatePayload(consigned ? 'customer_consignment' : 'owned', value, asOf);
      const { data, error } = await supabase.from('bikes').update(patch).eq('id', row.id).eq('source', bike.source).select('id').single();
      if (error) throw error;
      if (!data) throw new Error('This bike could not be updated. Refresh and check your access.');
      return patch;
    },
    onSuccess: patch => {
      setSaved(value); onSaved(row.id, patch);
      logActivity(row.id, { kind: 'detail_change', action: 'tracking_date_updated', summary: `${fieldLabel} updated`, detail: { before: saved || null, after: value } });
      for (const key of ['bikes', 'bike', 'bike-list', 'reports']) void queryClient.invalidateQueries({ queryKey: [key] });
    },
  });
  return <div className="rounded-md border p-3 space-y-3">
    <div className="flex items-center gap-3"><BikeThumbnail photos={bike?.photos} listingPhotos={bike?.listing_photos} alt={row.label} className="h-12 w-12" /><div className="min-w-0"><Link className="text-sm font-medium underline" to={`/bikes/${row.id}`}>{row.reference || row.label}</Link><p className="text-xs text-muted-foreground break-words">{row.label} · {consigned ? 'Consignment' : row.source}</p></div></div>
    <div className="flex flex-wrap items-end gap-2"><div className="min-w-0 flex-1"><Label htmlFor={`date-${row.id}`}>{fieldLabel}</Label><Input id={`date-${row.id}`} type="date" max={latest} value={value} disabled={!canEdit || save.isPending} onChange={event => { setValue(event.target.value); save.reset(); }} /></div>{canEdit && <Button disabled={!value || value === saved || save.isPending} onClick={() => save.mutate()} aria-label={`Save date ${row.reference || row.label}`}>{save.isPending ? 'Saving…' : 'Save date'}</Button>}</div>
    {row.isSold && <p className="text-xs text-muted-foreground">Date must be on or before the recorded sale date.</p>}
    {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
    {save.isSuccess && <p role="status" className="text-xs text-muted-foreground">Date saved. Report updated.</p>}
    {!canEdit && <p className="text-xs text-muted-foreground">Ask an owner, admin or accountant to update this date.</p>}
  </div>;
}