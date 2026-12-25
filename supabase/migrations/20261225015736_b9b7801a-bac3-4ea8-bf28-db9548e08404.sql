ALTER TABLE public.bike_components
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS weight_g numeric,
  ADD COLUMN IF NOT EXISTS spec_frozen boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.bike_components.spec_frozen IS 'true: the bike shows only its own brand/model/mpn/description/weight/attributes, never the library component''s';