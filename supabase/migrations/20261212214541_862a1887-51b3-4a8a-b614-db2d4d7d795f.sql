DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.record_bike_sale(jsonb)'::regprocedure);
  previous text := '_pxval IS NULL OR _pxval <= 0 OR _pxval::text';
  replacement text := '_pxval IS NULL OR round(_pxval,2) <= 0 OR _pxval::text';
BEGIN
  IF position(previous IN definition) = 0 THEN RAISE EXCEPTION 'Expected part exchange validation was not found'; END IF;
  EXECUTE replace(definition, previous, replacement);
END $migration$;