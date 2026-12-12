/** Incoming parts are individual stock items; allowance is their acquisition cost. */
export function exchangeStockPurchase(row: Record<string, any>, table: 'parts' | 'bikes'): Record<string, any> {
  return table === 'bikes' ? row : {
    ...row, reference: `PART-${row.id}`, make: row.brand, model: row.description,
    purchase_price: row.cost_price, purchase_date: row.created_at, acquired_via: row.part_exchange_invoice_id ? 'part_exchange' : 'purchase',
  };
}
export function exchangeStockAccount(table: 'parts' | 'bikes', accounts: { stock?: string; parts_stock?: string }): string | undefined {
  return table === 'parts' ? accounts.parts_stock || accounts.stock : accounts.stock;
}
export function incomingPartReversalBlocked(parts: readonly { bike_id?: string | null; stock_status: string }[]): boolean {
  return parts.some((part) => !!part.bike_id || part.stock_status !== 'in_stock');
}