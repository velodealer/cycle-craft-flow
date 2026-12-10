/** Stock is a sale state, not a preparation stage. */
export const DEFAULT_BIKE_STATUS_FILTER = 'in_stock';

export function bikeStatusFilter(status: string) {
  return {
    unsoldOnly: status === 'in_stock',
    excludedStatuses: status === 'in_stock' ? '(sold,collected,delivered)' : null,
    exactStatus: status === 'all' || status === 'in_stock' ? null : status,
  };
}