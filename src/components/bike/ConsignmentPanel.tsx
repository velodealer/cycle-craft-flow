import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Save, CheckCircle2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { portalMoney, portalRequest, type ConsignorBike, type PortalSlot } from '@/lib/consignmentPortal';
import { supabase } from '@/integrations/supabase/client';
import ConsignorPortalControls from '@/components/management/ConsignorPortalControls';

export default function ConsignmentPanel({ bikeId, ownerId, onUpdate }: { bikeId: string; ownerId: string; onUpdate: () => void }) {
  const [bike, setBike] = useState<ConsignorBike | null>(null);
  const [busy, setBusy] = useState(true);
  const [draft, setDraft] = useState({ reserve: '', type: 'percentage', value: '', deductions: '', description: '', update: '' });
  const [reference, setReference] = useState('');
  const [slots, setSlots] = useState<PortalSlot[]>([]);
  const load = async () => {
    const data = await portalRequest({ action: 'bike', bike_id: bikeId });
    const b = data.bikes.find(b => b.id === bikeId);
    if (!b) throw new Error('Consignment bike unavailable');
    setBike(b); setSlots(data.slots ?? []);
    setDraft({ reserve: b.agreement?.reserve_price == null ? '' : String(b.agreement.reserve_price), type: b.agreement?.commission_type ?? 'percentage', value: String(b.agreement?.commission_value ?? ''), deductions: String(b.agreement?.agreed_deductions ?? ''), description: b.agreement?.deduction_description ?? '', update: b.agreement?.public_update ?? '' });
  };
  useEffect(() => { setBusy(true); load().catch(e => toast({ title: 'Could not load agreement', description: e.message, variant: 'destructive' })).finally(() => setBusy(false)); }, [bikeId]);
  const run = async (action: 'save' | 'pay') => {
    if (action === 'pay' && !window.confirm(`Confirm you have transferred ${portalMoney(bike?.payout?.net)} to the consignor? This records the payment; it does not transfer funds.`)) return;
    setBusy(true);
    try {
      await portalRequest(action === 'pay' ? { action, bike_id: bikeId, reference } : { action, bike_id: bikeId, agreement: { reserve_price: draft.reserve.trim() ? Number(draft.reserve) : null, commission_type: draft.type, commission_value: Number(draft.value), agreed_deductions: Number(draft.deductions), deduction_description: draft.description, public_update: draft.update } });
      await load(); onUpdate(); toast({ title: action === 'pay' ? 'Consignor payout recorded' : 'Agreement and customer update saved' });
    } catch (e) { toast({ title: 'Could not save', description: (e as Error).message, variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  const review = async (mode: 'applied' | 'dismissed') => {
    const sub = bike?.spec_submission; if (!sub) return;
    setBusy(true);
    try {
      if (mode === 'applied') {
        const payload = sub.items.map(i => ({ slot: i.slot, categorySlug: slots.find(s => s.slot === i.slot)?.category_slug ?? 'accessories', brand: i.brand, model: i.model, description: `${i.brand} ${i.model}` }));
        const { error } = await (supabase as any).rpc('link_bike_components', { _bike_id: bikeId, _components: payload });
        if (error) throw error;
      }
      await portalRequest({ action: 'spec_review', bike_id: bikeId, mode });
      await load(); toast({ title: mode === 'applied' ? 'Consignor spec applied to the bike' : 'Consignor spec dismissed' });
    } catch (e) { toast({ title: 'Could not update spec', description: (e as Error).message, variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  const paid = !!bike?.agreement?.paid_at;
  const sold = bike && ['sold', 'collected', 'delivered'].includes(bike.status);
  return <section className="space-y-4 border-y border-border py-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold">Consignment agreement</h2><Badge variant={paid ? 'success' : 'outline'}>{paid ? 'Paid out' : sold ? 'Awaiting payout' : 'Awaiting sale'}</Badge></div>
    <ConsignorPortalControls ownerId={ownerId} />
    {!bike ? <div className="text-sm text-muted-foreground">{busy ? 'Loading agreement…' : 'Agreement unavailable'}</div> : <>
      {bike.spec_submission?.status === 'pending' && <div className="space-y-2 rounded-md border border-primary/40 p-3">
        <p className="font-medium">Spec from the consignor · {new Date(bike.spec_submission.submitted_at).toLocaleDateString('en-GB')}</p>
        {bike.spec_submission.items.length ? <dl className="grid gap-1 text-sm sm:grid-cols-2">{bike.spec_submission.items.map((i, n) => <div key={n}><dt className="text-muted-foreground">{slots.find(s => s.slot === i.slot)?.label ?? i.slot}</dt><dd className="break-words">{i.brand} {i.model}</dd></div>)}</dl> : <p className="text-sm text-muted-foreground">No parts listed.</p>}
        <p className="text-xs text-muted-foreground">Applying replaces the matching parts on this bike, which updates its listings.</p>
        <div className="flex gap-2"><Button size="sm" disabled={busy || !bike.spec_submission.items.length} onClick={() => review('applied')}>Apply to bike</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => review('dismissed')}>Dismiss</Button></div>
      </div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor={`reserve-${bikeId}`}>Agreed reserve (£)</Label><Input id={`reserve-${bikeId}`} type="number" min="0" step="0.01" value={draft.reserve} disabled={busy || paid} onChange={e => setDraft({ ...draft, reserve: e.target.value })} /></div>
        <div><Label>Commission type</Label><Select value={draft.type} disabled={busy || paid} onValueChange={type => setDraft({ ...draft, type })}><SelectTrigger aria-label="Commission type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="percentage">Percentage</SelectItem><SelectItem value="fixed">Fixed fee</SelectItem></SelectContent></Select></div>
        <div><Label htmlFor={`commission-${bikeId}`}>Commission ({draft.type === 'percentage' ? '%' : '£'})</Label><Input id={`commission-${bikeId}`} type="number" min="0" max={draft.type === 'percentage' ? 100 : undefined} step="0.01" value={draft.value} disabled={busy || paid} onChange={e => setDraft({ ...draft, value: e.target.value })} /></div>
        <div><Label htmlFor={`deductions-${bikeId}`}>Agreed deductions (£)</Label><Input id={`deductions-${bikeId}`} type="number" min="0" step="0.01" value={draft.deductions} disabled={busy || paid} onChange={e => setDraft({ ...draft, deductions: e.target.value })} /></div>
      </div>
      <div><Label htmlFor={`deduction-note-${bikeId}`}>What the deductions cover</Label><Input id={`deduction-note-${bikeId}`} maxLength={1000} value={draft.description} disabled={busy || paid} onChange={e => setDraft({ ...draft, description: e.target.value })} /></div>
      <div><Label htmlFor={`update-${bikeId}`}>Update visible to the consignor</Label><Textarea id={`update-${bikeId}`} maxLength={4000} value={draft.update} disabled={busy} onChange={e => setDraft({ ...draft, update: e.target.value })} /></div>
      <Button disabled={busy || !draft.value.trim()} onClick={() => run('save')}><Save className="mr-2 h-4 w-4" />Save agreement</Button>
      {bike.part_exchange_credit != null && <p className="text-sm text-muted-foreground">Payout is worked out on {portalMoney(bike.sale_price)}, which includes {portalMoney(bike.part_exchange_credit)} credited to the consignor for the part exchange.</p>}
      {bike.payout && <div className="border-t border-border pt-4"><p className="text-sm text-muted-foreground">{paid ? 'Recorded payout' : 'Net payout due'}</p><p className="text-2xl font-semibold tabular-nums">{portalMoney(bike.payout.net)}</p></div>}
      {paid ? <p className="text-sm">Paid {new Date(bike.agreement?.paid_at ?? '').toLocaleDateString('en-GB')} · {bike.agreement?.payout_reference}</p> : sold && bike.agreement && <div className="space-y-2"><Label htmlFor={`payout-${bikeId}`}>Payment reference</Label><Input id={`payout-${bikeId}`} value={reference} maxLength={200} onChange={e => setReference(e.target.value)} /><Button variant="outline" disabled={busy || !reference.trim() || !bike.payout || bike.payout.net < 0} onClick={() => run('pay')}><CheckCircle2 className="mr-2 h-4 w-4" />Mark consignment paid</Button></div>}
    </>}
  </section>;
}