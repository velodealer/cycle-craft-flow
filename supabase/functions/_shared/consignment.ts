export type Agreement = {
  reserve_price: number | null; commission_type: 'percentage' | 'fixed';
  commission_value: number; agreed_deductions: number; deduction_description: string;
  public_update: string; paid_at: string | null; payout_reference: string | null; paid_amount: number | null;
};
export function consignmentPayout(sale: number | null, a: Agreement | null) {
  if (sale === null || !a) return null;
  const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const commission = a.commission_type === 'percentage' ? round(sale * Number(a.commission_value) / 100) : Number(a.commission_value);
  return { commission, deductions: Number(a.agreed_deductions), net: a.paid_at && a.paid_amount !== null ? Number(a.paid_amount) : round(sale - commission - Number(a.agreed_deductions)) };
}
/** What the sale is worth to the consignor: sale price adjusted by the part-exchange value credited to them. */
export function consignorProceeds(salePrice: number | null | undefined, adjustment: number | null | undefined): number | null {
  if (salePrice === null || salePrice === undefined) return null;
  const shift = Number(adjustment || 0);
  return shift ? Math.round((Number(salePrice) + shift + Number.EPSILON) * 100) / 100 : salePrice;
}
export function consignorCashProceeds(proceeds: number | null, partExchangeCredit: number | null): number | null {
  if (proceeds === null) return null;
  return Math.round((proceeds - (partExchangeCredit ?? 0) + Number.EPSILON) * 100) / 100;
}
export function publicBike(b: Record<string, any>, agreement: Agreement | null, links: { label: string; url: string }[], specs: { category: string; description: string }[]) {
  const sold = ['sold', 'collected', 'delivered'].includes(b.status);
  // The consignor sees their own proceeds and credit, never the buyer's allowance.
  const proceeds = sold ? consignorProceeds(b.sale_price, b.consignor_sale_adjustment) : null;
  const partExchangeCredit = sold && b.consignor_part_exchange_value != null ? Number(b.consignor_part_exchange_value) : null;
  return {
    id: b.id, reference: b.reference, make: b.make, model: b.model, year: b.year,
    size: b.size, colour: b.colour, condition: b.condition, frame_number: b.frame_number,
    serial_number: b.serial_number, frame_material: b.frame_material, status: b.status,
    intake_date: b.intake_date, sold_at: sold ? b.sold_at : null,
    asking_price: b.asking_price, sale_price: proceeds,
    cash_proceeds: consignorCashProceeds(proceeds, partExchangeCredit),
    part_exchange_credit: partExchangeCredit,
    photos: b.listing_photos ?? [], agreement, payout: consignmentPayout(proceeds, agreement), links, specs,
  };
}
export function safePortalUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; }
}
export function portalStage(status: string, paid: boolean) {
  if (paid) return 5;
  if (['sold', 'collected', 'delivered'].includes(status)) return 4;
  if (status === 'listed') return 3;
  if (['photos', 'ready'].includes(status)) return 2;
  if (['cleaning', 'inspection', 'pending_approval', 'repair'].includes(status)) return 1;
  return 0;
}/** Customer-safe view of an inspection fault: what's wrong, estimated cost, and whether it needs a decision. */
export function publicFault(f: Record<string, any>) {
  return {
    id: f.id, title: f.title, description: f.description ?? null, component: f.component ?? null, severity: f.severity ?? null,
    estimated_cost: Math.round((Number(f.parts_cost || 0) + Number(f.labour_cost || 0)) * 100) / 100,
    status: String(f.status), decision_note: f.decision_note ?? null, decided_at: f.decided_at ?? null,
    needs_decision: f.status === 'reported',
  };
}
