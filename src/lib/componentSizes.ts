export const COMPONENT_SIZE_FIELDS: Record<string, { key: string; label: string; number?: boolean; integer?: boolean; placeholder: string }[]> = {
  crank: [
    { key: 'crank_length_mm', label: 'Crank length (mm)', number: true, placeholder: '172.5' },
    { key: 'chainring', label: 'Chainring teeth', placeholder: '46/33T' },
  ],
  chain: [
    { key: 'links', label: 'Chain length (links)', number: true, integer: true, placeholder: '114' },
    { key: 'speeds', label: 'Chain speeds', number: true, integer: true, placeholder: '12' },
  ],
  cassette: [
    { key: 'gear_range', label: 'Cassette range', placeholder: '10-36T' },
    { key: 'speeds', label: 'Cassette speeds', number: true, integer: true, placeholder: '12' },
  ],
};

export function componentSizeValues(slot: string, attributes: Record<string, unknown> | null, description?: string | null): Record<string, string> {
  const text = description || '';
  const inferred: Record<string, unknown> = {
    crank_length_mm: text.match(/\b(\d{3}(?:\.\d+)?)\s*mm\b/i)?.[1],
    chainring: text.match(/\b(\d{2})\s*[-/]\s*(\d{2})\s*T\b/i)?.[0],
    gear_range: text.match(/\b\d{1,2}\s*[-–]\s*\d{2}\s*T\b/i)?.[0],
    links: text.match(/\b(\d{2,3})\s*links\b/i)?.[1],
    speeds: text.match(/\b(\d{1,2})\s*[- ]?speed\b/i)?.[1],
  };
  return Object.fromEntries((COMPONENT_SIZE_FIELDS[slot] || []).map(({ key }) => {
    const value = attributes && Object.prototype.hasOwnProperty.call(attributes, key) ? attributes[key] : inferred[key];
    return [key, value == null ? '' : String(value)];
  }));
}

export function componentSizeAttributes(slot: string, values: Record<string, string>, attributes: Record<string, unknown> | null) {
  const next = { ...attributes };
  for (const field of COMPONENT_SIZE_FIELDS[slot] || []) {
    const value = (values[field.key] || '').trim();
    if (value.length > 100 || (value && field.number && (!Number.isFinite(Number(value)) || Number(value) <= 0 || (field.integer && !Number.isInteger(Number(value)))))) {
      throw new Error(`Enter a valid ${field.label.toLowerCase()}.`);
    }
    // Null suppresses the catalogue fallback when a size is deliberately cleared.
    next[field.key] = value ? (field.number ? Number(value) : value) : null;
  }
  return next;
}