import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { finishesBeforeDemoRemoval, walkthroughState, type WalkthroughFacts, type WalkthroughSetting, type WalkthroughState } from '@/lib/walkthroughRules';
import type { TourSpot } from '@/lib/walkthroughContent';

interface DemoBikeRow { id: string; status: string; storage_bay_id: string | null; catalog_source: string | null; acquired_via: string | null }

interface Loaded { facts: WalkthroughFacts; demoIds: string[] }

const EMPTY_FACTS: WalkthroughFacts = {
  setting: null, userId: null, isFounder: false, address: false, prefix: false, vatChosen: false, bays: 0,
  demoBike: null, partExchangeBikeId: null, faults: [], saleRecorded: false,
};
const IDLE: WalkthroughState = { active: false, mode: null, stage: null, step: 0, mandatoryDone: false, canDismiss: false };

interface WalkthroughValue {
  loading: boolean;
  facts: WalkthroughFacts;
  state: WalkthroughState;
  /** True for the demo bike and the bike taken in part exchange against it. */
  isDemo: (bikeId: string | null | undefined) => boolean;
  /** data-tour name for a button that belongs to one bike's row; only the demo bike's is marked. */
  mark: (bikeId: string | null | undefined, name: string) => string | undefined;
  refresh: () => Promise<void>;
  save: (action: 'start_first' | 'start_replay' | 'flag' | 'setup_done' | 'finish', flag?: string) => Promise<string | null>;
  removeDemo: () => Promise<string | null>;
  /** A one-off "Show me" tip from the Learn more list. */
  tip: TourSpot | null;
  setTip: (tip: TourSpot | null) => void;
  minimised: boolean;
  setMinimised: (v: boolean) => void;
}

const Ctx = createContext<WalkthroughValue>({
  loading: false, facts: EMPTY_FACTS, state: IDLE,
  isDemo: () => false, mark: () => undefined, refresh: async () => {}, save: async () => null, removeDemo: async () => null,
  tip: null, setTip: () => {}, minimised: false, setMinimised: () => {},
});

async function load(userId: string, businessId: string): Promise<Loaded> {
  const [statusRes, bikesRes] = await Promise.all([
    (supabase as any).rpc('walkthrough_status'),
    (supabase.from('bikes') as any).select('id, status, storage_bay_id, catalog_source, acquired_via').eq('is_demo', true),
  ]);
  if (statusRes.error) throw statusRes.error;
  const status = (statusRes.data ?? {}) as { setting?: WalkthroughSetting | null; is_founder?: boolean };
  const demoBikes = ((bikesRes.data ?? []) as DemoBikeRow[]);
  const main = demoBikes.find((b) => b.acquired_via !== 'part_exchange') ?? null;
  const partExchange = demoBikes.find((b) => b.acquired_via === 'part_exchange') ?? null;
  const facts: WalkthroughFacts = {
    ...EMPTY_FACTS,
    setting: status.setting ?? null,
    userId,
    isFounder: status.is_founder === true,
    demoBike: main ? { id: main.id, status: main.status, storage_bay_id: main.storage_bay_id, has_spec: !!main.catalog_source } : null,
    partExchangeBikeId: partExchange?.id ?? null,
  };
  const w = facts.setting?.walkthrough;
  // Only the person running the walkthrough needs the detail behind each step.
  if (w && !w.finished && w.started_by === userId) {
    const keys = ['shop_address', 'bike_reference_prefix', 'vat_registered'].map((k) => `${k}:${businessId}`);
    const [settings, bays, faults, sale] = await Promise.all([
      supabase.from('app_settings').select('key, value').in('key', keys),
      supabase.from('storage_bays').select('id', { count: 'exact', head: true }),
      main ? supabase.from('inspection_faults').select('status').eq('bike_id', main.id) : Promise.resolve({ data: [] as { status: string }[] }),
      (supabase.from('invoices') as any).select('id', { count: 'exact', head: true }).eq('is_demo', true).eq('type', 'sale').neq('status', 'cancelled'),
    ]);
    const have = new Map(((settings.data ?? []) as { key: string; value: unknown }[]).map((r) => [r.key.split(':')[0], r.value]));
    facts.address = typeof have.get('shop_address') === 'string' && String(have.get('shop_address')).trim().length >= 5;
    facts.prefix = typeof have.get('bike_reference_prefix') === 'string' && String(have.get('bike_reference_prefix')).length > 0;
    facts.vatChosen = have.has('vat_registered');
    facts.bays = bays.count ?? 0;
    facts.faults = ((faults.data ?? []) as { status: string }[]).map((f) => f.status);
    facts.saleRecorded = (sale.count ?? 0) > 0;
  }
  return { facts, demoIds: demoBikes.map((b) => b.id) };
}

export function WalkthroughProvider({ children }: { children: ReactNode }) {
  const { user, businessId } = useAuth();
  const queryClient = useQueryClient();
  const [tip, setTip] = useState<TourSpot | null>(null);
  const [minimised, setMinimised] = useState(false);
  const key = useMemo(() => ['walkthrough', businessId, user?.id], [businessId, user?.id]);

  const { data, isLoading } = useQuery({
    queryKey: key,
    enabled: !!user && !!businessId,
    queryFn: () => load(user!.id, businessId!),
    // While the walkthrough runs, steps complete as the real records change.
    refetchInterval: (query) => (query.state.data && walkthroughState(query.state.data.facts).active ? 2500 : false),
    staleTime: 0,
  });

  const facts = data?.facts ?? EMPTY_FACTS;
  const state = useMemo(() => walkthroughState(facts), [facts]);
  const demoIds = useMemo(() => new Set(data?.demoIds ?? []), [data?.demoIds]);
  const mainId = facts.demoBike?.id ?? null;

  const refresh = useCallback(async () => { await queryClient.invalidateQueries({ queryKey: key }); }, [queryClient, key]);

  const save = useCallback<WalkthroughValue['save']>(async (action, flag) => {
    const { error } = await (supabase as any).rpc('walkthrough_save', { _action: action, _flag: flag ?? null });
    await refresh();
    return error ? error.message as string : null;
  }, [refresh]);

  const removeDemo = useCallback(async () => {
    // Removing the practice invoice would otherwise send a first run back to step 4.
    if (finishesBeforeDemoRemoval(state)) {
      const finishError = await save('finish');
      if (finishError) return finishError;
    }
    const { data: result, error } = await supabase.functions.invoke('walkthrough-demo', { body: { action: 'remove' } });
    await refresh();
    if (error || (result as any)?.error) return ((result as any)?.error as string) ?? error?.message ?? 'Could not remove the demo bike';
    return null;
  }, [refresh, save, state]);

  // Steps 1 to 3 are done: record it once so the setup screens are not offered again.
  const marking = useRef(false);
  useEffect(() => {
    if (!state.active || state.mode !== 'first' || facts.setting?.completed || state.step <= 3 || marking.current) return;
    marking.current = true;
    void save('setup_done').finally(() => { marking.current = false; });
  }, [state.active, state.mode, state.step, facts.setting?.completed, save]);

  const value = useMemo<WalkthroughValue>(() => ({
    loading: isLoading,
    facts, state,
    isDemo: (id) => !!id && demoIds.has(id),
    mark: (id, name) => {
      if (!id) return undefined;
      const forPartExchange = name.startsWith('part-exchange');
      return (forPartExchange ? demoIds.has(id) && id !== mainId : id === mainId) ? name : undefined;
    },
    refresh, save, removeDemo, tip, setTip, minimised, setMinimised,
  }), [isLoading, facts, state, demoIds, mainId, refresh, save, removeDemo, tip, minimised]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useWalkthrough = () => useContext(Ctx);
