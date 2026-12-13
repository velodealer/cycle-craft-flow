import { isBikeInStock } from './bikeStockFilter.ts';

/** Completed returns and archived investments stay fixed. */
export const canChangeInvestorAllocation = isBikeInStock;

export function validInvestorProfitShare(value: string) {
  return /^\d+(\.\d{1,2})?$/.test(value) && Number(value) >= 0 && Number(value) <= 100;
}
