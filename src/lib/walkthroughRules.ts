// Pure, import-free rules for the first-login walkthrough (tested in supabase/functions/_shared).
// The current step is always worked out from the dealership's real records, so progress
// survives logging out and cannot be advanced by pressing a button.

export type WalkthroughMode = 'first' | 'replay';

export interface WalkthroughSetting {
  completed?: boolean;
  walkthrough?: {
    mode: WalkthroughMode;
    started_by: string;
    finished: boolean;
    flags?: Record<string, boolean>;
  } | null;
}

export interface WalkthroughFacts {
  setting: WalkthroughSetting | null;
  userId: string | null;
  isFounder: boolean;
  address: boolean;
  prefix: boolean;
  vatChosen: boolean;
  bays: number;
  demoBike: { id: string; status: string; storage_bay_id: string | null; has_spec: boolean } | null;
  partExchangeBikeId: string | null;
  /** Status of every inspection issue on the demo bike. */
  faults: string[];
  saleRecorded: boolean;
}

export type StageId =
  | 'address' | 'vat' | 'bays'
  | 'add_bike' | 'intake' | 'label' | 'bay'
  | 'cleaning' | 'add_issue' | 'complete_inspection' | 'approve' | 'repair' | 'photos'
  | 'listing' | 'sale'
  | 'part_exchange_tour' | 'submissions_tour' | 'wrap_up';

export const MANDATORY_STEPS = 8;

export const STAGE_STEP: Record<StageId, number> = {
  address: 1, vat: 2, bays: 3,
  add_bike: 4, intake: 5, label: 6, bay: 6,
  cleaning: 7, add_issue: 7, complete_inspection: 7, approve: 7, repair: 7, photos: 7,
  listing: 8, sale: 8,
  part_exchange_tour: 8, submissions_tour: 8, wrap_up: 8,
};

export const STEP_TITLES = [
  'Shop address and reference prefix',
  'VAT registration',
  'Storage bays',
  'Add the demo bike',
  'Complete its intake',
  'Print its label and assign a bay',
  'Cleaning, inspection and photos',
  'Check the listing and practise a sale',
];

const BEFORE_CLEANING = ['pending_intake', 'intake', 'awaiting_collection', 'collection_in_progress', 'in_transit', 'in_stock'];
const DECIDED = ['approved', 'awaiting_part', 'repaired'];

/** Has the dealership's creator still got the welcome screen ahead of them? */
export function needsWelcome(f: Pick<WalkthroughFacts, 'setting' | 'isFounder'>): boolean {
  return f.isFounder && !f.setting?.completed && !f.setting?.walkthrough;
}

export interface WalkthroughState {
  /** The walkthrough is running for this person. */
  active: boolean;
  mode: WalkthroughMode | null;
  stage: StageId | null;
  step: number;
  /** All eight mandatory steps are done (the practice sale is recorded). */
  mandatoryDone: boolean;
  /** May the walkthrough be closed right now? */
  canDismiss: boolean;
}

const idle: WalkthroughState = { active: false, mode: null, stage: null, step: 0, mandatoryDone: false, canDismiss: false };

export function walkthroughState(f: WalkthroughFacts): WalkthroughState {
  const w = f.setting?.walkthrough;
  if (!w || w.finished || !f.userId || w.started_by !== f.userId) return idle;
  const flags = w.flags ?? {};
  const stage = currentStage(f, w.mode, flags);
  const mandatoryDone = f.saleRecorded;
  return {
    active: true,
    mode: w.mode,
    stage,
    step: STAGE_STEP[stage],
    mandatoryDone,
    // A first walkthrough cannot be closed until all eight steps are done; a replay always can.
    canDismiss: w.mode === 'replay' || mandatoryDone,
  };
}

/** Finish a completed first run before removal deletes its practice invoice. */
export function finishesBeforeDemoRemoval(s: Pick<WalkthroughState, 'active' | 'mode' | 'mandatoryDone'>): boolean {
  return s.active && s.mode === 'first' && s.mandatoryDone;
}

function currentStage(f: WalkthroughFacts, mode: WalkthroughMode, flags: Record<string, boolean>): StageId {
  // A replay runs on a dealership that is already set up, so it starts at the demo bike.
  if (mode === 'first') {
    if (!f.address || !f.prefix) return 'address';
    if (!f.vatChosen) return 'vat';
    if (f.bays < 1) return 'bays';
  }
  const bike = f.demoBike;
  if (!bike) return f.saleRecorded ? 'wrap_up' : 'add_bike';
  if (f.saleRecorded) {
    if (!flags.part_exchange_seen) return 'part_exchange_tour';
    if (!flags.submissions_seen) return 'submissions_tour';
    return 'wrap_up';
  }
  if (BEFORE_CLEANING.includes(bike.status)) return 'intake';
  if (!flags.label_printed) return 'label';
  if (!bike.storage_bay_id) return 'bay';
  if (bike.status === 'cleaning') return 'cleaning';
  if (f.faults.length === 0) return 'add_issue';
  if (f.faults.includes('reported')) return bike.status === 'inspection' ? 'complete_inspection' : 'approve';
  if (!f.faults.some((s) => DECIDED.includes(s))) return 'add_issue';
  if (bike.status === 'inspection') return 'complete_inspection';
  if (bike.status === 'pending_approval' || bike.status === 'repair') return 'repair';
  if (bike.status === 'photos') return 'photos';
  return flags.preview_seen ? 'sale' : 'listing';
}

/** The fixed figures used by the practice part exchange. */
export const DEMO_PART_EXCHANGE_ALLOWANCE = 500;

/** Amount due on the practice sale: the allowance comes straight off the price. */
export function practiceBalance(salePrice: number, allowance = DEMO_PART_EXCHANGE_ALLOWANCE): number {
  return Math.max(0, Math.round((salePrice - allowance) * 100) / 100);
}

/** Demo records never count towards any total. */
export function withoutDemo<T extends { is_demo?: boolean | null }>(rows: readonly T[]): T[] {
  return rows.filter((r) => r.is_demo !== true);
}
