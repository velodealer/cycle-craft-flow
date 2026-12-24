// Shared extraction of Typeform answers into submission columns.
// Used by the webhook receiver and the "fetch recent responses" recovery action.

export interface Answer {
  type?: string;
  field?: { id?: string; ref?: string };
  text?: string;
  email?: string;
  phone_number?: string;
  number?: number;
  choice?: { label?: string; other?: string; choices?: string[] };
  choices?: { labels?: string[]; other?: string };
  boolean?: boolean;
  date?: string;
  file_url?: string;
  url?: string;
  payment?: { amount?: number };
}

/** Picks the best string value from a Typeform answer. */
export function answerText(a: Answer | undefined): string {
  if (!a) return '';
  if (a.text) return a.text;
  if (a.email) return a.email;
  if (a.phone_number) return a.phone_number;
  if (a.choice) return a.choice.other || a.choice.label || (a.choice.choices ?? []).join(', ') || '';
  if (a.choices) return a.choices.other || (a.choices.labels ?? []).join(', ') || '';
  if (typeof a.number === 'number') return String(a.number);
  if (a.boolean !== undefined) return a.boolean ? 'Yes' : 'No';
  if (a.date) return a.date;
  if (a.file_url) return a.file_url;
  return '';
}

/** What a field uses when nobody has chosen a question by hand, for the Map fields panel. Null when nothing is found. */
export function automaticSource(key: string, formId: string, fields: { ref: string; title: string }[]): string | null {
  if (key === 'submission_type') {
    const type = FORM_DEFAULT_TYPE[formId];
    return type ? `always ${type === 'part_exchange' ? 'Part exchange' : 'Sale'} for this form` : null;
  }
  for (const ref of DEFAULT_REFS[key] ?? []) {
    const field = fields.find((f) => f.ref === ref);
    if (field) return field.title;
  }
  return null;
}

export interface Extracted {
  submission_type: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  postcode: string | null;
  bike_make: string | null;
  bike_model: string | null;
  bike_year: number | null;
  frame_number: string | null;
  asking_price: number | null;
  photo_urls: string[];
}

/** Question refs used when a key has no saved mapping (Broximo's sell and part-exchange forms). */
export const DEFAULT_REFS: Record<string, string[]> = {
  customer_name: ['full_name'],
  customer_email: ['email_address'],
  customer_phone: ['mobile'],
  postcode: ['postcode'],
  bike_make: ['bike_brand'],
  bike_model: ['bike_model'],
  bike_year: ['bike_year'],
  frame_number: ['frame_number'],
  asking_price: ['asking_price', 'trade_value'],
};

/** These forms have no type question; used only when the hidden field is missing too. */
export const FORM_DEFAULT_TYPE: Record<string, string> = { AYbAM1Qp: 'sale', KRTRjXU3: 'part_exchange' };

/** Lists a form's fields including those nested in multi-question pages (inline_group / group). */
export function flattenFormFields(fields: any[]): { ref: string; title: string; type: string }[] {
  return (fields ?? []).flatMap((f: any) => [
    { ref: f.ref || f.id, title: f.title, type: f.type },
    ...flattenFormFields(f.properties?.fields ?? []),
  ]);
}

/** Maps a Typeform `form_response` object onto our submission columns. */
export function extractFromFormResponse(
  formResponse: any,
  fieldMap: Record<string, string>,
): Extracted {
  const answers: Answer[] = formResponse?.answers ?? [];
  const byFieldId = new Map<string, Answer>();
  for (const a of answers) {
    if (a.field?.ref) byFieldId.set(a.field.ref, a);
    if (a.field?.id) byFieldId.set(a.field.id, a);
  }
  const hidden: Record<string, string> = formResponse?.hidden ?? {};

  // A saved mapping always wins; the default refs only apply to unmapped keys.
  const get = (key: string): Answer | undefined => {
    const ref = fieldMap[key];
    if (ref) return byFieldId.get(ref);
    for (const fallback of DEFAULT_REFS[key] ?? []) {
      const a = byFieldId.get(fallback);
      if (a) return a;
    }
    return undefined;
  };
  const str = (key: string): string => answerText(get(key)) || (hidden[key] ?? '');

  const photoUrls: string[] = [];
  for (const a of answers) {
    const url = a.file_url || (a.type === 'file_url' ? a.url : undefined);
    if (url) photoUrls.push(url);
  }

  const yearRaw = str('bike_year');
  const year = yearRaw ? parseInt(yearRaw.replace(/[^0-9]/g, ''), 10) : NaN;
  const priceRaw = str('asking_price');
  const price = priceRaw ? parseFloat(priceRaw.replace(/[^0-9.]/g, '')) : NaN;

  const typeRaw = (str('submission_type') || '').toLowerCase();
  let submissionType: string | null = null;
  if (typeRaw.includes('part')) submissionType = 'part_exchange';
  else if (typeRaw.includes('sell') || typeRaw.includes('sale')) submissionType = 'sale';
  else submissionType = FORM_DEFAULT_TYPE[String(formResponse?.form_id ?? '')] ?? null;

  return {
    submission_type: submissionType,
    customer_name: str('customer_name') || null,
    customer_email: str('customer_email') || null,
    customer_phone: str('customer_phone') || null,
    postcode: str('postcode') || null,
    bike_make: str('bike_make') || null,
    bike_model: str('bike_model') || null,
    bike_year: Number.isFinite(year) && year > 1900 && year < 2200 ? year : null,
    frame_number: str('frame_number') || null,
    asking_price: Number.isFinite(price) && price > 0 ? price : null,
    photo_urls: photoUrls,
  };
}
