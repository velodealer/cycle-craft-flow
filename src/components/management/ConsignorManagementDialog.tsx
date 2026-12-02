import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowUpRight } from 'lucide-react';
import { portalRequest, portalMoney, type PortalData } from '@/lib/consignmentPortal';
import ConsignorPortalControls from './ConsignorPortalControls';
export default function ConsignorManagementDialog({ owner, onClose }: { owner: { id: string; name: string }; onClose: () => void }) {
  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; portalRequest({ action: 'owner', owner_id: owner.id }).then(d => { if (active) setData(d); }).catch(e => { if (active) setError(e.message); }); return () => { active = false; }; }, [owner.id]);
  const sold = (status: string) => ['sold', 'collected', 'delivered'].includes(status);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{owner.name} · Consignor portal</DialogTitle></DialogHeader><ConsignorPortalControls ownerId={owner.id} />
    {error ? <p className="text-sm text-destructive">{error}</p> : !data ? <p>Loading bikes…</p> : <>
      <div className="flex flex-wrap gap-2"><Badge variant="outline">{data.bikes.filter(b => !sold(b.status)).length} active</Badge><Badge variant="secondary">{data.bikes.filter(b => sold(b.status) && !b.agreement?.paid_at).length} awaiting payout</Badge><Badge variant="success">{data.bikes.filter(b => b.agreement?.paid_at).length} settled</Badge></div>
      <div className="divide-y divide-border">{data.bikes.map(b => <div key={b.id} className="py-4 space-y-2"><div className="flex justify-between gap-3"><div className="min-w-0"><p className="font-medium break-words">{b.make} {b.model}</p><p className="text-xs text-muted-foreground">{b.reference}</p></div><Button variant="outline" size="icon" asChild><Link to={`/bikes/${b.id}`} aria-label={`Manage ${b.make} ${b.model}`}><ArrowUpRight className="h-4 w-4" /></Link></Button></div><p className="text-sm">{b.agreement?.paid_at ? 'Paid out' : sold(b.status) ? 'Awaiting payout' : 'Awaiting sale'}{b.payout ? ` · ${portalMoney(b.payout.net)}` : !b.agreement ? ' · Agreement pending' : ''}</p></div>)}{!data.bikes.length && <p className="py-4 text-sm text-muted-foreground">No consignment bikes assigned.</p>}</div>
    </>}
  </DialogContent></Dialog>;
}