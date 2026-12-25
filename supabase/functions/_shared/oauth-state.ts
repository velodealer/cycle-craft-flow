// Signed, expiring OAuth state. It carries which dealership started a connection,
// so the provider's reply can only ever be saved against that dealership.
const b64u = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
}

export async function signState(secret: string, payload: Record<string, unknown>, ttlMs = 30 * 60 * 1000, now = Date.now()): Promise<string> {
  if (!secret) throw new Error('Connection secret is not configured');
  const body = b64u(new TextEncoder().encode(JSON.stringify({ ...payload, e: now + ttlMs, n: crypto.randomUUID() })));
  return `${body}.${await hmac(secret, body)}`;
}

/** Returns the signed payload when the state is genuine and unexpired, else null. */
export async function verifyState<T = Record<string, unknown>>(secret: string, state: string | null, now = Date.now()): Promise<T | null> {
  if (!state || !secret) return null;
  const [body, sig] = state.split('.');
  if (!body || !sig) return null;
  const expected = await hmac(secret, body);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
    if (typeof p.e !== 'number' || p.e < now) return null;
    return p as T;
  } catch {
    return null;
  }
}
