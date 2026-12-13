export const BIKE_OWNERSHIP_GROUPS = [
  { source: 'owned', label: 'Owned by us' },
  { source: 'customer_consignment', label: 'Consignment' },
  { source: 'investor', label: 'Investor owned' },
] as const;

/** Sum all matching bikes before pagination; missing prices are explicitly counted. */
export function bikeOwnershipSummary(bikes: readonly { source: string; asking_price: number | null; purchase_price?: number | null; purchase_cost?: number | null }[]) {
  return BIKE_OWNERSHIP_GROUPS.map((group) => {
    const matching = bikes.filter((bike) => bike.source === group.source);
    const priced = matching.filter((bike) => bike.asking_price != null && Number.isFinite(bike.asking_price));
    const costs = matching.map((bike) => bike.purchase_price ?? bike.purchase_cost);
    const recordedCosts = costs.filter((cost): cost is number => cost != null && Number.isFinite(cost));
    return {
      ...group,
      count: matching.length,
      value: priced.reduce((pence, bike) => pence + Math.round(bike.asking_price! * 100), 0) / 100,
      unpricedCount: matching.length - priced.length,
      purchaseValue: recordedCosts.reduce((pence, cost) => pence + Math.round(cost * 100), 0) / 100,
      missingPurchaseCount: matching.length - recordedCosts.length,
    };
  });
}

/** Combine the displayed ownership groups without rounding money a second time. */
export function combinedBikeOwnershipSummary(groups: ReturnType<typeof bikeOwnershipSummary>) {
  return {
    source: 'all', label: 'Total — all ownership',
    count: groups.reduce((sum, group) => sum + group.count, 0),
    value: groups.reduce((pence, group) => pence + Math.round(group.value * 100), 0) / 100,
    purchaseValue: groups.reduce((pence, group) => pence + Math.round(group.purchaseValue * 100), 0) / 100,
    unpricedCount: groups.reduce((sum, group) => sum + group.unpricedCount, 0),
    missingPurchaseCount: groups.reduce((sum, group) => sum + group.missingPurchaseCount, 0),
  };
}
