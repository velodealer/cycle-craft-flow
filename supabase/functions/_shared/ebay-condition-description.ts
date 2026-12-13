// eBay seller condition details must never contain InspectABike's internal grade.
// Dealer-written condition notes and eBay's own condition mapping note are retained.

const INSPECTION_GRADE = /inspectabike\s+grade\s*:\s*\d+(?:\.\d+)?\s*\/\s*5\.?\s*/i;
const INSPECTION_GRADES = /inspectabike\s+grade\s*:\s*\d+(?:\.\d+)?\s*\/\s*5\.?\s*/gi;

export function containsInspectABikeGrade(value: unknown): boolean {
  return INSPECTION_GRADE.test(String(value ?? ''));
}

/** Removes only VeloDealer's formerly generated InspectABike grade fragment. */
export function stripInspectABikeGrade(value: unknown): string {
  return String(value ?? '')
    .replace(INSPECTION_GRADES, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Plain text, at most 1,000 characters, cut at a sentence end. */
export function conditionDescription(
  notes: string | null | undefined,
  collapsedConditionLabel: string | null = null,
): string {
  const text = String(notes ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const prefix = collapsedConditionLabel ? `Condition: ${collapsedConditionLabel}. ` : '';
  const full = `${prefix}${text}`.trim();
  const LIMIT = 1000;
  if (full.length <= LIMIT) return full;
  const cut = full.slice(0, LIMIT - 1);
  const boundary = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return (boundary > 200 ? cut.slice(0, boundary + 1) : cut.replace(/\s+\S*$/, '') + '…').trim();
}
