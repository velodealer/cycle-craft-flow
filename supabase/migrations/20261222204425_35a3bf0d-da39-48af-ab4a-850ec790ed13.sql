ALTER TABLE public.bikes ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE public.invoices ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE public.external_owners ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
CREATE INDEX bikes_demo_idx ON public.bikes (business_id) WHERE is_demo;
CREATE INDEX invoices_demo_idx ON public.invoices (business_id) WHERE is_demo;

-- Bikes: who may create a demo bike, and what a demo bike may never become.
CREATE OR REPLACE FUNCTION public.guard_demo_bike() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.is_demo IS DISTINCT FROM OLD.is_demo THEN
    RAISE EXCEPTION 'A bike cannot be switched to or from a demo bike';
  END IF;
  IF NOT NEW.is_demo THEN RETURN NEW; END IF;
  IF NEW.source::text <> 'owned' OR NEW.investor_id IS NOT NULL THEN
    RAISE EXCEPTION 'A demo bike must be owned by the dealership';
  END IF;
  IF NEW.shopify_manual_listed_at IS NOT NULL THEN
    RAISE EXCEPTION 'A demo bike cannot be listed for sale';
  END IF;
  IF TG_OP = 'INSERT' AND coalesce(current_setting('app.demo_sale', true), '') <> '1' THEN
    IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN
      RAISE EXCEPTION 'Only an owner or admin can add the demo bike';
    END IF;
    IF EXISTS (SELECT 1 FROM public.bikes b WHERE b.business_id = NEW.business_id AND b.is_demo AND b.acquired_via IS DISTINCT FROM 'part_exchange') THEN
      RAISE EXCEPTION 'This dealership already has a demo bike';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_demo_bike() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_guard_demo_bike BEFORE INSERT OR UPDATE ON public.bikes
  FOR EACH ROW EXECUTE FUNCTION public.guard_demo_bike();

-- Invoices: the demo mark follows the bike, and demo invoices never use a real number.
CREATE OR REPLACE FUNCTION public.guard_demo_invoice() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.is_demo IS DISTINCT FROM OLD.is_demo OR (OLD.is_demo AND NEW.bike_id IS DISTINCT FROM OLD.bike_id) THEN
      RAISE EXCEPTION 'An invoice cannot be switched to or from a demo invoice';
    END IF;
    IF NEW.is_demo AND NEW.invoice_number NOT LIKE 'DEMO-%' THEN RAISE EXCEPTION 'A demo invoice keeps its DEMO number'; END IF;
    RETURN NEW;
  END IF;
  NEW.is_demo := coalesce((SELECT b.is_demo FROM public.bikes b WHERE b.id = NEW.bike_id), false);
  IF NEW.is_demo AND NEW.invoice_number NOT LIKE 'DEMO-%' THEN
    RAISE EXCEPTION 'A demo bike can only have a practice invoice';
  END IF;
  IF NOT NEW.is_demo AND NEW.invoice_number LIKE 'DEMO-%' THEN
    RAISE EXCEPTION 'DEMO invoice numbers are reserved for the demo bike';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_demo_invoice() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_guard_demo_invoice BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.guard_demo_invoice();

-- Customers: a demo customer is only ever created by a demo sale.
CREATE OR REPLACE FUNCTION public.guard_demo_customer() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.is_demo IS DISTINCT FROM OLD.is_demo THEN RAISE EXCEPTION 'A contact cannot be switched to or from a demo contact'; END IF;
  ELSIF NEW.is_demo AND coalesce(current_setting('app.demo_sale', true), '') <> '1' THEN
    RAISE EXCEPTION 'A demo contact is only created by the practice sale';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_demo_customer() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_guard_demo_customer BEFORE INSERT OR UPDATE ON public.external_owners
  FOR EACH ROW EXECUTE FUNCTION public.guard_demo_customer();

-- Nothing that leads to an outside service may be recorded against a demo bike.
CREATE OR REPLACE FUNCTION public.block_demo_bike_rows() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.bikes b WHERE b.id = NEW.bike_id AND b.is_demo) THEN
    RAISE EXCEPTION 'Demo bikes cannot be listed, booked with a courier or put on consignment';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.block_demo_bike_rows() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER block_demo_bike_rows BEFORE INSERT OR UPDATE ON public.ebay_listings FOR EACH ROW EXECUTE FUNCTION public.block_demo_bike_rows();
CREATE TRIGGER block_demo_bike_rows BEFORE INSERT OR UPDATE ON public.shopify_listings FOR EACH ROW EXECUTE FUNCTION public.block_demo_bike_rows();
CREATE TRIGGER block_demo_bike_rows BEFORE INSERT OR UPDATE ON public.squarespace_listings FOR EACH ROW EXECUTE FUNCTION public.block_demo_bike_rows();
CREATE TRIGGER block_demo_bike_rows BEFORE INSERT OR UPDATE ON public.bike_collections FOR EACH ROW EXECUTE FUNCTION public.block_demo_bike_rows();
CREATE TRIGGER block_demo_bike_rows BEFORE INSERT OR UPDATE ON public.consignment_agreements FOR EACH ROW EXECUTE FUNCTION public.block_demo_bike_rows();

-- Patch existing functions in place so their current logic is kept exactly.
DO $do$
DECLARE _def text; _new text;
BEGIN
  -- Staff time: skip demo bikes.
  _def := pg_get_functiondef('public.record_stage_time()'::regprocedure);
  _new := regexp_replace(_def, E'\nBEGIN\n', E'\nBEGIN\n  IF NEW.is_demo THEN RETURN NEW; END IF;\n');
  IF _new = _def THEN RAISE EXCEPTION 'record_stage_time patch failed'; END IF;
  EXECUTE _new;

  _def := pg_get_functiondef('public.record_photo_time()'::regprocedure);
  _new := regexp_replace(_def, E'\nBEGIN\n', E'\nBEGIN\n  IF EXISTS (SELECT 1 FROM public.bikes WHERE id = NEW.bike_id AND is_demo) THEN RETURN NEW; END IF;\n');
  IF _new = _def THEN RAISE EXCEPTION 'record_photo_time patch failed'; END IF;
  EXECUTE _new;

  _def := pg_get_functiondef('public.record_job_time()'::regprocedure);
  _new := regexp_replace(_def, E'\nBEGIN\n', E'\nBEGIN\n  IF EXISTS (SELECT 1 FROM public.bikes WHERE id = NEW.bike_id AND is_demo) THEN RETURN NEW; END IF;\n');
  IF _new = _def THEN RAISE EXCEPTION 'record_job_time patch failed'; END IF;
  EXECUTE _new;

  -- Unpaid invoice price updates: skip demo invoices.
  _def := pg_get_functiondef('public.enqueue_invoice_price_sync(uuid)'::regprocedure);
  _new := replace(_def, 'IF NOT FOUND OR _i.type', 'IF NOT FOUND OR _i.is_demo OR _i.type');
  IF _new = _def THEN RAISE EXCEPTION 'enqueue_invoice_price_sync patch failed'; END IF;
  EXECUTE _new;

  -- Sale: demo customer, DEMO number, demo part-exchange bike.
  _def := pg_get_functiondef('public.record_bike_sale(jsonb)'::regprocedure);
  _new := replace(_def, 'SELECT id, delivery_cost, condition_notes, source INTO _b', 'SELECT id, delivery_cost, condition_notes, source, is_demo INTO _b');
  IF _new = _def THEN RAISE EXCEPTION 'record_bike_sale patch 1 failed'; END IF; _def := _new;
  _new := replace(_def, E'  IF p ? ''new_customer'' AND',
    E'  IF _b.is_demo THEN\n    PERFORM set_config(''app.demo_sale'',''1'',true);\n    SELECT id INTO _cust FROM external_owners WHERE is_demo AND business_id = public.current_business_id() ORDER BY created_at LIMIT 1;\n    IF _cust IS NULL THEN INSERT INTO external_owners (name,is_demo) VALUES (''Demo customer'',true) RETURNING id INTO _cust; END IF;\n  END IF;\n  IF NOT _b.is_demo AND p ? ''new_customer'' AND');
  IF _new = _def THEN RAISE EXCEPTION 'record_bike_sale patch 2 failed'; END IF; _def := _new;
  _new := replace(_def, E'      UPDATE bikes SET purchase_price = _cval WHERE id = _px AND sold_at IS NULL',
    E'      IF (SELECT is_demo FROM bikes WHERE id = _px) IS DISTINCT FROM _b.is_demo THEN RAISE EXCEPTION ''Demo bikes and real bikes cannot be exchanged against each other''; END IF;\n      UPDATE bikes SET purchase_price = _cval WHERE id = _px AND sold_at IS NULL');
  IF _new = _def THEN RAISE EXCEPTION 'record_bike_sale patch 3 failed'; END IF; _def := _new;
  _new := regexp_replace(_def, 'intake_date,acquired_via,external_owner_id(\s*\) VALUES \()', 'intake_date,acquired_via,external_owner_id,is_demo\1');
  IF _new = _def THEN RAISE EXCEPTION 'record_bike_sale patch 4 failed'; END IF; _def := _new;
  _new := regexp_replace(_def, '''part_exchange'',_cust(\s*\) RETURNING id INTO _px;)', '''part_exchange'',_cust,_b.is_demo\1');
  IF _new = _def THEN RAISE EXCEPTION 'record_bike_sale patch 5 failed'; END IF; _def := _new;
  _new := replace(_def, '_num := public.next_invoice_number(NULL);',
    E'IF _b.is_demo THEN _num := ''DEMO-''||upper(substr(replace(gen_random_uuid()::text,''-'',''''),1,8)); ELSE _num := public.next_invoice_number(NULL); END IF;');
  IF _new = _def THEN RAISE EXCEPTION 'record_bike_sale patch 6 failed'; END IF;
  EXECUTE _new;
END $do$;

-- Walkthrough progress, kept inside the existing dealership setup record.
CREATE SCHEMA IF NOT EXISTS walkthrough_private;
REVOKE ALL ON SCHEMA walkthrough_private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA walkthrough_private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION walkthrough_private.save(_action text, _flag text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  _biz uuid := public.current_business_id();
  _key text; _val jsonb; _w jsonb; _owner boolean;
BEGIN
  IF auth.uid() IS NULL OR _biz IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  IF NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN
    RAISE EXCEPTION 'Only an owner or admin can run the walkthrough';
  END IF;
  _owner := public.has_any_role(ARRAY['owner']::public.user_role[]);
  _key := 'onboarding:' || _biz::text;
  PERFORM pg_advisory_xact_lock(hashtext(_key));
  SELECT value INTO _val FROM public.app_settings WHERE key = _key;
  _val := coalesce(_val, '{}'::jsonb);
  _w := _val->'walkthrough';

  IF _action = 'start_first' THEN
    IF NOT _owner THEN RAISE EXCEPTION 'Only the dealership owner starts the first walkthrough'; END IF;
    IF _w IS NOT NULL OR coalesce((_val->>'completed')::boolean, false) THEN RETURN _val; END IF;
    _w := jsonb_build_object('mode','first','started_by',auth.uid(),'started_at',now(),'flags','{}'::jsonb,'finished',false);
  ELSIF _action = 'start_replay' THEN
    IF _w IS NOT NULL AND _w->>'mode' = 'first' AND NOT coalesce((_w->>'finished')::boolean, false) THEN RETURN _val; END IF;
    _w := jsonb_build_object('mode','replay','started_by',auth.uid(),'started_at',now(),'flags','{}'::jsonb,'finished',false);
  ELSIF _action = 'flag' THEN
    IF _w IS NULL THEN RAISE EXCEPTION 'The walkthrough has not been started'; END IF;
    IF _flag IS NULL OR _flag !~ '^(label_printed|preview_seen|part_exchange_seen|submissions_seen|optional_[a-z_]{1,40})$' THEN
      RAISE EXCEPTION 'Unknown walkthrough step';
    END IF;
    _w := jsonb_set(_w, ARRAY['flags', _flag], 'true'::jsonb, true);
  ELSIF _action = 'setup_done' THEN
    IF NOT EXISTS (SELECT 1 FROM public.app_settings WHERE key = 'bike_reference_prefix:' || _biz::text)
       OR NOT EXISTS (SELECT 1 FROM public.app_settings WHERE key = 'vat_registered:' || _biz::text)
       OR NOT EXISTS (SELECT 1 FROM public.storage_bays WHERE business_id = _biz) THEN
      RAISE EXCEPTION 'Finish the prefix, VAT and bay steps first';
    END IF;
    _val := jsonb_set(_val, '{completed}', 'true'::jsonb, true);
  ELSIF _action = 'finish' THEN
    IF _w IS NULL THEN RAISE EXCEPTION 'The walkthrough has not been started'; END IF;
    IF _w->>'mode' = 'first' AND NOT EXISTS (
      SELECT 1 FROM public.invoices i WHERE i.business_id = _biz AND i.is_demo AND i.type::text = 'sale' AND i.status::text <> 'cancelled'
    ) THEN
      RAISE EXCEPTION 'Finish all eight steps before closing the walkthrough';
    END IF;
    _w := jsonb_set(_w, '{finished}', 'true'::jsonb, true);
  ELSE
    RAISE EXCEPTION 'Unknown walkthrough action';
  END IF;

  IF _w IS NOT NULL THEN _val := jsonb_set(_val, '{walkthrough}', _w, true); END IF;
  INSERT INTO public.app_settings (key, business_id, value) VALUES (_key, _biz, _val)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
  RETURN _val;
END $$;
REVOKE ALL ON FUNCTION walkthrough_private.save(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION walkthrough_private.save(text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.walkthrough_save(_action text, _flag text DEFAULT NULL) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT walkthrough_private.save(_action, _flag) $$;
REVOKE ALL ON FUNCTION public.walkthrough_save(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.walkthrough_save(text, text) TO authenticated, service_role;