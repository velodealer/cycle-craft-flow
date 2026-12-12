type ConsignedBike = { external_owner_id: string | null; source: string };
type CustomerInvoice = { external_customer_id: string | null; status: string };
type CustomerQuote = { customer_id: string | null };

/** Historical consignment relationships count too, regardless of bike stage. */
export function consignorContactIds(bikes: ConsignedBike[]): Set<string> {
  return new Set(bikes.filter((b) => b.source === 'customer_consignment' && b.external_owner_id)
    .map((b) => b.external_owner_id!));
}

export function customerContactIds(invoices: CustomerInvoice[], quotes: CustomerQuote[]): Set<string> {
  return new Set([
    ...invoices.filter((i) => i.status !== 'cancelled' && i.external_customer_id).map((i) => i.external_customer_id!),
    ...quotes.filter((q) => q.customer_id).map((q) => q.customer_id!),
  ]);
}

/** Unlinked contacts remain available in Customers until a relationship is recorded. */
export function showInCustomerDirectory(id: string, customers: Set<string>, consignors: Set<string>): boolean {
  return customers.has(id) || !consignors.has(id);
}