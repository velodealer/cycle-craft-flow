CREATE TABLE public.ebay_price_lookups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  marketplace_id text NOT NULL,
  query_key text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ebay_price_lookups_cache_idx ON public.ebay_price_lookups (marketplace_id, query_key, created_at DESC);
CREATE INDEX ebay_price_lookups_business_idx ON public.ebay_price_lookups (business_id, created_at);
GRANT ALL ON public.ebay_price_lookups TO service_role;
ALTER TABLE public.ebay_price_lookups ENABLE ROW LEVEL SECURITY;
-- Service-role only (no grant to signed-in users); the restrictive policy keeps the dealership rule if a grant is ever added.
CREATE POLICY tenant_scope ON public.ebay_price_lookups AS RESTRICTIVE FOR ALL TO authenticated
  USING (business_id = (SELECT public.current_business_id()))
  WITH CHECK (business_id = (SELECT public.current_business_id()));