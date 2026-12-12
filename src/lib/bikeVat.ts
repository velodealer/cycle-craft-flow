/** Pure VAT rules for a bike's cost & profit breakdown. Import-free so Deno tests use it as-is. */
export interface BikeVatInput {
  scheme: string | null | undefined;
  revenue: number;      // sale or asking price, VAT inclusive
  acquisition: number;  // purchase price, VAT inclusive for standard-VAT schemes
  vatRegistered: boolean;
  isExport: boolean;
  purchaseTreatment?: string | null;
}

export interface BikeVatResult {
  isMargin: boolean;
  isStandardVat: boolean;
  outputVat: number;    // VAT owed on the sale
  inputVat: number;     // VAT reclaimed on the purchase
  netVat: number;       // outputVat - inputVat (taken off gross profit)
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Quote VAT carried onto a newly created build bike. Export bikes use standard purchase VAT treatment. */
export function quoteVatForBike(vatScheme: string | null | undefined) {
  return vatScheme === 'export'
    ? { finance_scheme: 'vat_qualifying' as const, is_export: true }
    : { is_export: false };
}

export function bikeVat({ scheme, revenue, acquisition, vatRegistered, isExport, purchaseTreatment }: BikeVatInput): BikeVatResult {
  const isMargin = vatRegistered && !isExport && scheme === 'margin_scheme';
  const isStandardVat = vatRegistered && !isExport && (scheme === 'vat_qualifying' || scheme === 'commercial_vat');
  const outputVat = isMargin ? r2(Math.max(0, revenue - acquisition) / 6) : isStandardVat ? r2(revenue / 6) : 0;
  const reclaimPurchaseVat = vatRegistered && (purchaseTreatment != null ? purchaseTreatment === 'standard_20' : (scheme === 'vat_qualifying' || scheme === 'commercial_vat'));
  const inputVat = reclaimPurchaseVat ? r2(acquisition / 6) : 0;
  return { isMargin, isStandardVat, outputVat, inputVat, netVat: r2(outputVat - inputVat) };
}
