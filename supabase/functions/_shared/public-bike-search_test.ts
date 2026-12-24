import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { allowedSearchOrigin, handlePublicBikeSearch, parseSearchQuery, type SearchDeps, toPublicItem } from './public-bike-search.ts';

const bike = {
  id: 'trek-madone-sl-6-2022', maker: 'Trek', family: 'Madone', model: 'Madone SL 6', year: 2022,
  category: 'road', subcategory: 'race', isEbike: false, thumbnailUrl: 'https://img/x.jpg', url: 'https://99spokes.com/bikes/trek/2022/madone-sl-6',
  prices: [{ amount: 4000 }], colors: [{ name: 'Red' }],
  components: { rearDerailleur: { maker: 'Shimano', model: 'Ultegra' }, rims: { maker: 'Bontrager', model: 'Aeolus' }, brakes: { kind: 'hydraulicDisc' }, frame: { material: 'carbon' } },
  sizes: [{ name: '54' }, { name: '56' }],
};

function deps(over: Partial<SearchDeps> = {}) {
  const calls: string[] = [];
  const d: SearchDeps = {
    allowVisitor: () => Promise.resolve(true),
    allowUpstream: () => Promise.resolve(true),
    cacheGet: () => Promise.resolve(null),
    cachePut: () => Promise.resolve(),
    search: (q) => { calls.push(q); return Promise.resolve([bike]); },
    ...over,
  };
  return { d, calls };
}
const get = (q: string, origin: string | null = 'https://www.broximo.co.uk') =>
  new Request(`https://x/functions/v1/public-bike-search?q=${encodeURIComponent(q)}`, { headers: origin ? { Origin: origin } : {} });

Deno.test('maps a 99spokes bike to the public fields only', () => {
  assertEquals(toPublicItem(bike), {
    id: 'trek-madone-sl-6-2022', maker: 'Trek', model: 'Madone SL 6', year: 2022, type: 'road', isEbike: false,
    thumbnail: 'https://img/x.jpg', groupset: 'Shimano Ultegra', wheels: 'Bontrager Aeolus', brakes: 'Disc', material: 'Carbon',
    sizes: ['54', '56'], url: 'https://99spokes.com/bikes/trek/2022/madone-sl-6',
  });
});

Deno.test('adds the family when the model lacks it and never guesses missing details', () => {
  const item = toPublicItem({ maker: 'Trek', family: 'Domane', model: 'SL 6', category: 'urban', components: { brakes: { kind: 'coaster' }, frame: { material: 'magnesium' } } });
  assertEquals([item.model, item.type, item.brakes, item.material, item.groupset, item.thumbnail, item.sizes], ['Domane SL 6', 'other', null, null, null, null, []]);
  assertEquals(toPublicItem({ subcategory: 'triathlon', category: 'road', components: { brakes: { kind: 'rim' } } }).type, 'tt');
  assertEquals(toPublicItem({ subcategory: 'gravel', isEbike: true }).type, 'electric');
  assertEquals(toPublicItem({ category: 'mountain', components: { brakes: { kind: 'rim' }, frame: { material: 'aluminum' } } }).material, 'Aluminium');
});

Deno.test('query must be 3 to 80 characters after trimming', () => {
  assertEquals(parseSearchQuery('  ab '), null);
  assertEquals(parseSearchQuery(null), null);
  assertEquals(parseSearchQuery('x'.repeat(81)), null);
  assertEquals(parseSearchQuery('  trek   madone '), 'trek madone');
});

Deno.test('only the two Broximo origins are allowed', async () => {
  assertEquals(allowedSearchOrigin('https://broximo.co.uk'), 'https://broximo.co.uk');
  assertEquals(allowedSearchOrigin('https://evil.broximo.co.uk'), null);
  assertEquals(allowedSearchOrigin('http://www.broximo.co.uk'), null);
  for (const origin of [null, 'https://example.com']) {
    const { d, calls } = deps();
    const res = await handlePublicBikeSearch(get('trek madone', origin), d);
    assertEquals([res.status, res.headers.get('Access-Control-Allow-Origin'), calls.length], [403, null, 0]);
  }
  const res = await handlePublicBikeSearch(get('trek madone'), deps().d);
  assertEquals([res.status, res.headers.get('Access-Control-Allow-Origin'), res.headers.get('Vary')], [200, 'https://www.broximo.co.uk', 'Origin']);
  assertEquals(Object.keys(await res.json()), ['items', 'relaxed']);
});

Deno.test('bad input is 400 and never reaches the limiter or 99spokes', async () => {
  let limited = 0;
  const { d, calls } = deps({ allowVisitor: () => { limited++; return Promise.resolve(true); } });
  assertEquals((await handlePublicBikeSearch(get('ab'), d)).status, 400);
  assertEquals([limited, calls.length], [0, 0]);
});

Deno.test('a failing limiter refuses the request without calling 99spokes', async () => {
  const { d, calls } = deps({ allowVisitor: () => Promise.reject(new Error('db down')) });
  const res = await handlePublicBikeSearch(get('trek madone'), d);
  assertEquals([res.status, calls.length], [503, 0]);
  assertEquals(await res.json(), { error: 'Search is temporarily unavailable' });
});

Deno.test('over the limit is 429; a failing or spent upstream budget never calls 99spokes', async () => {
  const over = deps({ allowVisitor: () => Promise.resolve(false) });
  assertEquals([(await handlePublicBikeSearch(get('trek madone'), over.d)).status, over.calls.length], [429, 0]);
  const spent = deps({ allowUpstream: () => Promise.resolve(false) });
  assertEquals([(await handlePublicBikeSearch(get('trek madone'), spent.d)).status, spent.calls.length], [429, 0]);
  const broken = deps({ allowUpstream: () => Promise.reject(new Error('db down')) });
  assertEquals([(await handlePublicBikeSearch(get('trek madone'), broken.d)).status, broken.calls.length], [503, 0]);
});

Deno.test('at most 3 upstream attempts, cached answers cost nothing, upstream details stay private', async () => {
  const none = deps({ search: (q) => { none.calls.push(q); return Promise.resolve([]); } });
  const res = await handlePublicBikeSearch(get('trek madone sl 6 disc ultegra red 56'), none.d);
  assertEquals([res.status, none.calls.length], [200, 3]);
  assertEquals(await res.json(), { items: [], relaxed: true });

  const cached = deps({ cacheGet: (k) => Promise.resolve(k === 'trek madone' ? { items: [], relaxed: false } : null) });
  await handlePublicBikeSearch(get('Trek  Madone'), cached.d);
  assertEquals(cached.calls.length, 0);

  const failing = deps({ search: () => Promise.reject(Object.assign(new Error('99spokes request failed'), { details: 'secret upstream body' })) });
  const bad = await handlePublicBikeSearch(get('trek madone'), failing.d);
  assertEquals([bad.status, await bad.json()], [503, { error: 'Search is temporarily unavailable' }]);
});
