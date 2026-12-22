import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { hidesFinancials } from '@/lib/staffRoles';

export type BpsDashboardData = {
  statusCounts: Record<string, number>;
  enteredToday: Record<string, number>;
  totalInSystem: number;
  soldThisMonth: number;
  awaitingApproval: number;
  awaitingPhotos: number;
  readyNoPhotos: number;
  stuckApproval: number;
  soldLast7: number;
  jobsOpen: number;
  repairBikes: number;
  jobsWorkshop: number;
  jobsDetailing: number;
  activeSubmissions: number;
  deferredJobs: number;
  soldAwaitingDeferred: number;
  pipeline: { intakeToCleaning: number; cleaningToInspection: number; inspectionToApproval: number };
  revenue: { total: number; avgSalePrice: number; services: number };
  loadedAt: Date;
};

const ACTIVE_STATUSES = [
  'pending_intake', 'intake', 'cleaning', 'inspection',
  'pending_approval', 'repair', 'photos', 'ready', 'listed',
  'awaiting_collection', 'collection_in_progress', 'in_transit', 'in_stock',
];

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const startOfMonth = () => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; };
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

export function useBpsDashboardData() {
  const { roles } = useAuth();
  const financialsHidden = hidesFinancials(roles);
  const [data, setData] = useState<BpsDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    if (roles.length === 0) return;
    setError(null);
    try {
      const monthStart = startOfMonth().toISOString();
      const today = startOfToday().toISOString();
      const since30 = daysAgo(30).toISOString();
      const since7 = daysAgo(7).toISOString();

      const [bikesRes, jobsRes, eventsRes, invoicesRes, faultsRes, submissionsRes] = await Promise.all([
        supabase.from('bikes').select(financialsHidden ? 'id, status, sold_at, updated_at, intake_date, created_at' : 'id, status, sold_at, updated_at, sale_price, intake_date, created_at').eq('is_demo', false),
        supabase.from('jobs').select('id, type, status, bike_id, deferred'),
        supabase.from('fulfilment_events').select('stage, timestamp').gte('timestamp', since30),
        financialsHidden
          ? Promise.resolve({ data: [], error: null })
          : supabase.from('invoices').select('type, gross, total, paid_at, status').eq('status', 'paid').eq('is_demo', false).gte('paid_at', monthStart),
        supabase.from('inspection_faults').select('bike_id').eq('status', 'reported'),
        supabase.from('typeform_submissions').select('id', { count: 'exact', head: true }).in('status', ['new', 'reviewed']),
      ]);

      const readyIds = ((bikesRes.data || []) as any[]).filter((b) => b.status === 'ready').map((b) => b.id);
      let photoBikes = new Set<string>();
      if (readyIds.length) {
        const { data: ph } = await supabase.from('bike_photos' as any).select('bike_id').in('bike_id', readyIds);
        photoBikes = new Set(((ph || []) as any[]).map((p) => p.bike_id));
      }
      const readyNoPhotos = readyIds.filter((id) => !photoBikes.has(id)).length;

      const firstError = bikesRes.error || jobsRes.error || eventsRes.error || invoicesRes.error || faultsRes.error || submissionsRes.error;
      if (firstError) throw firstError;
      // Walkthrough demo bikes are left out above, so drop their jobs and faults from every count too.
      const realBikeIds = new Set(((bikesRes.data || []) as any[]).map((b) => b.id));
      const ofRealBike = (row: any) => !row.bike_id || realBikeIds.has(row.bike_id);
      (jobsRes as any).data = ((jobsRes.data || []) as any[]).filter(ofRealBike);
      (faultsRes as any).data = ((faultsRes.data || []) as any[]).filter(ofRealBike);

      const bikes = (bikesRes.data || []) as any[];
      const jobs = (jobsRes.data || []) as any[];
      const events = (eventsRes.data || []) as any[];
      const invoices = (invoicesRes.data || []) as any[];

      const faultBikes = new Set(((faultsRes.data || []) as any[]).map((f) => f.bike_id).filter(Boolean));
      const statusCounts: Record<string, number> = {};
      for (const b of bikes) statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;

      const enteredToday: Record<string, number> = {};
      for (const e of events) {
        if (e.timestamp >= today) enteredToday[e.stage] = (enteredToday[e.stage] || 0) + 1;
      }

      const soldDate = (b: any) => b.sold_at || b.updated_at;
      const soldBikes = bikes.filter((b) => b.status === 'sold');
      const soldMonth = soldBikes.filter((b) => soldDate(b) && soldDate(b) >= monthStart);
      const soldLast7 = soldBikes.filter((b) => soldDate(b) && soldDate(b) >= since7).length;

      const openJobs = jobs.filter((j) => !['complete', 'completed', 'cancelled'].includes(j.status));
      const eligibleWorkshopJobs = openJobs.filter((j) => j.type === 'workshop' && !faultBikes.has(j.bike_id));

      const stageCount = (stage: string) =>
        events.filter((e) => e.stage === stage).length;

      const salePrices = soldMonth.map((b: any) => Number(b.sale_price || 0)).filter((n) => n > 0);
      const salesInvoices = invoices.filter((i) => i.type === 'sale');
      const serviceInvoices = invoices.filter((i) => i.type !== 'sale');
      const amount = (i: any) => Number(i.gross ?? i.total ?? 0);

      setData({
        statusCounts,
        enteredToday,
        totalInSystem: bikes.filter((b) => ACTIVE_STATUSES.includes(b.status)).length,
        soldThisMonth: soldMonth.length,
        // Headline cards represent the bike's current stage. Fault/job counts
        // remain operational detail and must not change the stage totals.
        awaitingApproval: statusCounts.pending_approval || 0,
        awaitingPhotos: readyNoPhotos + (statusCounts.photos || 0) + bikes.filter((b) => { if (b.status !== 'repair') return false; const m = openJobs.filter((j) => j.bike_id === b.id); return m.length > 0 && m.every((j) => j.deferred); }).length,
        readyNoPhotos,
        stuckApproval: bikes.filter((b) => b.status === 'pending_approval' && !faultBikes.has(b.id)).length,
        soldLast7,
        jobsOpen: openJobs.length,
        repairBikes: statusCounts.repair || 0,
        jobsWorkshop: eligibleWorkshopJobs.length,
        jobsDetailing: openJobs.filter((j) => j.type === 'detailing').length,
        activeSubmissions: submissionsRes.count || 0,
        deferredJobs: openJobs.filter((j) => j.deferred).length,
        soldAwaitingDeferred: new Set(openJobs.filter((j) => j.deferred && bikes.find((b) => b.id === j.bike_id)?.status === 'sold').map((j) => j.bike_id)).size,
        pipeline: {
          intakeToCleaning: stageCount('cleaning'),
          cleaningToInspection: stageCount('inspection'),
          inspectionToApproval: stageCount('repair'),
        },
        revenue: {
          total: invoices.reduce((s, i) => s + amount(i), 0),
          avgSalePrice: salesInvoices.length
            ? salesInvoices.reduce((s, i) => s + amount(i), 0) / salesInvoices.length
            : (salePrices.length ? salePrices.reduce((s, n) => s + n, 0) / salePrices.length : 0),
          services: serviceInvoices.reduce((s, i) => s + amount(i), 0),
        },
        loadedAt: new Date(),
      });
    } catch (e: any) {
      setError(e?.message || 'Could not load dashboard figures.');
    } finally {
      setLoading(false);
    }
  }, [financialsHidden, roles.length]);

  useEffect(() => { load(); }, [load]);

  return { data, loading, error, reload: load };
}
