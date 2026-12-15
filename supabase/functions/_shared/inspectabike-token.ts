// Pure rules for reusing and rotating a dealer's InspectABike sign-in.
// InspectABike refresh tokens are single-use, so two requests renewing at the
// same moment must not make the loser disconnect the dealer.

export interface TokenState {
  access_token: string | null;
  refresh_token: string | null;
  access_token_expires_at: string | null;
}

/** True when the stored access token can still be used for at least `marginMs`. */
export function tokenStillValid(row: TokenState | null | undefined, now: number, marginMs = 60_000): boolean {
  if (!row?.access_token || !row.access_token_expires_at) return false;
  const expiresAt = Date.parse(row.access_token_expires_at);
  return Number.isFinite(expiresAt) && expiresAt - now > marginMs;
}

/** True when another request already renewed the sign-in we tried to renew. */
export function renewedElsewhere(
  attempted: TokenState,
  latest: TokenState | null | undefined,
  now: number,
): boolean {
  return !!latest?.refresh_token
    && latest.refresh_token !== attempted.refresh_token
    && tokenStillValid(latest, now, 10_000);
}
