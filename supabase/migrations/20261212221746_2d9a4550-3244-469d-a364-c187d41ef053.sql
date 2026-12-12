ALTER TABLE public.parts ADD COLUMN part_exchange_invoice_id uuid REFERENCES public.invoices(id) ON DELETE RESTRICT, ADD COLUMN quickbooks_purchase_journal_id text, ADD COLUMN xero_purchase_journal_id text;
CREATE INDEX parts_part_exchange_invoice_idx ON public.parts(part_exchange_invoice_id) WHERE part_exchange_invoice_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.record_stock_sale(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE
 _kind text := coalesce(p->>'kind','bike'); _gross numeric; _total numeric := 0; _parts jsonb := coalesce(p->'part_exchange_parts','[]'::jsonb); _bikes jsonb := coalesce(p->'part_exchanges','[]'::jsonb); _e jsonb; _d jsonb; _v numeric; _r jsonb; _inv uuid; _id uuid; _cust uuid; _when timestamptz; _partids uuid[] := ARRAY[]::uuid[]; _bikeids uuid[] := ARRAY[]::uuid[]; _delivery numeric := 0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to record a sale'; END IF;
 IF _kind NOT IN ('bike','part') THEN RAISE EXCEPTION 'Choose a bike or part sale'; END IF;
 _gross := round(nullif(p->>'sale_gross','')::numeric,2);
 IF _gross IS NULL OR _gross <= 0 OR _gross::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Enter a sale price above zero'; END IF;
 IF jsonb_typeof(_parts) <> 'array' OR jsonb_typeof(_bikes) <> 'array' THEN RAISE EXCEPTION 'Part exchanges must be lists'; END IF;
 IF jsonb_array_length(_parts)+jsonb_array_length(_bikes)>20 THEN RAISE EXCEPTION 'A sale can contain up to 20 incoming items'; END IF;
 FOR _e IN SELECT value FROM jsonb_array_elements(_parts || _bikes) LOOP
  _v := round(nullif(_e->>'value','')::numeric,2);
  IF _v IS NULL OR _v<=0 OR _v::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Enter an allowance greater than zero for every incoming item'; END IF;
  _total := _total+_v;
 END LOOP;
 IF _total>_gross THEN RAISE EXCEPTION 'The total part exchange allowance cannot exceed the sale price'; END IF;
 _when := coalesce(nullif(p->>'issued_at','')::timestamptz,now());
 IF _kind='bike' THEN
  -- Existing transactional bike handling keeps legacy prefilled bikes, full specs and drafts intact.
  _r := public.record_bike_sale(p || jsonb_build_object('part_exchanges',_bikes));
  _bikeids := ARRAY(SELECT jsonb_array_elements_text(_r->'part_exchange_bike_ids')::uuid);
  _delivery := CASE WHEN coalesce((p->>'delivery_charged_to_customer')::boolean,false) THEN round(coalesce(nullif(p->>'delivery_charge','')::numeric,0),2) ELSE 0 END;
 ELSE
  _r := public.record_part_sale(nullif(p->>'part_id','')::uuid,_gross,coalesce(p->>'finance_scheme','vat_qualifying'),coalesce((p->>'is_export')::boolean,false),nullif(trim(p->>'customer_name'),''),_when::date);
 END IF;
 _inv := (_r->>'invoice_id')::uuid;
 SELECT external_customer_id INTO _cust FROM invoices WHERE id=_inv;
 IF _kind='part' THEN
  FOR _e IN SELECT value FROM jsonb_array_elements(_bikes) LOOP
   IF nullif(_e->>'bike_id','') IS NOT NULL THEN RAISE EXCEPTION 'Enter the details of the incoming bike'; END IF;
   _d := _e->'bike'; _v := round((_e->>'value')::numeric,2);
   IF coalesce(trim(_d->>'make'),'')='' OR coalesce(trim(_d->>'model'),'')='' THEN RAISE EXCEPTION 'Enter the make and model for every incoming bike'; END IF;
   INSERT INTO bikes(make,model,frame_number,size,colour,year,bike_type,source,status,finance_scheme,purchase_price,purchase_date,intake_date,acquired_via,part_exchange_invoice_id,external_owner_id)
   VALUES(trim(_d->>'make'),trim(_d->>'model'),nullif(trim(_d->>'frame_number'),''),nullif(trim(_d->>'size'),''),nullif(trim(_d->>'colour'),''),nullif(_d->>'year','')::integer,nullif(trim(_d->>'bike_type'),''),'owned','intake',coalesce(nullif(_d->>'finance_scheme',''),'margin_scheme')::finance_scheme,_v,_when,_when,'part_exchange',_inv,_cust) RETURNING id INTO _id;
   _bikeids := array_append(_bikeids,_id);
   PERFORM public._log_bike(_id,'bike','created','Taken in part exchange against invoice '||(_r->>'invoice_number'),jsonb_build_object('invoice_id',_inv,'allowance',_v));
  END LOOP;
 END IF;
 FOR _e IN SELECT value FROM jsonb_array_elements(_parts) LOOP
  IF coalesce(trim(_e->>'description'),'')='' THEN RAISE EXCEPTION 'Enter a description for every incoming part'; END IF;
  IF length(trim(_e->>'description'))>2000 THEN RAISE EXCEPTION 'Incoming part descriptions must be 2000 characters or fewer'; END IF;
  _v := round((_e->>'value')::numeric,2);
  INSERT INTO parts(type,brand,description,part_number,cost_price,quantity,stock_status,part_exchange_invoice_id)
  VALUES('secondhand_bought',nullif(trim(_e->>'brand'),''),trim(_e->>'description'),nullif(trim(_e->>'part_number'),''),_v,1,'in_stock',_inv) RETURNING id INTO _id;
  _partids := array_append(_partids,_id);
 END LOOP;
 UPDATE invoices SET total=_gross+_delivery-_total,gross=_gross+_delivery-_total,part_exchange_value=CASE WHEN _total>0 THEN _total ELSE NULL END,part_exchange_bike_id=_bikeids[1] WHERE id=_inv;
 IF _kind='bike' AND cardinality(_partids)>0 THEN PERFORM public._log_bike((p->>'bike_id')::uuid,'sale','part_exchange','Incoming parts taken against invoice '||(_r->>'invoice_number'),jsonb_build_object('invoice_id',_inv,'part_exchange_part_ids',to_jsonb(_partids),'part_exchange_value',_total)); END IF;
 RETURN _r || jsonb_build_object('part_exchange_part_ids',to_jsonb(_partids),'part_exchange_bike_ids',to_jsonb(_bikeids),'part_exchange_bike_id',_bikeids[1],'part_exchange_value',_total,'balance',_gross+_delivery-_total);
END $$;
REVOKE ALL ON FUNCTION public.record_stock_sale(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_stock_sale(jsonb) TO authenticated;