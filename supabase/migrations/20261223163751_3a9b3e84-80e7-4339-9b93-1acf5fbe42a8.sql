DO $$
DECLARE
  _name text;
  _definition text;
  _bike_expression text;
BEGIN
  FOREACH _name IN ARRAY ARRAY['validate_bike_component_cost','save_bike_component_costs'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT _definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=_name;
    IF position(' FOR UPDATE' IN _definition)=0 THEN RAISE EXCEPTION 'Expected bike lock missing in %',_name; END IF;
    _bike_expression := CASE WHEN _name='validate_bike_component_cost' THEN 'NEW.bike_id' ELSE '_bike_id' END;
    _definition := replace(_definition,' FOR UPDATE','');
    _definition := replace(_definition,E'BEGIN\n',E'BEGIN\n  PERFORM pg_advisory_xact_lock(hashtextextended('||_bike_expression||E'::text, 0));\n');
    EXECUTE _definition;
  END LOOP;
END;
$$;