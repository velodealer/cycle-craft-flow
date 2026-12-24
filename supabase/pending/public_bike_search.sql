-- Public bike search: 24-hour result cache and rate limits.
-- NOT applied from the draft. Run this as a migration from the main project after accepting.

CREATE TABLE public.public_bike_search_cache (
  query text PRIMARY KEY,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.public_bike_search_cache FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.public_bike_search_cache TO service_role;
ALTER TABLE public.public_bike_search_cache ENABLE ROW LEVEL SECURITY;

-- One counter per key and time bucket. Keys: 'm:<visitor hash>' (per minute),
-- 'd:<visitor hash>' (per day), 'upstream' (paid calls per day). Never a raw IP.
CREATE TABLE public.public_bike_search_usage (
  key text NOT NULL,
  bucket timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (key, bucket)
);
CREATE INDEX public_bike_search_usage_bucket_idx ON public.public_bike_search_usage (bucket);
REVOKE ALL ON public.public_bike_search_usage FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.public_bike_search_usage TO service_role;
ALTER TABLE public.public_bike_search_usage ENABLE ROW LEVEL SECURITY;

-- No policies on either table: only the service role (which bypasses RLS) can read or write.

-- Counts one search for a visitor; false when over 20 a minute or 150 a day.
-- The upserts take row locks, so concurrent requests cannot both slip under a limit.
CREATE FUNCTION public.public_bike_search_allow(_visitor text)
RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
DECLARE per_minute integer; per_day integer;
BEGIN
  DELETE FROM public_bike_search_usage WHERE bucket < now() - interval '2 days';
  DELETE FROM public_bike_search_cache WHERE created_at < now() - interval '24 hours';

  INSERT INTO public_bike_search_usage AS u (key, bucket) VALUES ('m:' || _visitor, date_trunc('minute', now()))
  ON CONFLICT (key, bucket) DO UPDATE SET count = u.count + 1 RETURNING u.count INTO per_minute;
  INSERT INTO public_bike_search_usage AS u (key, bucket) VALUES ('d:' || _visitor, date_trunc('day', now()))
  ON CONFLICT (key, bucket) DO UPDATE SET count = u.count + 1 RETURNING u.count INTO per_day;
  RETURN per_minute <= 20 AND per_day <= 150;
END $$;

-- Reserves one paid 99spokes call; false once 2,000 have been used today.
CREATE FUNCTION public.public_bike_search_reserve_upstream()
RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
DECLARE used integer;
BEGIN
  INSERT INTO public_bike_search_usage AS u (key, bucket) VALUES ('upstream', date_trunc('day', now()))
  ON CONFLICT (key, bucket) DO UPDATE SET count = u.count + 1 WHERE u.count < 2000 RETURNING u.count INTO used;
  RETURN used IS NOT NULL;
END $$;

REVOKE ALL ON FUNCTION public.public_bike_search_allow(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.public_bike_search_reserve_upstream() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_bike_search_allow(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.public_bike_search_reserve_upstream() TO service_role;
