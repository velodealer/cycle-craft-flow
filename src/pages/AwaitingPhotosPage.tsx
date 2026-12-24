import { useEffect, useState } from 'react';
import DemoBadge from '@/components/DemoBadge';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { Link } from 'react-router-dom';
import { Camera, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { bikeRef } from '@/lib/bikeReference';
import BikeThumbnail from '@/components/bike/BikeThumbnail';
import { loadGuidedPhotoProgress } from '@/lib/photoGuide';
import { toast } from '@/hooks/use-toast';


export default function AwaitingPhotosPage() {
  const { mark } = useWalkthrough();
  const [bikes, setBikes] = useState<any[] | null>(null);
  const [done, setDone] = useState<Record<string, number>>({});
  // Number of guided steps comes from the photo guide, so adding a step never needs a code change.
  const [total, setTotal] = useState(0);

  const [readyNoPhotos, setReadyNoPhotos] = useState<any[]>([]);
  const [early, setEarly] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase.from('bikes')
          .select('id, reference, make, model, year, colour, size, status, updated_at, photos, listing_photos')
          .in('status', ['photos', 'inspection', 'pending_approval', 'repair', 'ready'] as any).order('updated_at', { ascending: true });
        const all = data ?? [];
        if (error) throw error;
        const ids = all.map((b: any) => b.id);
        const [jobsResult, progress] = await Promise.all([
          ids.length ?
          supabase.from('jobs').select('bike_id, status, deferred').in('bike_id', ids)
            : Promise.resolve({ data: [], error: null }),
          loadGuidedPhotoProgress(ids),
        ]);
        if (jobsResult.error) throw jobsResult.error;
        const open = ((jobsResult.data as any[]) ?? []).filter((j) => !['complete', 'completed', 'cancelled'].includes(j.status));
        // A repair bike can do photos once every open job left on it is deferred.
        const repairDeferred = (b: any) => {
          const mine = open.filter((j) => j.bike_id === b.id);
          return mine.length > 0 && mine.every((j) => j.deferred);
        };
        const counts: Record<string, number> = {};
        for (const [id, p] of progress) counts[id] = p.done;
        setTotal(progress.values().next().value?.total ?? 0);
        setDone(counts);
        setBikes(all.filter((b: any) => b.status === 'photos' || (b.status === 'repair' && repairDeferred(b))));
        const inList = (b: any) => b.status === 'photos' || (b.status === 'repair' && repairDeferred(b));
        // Clean bikes still in the workshop can be photographed early.
        setEarly(all.filter((b: any) => ['inspection', 'pending_approval', 'repair'].includes(b.status) && !inList(b) && !(b.listing_photos?.length)));
        setReadyNoPhotos(all.filter((b: any) => b.status === 'ready' && !progress.get(b.id)?.complete));
      } catch (e: any) {
        toast({ title: 'Could not check guided photos', description: e.message, variant: 'destructive' });
        setBikes([]);
      }
    })();
  }, []);

  const row = (b: any) => {
    const n = total ? Math.min(done[b.id] ?? 0, total) : done[b.id] ?? 0;
    return (
      <Card key={b.id}>
        <CardContent className="flex flex-wrap items-center gap-3 p-3">
          <BikeThumbnail photos={b.photos} listingPhotos={b.listing_photos} alt={`${b.make} ${b.model}`} className="h-14 w-14" />
          <Link to={`/bikes/${b.id}`} className="min-w-0 flex-1">
            <div className="truncate font-medium">{[b.year, b.make, b.model].filter(Boolean).join(' ') || 'Bike'} <DemoBadge bikeId={b.id} /></div>
            <div className="text-xs text-muted-foreground">{bikeRef(b)}{b.size ? ` · ${b.size}` : ''}{b.colour ? ` · ${b.colour}` : ''}{early.some((e) => e.id === b.id) ? ' · in workshop' : b.status === 'repair' ? ' · repairs deferred' : ''}</div>
            <div className="mt-1.5 flex items-center gap-2">
              <Progress value={total ? (n / total) * 100 : 0} className="h-1.5 max-w-40" />
              <span className="text-xs tabular-nums text-muted-foreground">{n}{total ? `/${total}` : ''}</span>
            </div>
          </Link>
          <Button asChild size="sm" data-tour={mark(b.id, 'take-photos')}>
            <Link to={`/bikes/${b.id}/photos`}><Camera className="mr-1.5 h-4 w-4" />{n ? 'Continue' : 'Take photos'}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="container mx-auto max-w-4xl space-y-4 py-4">
      <div>
        <h1 className="text-xl font-semibold">Awaiting photos</h1>
        <p className="text-sm text-muted-foreground">Bikes that have finished workshop and need their guided photos before listing.</p>
      </div>
      {!bikes ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          {bikes.length ? <div className="space-y-2">{bikes.map(row)}</div>
            : !readyNoPhotos.length && !early.length ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No bikes are waiting for photos.</CardContent></Card> : null}
          {early.length > 0 && (
            <section className="space-y-2 pt-4">
              <h2 className="label-text">Clean, still in workshop — can be photographed now ({early.length})</h2>
              <div className="space-y-2">{early.map(row)}</div>
            </section>
          )}
          {readyNoPhotos.length > 0 && (
            <section className="space-y-2 pt-4">
              <h2 className="label-text">Guided photos incomplete ({readyNoPhotos.length})</h2>
              <div className="space-y-2">{readyNoPhotos.map(row)}</div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
