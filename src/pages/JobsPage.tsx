import { useEffect, useMemo, useState } from 'react';
import DemoBadge from '@/components/DemoBadge';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { useStorageBays } from '@/hooks/useStorageBays';
import { supabase } from '@/integrations/supabase/client';
import { functionErrorMessage } from '@/services/inspectabike';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, PageHeader, Panel } from '@/components/velo/PageShell';
import WorkshopBikeCard from '@/components/velo/WorkshopBikeCard';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { logActivity, money } from '@/lib/activity';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { formatHours, hoursToMinutes } from '@/lib/staffHours';
import { isDeferrable, loadSafetyKeywords, DEFAULT_SAFETY_KEYWORDS } from '@/lib/deferredJobs';
import { hidesFinancials } from '@/lib/staffRoles';
import { loadGuidedPhotoProgress } from '@/lib/photoGuide';

interface JobRow {
  id: string;
  title: string;
  type: string;
  status: string;
  description: string | null;
  assigned_to: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  estimated_cost: number | null;
  actual_cost: number | null;
  bike_id: string;
  deferred: boolean;
  deferred_reason: string | null;
  book_minutes: number | null;
  bikes: { id: string; make: string; model: string; year: number | null; size: string | null; colour: string | null; status: string; photos: string[] | null; reference: string | null; storage_bay_id: string | null } | null;
}

const FILTERS = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'deferred', label: 'Deferred' },
  { value: 'complete', label: 'Done' },
  { value: 'all', label: 'All' },
];

const isDone = (status: string) => status === 'complete' || status === 'completed';
const isClosed = (status: string) => isDone(status) || status === 'cancelled';

const statusLabel = (status: string) =>
  isDone(status) ? 'Done' : status === 'in_progress' ? 'In progress' : 'Pending';

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—';

export default function JobsPage() {
  const { mark } = useWalkthrough();
  const { profile, hasRole, roles } = useAuth();
  const financialsHidden = hidesFinancials(roles);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('open');
  const [busyId, setBusyId] = useState<string | null>(null);
  const { bays } = useStorageBays();
  const canDefer = hasRole('admin', 'owner');
  const [keywords, setKeywords] = useState<string[]>(DEFAULT_SAFETY_KEYWORDS);
  const [deferJob, setDeferJob] = useState<JobRow | null>(null);
  const [deferReason, setDeferReason] = useState('');
  const [deferAllOpen, setDeferAllOpen] = useState(false);
  const [deferAllReason, setDeferAllReason] = useState('');
  const [deferAllBusy, setDeferAllBusy] = useState(false);
  const [readyOpen, setReadyOpen] = useState(false);
  const [readyBusy, setReadyBusy] = useState(false);
  const [readyBikes, setReadyBikes] = useState<{ id: string; reference: string | null; make: string; model: string; deferredCount: number }[]>([]);
  useEffect(() => { loadSafetyKeywords().then(setKeywords).catch(() => {}); }, []);

  const bayName = (id: string | null) => {
    if (!id) return null;
    const bay = bays.find((b) => b.id === id);
    return bay ? (bay.zone ? `${bay.zone} · ${bay.name}` : bay.name) : null;
  };

  const load = async () => {
    const { data, error } = await supabase
      .from('jobs')
      .select(
        `id, title, type, status, description, assigned_to, started_at, completed_at, created_at, ${financialsHidden ? '' : 'estimated_cost, actual_cost,'} bike_id, deferred, deferred_reason, book_minutes, bikes(id, make, model, year, size, colour, status, photos, listing_photos, reference, storage_bay_id)`,
      )
      .eq('type', 'workshop')
      .order('created_at', { ascending: false });
    if (error) {
      toast.error('Could not load jobs.');
    } else {
      const rows = (data as unknown as JobRow[]) ?? [];
      const bikeIds = Array.from(new Set(rows.map((job) => job.bike_id).filter(Boolean)));
      let blockedBikeIds = new Set<string>();
      if (bikeIds.length) {
        const { data: pendingFaults, error: faultError } = await supabase
          .from('inspection_faults')
          .select('bike_id')
          .in('bike_id', bikeIds)
          .eq('status', 'reported');
        if (faultError) {
          toast.error('Could not check repair approvals.');
          setJobs([]);
          setLoading(false);
          return;
        }
        blockedBikeIds = new Set((pendingFaults || []).map((fault) => fault.bike_id));
      }
      setJobs(rows.filter((job) => !blockedBikeIds.has(job.bike_id)));
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [financialsHidden]);

  const visible = useMemo(() => {
    if (filter === 'all') return jobs;
    if (filter === 'open') return jobs.filter((j) => !isClosed(j.status));
    if (filter === 'deferred') return jobs.filter((j) => j.deferred && !isClosed(j.status));
    if (filter === 'complete') return jobs.filter((j) => isDone(j.status));
    return jobs.filter((j) => j.status === filter);
  }, [jobs, filter]);

  const groups = useMemo(() => {
    const map = new Map<string, JobRow[]>();
    for (const j of visible) map.set(j.bike_id, [...(map.get(j.bike_id) ?? []), j]);
    // Sold bikes with deferred work first — they must be done before handover.
    const urgent = (l: JobRow[]) => (l[0].bikes?.status === 'sold' && l.some((j) => j.deferred && !isClosed(j.status)) ? 0 : 1);
    return Array.from(map.values()).sort((a, b) => urgent(a) - urgent(b));
  }, [visible]);

  type ReadyBike = { id: string; reference: string | null; make: string; model: string; hasPhotos?: boolean; deferredCount: number };

  // Bikes in repair whose only open workshop jobs are deferred — they can go
  // move past Repair while the workshop catches up.
  const queryReadyBikes = async (): Promise<ReadyBike[] | null> => {
    const { data: bikes, error } = await supabase
      .from('bikes')
      .select('id, reference, make, model, listing_photos')
      .eq('status', 'repair');
    if (error) { toast.error('Could not check bikes.'); return null; }
    const ids = ((bikes as any[]) ?? []).map((b) => b.id);
    if (!ids.length) return [];
    let photoProgress: Awaited<ReturnType<typeof loadGuidedPhotoProgress>>;
    try { photoProgress = await loadGuidedPhotoProgress(ids); }
    catch { toast.error('Could not check guided photos.'); return null; }
    const { data: jobRows, error: jErr } = await supabase
      .from('jobs')
      .select('bike_id, status, deferred')
      .in('bike_id', ids)
      .eq('type', 'workshop');
    if (jErr) { toast.error('Could not check jobs.'); return null; }
    const open = ((jobRows as any[]) ?? []).filter((j) => !isClosed(j.status));
    const byBike = new Map<string, { blocking: number; deferred: number }>();
    for (const j of open) {
      const cur = byBike.get(j.bike_id) ?? { blocking: 0, deferred: 0 };
      if (j.deferred) cur.deferred += 1; else cur.blocking += 1;
      byBike.set(j.bike_id, cur);
    }
    return ((bikes as any[]) ?? [])
      .filter((b) => { const c = byBike.get(b.id); return c && c.blocking === 0 && c.deferred > 0; })
      .map((b) => ({ id: b.id, reference: b.reference, make: b.make, model: b.model, hasPhotos: !!photoProgress.get(b.id)?.complete && !!b.listing_photos?.length, deferredCount: byBike.get(b.id)!.deferred }));
  };

  const moveBikesToReady = async (list: ReadyBike[]) => {
    if (!list.length) return 0;
    const ids = list.map((b) => b.id);
    // Only a complete guided set can skip straight to Awaiting listing.
    for (const to of ['photos', 'ready'] as const) {
      const group = list.filter((b) => (to === 'ready') === !!b.hasPhotos);
      if (!group.length) continue;
      const { error } = await supabase.from('bikes').update({ status: to } as any).in('id', group.map((b) => b.id));
      if (error) { toast.error(`Could not move the bikes: ${error.message}`); return -1; }
      const label = to === 'ready' ? 'Awaiting listing' : 'Photos';
      for (const b of group) {
        logActivity(b.id, {
          kind: 'status_change', action: to,
          summary: `Moved to ${label} with ${b.deferredCount} deferred job${b.deferredCount === 1 ? '' : 's'} (bulk move from Jobs page)`,
          detail: { from: 'repair', to, deferred_jobs: b.deferredCount, bulk: true },
        });
      }
    }
    return ids.length;
  };

  const findReadyBikes = async () => {
    setReadyBusy(true);
    const list = await queryReadyBikes();
    if (list) setReadyBikes(list);
    setReadyBusy(false);
  };

  const moveAllToReady = async () => {
    setReadyBusy(true);
    const moved = await moveBikesToReady(readyBikes);
    setReadyBusy(false);
    if (moved < 0) return;
    toast.success(`${moved} bike${moved === 1 ? '' : 's'} moved to Photos or Awaiting listing.`);
    setReadyOpen(false); setReadyBikes([]);
    await load();
  };

  const deferrableJobs = useMemo(
    () => jobs.filter((j) => !isClosed(j.status) && !j.deferred),
    [jobs],
  );

  const deferAll = async (reason: string) => {
    setDeferAllBusy(true);
    const ids = deferrableJobs.map((j) => j.id);
    const { error } = await supabase
      .from('jobs')
      .update({ deferred: true, deferred_reason: reason } as any)
      .in('id', ids);
    setDeferAllBusy(false);
    if (error) { toast.error(`Could not defer the jobs: ${error.message}`); return; }
    const byBike = new Map<string, JobRow[]>();
    for (const j of deferrableJobs) byBike.set(j.bike_id, [...(byBike.get(j.bike_id) ?? []), j]);
    for (const [bikeId, list] of byBike) {
      logActivity(bikeId, {
        kind: 'job', action: 'deferred',
        summary: `${list.length} job${list.length === 1 ? '' : 's'} deferred until before handover — ${reason}`,
        detail: { job_ids: list.map((j) => j.id), reason },
      });
    }
    // Automatically advance bikes whose only open jobs are now deferred.
    const readyList = await queryReadyBikes();
    let moved = 0;
    if (readyList && readyList.length) moved = await moveBikesToReady(readyList);
    toast.success(
      moved > 0
        ? `${ids.length} job${ids.length === 1 ? '' : 's'} deferred, and ${moved} bike${moved === 1 ? '' : 's'} moved to Photos or Awaiting listing.`
        : `${ids.length} job${ids.length === 1 ? '' : 's'} deferred.`,
    );
    setDeferAllOpen(false); setDeferAllReason('');
    await load();
  };

  const setDeferred = async (job: JobRow, deferred: boolean, reason?: string) => {
    if (!deferred && job.bikes && ['ready', 'listed'].includes(job.bikes.status)
      && !window.confirm('This bike is already ready/listed. Un-deferring means this job now needs doing before listing. Continue?')) return;
    setBusyId(job.id);
    const { error } = await supabase.from('jobs').update({ deferred, deferred_reason: deferred ? reason : null } as any).eq('id', job.id);
    setBusyId(null);
    if (error) { toast.error(`Could not update the job: ${error.message}`); return; }
    logActivity(job.bike_id, {
      kind: 'job', action: deferred ? 'deferred' : 'undeferred',
      summary: deferred ? `Job deferred until before handover: ${job.title} — ${reason}` : `Job no longer deferred: ${job.title}`,
      detail: { job_id: job.id, reason },
    });
    setDeferJob(null); setDeferReason('');
    await load();
  };

  const saveBookTime = async (job: JobRow, raw: string) => {
    const minutes = hoursToMinutes(raw);
    if (raw.trim() !== '' && minutes === null) { toast.error('Book time must be between 0 and 48 hours'); return; }
    if (minutes === job.book_minutes) return;
    const { error } = await supabase.from('jobs').update({ book_minutes: minutes }).eq('id', job.id);
    if (error) { toast.error(`Could not save book time: ${error.message}`); return; }
    setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, book_minutes: minutes } : j)));
    toast.success(minutes === null ? 'Book time reset to the default' : `Book time set to ${formatHours(minutes)}`);
  };

  const update = async (job: JobRow, patch: Record<string, unknown>) => {
    setBusyId(job.id);
    const nextStatus = patch.status as string | undefined;

    // A job belonging to an InspectABike fault is only "done" once InspectABike
    // accepts it — that call also repairs the fault, completes the job and
    // advances the bike, so nothing is written locally before it agrees.
    if (nextStatus && isDone(nextStatus)) {
      const { data: openFault } = await supabase
        .from('inspection_faults')
        .select('id')
        .eq('job_id', job.id)
        .not('status', 'in', '(repaired,declined)')
        .maybeSingle();
      if (openFault) {
        const { error: fnError, data: fnData } = await supabase.functions.invoke(
          'inspectabike-complete-repair',
          { body: { fault_row_id: (openFault as { id: string }).id } },
        );
        setBusyId(null);
        if (fnError || (fnData as { error?: string } | null)?.error) {
          toast.error(await functionErrorMessage(fnError, fnData));
          return;
        }
        logActivity(job.bike_id, {
          kind: 'job',
          action: 'complete',
          summary: `Job completed: ${job.title} (inspection issue marked repaired)`,
          detail: { job_id: job.id, status: 'completed' },
        });
        await load();
        return;
      }
    }

    const { error } = await supabase.from('jobs').update(patch).eq('id', job.id);
    setBusyId(null);
    if (error) {
      toast.error('Could not update the job.');
      return;
    }
    if (nextStatus) {
      const label = nextStatus === 'complete' || nextStatus === 'completed' ? 'completed' : nextStatus === 'in_progress' ? 'started' : 'set to pending';
      logActivity(job.bike_id, {
        kind: 'job',
        action: nextStatus,
        summary: `Job ${label}: ${job.title}${!financialsHidden && isDone(nextStatus) ? ` (${money(job.actual_cost ?? job.estimated_cost)})` : ''}`,
        detail: { job_id: job.id, status: nextStatus },
      });
    }
    await load();
  };

  if (profile && !hasRole('admin', 'owner', 'mechanic')) {
    return <Panel><EmptyState fact="You do not have access to repair jobs." /></Panel>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jobs"
        density="bench"
        description="Repair jobs that need doing, grouped by bike."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canDefer && deferrableJobs.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => { setDeferAllOpen(true); setDeferAllReason(''); }}>
                Defer all ({deferrableJobs.length})
              </Button>
            )}
            {canDefer && (
              <Button variant="outline" size="sm" disabled={readyBusy}
                onClick={() => { setReadyOpen(true); setReadyBikes([]); findReadyBikes(); }}>
                Move deferred bikes forward
              </Button>
            )}
            <Tabs value={filter} onValueChange={setFilter}>
              <TabsList>
                {FILTERS.map((f) => (
                  <TabsTrigger key={f.value} value={f.value}>
                    {f.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        }
      />

      <p className="text-sm text-muted-foreground">{visible.length} jobs · {groups.length} bikes</p>
      <div>
        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <Panel bodyClassName="p-0">
            <EmptyState
              fact="No jobs here."
              fix="Approved repair work appears here once every repair on the bike has a decision."
            />
          </Panel>
        ) : (
          <div className="space-y-4">
          {groups.map((list) => list[0].bikes ? (
            <WorkshopBikeCard
              key={list[0].bike_id}
              bike={list[0].bikes}
              location={bayName(list[0].bikes.storage_bay_id)}
              badges={<>
                <DemoBadge bikeId={list[0].bikes.id} />
                <Badge variant="secondary">{list.length} job{list.length === 1 ? '' : 's'}</Badge>
                {list.some((j) => j.deferred && !isClosed(j.status)) && (
                  list[0].bikes?.status === 'sold'
                    ? <Badge variant="destructive">Sold – before handover</Badge>
                    : <Badge variant="outline">{list.filter((j) => j.deferred && !isClosed(j.status)).length} deferred</Badge>
                )}
              </>}
            >
              {list.map((job) => (
            <div key={job.id} className="flex flex-col gap-3 rounded-[4px] border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="break-words font-medium text-foreground">{job.title}</p>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Badge variant={isDone(job.status) ? 'success' : job.status === 'in_progress' ? 'warning' : 'outline'}>
                    {statusLabel(job.status)}
                  </Badge>
                  {job.deferred && !isDone(job.status) && <Badge variant="outline" title={job.deferred_reason ?? ''}>Deferred – before handover</Badge>}
                  {job.started_at && <span>Started {formatDate(job.started_at)}</span>}
                  {job.completed_at && <span>Done {formatDate(job.completed_at)}</span>}
                  {job.type === 'workshop' && (isDone(job.status) ? (
                    job.book_minutes != null && <span>Book time {formatHours(job.book_minutes)}</span>
                  ) : (
                    <label className="flex items-center gap-1">
                      <span>Book time (h)</span>
                      <Input
                        aria-label={`Book time in hours for ${job.title}`}
                        type="number" min={0} max={48} step={0.25} inputMode="decimal"
                        className="h-8 w-20"
                        defaultValue={job.book_minutes != null ? String(job.book_minutes / 60) : ''}
                        placeholder="Default"
                        onBlur={(e) => saveBookTime(job, e.target.value)}
                      />
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                {canDefer && !isClosed(job.status) && (job.deferred ? (
                  <Button size="bench" variant="ghost" disabled={busyId === job.id} onClick={() => setDeferred(job, false)}>Un-defer</Button>
                ) : (
                  <Button size="bench" variant="ghost" disabled={busyId === job.id} onClick={() => { setDeferJob(job); setDeferReason(''); }}>Defer</Button>
                ))}
                {!isDone(job.status) && !job.started_at && (
                  <Button size="bench" variant="outline" disabled={busyId === job.id} data-tour={mark(job.bike_id, 'job-start')}
                    onClick={() => update(job, { status: 'in_progress', started_at: new Date().toISOString() })}>
                    Start
                  </Button>
                )}
                {!isDone(job.status) && (
                  <Button size="bench" disabled={busyId === job.id} className={job.started_at ? 'col-span-2' : ''} data-tour={job.started_at ? mark(job.bike_id, 'job-done') : undefined}
                    onClick={() => update(job, { status: 'complete', completed_at: new Date().toISOString() })}>
                    Done
                  </Button>
                )}
              </div>
            </div>
              ))}
            </WorkshopBikeCard>
          ) : null)}
          </div>
        )}
      </div>

      <Dialog open={!!deferJob} onOpenChange={(o) => !o && setDeferJob(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Defer "{deferJob?.title}"</DialogTitle>
            <DialogDescription>The bike can be listed without this job. It must be done before the bike is collected or delivered.</DialogDescription>
          </DialogHeader>
          {deferJob && !isDeferrable(deferJob, keywords) && (
            <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
              This is safety-related work — confirm it is safe to sell before deferring.
            </p>
          )}
          <Textarea placeholder="Why can this wait? (required)" value={deferReason} onChange={(e) => setDeferReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeferJob(null)}>Cancel</Button>
            <Button disabled={!deferReason.trim() || busyId === deferJob?.id} onClick={() => deferJob && setDeferred(deferJob, true, deferReason.trim())}>Defer job</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deferAllOpen} onOpenChange={(o) => !o && setDeferAllOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Defer all open jobs ({deferrableJobs.length})</DialogTitle>
            <DialogDescription>
              Every open repair job will be deferred. Bikes whose only open jobs are deferred will move to Photos, or Awaiting listing if their guided photos are complete. The jobs stay open and must be done before each bike is collected or delivered.
            </DialogDescription>
          </DialogHeader>
          {deferrableJobs.some((j) => !isDeferrable(j, keywords)) && (
            <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
              Some of these jobs look safety-related — confirm they are safe to sell before deferring.
            </p>
          )}
          <Textarea placeholder="Why can these wait? (required)" value={deferAllReason} onChange={(e) => setDeferAllReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeferAllOpen(false)}>Cancel</Button>
            <Button disabled={!deferAllReason.trim() || deferAllBusy} onClick={() => deferAll(deferAllReason.trim())}>
              {deferAllBusy ? 'Deferring…' : `Defer ${deferrableJobs.length} job${deferrableJobs.length === 1 ? '' : 's'}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={readyOpen} onOpenChange={(o) => !o && setReadyOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move deferred bikes to Photos or Awaiting listing</DialogTitle>
            <DialogDescription>
              Bikes in Repair whose only open jobs are deferred can move forward. Only bikes with complete guided photos and listing images go to Awaiting listing; the rest go to Photos. The deferred jobs must still be done before handover.
            </DialogDescription>
          </DialogHeader>
          {readyBusy && readyBikes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Checking bikes…</p>
          ) : readyBikes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No bikes in Repair have only deferred jobs right now.</p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {readyBikes.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 rounded-[4px] border border-border px-3 py-1.5">
                  <span className="min-w-0 truncate">{b.reference ? `${b.reference} · ` : ''}{b.make} {b.model}</span>
                  <Badge variant="outline">{b.deferredCount} deferred</Badge>
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReadyOpen(false)}>Cancel</Button>
            <Button disabled={readyBusy || readyBikes.length === 0} onClick={moveAllToReady}>
              {readyBusy ? 'Working…' : `Move ${readyBikes.length} bike${readyBikes.length === 1 ? '' : 's'} forward`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
