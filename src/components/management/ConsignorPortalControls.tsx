import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Copy, ExternalLink, RefreshCw, ShieldOff } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { portalRequest } from '@/lib/consignmentPortal';

type Portal = { token: string; enabled: boolean } | null;
export default function ConsignorPortalControls({ ownerId }: { ownerId: string }) {
  const [portal, setPortal] = useState<Portal>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setBusy(true); setFailed(false);
    portalRequest({ action: 'owner', owner_id: ownerId }).then(d => { if (active) setPortal(d.portal ?? null); }).catch(e => { if (active) { setFailed(true); toast({ title: 'Portal unavailable', description: e.message, variant: 'destructive' }); } }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [ownerId]);
  const share = async (mode: 'enable' | 'rotate' | 'disable') => {
    setBusy(true);
    try {
      const d = await portalRequest<{ portal: Portal }>({ action: 'share', owner_id: ownerId, mode });
      setPortal(d.portal);
      toast({ title: mode === 'disable' ? 'Portal link disabled' : mode === 'rotate' ? 'New portal link created; old link no longer works' : 'Portal link ready' });
    } catch (e) { toast({ title: 'Could not update portal', description: (e as Error).message, variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  const link = portal?.enabled ? `${window.location.origin}/c/${portal.token}` : null;
  const copy = async () => { if (!link) return; try { await navigator.clipboard.writeText(link); toast({ title: 'Portal link copied' }); } catch { toast({ title: 'Could not copy link', variant: 'destructive' }); } };
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      {!link ? <Button disabled={busy || failed} onClick={() => share('enable')}>Create portal link</Button> : <>
        <Button disabled={busy} onClick={copy}><Copy className="mr-2 h-4 w-4" />Copy portal link</Button>
        <Button variant="outline" asChild><a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Open portal</a></Button>
        <Button variant="outline" size="icon" title="Replace portal link; the old link will stop working" aria-label="Replace portal link" disabled={busy} onClick={() => { if (window.confirm('Replace the link? The old link will stop working.')) share('rotate'); }}><RefreshCw className="h-4 w-4" /></Button>
        <Button variant="outline" size="icon" title="Disable portal link" aria-label="Disable portal link" disabled={busy} onClick={() => { if (window.confirm('Disable access using this portal link?')) share('disable'); }}><ShieldOff className="h-4 w-4" /></Button>
      </>}
    </div>
    <p className="text-xs text-muted-foreground">Anyone with this private link can view this consignor’s bikes. Share it only with the consignor.</p>
  </div>;
}