// 99spokes helpers shared by spokes-lookup (signed-in staff) and public-bike-search.
const API_BASE = 'https://api.99spokes.com/v1';

export function partLabel(part: any): string | null {
  if (!part) return null;
  const label = [part.maker, part.model].filter(Boolean).join(' ').trim();
  return label || part.display || part.description || null;
}

// Words that never appear in 99spokes bike names.
const COLOURS = new Set(['grey','gray','black','white','red','blue','green','yellow','orange','pink','purple','silver','gold','matt','matte','gloss','glossy','raw','navy','teal','olive','sand','stealth','colour','color','bronze','copper','chrome','brown','beige','cream','mint','khaki']);
const SIZE_RE = /^(xxs|xs|s|m|l|xl|xxl|\d{2}(\.\d)?cm|\d{2}("|in|inch)?|size)$/i;
const CODE_MAP: [RegExp, string][] = [
  [/^(rd-|st-|fd-|fc-|cs-|br-)?r9\d{3}$/i, 'Dura-Ace'],
  [/^(rd-|st-|fd-|fc-|cs-|br-)?r8\d{3}$/i, 'Ultegra'],
  [/^(rd-|st-|fd-|fc-|cs-|br-)?r7\d{3}$/i, '105'],
  [/^(rd-|st-|fd-|fc-|cs-|br-)?r[3-4]\d{3}$/i, ''],
  [/^(rd-|st-|fd-|fc-|cs-|br-)?r2\d{3}$/i, 'Claris'],
  [/^grx\d*$/i, 'GRX'],
  [/^(rd-|st-)?rx\d{3}$/i, 'GRX'],
  [/^(rd-|st-)?m9\d{3}$/i, 'XTR'],
  [/^(rd-|st-)?m8\d{3}$/i, 'XT'],
  [/^(rd-|st-)?m7\d{3}$/i, 'SLX'],
  [/^(rd-|st-)?m6\d{3}$/i, 'Deore'],
];

export function normaliseQuery(q: string) {
  const dropped: string[] = [];
  const out: string[] = [];
  const have = new Set(q.toLowerCase().split(/\s+/));
  for (const w of q.split(/\s+/).filter(Boolean)) {
    const lw = w.toLowerCase().replace(/[(),]/g, '');
    if (COLOURS.has(lw) || SIZE_RE.test(lw)) { dropped.push(w); continue; }
    const hit = CODE_MAP.find(([re]) => re.test(lw));
    if (hit) {
      dropped.push(w);
      if (hit[1] && !have.has(hit[1].toLowerCase()) && !out.includes(hit[1])) out.push(hit[1]);
      continue;
    }
    out.push(w);
  }
  return { cleaned: out.join(' '), dropped };
}

/** The original query, its cleaned form, then progressively shorter versions. */
export function searchAttempts(query: string): string[] {
  const { cleaned } = normaliseQuery(query);
  const attempts = [query];
  if (cleaned && cleaned.toLowerCase() !== query.toLowerCase()) attempts.push(cleaned);
  const tokens = (cleaned || query).split(/\s+/).filter(Boolean);
  for (let n = tokens.length - 1; n >= 2; n--) attempts.push(tokens.slice(0, n).join(' '));
  return [...new Set(attempts)];
}

export async function spokes(path: string) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${Deno.env.get('NINETYNINE_SPOKES_API_KEY')}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const details = await res.text();
    console.error(`99spokes request failed [${res.status}] ${path}: ${details}`);
    throw Object.assign(new Error('99spokes request failed'), { status: res.status, details });
  }
  return await res.json();
}
