DO $$ DECLARE _sql text; BEGIN
 SELECT pg_get_functiondef('public.record_stock_sale(jsonb)'::regprocedure) INTO _sql;
 _sql:=replace(_sql,'_delivery numeric := 0;','_delivery numeric := 0; _position integer := 0;');
 _sql:=replace(_sql,'  _id:=_bikeids[(SELECT ordinality::integer FROM jsonb_array_elements(_bikes) WITH ORDINALITY AS x(value,ordinality) WHERE value=_e LIMIT 1)];',E'  _position:=_position+1;\n  _id:=_bikeids[_position];');
 EXECUTE _sql;
END $$;