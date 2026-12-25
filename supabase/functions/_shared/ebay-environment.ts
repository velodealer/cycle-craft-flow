/** Reject test connections, including callbacks from previously issued sandbox links. */
export function liveEbayEnvironment(environment: unknown): 'production' {
  if (environment !== undefined && environment !== 'production') {
    throw new Error('Sandbox eBay connections are no longer supported. Connect your live eBay account.');
  }
  return 'production';
}