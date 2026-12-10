import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/hooks/use-toast';
import { Bike, Check, ChevronLeft, ChevronRight, ExternalLink, Mail, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { portalMoney, portalRequest, portalStage, type ConsignorBike, type PortalFault } from '@/lib/consignmentPortal';

const FAULT_LABEL: Record<string, string> = { reported: 'Awaiting your approval', approved: 'Approved', declined: 'Declined', awaiting_part: 'Waiting for part', repaired: 'Repaired' };
function FaultRow({ fault, token }: { fault: PortalFault; token: string }) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approved' | 'declined' | null>(null);
  const decide = async (decision: 'approved' | 'declined') => {
    setBusy(decision);
    try {
      const data = await portalRequest({ action: 'decide', token, fault_id: fault.id, decision, note: note.trim() || undefined });
      qc.setQueryData(['consignor-portal', token], data);
      toast({ title: decision === 'approved' ? 'Repair approved' : 'Repair declined', description: 'Your dealership has been updated.' });
    } catch (e: any) {
      toast({ title: 'Could not save your decision', description: e.message, variant: 'destructive' });
    } finally { setBusy(null); }
  };
  return <li className="py-4 space-y-2">
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="font-medium break-words">{fault.component ? `${fault.component} — ${fault.title}` : fault.title}</p>{fault.severity && <p className="text-xs capitalize text-muted-foreground">{fault.severity}</p>}</div><Badge variant={fault.needs_decision ? 'destructive' : 'outline'}>{FAULT_LABEL[fault.status] ?? fault.status}</Badge></div>
    {fault.description && <p className="text-sm text-muted-foreground break-words">{fault.description}</p>}
    <p className="text-sm">Estimated cost: <span className="font-medium tabular-nums">{portalMoney(fault.estimated_cost)}</span></p>
    {fault.decision_note && !fault.needs_decision && <p className="text-sm text-muted-foreground break-words">Note: {fault.decision_note}</p>}
    {fault.needs_decision && <div className="space-y-2 pt-1">
      <Textarea aria-label={`Note for ${fault.title}`} placeholder="Add a note for your dealership (optional)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} className="min-h-[60px]" />
      <div className="flex gap-2"><Button size="sm" disabled={!!busy} onClick={() => decide('approved')}><Check className="mr-1 h-4 w-4" />{busy === 'approved' ? 'Saving…' : 'Approve repair'}</Button><Button size="sm" variant="outline" disabled={!!busy} onClick={() => decide('declined')}>{busy === 'declined' ? 'Saving…' : 'Decline repair'}</Button></div>
    </div>}
  </li>;
}
const steps = ['Received', 'Preparation', 'Photography', 'Listed', 'Sold', 'Paid out'];
function BikeSection({ bike, token }: { bike: ConsignorBike; token: string }) {
  const [image, setImage] = useState(0);
  const photos = (bike.photos as string[]).filter(url => { try { return new URL(url).protocol === 'https:'; } catch { return false; } });
  const stage = portalStage(bike.status, !!bike.agreement?.paid_at);
  return <article className="border-b border-border py-8 last:border-0">
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted-foreground">{bike.reference}</p><h2 className="font-display text-2xl font-semibold break-words">{[bike.year, bike.make, bike.model].filter(Boolean).join(' ')}</h2></div><Badge variant={stage >= 4 ? 'success' : 'outline'}>{steps[stage]}</Badge></div>
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="min-w-0 space-y-5">
        {photos.length ? <div className="space-y-2"><div className="relative aspect-[4/3] overflow-hidden rounded-md bg-muted"><img src={photos[Math.min(image, photos.length - 1)]} alt={`${bike.make} ${bike.model} photo ${image + 1}`} referrerPolicy="no-referrer" className="h-full w-full object-contain" /><div className="absolute inset-x-0 bottom-3 flex items-center justify-between px-3"><Button size="icon" variant="secondary" aria-label="Previous photo" disabled={image === 0} onClick={() => setImage(i => i - 1)}><ChevronLeft className="h-4 w-4" /></Button><Badge variant="secondary">{image + 1} / {photos.length}</Badge><Button size="icon" variant="secondary" aria-label="Next photo" disabled={image >= photos.length - 1} onClick={() => setImage(i => i + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div><div className="flex max-w-full gap-2 overflow-x-auto">{photos.map((url, i) => <Button key={`${url}-${i}`} variant={image === i ? 'default' : 'outline'} className="h-14 w-16 shrink-0 p-1" aria-label={`View photo ${i + 1}`} onClick={() => setImage(i)}><img className="h-full w-full object-cover rounded-sm" src={url} alt="" loading="lazy" referrerPolicy="no-referrer" /></Button>)}</div></div> : <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 bg-muted rounded-md text-muted-foreground"><Bike className="h-12 w-12" /><p>Photography pending</p></div>}
        <ol className="grid grid-cols-3 gap-x-2 gap-y-4" aria-label="Bike progress">{steps.map((step, i) => <li key={step} className="flex flex-col items-center gap-2 text-center"><span className={`flex h-8 w-8 items-center justify-center rounded-full border ${i <= stage ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-muted-foreground border-border'}`}>{i < stage ? <Check className="h-4 w-4" /> : i + 1}</span><span className={`text-xs ${i === stage ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{step}</span></li>)}</ol>
        {bike.agreement?.public_update && <div className="border-l-2 border-primary pl-4"><h3 className="font-medium mb-2">Update from your dealership</h3><p className="text-sm whitespace-pre-wrap break-words">{bike.agreement.public_update}</p></div>}
        {!!bike.links.length && <div className="flex flex-wrap gap-2">{bike.links.map(link => <Button key={link.label} variant="outline" asChild><a href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />View on {link.label}</a></Button>)}</div>}
      </div>
      <div className="min-w-0 space-y-6">
        {!!bike.faults?.length && <section id={`repairs-${bike.id}`}><h3 className="font-display text-lg font-semibold mb-1">Inspection findings & repairs</h3>{bike.faults.some(f => f.needs_decision) && <p className="text-sm text-muted-foreground">Please approve or decline each repair below. No work starts until you decide.</p>}<ul className="divide-y divide-border">{bike.faults.map(f => <FaultRow key={f.id} fault={f} token={token} />)}</ul></section>}
        <section><h3 className="font-display text-lg font-semibold mb-3">Your agreement & payout</h3><dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Agreed reserve</dt><dd className="font-medium tabular-nums">{portalMoney(bike.agreement?.reserve_price)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Current asking price</dt><dd className="font-medium tabular-nums">{bike.asking_price == null ? 'Not set' : portalMoney(bike.asking_price)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Sale price</dt><dd className="font-medium tabular-nums">{bike.sale_price == null ? 'Awaiting sale' : portalMoney(bike.sale_price)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Agreed commission</dt><dd className="font-medium tabular-nums">{bike.agreement ? bike.agreement.commission_type === 'percentage' ? `${bike.agreement.commission_value}%${bike.payout ? ` · ${portalMoney(bike.payout.commission)}` : ''}` : portalMoney(bike.agreement.commission_value) : 'Not agreed'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Agreed deductions</dt><dd className="font-medium tabular-nums">{portalMoney(bike.agreement?.agreed_deductions)}</dd></div>
        </dl>{bike.agreement?.deduction_description && <p className="mt-3 text-sm text-muted-foreground break-words">{bike.agreement.deduction_description}</p>}
        <div className="mt-5 border-y border-border py-4"><p className="text-sm text-muted-foreground">{bike.agreement?.paid_at ? 'Paid to you' : 'Net payout due'}</p><p className="text-3xl font-semibold tabular-nums mt-1">{bike.payout ? portalMoney(bike.payout.net) : '—'}</p><p className="text-sm text-muted-foreground mt-2">{bike.agreement?.paid_at ? `Paid ${new Date(bike.agreement.paid_at).toLocaleDateString('en-GB')} · ${bike.agreement.payout_reference ?? ''}` : !bike.agreement ? 'Agreement pending' : stage < 4 ? 'Awaiting sale' : 'Awaiting dealership payout'}</p></div></section>
        <section><h3 className="font-display text-lg font-semibold mb-3">Bike details</h3><dl className="grid grid-cols-2 gap-4 text-sm">{[['Size', bike.size], ['Colour', bike.colour], ['Frame material', bike.frame_material], ['Condition', bike.condition], ['Frame number', bike.frame_number], ['Serial number', bike.serial_number]].filter(([, v]) => v).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-medium">{value}</dd></div>)}</dl></section>
        {!!bike.specs.length && <section><h3 className="font-display text-lg font-semibold mb-3">Components</h3><dl className="divide-y divide-border text-sm">{bike.specs.map((spec, i) => <div key={i} className="py-2"><dt className="capitalize text-muted-foreground">{spec.category?.replace(/_/g, ' ')}</dt><dd className="mt-1 break-words">{spec.description}</dd></div>)}</dl></section>}
      </div>
    </div>
  </article>;
}
export default function ConsignorPortalPage() {
  const { token } = useParams();
  const { data, error, isLoading, isFetching, refetch } = useQuery({ queryKey: ['consignor-portal', token], queryFn: () => portalRequest({ action: 'view', token }), retry: false, staleTime: 0 });
  useEffect(() => {
    const old = document.title; document.title = 'Your consignment bikes | VeloDealer';
    const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow'; document.head.appendChild(robots);
    const referrer = document.createElement('meta'); referrer.name = 'referrer'; referrer.content = 'no-referrer'; document.head.appendChild(referrer);
    return () => { document.title = old; robots.remove(); referrer.remove(); };
  }, []);
  return <main className="min-h-screen bg-background text-foreground"><header className="border-b border-border"><div className="max-w-6xl mx-auto px-5 py-5 flex items-center gap-3"><Bike className="h-6 w-6 text-primary" /><span className="font-display text-xl font-semibold">{data?.dealer.name ?? 'VeloDealer'}</span></div></header><div className="max-w-6xl mx-auto px-5 py-8">
    {isLoading ? <p className="text-muted-foreground">Loading your bikes…</p> : error ? <section className="py-12 space-y-4"><h1 className="font-display text-2xl font-semibold">Portal unavailable</h1><p className="text-muted-foreground">This link may have been disabled or replaced. Please contact your dealership for a current link.</p><Button variant="outline" onClick={() => refetch()} disabled={isFetching}><RefreshCw className="h-4 w-4 mr-2" />Try again</Button></section> : data && <>
      <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground mb-2">Welcome, {data.owner.name}</p><h1 className="font-display text-3xl font-semibold">Your consignment bikes</h1><p className="mt-2 text-sm text-muted-foreground">{data.bikes.length} bike{data.bikes.length === 1 ? '' : 's'} · {data.bikes.filter(b => !!b.agreement?.paid_at).length} paid out</p>{(() => { const n = data.bikes.reduce((c, b) => c + (b.faults?.filter(f => f.needs_decision).length ?? 0), 0); return n ? <p className="mt-2 text-sm font-medium text-destructive">{n} repair{n === 1 ? '' : 's'} awaiting your approval</p> : null; })()}</div><div className="flex gap-2"><Button size="icon" variant="outline" aria-label="Refresh bike updates" title="Refresh bike updates" disabled={isFetching} onClick={() => refetch()}><RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /></Button>{data.dealer.email && <Button variant="outline" asChild><a href={`mailto:${data.dealer.email}`}><Mail className="h-4 w-4 mr-2" />Contact dealership</a></Button>}</div></div>
      {!data.bikes.length && <p className="py-12 text-muted-foreground">No consignment bikes are currently assigned to you.</p>}
      {data.bikes.map(bike => <BikeSection bike={bike} token={token!} key={bike.id} />)}
    </>}
  </div><footer className="border-t border-border px-5 py-6 text-center text-xs text-muted-foreground">VeloDealer · Consignor portal</footer></main>;
}