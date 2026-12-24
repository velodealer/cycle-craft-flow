// Pure, import-free reading of Typeform answers for the Submissions screen, the bike
// that staff create from a submission, and the notification email. Answers are read by
// question ref, never by wording, and every value is treated as plain text.

export const SELL_FORM = 'AYbAM1Qp';
export const PART_EXCHANGE_FORM = 'KRTRjXU3';
export const isSectionedForm = (formId: unknown) => formId === SELL_FORM || formId === PART_EXCHANGE_FORM;

/** Answers that only staff who see money may read (asking_price stays visible). */
export const FINANCIAL_REFS = new Set(['bike_price', 'trade_value', 'item_value', 'top_up', 'pay_how']);

const OTHER_ITEM = 'A car, watch or precious metals';
const WHATSAPP_PHOTOS = 'Send them on WhatsApp after this form';

/** Every part of an answer as text: all ticked labels plus any "Other" text. File links are left out. */
export function answerParts(a: any): string[] {
  if (!a) return [];
  const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const other = (v: unknown) => (clean(v) ? `Other: ${clean(v)}` : '');
  if (a.choices) return [...(a.choices.labels ?? []).map(clean), other(a.choices.other)].filter(Boolean);
  if (a.choice) return [clean(a.choice.label), other(a.choice.other)].filter(Boolean);
  if (a.file_url || a.type === 'file_url') return [];
  for (const v of [a.text, a.email, a.phone_number, a.date, a.url]) if (clean(v)) return [clean(v)];
  if (typeof a.number === 'number') return [String(a.number)];
  if (typeof a.boolean === 'boolean') return [a.boolean ? 'Yes' : 'No'];
  if (typeof a.payment?.amount === 'number' || typeof a.payment?.amount === 'string') return [String(a.payment.amount)];
  return [];
}

export const answerValue = (a: any): string => answerParts(a).join(', ');

/** Question titles by id and ref, including questions nested inside grouped pages at any depth. */
export function fieldTitles(definition: any): Map<string, string> {
  const titles = new Map<string, string>();
  const walk = (fields: any[]) => {
    for (const f of Array.isArray(fields) ? fields : []) {
      if (f?.title) {
        if (f.id) titles.set(String(f.id), String(f.title));
        if (f.ref) titles.set(String(f.ref), String(f.title));
      }
      walk(f?.properties?.fields);
    }
  };
  walk(definition?.fields);
  return titles;
}

/** Only what the Submissions screen needs from a form definition (titles, refs, nesting). */
export function compactDefinition(form: any): { id?: string; title?: string; fields: any[] } {
  const compact = (fields: any[]): any[] => (Array.isArray(fields) ? fields : []).map((f) => ({
    id: f?.id, ref: f?.ref, title: f?.title, type: f?.type,
    ...(Array.isArray(f?.properties?.fields) ? { properties: { fields: compact(f.properties.fields) } } : {}),
  }));
  return { id: form?.id, title: form?.title, fields: compact(form?.fields) };
}

/**
 * Typeform's responses API returns no question titles, so imports add the form's definition.
 * `load` is called only when the response has none; if it fails the response is returned unchanged.
 */
export async function withDefinition(formResponse: any, load: () => Promise<any>): Promise<any> {
  if (Array.isArray(formResponse?.definition?.fields) && formResponse.definition.fields.length) return formResponse;
  try {
    const definition = compactDefinition(await load());
    return definition.fields.length ? { ...formResponse, definition } : formResponse;
  } catch (_err) {
    return formResponse;
  }
}

const LABELS: Record<string, string> = {
  wanted_bike: 'Bike they want', bike_url: 'Bike on our website', bike_price: 'Our price', rider_height: 'Rider height', usual_size: 'Usual frame size',
  asking_price: 'Asking price', trade_value: 'Wants for part exchange', top_up: 'Would add on top', pay_how: 'Paying the difference by', sell_when: 'Wants to sell', credit: 'Would take credit',
  bike_brand: 'Brand', bike_model: 'Model', bike_year: 'Model year', bike_type: 'Type', frame_size: 'Size', frame_colour: 'Colour', frame_material: 'Frame material', brake_type: 'Brakes',
  groupset: 'Groupset', wheels: 'Wheels', power_meter: 'Power meter', upgrades: 'Changes or upgrades', frame_number: 'Frame number', catalog_url: '99 Spokes',
  ebike_motor: 'Motor system', ebike_miles: 'Mileage on display or app', ebike_battery: 'Battery and charger',
  condition: 'Condition', faults: 'Faults', faults_detail: 'More about the faults', last_service: 'Last service', mileage: 'Rough mileage',
  ownership: 'Ownership', included: 'Comes with',
  trade_type: 'Trading in', other_bikes: 'Other bikes', item_detail: 'Item', item_value: 'Wants for the item',
  full_name: 'Name', email_address: 'Email', mobile: 'Mobile', postcode: 'Postcode', contact_by: 'Contact by', photos_how: 'Photos',
};

const SECTIONS: { title: string; refs: string[] }[] = [
  { title: 'Bike they want', refs: ['wanted_bike', 'bike_url', 'bike_price', 'rider_height', 'usual_size'] },
  { title: 'The deal', refs: ['asking_price', 'trade_value', 'top_up', 'pay_how', 'sell_when', 'credit'] },
  { title: 'Their bike', refs: ['bike_brand', 'bike_model', 'bike_year', 'bike_type', 'frame_size', 'frame_colour', 'frame_material', 'brake_type', 'groupset', 'wheels', 'power_meter', 'upgrades', 'frame_number', 'catalog_url'] },
  { title: 'E-bike', refs: ['ebike_motor', 'ebike_miles', 'ebike_battery'] },
  { title: 'Condition', refs: ['condition', 'faults', 'faults_detail', 'last_service', 'mileage'] },
  { title: 'Ownership and extras', refs: ['ownership', 'included'] },
  { title: 'Other items being traded', refs: ['trade_type', 'other_bikes', 'item_detail', 'item_value'] },
  { title: 'Contact', refs: ['full_name', 'email_address', 'mobile', 'postcode', 'contact_by', 'photos_how'] },
];

/** Hidden fields shown, and where each link is allowed to point. Anything else is never shown as a link. */
const HIDDEN_SHOWN = new Set(['bike_url', 'bike_price', 'catalog_url']);
const LINKS: Record<string, { host: string; text: string }> = {
  bike_url: { host: 'broximo.co.uk', text: 'View the bike on the website' },
  catalog_url: { host: '99spokes.com', text: 'View on 99 Spokes' },
};

/** The address only when it is https on the given site (or a subdomain of it). */
export function safeLink(value: unknown, host: string): string | null {
  try {
    const url = new URL(String(value ?? '').trim());
    const name = url.hostname.toLowerCase();
    return url.protocol === 'https:' && !url.username && (name === host || name.endsWith(`.${host}`)) ? url.toString() : null;
  } catch (_err) {
    return null;
  }
}

/** Answer text by question ref, plus the hidden fields the forms pass in. */
export function answersByRef(formResponse: any): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of formResponse?.answers ?? []) {
    const ref = a?.field?.ref;
    const value = answerValue(a);
    if (ref && value) out[String(ref)] = value;
  }
  for (const [key, value] of Object.entries(formResponse?.hidden ?? {})) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (text && !out[key]) out[key] = text;
  }
  return out;
}

export interface AnswerRow { ref: string; title: string; value: string; href?: string }

/** Every answered question in form order, for the "All form answers" list. */
export function formAnswers(formResponse: any, hideFinancials = false): AnswerRow[] {
  const titles = fieldTitles(formResponse?.definition);
  const rows: AnswerRow[] = [];
  for (const a of formResponse?.answers ?? []) {
    const value = answerValue(a);
    if (!value) continue; // photos and unanswered questions
    const ref = String(a?.field?.ref ?? '');
    const title = titles.get(ref) || titles.get(String(a?.field?.id ?? '')) || LABELS[ref] || 'Question';
    // The two newer forms hide money answers by ref; older forms only have wording to go on.
    const money = isSectionedForm(formResponse?.form_id)
      ? FINANCIAL_REFS.has(ref)
      : /(offer|allowance|cost|value|price)/i.test(title) && !/asking price/i.test(title);
    if (hideFinancials && money) continue;
    rows.push({ ref, title, value });
  }
  return rows;
}

/** The two new forms' answers grouped for the View window; empty answers and sections are dropped. */
export function submissionSections(formResponse: any, hideFinancials = false): { title: string; rows: AnswerRow[] }[] {
  const answered: Record<string, string> = {};
  for (const a of formResponse?.answers ?? []) {
    const ref = a?.field?.ref;
    const value = answerValue(a);
    if (ref && value) answered[String(ref)] = value;
  }
  const hidden = formResponse?.hidden ?? {};
  return SECTIONS.map((section) => ({
    title: section.title,
    rows: section.refs.flatMap((ref): AnswerRow[] => {
      if (hideFinancials && FINANCIAL_REFS.has(ref)) return [];
      const raw = HIDDEN_SHOWN.has(ref) ? (typeof hidden[ref] === 'string' ? hidden[ref].trim() : '') : answered[ref];
      if (!raw) return [];
      const link = LINKS[ref];
      if (!link) return [{ ref, title: LABELS[ref] ?? ref, value: raw }];
      const href = safeLink(raw, link.host);
      return href ? [{ ref, title: LABELS[ref] ?? ref, value: link.text, href }] : [];
    }),
  })).filter((section) => section.rows.length > 0);
}

export interface CardSummary {
  size: string | null;
  condition: string | null;
  wants: string | null;
  /** The stored price is the part exchange figure, which staff who cannot see money must not see. */
  priceIsMoneyAnswer: boolean;
  badges: string[];
  /** Set when the customer is trading something that is not a bike. */
  item: { title: string; value: number | null } | null;
}

/** What a submission card adds on top of the stored columns. */
export function cardSummary(formResponse: any, photoCount: number): CardSummary {
  const byRef = answersByRef(formResponse);
  const faults = byRef.faults ?? '';
  const badges: string[] = [];
  if (byRef.ownership === "It's on finance or a Cycle to Work scheme") badges.push('On finance');
  if (byRef.ownership === "I'm selling it for someone else" || byRef.ownership === "I'm trading it in for someone else") badges.push('Not the owner');
  if (faults.includes('Crashed or had a hard knock') || faults.includes('Frame cracked, repaired or resprayed')) badges.push('Crash or frame damage');
  if (byRef.photos_how === WHATSAPP_PHOTOS && photoCount === 0) badges.push('Photos coming on WhatsApp');

  let item: CardSummary['item'] = null;
  if (byRef.trade_type === OTHER_ITEM) {
    const firstLine = (byRef.item_detail ?? '').split('\n')[0].trim();
    const value = Number(byRef.item_value);
    item = {
      title: firstLine ? (firstLine.length > 60 ? `${firstLine.slice(0, 57)}…` : firstLine) : 'Car, watch or precious metals',
      value: Number.isFinite(value) && value > 0 ? value : null,
    };
  }
  return {
    size: byRef.frame_size || null,
    condition: byRef.condition ? byRef.condition.split(':')[0].trim() : null,
    wants: byRef.wanted_bike || null,
    priceIsMoneyAnswer: Boolean(byRef.trade_value) && !byRef.asking_price,
    badges,
    item,
  };
}

const BIKE_TYPE_WORDS: [RegExp, string][] = [
  [/electric|e-?bike/, 'electric'], [/gravel/, 'gravel'], [/cyclocross/, 'cyclocross'], [/triathlon|time trial/, 'tt'],
  [/full.?sus/, 'mtb_full_sus'], [/mountain|mtb|hardtail/, 'mtb_hardtail'], [/road/, 'road'], [/hybrid/, 'hybrid'], [/bmx/, 'bmx'],
  [/folding/, 'folding'], [/cargo/, 'cargo'], [/touring/, 'touring'], [/track/, 'track'], [/tandem/, 'tandem'], [/recumbent/, 'recumbent'],
  [/kids|child/, 'kids'], [/city|commut/, 'city'],
];
const CONDITION_WORDS: [RegExp, string][] = [[/^(like|as) new/, 'as_new'], [/^excellent/, 'excellent'], [/^good/, 'good'], [/^fair/, 'fair']];
const MATERIALS: [RegExp, string][] = [[/carbon/, 'Carbon'], [/alu|alloy/, 'Aluminium'], [/titanium/, 'Titanium'], [/chromoly|cro-?mo/, 'Chromoly'], [/steel/, 'Steel']];
const firstMatch = (text: string, table: [RegExp, string][]) => table.find(([pattern]) => pattern.test(text.toLowerCase()))?.[1] ?? null;

/**
 * The customer's own description of the bike, in the app's existing bike fields.
 * These are claims: nothing here marks the bike as inspected. "Mountain" becomes
 * hardtail because the form does not ask about rear suspension; "Needs repair" has
 * no matching app condition, so it is kept in the notes only.
 */
export function submissionBikeExtras(formResponse: any): Record<string, any> {
  const byRef = answersByRef(formResponse);
  const out: Record<string, any> = {};
  if (byRef.frame_size) out.size = byRef.frame_size;
  if (byRef.frame_colour) out.colour = byRef.frame_colour;
  if (byRef.frame_material) out.frame_material = firstMatch(byRef.frame_material, MATERIALS) ?? byRef.frame_material;
  if (byRef.bike_type) {
    const type = firstMatch(byRef.bike_type, BIKE_TYPE_WORDS);
    if (type) out.bike_type = type;
    if (type === 'electric') out.is_electric = true;
  }
  if (byRef.condition) {
    const condition = firstMatch(byRef.condition, CONDITION_WORDS);
    if (condition) out.condition = condition;
  }
  const notes = ([['Condition', byRef.condition], ['Faults', byRef.faults], ['More detail', byRef.faults_detail], ['Last service', byRef.last_service], ['Mileage', byRef.mileage], ['Changes or upgrades', byRef.upgrades]] as [string, string | undefined][])
    .filter(([label, value]) => value && (label !== 'Condition' || !out.condition))
    .map(([label, value]) => `${label}: ${value}`);
  if (notes.length) out.condition_notes = `Customer's description (not inspected)\n${notes.join('\n')}`;
  if (byRef.included) out.accessories_included = byRef.included;

  const spec: Record<string, Record<string, string>> = {};
  if (byRef.groupset || byRef.power_meter === 'Yes') {
    spec.drivetrain = { ...(byRef.groupset ? { groupset: byRef.groupset } : {}), ...(byRef.power_meter === 'Yes' ? { power_meter: 'Yes' } : {}) };
  }
  if (byRef.wheels) spec.wheels = { wheelset: byRef.wheels };
  if (Object.keys(spec).length) out.spec_values = spec;
  return out;
}

/** A staff-chosen catalogue match wins wherever it has a value; the customer's answers fill the rest. */
export function mergeBikeDetails(customer: Record<string, any>, chosen: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = { ...customer };
  for (const [key, value] of Object.entries(chosen)) {
    if (key === 'spec_values') continue;
    if (value !== null && value !== undefined && value !== '') out[key] = value;
    else if (!(key in out)) out[key] = value;
  }
  const a = customer.spec_values ?? {};
  const b = chosen.spec_values ?? {};
  const sections = new Set([...Object.keys(a), ...Object.keys(b)]);
  if (sections.size) {
    out.spec_values = {};
    for (const section of sections) {
      const plain = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v);
      out.spec_values[section] = plain(a[section]) && plain(b[section]) ? { ...a[section], ...b[section] } : (b[section] ?? a[section]);
    }
  }
  return out;
}

/** The product handle from a link to one of our website's bikes, for matching against stock. */
export function websiteBikeHandle(bikeUrl: unknown): string | null {
  const href = safeLink(bikeUrl, LINKS.bike_url.host);
  const match = href ? new URL(href).pathname.match(/\/products\/([^/]+)/) : null;
  return match ? decodeURIComponent(match[1]).toLowerCase() : null;
}

/** Extra lines for the notification email. Callers must escape every value. */
export function submissionEmailDetails(formResponse: any): { partExchange: boolean; rows: [string, string][] } {
  const byRef = answersByRef(formResponse);
  const rows = ([
    ['Bike they want', byRef.wanted_bike], ['Size', byRef.frame_size], ['Condition', byRef.condition], ['Faults', byRef.faults],
    ['Ownership', byRef.ownership], ['Postcode', byRef.postcode], ['Contact by', byRef.contact_by],
  ] as [string, string | undefined][]).filter((row): row is [string, string] => Boolean(row[1]));
  return { partExchange: formResponse?.form_id === PART_EXCHANGE_FORM, rows };
}
