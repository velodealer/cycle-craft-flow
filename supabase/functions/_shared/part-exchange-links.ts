/** Invoice back-links enumerate every incoming bike; the scalar ID supports older sales. */
export function partExchangeBikeIds(
  invoices: readonly { part_exchange_bike_id?: string | null }[],
  linkedBikes: readonly { id: string }[],
): string[] {
  return [...new Set([
    ...invoices.flatMap((invoice) => invoice.part_exchange_bike_id ? [invoice.part_exchange_bike_id] : []),
    ...linkedBikes.map((bike) => bike.id),
  ])];
}