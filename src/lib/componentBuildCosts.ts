export interface ComponentBuildCostEntry {
  bikeComponentId: string;
  value: string;
}

export interface ComponentBuildCostSummary {
  enteredCount: number;
  total: number;
}

/** Component-only builds already include these costs in acquisition; never count them twice. */
export function additionalComponentPartsCost(bike: { purchase_price_from_components?: boolean; component_parts_cost?: number | null }): number {
  return bike.purchase_price_from_components ? 0 : Number(bike.component_parts_cost ?? 0);
}

const parseCost = (value: string): number | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const cost = Number(trimmed);
  if (!Number.isFinite(cost) || cost < 0) {
    throw new Error('Enter component build costs as numbers of 0 or more, or leave them blank.');
  }
  return cost;
};

/** Blank fields explicitly clear a saved cost; all entries are saved in one database call. */
export function componentBuildCostPayload(entries: readonly ComponentBuildCostEntry[]): Record<string, number | null> {
  return Object.fromEntries(entries.map((entry) => [entry.bikeComponentId, parseCost(entry.value)]));
}

/** Section saves include only that section's linked components, leaving other drafts untouched. */
export function componentBuildCostsForSlots(
  drafts: Record<string, string>,
  components: Record<string, { id?: string }>,
  slots: readonly string[],
): Record<string, number | null> {
  return componentBuildCostPayload(slots.flatMap((slot) => {
    const id = components[slot]?.id;
    return id ? [{ bikeComponentId: id, value: drafts[slot] ?? '' }] : [];
  }));
}

export function summariseComponentBuildCosts(values: readonly string[]): ComponentBuildCostSummary {
  let enteredCount = 0;
  let total = 0;
  for (const value of values) {
    try {
      const cost = parseCost(value);
      if (cost == null) continue;
      enteredCount += 1;
      total += cost;
    } catch {
      // Invalid input is rejected on save; do not include it in the running total.
    }
  }
  return { enteredCount, total: Math.round((total + Number.EPSILON) * 100) / 100 };
}
