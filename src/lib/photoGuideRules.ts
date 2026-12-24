// Pure, import-free rules for the guided Photos step (tested in supabase/functions/_shared).

export interface GuideShotLite { n: number; id: string; section?: string; skip_reasons?: string[] | null }
export interface ShotRecord { shot_id: string; status: 'captured' | 'skipped' }

export const sectionExtraPrefix = (sectionId: string) => `extra.${sectionId}.`;
export const sectionExtraShotId = (sectionId: string, n: number, token: string) =>
  `${sectionExtraPrefix(sectionId)}${n}.${token}`;
export const isSectionExtraShot = (shotId: string, sectionId?: string) =>
  sectionId ? shotId.startsWith(sectionExtraPrefix(sectionId)) : /^extra\.[a-z0-9-]+\.\d+\./i.test(shotId);

/** Optional extras may fail without blocking; an active upload must finish before listing. */
export const uploadBlocksListing = (shotId: string, state?: 'uploading' | 'saved' | 'failed') =>
  state === 'uploading' || (state === 'failed' && !isSectionExtraShot(shotId));

/** Shots 1–3 (side profile and both three-quarters) must always be captured. */
export const isSkippable = (shot: GuideShotLite) => shot.n > 3;

export const DEFAULT_SKIP_REASONS = ['Not fitted', 'Not applicable', 'Other'];
/** A step's own skip reasons (e.g. "Not fitted (1x)") win over the standard list. */
export const skipReasonsFor = (shot: GuideShotLite) =>
  shot.skip_reasons?.length ? shot.skip_reasons : DEFAULT_SKIP_REASONS;

export function shotDone(shotId: string, records: ShotRecord[]) {
  return records.some((r) => r.shot_id === shotId);
}

/** Every shot captured or skipped, and the required ones never skipped. */
export function canContinueToListing(shots: GuideShotLite[], records: ShotRecord[]) {
  return shots.length > 0 && shots.every((s) => {
    const r = records.find((x) => x.shot_id === s.id);
    if (!r) return false;
    return r.status === 'captured' || isSkippable(s);
  });
}

/** Count current guide steps only, using the same permitted skips as the camera. */
export function guidedPhotoProgress(shots: GuideShotLite[], records: ShotRecord[]) {
  const done = shots.filter((s) => canContinueToListing([s], records)).length;
  return { done, total: shots.length, complete: shots.length > 0 && done === shots.length };
}

export function firstMissingIndex(shots: GuideShotLite[], records: ShotRecord[], from = 0) {
  for (let i = 0; i < shots.length; i++) {
    const idx = (from + i) % shots.length;
    if (!shotDone(shots[idx].id, records)) return idx;
  }
  return -1;
}

/**
 * Captured shots in shot order — shot 1 becomes the main listing image.
 * Guided shots sort by their place in the current guide, so photos saved before a
 * step was added (and still carrying their old number) keep the right order.
 */
export function orderedCaptured<T extends { status: string; shot_number: number; shot_id?: string }>(rows: T[], shots: GuideShotLite[] = []) {
  const place = new Map(shots.map((s) => [s.id, s.n]));
  const sectionEnd = new Map<string, number>();
  for (const shot of shots) {
    if (shot.section) sectionEnd.set(shot.section, Math.max(sectionEnd.get(shot.section) ?? 0, shot.n));
  }
  const key = (r: T) => {
    const guided = r.shot_id ? place.get(r.shot_id) : undefined;
    if (guided !== undefined) return guided;
    const section = shots.find((s) => s.section && r.shot_id && isSectionExtraShot(r.shot_id, s.section))?.section;
    return section ? (sectionEnd.get(section) ?? r.shot_number) + 0.5 : r.shot_number;
  };
  return rows.filter((r) => r.status === 'captured').sort((a, b) =>
    key(a) - key(b) || a.shot_number - b.shot_number || (a.shot_id ?? '').localeCompare(b.shot_id ?? ''));
}

export const photoPath = (businessId: string, bikeId: string, shot: GuideShotLite) =>
  `${businessId}/${bikeId}/${String(shot.n).padStart(2, '0')}-${shot.id}.jpg`;

/** Centred square of a frame, capped at 2048px — matches what the viewfinder shows. */
export function squareCrop(width: number, height: number, cap = 2048) {
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side, out: Math.min(side, cap) };
}

/**
 * Storage paths of guided photos that were in `before` but are gone from `after`.
 * Only this bike's own guided folder counts, so a reorder or an uploaded listing image is never touched.
 */
export function removedGuidedPaths(before: string[], after: string[], businessId: string, bikeId: string) {
  const prefix = `${businessId}/${bikeId}/`;
  const pathOf = (url: string) => {
    const at = url.indexOf('/bike-photos/');
    if (at < 0) return null;
    let path = url.slice(at + '/bike-photos/'.length).split(/[?#]/)[0];
    try { path = decodeURIComponent(path); } catch { return null; }
    return path.startsWith(prefix) && path.length > prefix.length && !path.includes('..') ? path : null;
  };
  const kept = new Set(after.map(pathOf).filter(Boolean));
  return Array.from(new Set(before.map(pathOf).filter((p): p is string => !!p && !kept.has(p))));
}
