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

/** Against a consigned bike each incoming item may credit the consignor a different amount from the buyer's allowance; blank means the same. */
export interface ConsignorCreditEntry { value: string; consignorValue?: string }
const pence = (value: unknown) => Math.round((Number(value) || 0) * 100);
export function consignorCredit(entry: ConsignorCreditEntry): number {
  const own = (entry.consignorValue ?? '').trim();
  return pence(own === '' ? entry.value : own) / 100;
}
export function consignorCreditTotal(entries: readonly ConsignorCreditEntry[]): number {
  return entries.reduce((total, entry) => total + pence(consignorCredit(entry)), 0) / 100;
}
export function consignorCreditError(entries: readonly ConsignorCreditEntry[]): string | null {
  const invalid = entries.some((entry) => {
    const own = (entry.consignorValue ?? '').trim();
    return own !== '' && (!Number.isFinite(Number(own)) || Number(own) < 0);
  });
  return invalid ? 'Enter a valid amount credited to the consignor, or leave it blank to match the allowance' : null;
}
/** What the sale is worth to the consignor: the buyer's cash for the bike plus the part-exchange value credited to them. */
export function consignorSaleSplit(salePrice: number, allowanceTotal: number, creditTotal: number) {
  return { credit: creditTotal, proceeds: (pence(salePrice) - pence(allowanceTotal) + pence(creditTotal)) / 100, dealerFunded: (pence(allowanceTotal) - pence(creditTotal)) / 100 };
}
/** Only sent when staff typed a separate amount, so the server falls back to the allowance otherwise. */
export function consignorValuePayload(entry: ConsignorCreditEntry, consigned: boolean): { consignor_value?: number } {
  return consigned && (entry.consignorValue ?? '').trim() !== '' ? { consignor_value: consignorCredit(entry) } : {};
}
