// Pure placement for the walkthrough panel: it must never cover the highlighted button.
export interface Box { left: number; top: number; width: number; height: number }

const GAP = 12;
const HEADER = 64;

const overlap = (a: Box, b: Box) => {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
};

export function panelPosition(
  viewport: { width: number; height: number },
  panel: { width: number; height: number },
  target: Box | null,
): { left: number; top: number; width: number } {
  const phone = viewport.width < 640;
  const width = phone ? viewport.width - 2 * GAP : Math.min(340, viewport.width - 2 * GAP);
  const right = viewport.width - width - GAP;
  const bottom = Math.max(HEADER, viewport.height - panel.height - GAP);
  const corners = phone
    ? [{ left: GAP, top: bottom }, { left: GAP, top: HEADER }]
    : [{ left: right, top: bottom }, { left: GAP, top: bottom }, { left: right, top: HEADER }, { left: GAP, top: HEADER }];
  if (!target) return { ...corners[0], width };
  const padded: Box = { left: target.left - 8, top: target.top - 8, width: target.width + 16, height: target.height + 16 };
  let best = corners[0];
  let bestOverlap = Infinity;
  for (const c of corners) {
    const o = overlap({ ...c, width, height: panel.height }, padded);
    if (o < bestOverlap) { best = c; bestOverlap = o; }
    if (o === 0) break;
  }
  if (bestOverlap > 0) {
    // No corner is clear (a very large target): sit directly above or below it instead.
    const below = padded.top + padded.height + GAP;
    const above = padded.top - panel.height - GAP;
    if (below + panel.height <= viewport.height) return { left: best.left, top: below, width };
    if (above >= 0) return { left: best.left, top: above, width };
  }
  return { ...best, width };
}
