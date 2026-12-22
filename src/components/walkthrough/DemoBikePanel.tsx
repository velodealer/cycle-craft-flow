import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Eye, Receipt, Trash2 } from 'lucide-react';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { toast } from 'sonner';

export function RemoveDemoButton({ onRemoved, variant = 'outline' }: { onRemoved?: () => void; variant?: 'outline' | 'destructive' }) {
  const { removeDemo } = useWalkthrough();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const error = await removeDemo();
    setBusy(false);
    if (error) { toast.error(error); return; }
    toast.success('Demo bike removed');
    onRemoved?.();
  };
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={variant} disabled={busy}><Trash2 className="mr-2 h-4 w-4" />{busy ? 'Removing…' : 'Remove demo bike'}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove the demo bike?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the demo bike, the bike taken in part exchange, and everything created with them: photos, issues, jobs, the demo customer, the practice sale and its invoice. Your real bikes are not touched.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={run}>Remove demo bike</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const money = (v: unknown) => (v == null || v === '' ? '—' : `£${Number(v).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);

/** Shown at the top of a demo bike's page: what it is, a listing preview and the practice sale. */
export default function DemoBikePanel({ bike, components, sold, onRecordSale }: { bike: any; components: any[]; sold: boolean; onRecordSale: () => void }) {
  const { state, save } = useWalkthrough();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(false);
  const isPartExchange = bike.acquired_via === 'part_exchange';
  const canSell = !isPartExchange && !sold && ['ready', 'listed'].includes(bike.status);
  const openPreview = () => {
    setPreview(true);
    if (state.active && !isPartExchange) void save('flag', 'preview_seen');
  };
  const title = [bike.year, bike.make, bike.model, bike.size].filter(Boolean).join(' ');
  const photos: string[] = bike.listing_photos ?? [];
  // A first walkthrough keeps its demo bike until all eight steps are done.
  const canRemove = !state.active || state.canDismiss;

  return (
    <Card className="border-primary">
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          <span className="font-semibold">Demo bike.</span> A practice bike from the walkthrough. It is never sent to eBay, Shopify, Squarespace, QuickBooks, Xero, InspectABike or Cycle Courier Co, never sends an email, and is left out of your totals and reports.
        </p>
        <div className="flex flex-wrap gap-2">
          {!isPartExchange && (
            <Button variant="outline" onClick={openPreview} data-tour="copy-listing"><Eye className="mr-2 h-4 w-4" />Preview listing</Button>
          )}
          {canSell && <Button onClick={onRecordSale} data-tour="record-sale-open"><Receipt className="mr-2 h-4 w-4" />Record sale</Button>}
          {canRemove && <RemoveDemoButton onRemoved={() => navigate('/bikes')} />}
        </div>
      </CardContent>

      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Listing preview</DialogTitle>
            <DialogDescription>How this bike would read to a buyer. Built inside VeloDealer; nothing is sent anywhere.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {photos.length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {photos.slice(0, 4).map((url) => <img key={url} src={url} alt="Listing photo" className="h-24 w-24 shrink-0 rounded-md object-cover" />)}
              </div>
            )}
            <p className="text-lg font-semibold leading-snug">{title || 'Untitled bike'}</p>
            <p className="text-xl font-semibold tabular-nums">{money(bike.asking_price)}</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
              {[['Condition', bike.condition], ['Colour', bike.colour], ['Bike type', bike.bike_type], ['Frame material', bike.frame_material]]
                .filter(([, v]) => v).map(([k, v]) => (
                  <div key={k as string} className="contents"><dt className="text-muted-foreground">{k}</dt><dd>{String(v)}</dd></div>
                ))}
            </dl>
            {(bike.listing_description || bike.description || bike.condition_notes) && (
              <p className="whitespace-pre-line">{bike.listing_description || bike.description || bike.condition_notes}</p>
            )}
            {components.length > 0 && (
              <div>
                <p className="font-medium">Specification</p>
                <ul className="mt-1 space-y-0.5 text-muted-foreground">
                  {components.slice(0, 14).map((c: any, i: number) => (
                    <li key={c.id ?? i}>{[c.slot_name ?? c.slot ?? c.category, [c.brand, c.model ?? c.description].filter(Boolean).join(' ')].filter(Boolean).join(': ')}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs text-muted-foreground">Read the title, condition and description as a buyer would. Never list a used bike as New.</p>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
