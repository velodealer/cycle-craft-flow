export function partExchangeAllowanceTotal(values: readonly string[]): number {
  return values.reduce((total, value) => total + Math.round((Number(value) || 0) * 100), 0) / 100;
}

/** Cycle Courier's linked swap has one return leg; other bikes need separate collections. */
export function standalonePartExchangeIds(ids: readonly string[], collect: boolean, linkedSwap: boolean): string[] {
  return collect ? [...(linkedSwap ? ids.slice(1) : ids)] : [];
}

export function validatePartExchangeAllowances(values: readonly string[], salePrice: number): string | null {
  if (values.some((value) => !Number.isFinite(Number(value)) || Number(value) <= 0 || Math.round(Number(value) * 100) === 0)) {
    return 'Enter an allowance greater than zero for every part-exchange bike';
  }
  if (partExchangeAllowanceTotal(values) > Math.round(salePrice * 100) / 100) {
    return 'The total part exchange allowance cannot exceed the sale price';
  }
  return null;
}

/** Old saved drafts contain one partEx object; new drafts retain every incoming bike. */
export function restorePartExchangeEntries<T>(draft: { partExchanges?: T[]; partEx?: object; spokesFill?: unknown }, empty: () => T): T[] {
  if (Array.isArray(draft.partExchanges) && draft.partExchanges.length) return draft.partExchanges.map((entry) => ({ ...empty(), ...entry }));
  return [{ ...empty(), ...draft.partEx, spokesFill: draft.spokesFill ?? null }];
}