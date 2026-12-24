// Public bike name search for the dealer's website. No sign-in: the origin list,
// database rate limits and 24-hour cache in _shared/public-bike-search.ts protect the paid API.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handlePublicBikeSearch, RESULT_LIMIT } from '../_shared/public-bike-search.ts';
import { spokes } from '../_shared/spokes-api.ts';

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supabase = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY);
const CACHE_MS = 24 * 60 * 60 * 1000;

// Salted with a server-only secret so stored visitor ids cannot be turned back into IP addresses.
async function visitorHash(ip: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SERVICE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function allow(fn: string, args?: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data === true;
}

Deno.serve((req) =>
  handlePublicBikeSearch(req, {
    allowVisitor: async (ip) => allow('public_bike_search_allow', { _visitor: await visitorHash(ip) }),
    allowUpstream: () => {
      if (!Deno.env.get('NINETYNINE_SPOKES_API_KEY')) throw new Error('NINETYNINE_SPOKES_API_KEY is not set');
      return allow('public_bike_search_reserve_upstream');
    },
    cacheGet: async (key) => {
      const { data, error } = await supabase
        .from('public_bike_search_cache')
        .select('result')
        .eq('query', key)
        .gt('created_at', new Date(Date.now() - CACHE_MS).toISOString())
        .maybeSingle();
      if (error) throw error;
      return data?.result ?? null;
    },
    cachePut: async (key, value) => {
      const { error } = await supabase
        .from('public_bike_search_cache')
        .upsert({ query: key, result: value, created_at: new Date().toISOString() });
      if (error) throw error;
    },
    search: async (q) => {
      const params = new URLSearchParams({ q, queryMode: 'prefix', limit: String(RESULT_LIMIT), include: 'thumbnailUrl,components,sizes' });
      return ((await spokes(`/bikes?${params}`))?.items ?? []) as any[];
    },
  })
);
