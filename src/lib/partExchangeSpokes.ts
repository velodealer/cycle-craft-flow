import { mergeBikeDetails, submissionBikeExtras } from '../../supabase/functions/_shared/submission-answers.ts';

export interface PartExchangeAutofill {
  make: string;
  model: string;
  year: string;
  size: string;
  colour: string;
  bike_type: string;
}

/** Copies the visible fields without touching frame number, allowance or VAT scheme. */
export function partExchangeAutofill(bikeFields: Record<string, unknown>, selectedSize?: string | null): PartExchangeAutofill {
  return {
    make: String(bikeFields.make ?? ''),
    model: String(bikeFields.model ?? ''),
    year: bikeFields.year == null ? '' : String(bikeFields.year),
    size: String(selectedSize || bikeFields.size || ''),
    colour: String(bikeFields.colour ?? ''),
    bike_type: String(bikeFields.bike_type ?? ''),
  };
}

/** Only known, non-sensitive bike columns are accepted by record_bike_sale. */
export function partExchangeCatalogFields(raw: { id?: string | null }, mapped: { bikeFields: Record<string, unknown>; specValues: Record<string, unknown> }, size: string | null) {
  const { make: _make, model: _model, year: _year, size: _size, colour: _colour, bike_type: _bikeType, ...extras } = mapped.bikeFields;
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

export interface SubmissionSpokesSelection {
  raw: { id?: string | null; maker?: string; model?: string; year?: number };
  mapped: {
    bikeFields: Record<string, any>;
    specValues: Record<string, any>;
    components: any[];
    sizes: string[];
    thumbnailUrl?: string | null;
  };
  size: string | null;
}

interface SubmissionBikeDetails {
  bike_make: string | null;
  bike_model: string | null;
  bike_year: number | null;
  raw_payload?: any;
}

/** A useful initial search without repeating forms that put the whole bike name in both fields. */
export function submissionSpokesQuery(submission: SubmissionBikeDetails): string {
  const names = [...new Set([submission.bike_make, submission.bike_model]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value)))];
  const query = names.join(' ');
  const year = submission.bike_year ? String(submission.bike_year) : '';
  return [query, year && !query.includes(year) ? year : ''].filter(Boolean).join(' ');
}

/** The customer's answers fill the bike; a 99 Spokes match chosen by staff wins wherever it has a value. The original submission is never changed. */
export function submissionBikeFields(submission: SubmissionBikeDetails, selection?: SubmissionSpokesSelection | null): Record<string, any> {
  const customer = {
    ...submissionBikeExtras(submission.raw_payload?.form_response),
    make: submission.bike_make,
    model: submission.bike_model,
    year: submission.bike_year,
  };
  if (!selection) return customer;
  const visible = partExchangeAutofill(selection.mapped.bikeFields, selection.size);
  const selectedYear = Number(visible.year);
  return mergeBikeDetails(customer, {
    ...partExchangeCatalogFields(selection.raw, selection.mapped, selection.size),
    make: visible.make,
    model: visible.model,
    year: Number.isFinite(selectedYear) && selectedYear > 0 ? selectedYear : null,
    size: visible.size || null,
    colour: visible.colour || null,
    bike_type: visible.bike_type || null,
  });
}
