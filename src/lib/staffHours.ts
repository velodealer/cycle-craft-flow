// Pure rules for staff book-time totals. No imports so Deno tests run it as-is.
export const TASK_TYPES = ['intake', 'cleaning', 'inspection', 'photos', 'listing', 'repair'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_LABELS: Record<TaskType, string> = {
  intake: 'Intake',
  cleaning: 'Cleaning',
  inspection: 'Inspection',
  photos: 'Photos',
  listing: 'Listing',
  repair: 'Repairs',
};

export const TASK_VERBS: Record<TaskType, string> = {
  intake: 'Did intake on',
  cleaning: 'Cleaned',
  inspection: 'Inspected',
  photos: 'Took photos of',
  listing: 'Listed',
  repair: 'Repaired',
};

// Must match public.book_minutes_for fallbacks.
export const DEFAULT_BOOK_MINUTES: Record<TaskType, number> = {
  intake: 15,
  cleaning: 45,
  inspection: 30,
  photos: 20,
  listing: 15,
  repair: 60,
};

export interface TimeEntryLike {
  task_type: string;
  book_minutes: number;
  bike_id: string | null;
}

export interface HoursSummary {
  totalMinutes: number;
  byTask: Record<TaskType, number>;
  bikes: number;
  shiftPercent: number | null;
}

export function summariseHours(entries: TimeEntryLike[], shiftMinutes: number | null | undefined): HoursSummary {
  const byTask = Object.fromEntries(TASK_TYPES.map((t) => [t, 0])) as Record<TaskType, number>;
  const bikes = new Set<string>();
  let total = 0;
  for (const e of entries) {
    const minutes = Math.max(0, Number(e.book_minutes) || 0);
    total += minutes;
    if ((TASK_TYPES as readonly string[]).includes(e.task_type)) byTask[e.task_type as TaskType] += minutes;
    if (e.bike_id) bikes.add(e.bike_id);
  }
  const shiftPercent = shiftMinutes && shiftMinutes > 0 ? Math.round((total / shiftMinutes) * 100) : null;
  return { totalMinutes: total, byTask, bikes: bikes.size, shiftPercent };
}

export function formatHours(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

/** Hours typed by a person (e.g. "1.5") to whole minutes; null when blank or invalid. */
export function hoursToMinutes(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 48) return null;
  return Math.round(n * 60);
}
