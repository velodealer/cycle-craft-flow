// Public, read-only bike search for the dealer's own website. Pure: every outside
// call (limiter, cache, 99spokes) is injected so the rules are tested as they run.
import { partLabel, searchAttempts } from './spokes-api.ts';

export const ALLOWED_ORIGINS = ['https://www.broximo.co.uk', 'https://broximo.co.uk'];
export const RESULT_LIMIT = 12;
export const MAX_ATTEMPTS = 3;

export function allowedSearchOrigin(origin: string | null): string | null {
  return origin && ALLOWED_ORIGINS.includes(origin) ? origin : null;
}

/** Trimmed query, or null when it is not 3 to 80 characters. */
export function parseSearchQuery(raw: string | null): string | null {
  const q = (raw ?? '').trim().replace(/\s+/g, ' ');
  return q.length >= 3 && q.length <= 80 ? q : null;
}

const MATERIALS: Record<string, string> = { carbon: 'Carbon', aluminum: 'Aluminium', aluminium: 'Aluminium', steel: 'Steel', titanium: 'Titanium' };

function bikeType(b: any): string {
  if (b?.isEbike) return 'electric';
  if (b?.subcategory === 'gravel') return 'gravel';
  if (b?.subcategory === 'cyclocross') return 'cyclocross';
  if (b?.subcategory === 'triathlon') return 'tt';
  if (b?.category === 'mountain') return 'mountain';
  if (b?.category === 'road') return 'road';
  return 'other';
}

/** The only fields a website visitor ever receives; anything 99spokes lacks is null. */
export function toPublicItem(b: any) {
  const c = b?.components ?? {};
  const family = String(b?.family ?? '').trim();
  const model = String(b?.model ?? '').trim();
  const kind = String(c.brakes?.kind ?? '');
  return {
    id: b?.id ?? null,
    maker: b?.maker ?? null,
    model: (!family || model.toLowerCase().startsWith(family.toLowerCase() + ' ') ? model : `${family} ${model}`.trim()) || null,
    year: b?.year ?? null,
    type: bikeType(b),
    isEbike: !!b?.isEbike,
    thumbnail: b?.thumbnailUrl ?? null,
    groupset: partLabel(c.rearDerailleur) ?? partLabel(c.shifters),
    wheels: partLabel(c.rims),
    brakes: /disc/i.test(kind) ? 'Disc' : /rim/i.test(kind) ? 'Rim' : null,
    material: MATERIALS[String(c.frame?.material ?? '').toLowerCase()] ?? null,
    sizes: Array.isArray(b?.sizes) ? b.sizes.map((s: any) => String(s?.name ?? '').trim()).filter(Boolean) : [],
    url: b?.url ?? null,
  };
}

export interface SearchDeps {
  /** Counts this search against the visitor's limits; false when over. Throws if the limiter is down. */
  allowVisitor(visitorIp: string): Promise<boolean>;
  /** Reserves one paid upstream call from the daily total; false when spent. */
  allowUpstream(): Promise<boolean>;
  cacheGet(key: string): Promise<unknown | null>;
  cachePut(key: string, value: unknown): Promise<void>;
  /** One 99spokes search, returning its raw items. */
  search(q: string): Promise<any[]>;
}

export async function handlePublicBikeSearch(req: Request, deps: SearchDeps): Promise<Response> {
  const origin = allowedSearchOrigin(req.headers.get('Origin'));
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        'Content-Type': 'application/json',
        Vary: 'Origin',
        ...(origin ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, OPTIONS' } : {}),
      },
    });

  if (!origin) return reply({ error: 'Not allowed' }, 403);
  if (req.method === 'OPTIONS') return reply({});
  if (req.method !== 'GET') return reply({ error: 'Method not allowed' }, 405);

  const q = parseSearchQuery(new URL(req.url).searchParams.get('q'));
  if (!q) return reply({ error: 'Search must be between 3 and 80 characters' }, 400);

  try {
    // cf-connecting-ip is set by the platform edge; a visitor cannot forge it the way they can prepend x-forwarded-for.
    const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
    if (!(await deps.allowVisitor(ip))) return reply({ error: 'Too many searches, please try again later' }, 429);
  } catch (err) {
    // Fail closed: without a working limiter the paid API is never called.
    console.error('public-bike-search: limiter failed', err);
    return reply({ error: 'Search is temporarily unavailable' }, 503);
  }

  try {
    const key = q.toLowerCase();
    const cached = await deps.cacheGet(key).catch((err) => {
      console.error('public-bike-search: cache read failed', err);
      return null;
    });
    if (cached) return reply(cached);

    let items: any[] = [];
    let used = q;
    for (const attempt of searchAttempts(q).slice(0, MAX_ATTEMPTS)) {
      if (!(await deps.allowUpstream())) return reply({ error: 'Too many searches, please try again later' }, 429);
      items = await deps.search(attempt);
      used = attempt;
      if (items.length) break;
    }
    const result = { items: items.slice(0, RESULT_LIMIT).map(toPublicItem), relaxed: used !== q };
    await deps.cachePut(key, result).catch((err) => console.error('public-bike-search: cache write failed', err));
    return reply(result);
  } catch (err) {
    console.error('public-bike-search: search failed', err);
    return reply({ error: 'Search is temporarily unavailable' }, 503);
  }
}
