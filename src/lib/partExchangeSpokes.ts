export interface PartExchangeAutofill {
  make: string;
  model: string;
  year: string;
  size: string;
  colour: string;
}

/** Copies the visible fields without touching frame number, allowance or VAT scheme. */
export function partExchangeAutofill(bikeFields: Record<string, unknown>, selectedSize?: string | null): PartExchangeAutofill {
  return {
    make: String(bikeFields.make ?? ''),
    model: String(bikeFields.model ?? ''),
    year: bikeFields.year == null ? '' : String(bikeFields.year),
    size: String(selectedSize || bikeFields.size || ''),
    colour: String(bikeFields.colour ?? ''),
  };
}

/** Only known, non-sensitive bike columns are accepted by record_bike_sale. */
export function partExchangeCatalogFields(raw: { id?: string | null }, mapped: { bikeFields: Record<string, unknown>; specValues: Record<string, unknown> }, size: string | null) {
  const { make: _make, model: _model, year: _year, size: _size, colour: _colour, ...extras } = mapped.bikeFields;
  return {
    ...extras,
    spec_values: mapped.specValues,
    catalog_source: '99spokes',
    catalog_source_id: raw?.id ?? null,
    catalog_size: size,
    catalog_data: raw ?? null,
    catalog_synced_at: new Date().toISOString(),
  };
}
