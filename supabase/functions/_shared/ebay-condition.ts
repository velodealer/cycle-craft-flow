export const CONDITION_ID: Record<string, string> = {
  NEW: '1000',
  LIKE_NEW: '2750',
  NEW_OTHER: '1500',
  NEW_WITH_DEFECTS: '1750',
  USED_EXCELLENT: '3000',
  USED_VERY_GOOD: '4000',
  USED_GOOD: '5000',
  USED_ACCEPTABLE: '6000',
  FOR_PARTS_OR_NOT_WORKING: '7000',
};


export const ebayConditionId = (bikeCondition: string | null | undefined, accountCondition?: string | null): string =>
  CONDITION_ID[bikeCondition || accountCondition || "USED_EXCELLENT"] ?? "3000";
