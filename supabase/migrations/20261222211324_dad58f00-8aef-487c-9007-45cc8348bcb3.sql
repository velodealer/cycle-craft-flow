DO $do$
DECLARE _def text; _new text;
BEGIN
  _def := pg_get_functiondef('public.record_stock_sale(jsonb)'::regprocedure);
  _new := replace(_def, 'IF jsonb_array_length(_parts)+jsonb_array_length(_bikes)>20 THEN',
    E'IF _kind=''bike'' AND jsonb_array_length(_parts)>0 AND EXISTS (SELECT 1 FROM bikes b WHERE b.id=nullif(p->>''bike_id'','''')::uuid AND b.is_demo) THEN RAISE EXCEPTION ''The practice sale takes a bike in part exchange, not parts''; END IF;\n IF jsonb_array_length(_parts)+jsonb_array_length(_bikes)>20 THEN');
  IF _new = _def THEN RAISE EXCEPTION 'record_stock_sale patch failed'; END IF;
  EXECUTE _new;
END $do$;