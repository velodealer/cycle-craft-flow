/** Stock excludes completed sales and archived split bikes, not preparation stages. */
export const DEFAULT_BIKE_STATUS_FILTER = 'in_stock';
const NON_STOCK_STATUSES = ['sold', 'collected', 'delivered', 'split_for_parts'];

export function isBikeInStock(bike: { status: string; sold_at?: string | null }) {
  return !bike.sold_at && !NON_STOCK_STATUSES.includes(bike.status);
}

export function bikeStatusFilter(status: string) {
  return {
    unsoldOnly: status === 'in_stock',
    excludedStatuses: status === 'in_stock' ? `(${NON_STOCK_STATUSES.join(',')})` : null,
    exactStatus: status === 'all' || status === 'in_stock' ? null : status,
  };
}