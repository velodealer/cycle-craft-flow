export interface DeliveryAddress {
  street: string;
  city: string;
  postcode: string;
  country: string;
}

const COUNTRIES = new Set([
  'uk', 'u.k.', 'united kingdom', 'great britain', 'england', 'scotland', 'wales', 'northern ireland',
  'ireland', 'republic of ireland', 'france', 'germany', 'spain', 'italy', 'portugal', 'netherlands',
  'belgium', 'luxembourg', 'switzerland', 'austria', 'denmark', 'sweden', 'norway', 'finland', 'poland',
  'usa', 'u.s.a.', 'united states', 'united states of america', 'canada', 'australia', 'new zealand',
  'united arab emirates', 'uae', 'qatar', 'saudi arabia', 'japan', 'singapore', 'hong kong',
]);

/** Reads the newline/comma address saved on an external customer into courier fields. */
export function parseCustomerAddress(address?: string | null, fallbackCountry = 'UK'): DeliveryAddress {
  const parts = String(address ?? '').split(/\n|,/).map((part) => part.trim()).filter(Boolean);
  let country = fallbackCountry;
  if (parts.length > 1 && COUNTRIES.has(parts[parts.length - 1].toLowerCase())) {
    country = parts.pop() as string;
  }
  const postcode = parts.length >= 2 ? parts.pop() as string : '';
  const city = parts.length >= 2 ? parts.pop() as string : '';
  return { street: parts.join(', '), city, postcode, country };
}

export function addressLines(fields: { line1?: string; line2?: string; city?: string; postcode?: string; country?: string }) {
  return [fields.line1, fields.line2, fields.city, fields.postcode, fields.country]
    .map((value) => String(value ?? '').trim()).filter(Boolean).join('\n');
}
