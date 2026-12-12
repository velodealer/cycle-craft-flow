ALTER TABLE public.parts ADD COLUMN purchase_vat_treatment text, ADD COLUMN finance_scheme public.finance_scheme, ADD COLUMN xero_purchase_vat_journal_id text;
ALTER TABLE public.bikes ADD COLUMN purchase_vat_treatment text, ADD COLUMN xero_purchase_vat_journal_id text;
CREATE OR REPLACE FUNCTION public.validate_purchase_vat() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.purchase_vat_treatment IS NOT NULL AND NEW.purchase_vat_treatment NOT IN ('standard_20','margin_scheme','no_vat') THEN RAISE EXCEPTION 'Choose standard 20%%, margin scheme or no VAT for the purchase'; END IF;
 IF NEW.purchase_vat_treatment='standard_20' AND NEW.finance_scheme='margin_scheme' THEN RAISE EXCEPTION 'A standard-VAT purchase cannot use margin-scheme resale'; END IF;
 IF TG_OP='UPDATE' AND (OLD.quickbooks_purchase_journal_id IS NOT NULL OR OLD.xero_purchase_journal_id IS NOT NULL) AND NEW.purchase_vat_treatment IS DISTINCT FROM OLD.purchase_vat_treatment THEN RAISE EXCEPTION 'This purchase is already posted to accounting. Correct its accounting entry before changing purchase VAT treatment.'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_purchase_vat() FROM PUBLIC,anon;
CREATE TRIGGER validate_purchase_vat BEFORE INSERT OR UPDATE OF purchase_vat_treatment,finance_scheme ON public.parts FOR EACH ROW EXECUTE FUNCTION public.validate_purchase_vat();
CREATE TRIGGER validate_purchase_vat BEFORE INSERT OR UPDATE OF purchase_vat_treatment,finance_scheme ON public.bikes FOR EACH ROW EXECUTE FUNCTION public.validate_purchase_vat();
DO $$ DECLARE _sql text; BEGIN
 SELECT pg_get_functiondef('public.record_stock_sale(jsonb)'::regprocedure) INTO _sql;
 _sql:=replace(_sql,'INSERT INTO parts(type,brand,description,part_number,cost_price,quantity,stock_status,part_exchange_invoice_id)','INSERT INTO parts(type,brand,description,part_number,cost_price,quantity,stock_status,part_exchange_invoice_id,purchase_vat_treatment,finance_scheme)');
 _sql:=replace(_sql,$old$_v,1,'in_stock',_inv) RETURNING id INTO _id;$old$,$new$_v,1,'in_stock',_inv,coalesce(_e->>'purchase_vat_treatment','margin_scheme'),CASE WHEN coalesce(_e->>'purchase_vat_treatment','margin_scheme')='margin_scheme' THEN 'margin_scheme'::public.finance_scheme ELSE 'vat_qualifying'::public.finance_scheme END) RETURNING id INTO _id;$new$);
 _sql:=replace(_sql,' UPDATE invoices SET total=',E' FOR _e IN SELECT value FROM jsonb_array_elements(_bikes) LOOP\n  _id:=_bikeids[(SELECT ordinality::integer FROM jsonb_array_elements(_bikes) WITH ORDINALITY AS x(value,ordinality) WHERE value=_e LIMIT 1)];\n  _d:=_e->\'bike\';\n  UPDATE public.bikes SET purchase_vat_treatment=coalesce(_d->>\'purchase_vat_treatment\',CASE WHEN _d->>\'finance_scheme\'=\'vat_qualifying\' THEN \'standard_20\' ELSE \'margin_scheme\' END) WHERE id=_id;\n END LOOP;\n UPDATE invoices SET total=');
 EXECUTE _sql;
 SELECT pg_get_functiondef('public.record_part_sale(uuid,numeric,text,boolean,text,date)'::regprocedure) INTO _sql;
 _sql:=replace(_sql,'  IF _p.id IS NULL THEN',E'  IF auth.uid() IS NULL THEN RAISE EXCEPTION \'Sign in to record a sale\'; END IF;\n  IF _p.purchase_vat_treatment=\'standard_20\' AND _scheme=\'margin_scheme\' THEN RAISE EXCEPTION \'A standard-VAT purchase cannot use margin-scheme resale\'; END IF;\n  IF _p.id IS NULL THEN');
 EXECUTE _sql;
END $$;