ALTER TABLE public.bikes
 ADD COLUMN consignor_part_exchange_value numeric,
 ADD COLUMN consignor_sale_adjustment numeric NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.bikes.consignor_part_exchange_value IS 'Part-exchange value credited to the consignor of this sold bike; NULL when no part exchange was taken.';
COMMENT ON COLUMN public.bikes.consignor_sale_adjustment IS 'Consignor part-exchange credit minus the buyer allowance; consignor proceeds = sale_price + this.';

CREATE FUNCTION public.validate_consignor_part_exchange() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
 IF NEW.sale_price IS NULL OR NEW.source <> 'customer_consignment' OR NEW.consignor_part_exchange_value IS NULL THEN
  NEW.consignor_part_exchange_value := NULL; NEW.consignor_sale_adjustment := 0; RETURN NEW;
 END IF;
 IF NEW.consignor_part_exchange_value::text IN ('NaN','Infinity','-Infinity') OR NEW.consignor_part_exchange_value < 0
  OR NEW.consignor_sale_adjustment IS NULL OR NEW.consignor_sale_adjustment::text IN ('NaN','Infinity','-Infinity')
  OR NEW.sale_price + NEW.consignor_sale_adjustment < 0 THEN
  RAISE EXCEPTION 'Enter a valid part-exchange amount for the consignor';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_consignor_part_exchange BEFORE INSERT OR UPDATE ON public.bikes FOR EACH ROW EXECUTE FUNCTION public.validate_consignor_part_exchange();

CREATE OR REPLACE FUNCTION public.record_bike_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $fn$
DECLARE
  _bike uuid := (p->>'bike_id')::uuid;
  _b record; _cust uuid; _px uuid; _num text; _inv uuid; _issued timestamptz;
  _gross numeric := (p->>'sale_gross')::numeric;
  _balance numeric := (p->>'balance')::numeric;
  _pxval numeric;
  _cval numeric;
  _pxtotal numeric := 0;
  _pxids uuid[] := ARRAY[]::uuid[];
  _entries jsonb := '[]'::jsonb;
  _entry jsonb;
  _detail jsonb;
  _absorbed numeric := coalesce(nullif(p->>'absorbed_delivery','')::numeric, 0);
  _note text := nullif(trim(coalesce(p->>'note','')), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to record a sale'; END IF;
  SELECT id, delivery_cost, condition_notes, source INTO _b FROM bikes WHERE id = _bike FOR UPDATE;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Bike not found'; END IF;
  IF _gross IS NULL OR _gross <= 0 OR _gross::text IN ('NaN','Infinity','-Infinity') OR _balance IS NULL THEN RAISE EXCEPTION 'Sale price is missing or invalid'; END IF;
  IF EXISTS (SELECT 1 FROM invoices WHERE bike_id = _bike AND type = 'sale' AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'This bike already has a sale invoice. Mark its deposit or payment, or delete it first.';
  END IF;
  _issued := coalesce((p->>'issued_at')::timestamptz, now());
  IF p ? 'part_exchanges' THEN
    IF jsonb_typeof(p->'part_exchanges') <> 'array' THEN RAISE EXCEPTION 'Part exchanges must be a list'; END IF;
    _entries := p->'part_exchanges';
  ELSIF nullif(p->>'part_exchange_value','') IS NOT NULL THEN
    _entries := jsonb_build_array(jsonb_build_object('bike_id',p->>'part_exchange_bike_id','value',p->>'part_exchange_value','bike',p->'part_exchange'));
  END IF;
  FOR _entry IN SELECT value FROM jsonb_array_elements(_entries) LOOP
    IF jsonb_typeof(_entry) <> 'object' THEN RAISE EXCEPTION 'Each part exchange must contain bike details and an allowance'; END IF;
    _pxval := nullif(_entry->>'value','')::numeric;
    IF _pxval IS NULL OR round(_pxval,2) <= 0 OR _pxval::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Each part exchange allowance must be greater than zero'; END IF;
    _pxtotal := _pxtotal + round(_pxval,2);
    _cval := nullif(_entry->>'consignor_value','')::numeric;
    IF _cval IS NOT NULL AND (_cval < 0 OR _cval::text IN ('NaN','Infinity','-Infinity')) THEN RAISE EXCEPTION 'Enter a valid amount credited to the consignor for every incoming item'; END IF;
  END LOOP;
  IF _pxtotal > round(_gross,2) THEN RAISE EXCEPTION 'The total part exchange allowance cannot exceed the sale price'; END IF;
  IF jsonb_array_length(_entries) > 0 THEN
    _balance := greatest(0, round(_gross,2) + CASE WHEN coalesce((p->>'delivery_charged_to_customer')::boolean,false) THEN round(coalesce(nullif(p->>'delivery_charge','')::numeric,0),2) ELSE 0 END - _pxtotal);
  END IF;
  _cust := nullif(p->>'customer_id','')::uuid;
  IF p ? 'new_customer' AND p->'new_customer' <> 'null'::jsonb THEN
    IF coalesce(trim(p->'new_customer'->>'name'),'') = '' THEN RAISE EXCEPTION 'Customer name is required'; END IF;
    INSERT INTO external_owners (name,email,phone,address) VALUES
      (trim(p->'new_customer'->>'name'),nullif(trim(p->'new_customer'->>'email'),''),nullif(trim(p->'new_customer'->>'phone'),''),nullif(trim(p->'new_customer'->>'address'),'')) RETURNING id INTO _cust;
  END IF;
  FOR _entry IN SELECT value FROM jsonb_array_elements(_entries) LOOP
    _px := nullif(_entry->>'bike_id','')::uuid;
    _pxval := round((_entry->>'value')::numeric,2);
    -- Against a consigned bike the incoming bike costs what the consignor is credited, not the buyer's allowance.
    _cval := CASE WHEN _b.source = 'customer_consignment' THEN round(coalesce(nullif(_entry->>'consignor_value','')::numeric,_pxval),2) ELSE _pxval END;
    _detail := _entry->'bike';
    IF _px IS NOT NULL THEN
      IF _px = _bike OR _px = ANY(_pxids) THEN RAISE EXCEPTION 'The same bike cannot be taken in twice or exchanged against itself'; END IF;
      UPDATE bikes SET purchase_price = _cval WHERE id = _px AND sold_at IS NULL AND status NOT IN ('sold','collected','delivered') AND part_exchange_invoice_id IS NULL;
      IF NOT FOUND THEN RAISE EXCEPTION 'Part exchange bike not found, already sold or already linked to a sale'; END IF;
    ELSE
      IF coalesce(trim(_detail->>'make'),'') = '' OR coalesce(trim(_detail->>'model'),'') = '' THEN RAISE EXCEPTION 'Part exchange make and model are required for every bike'; END IF;
      INSERT INTO bikes (
        make,model,frame_number,size,colour,year,bike_type,frame_material,gender,weight_kg,
        is_electric,has_rear_shock,has_suspension_fork,has_dropper,has_accessories,
        spec_values,catalog_source,catalog_source_id,catalog_size,catalog_data,catalog_synced_at,
        source,status,finance_scheme,purchase_price,purchase_date,intake_date,acquired_via,external_owner_id
      ) VALUES (
        trim(_detail->>'make'),trim(_detail->>'model'),nullif(trim(_detail->>'frame_number'),''),nullif(trim(_detail->>'size'),''),nullif(trim(_detail->>'colour'),''),nullif(_detail->>'year','')::integer,
        nullif(trim(_detail->>'bike_type'),''),nullif(trim(_detail->>'frame_material'),''),nullif(trim(_detail->>'gender'),''),nullif(_detail->>'weight_kg','')::numeric,
        (_detail->>'is_electric')::boolean,(_detail->>'has_rear_shock')::boolean,(_detail->>'has_suspension_fork')::boolean,(_detail->>'has_dropper')::boolean,(_detail->>'has_accessories')::boolean,
        coalesce(_detail->'spec_values','{}'::jsonb),nullif(trim(_detail->>'catalog_source'),''),nullif(trim(_detail->>'catalog_source_id'),''),nullif(trim(_detail->>'catalog_size'),''),_detail->'catalog_data',nullif(_detail->>'catalog_synced_at','')::timestamptz,
        'owned','intake',coalesce(nullif(_detail->>'finance_scheme',''),'margin_scheme')::finance_scheme,_cval,_issued,_issued,'part_exchange',_cust
      ) RETURNING id INTO _px;
    END IF;
    _pxids := array_append(_pxids,_px);
  END LOOP;
  _px := _pxids[1];
  _num := public.next_invoice_number(NULL);
  INSERT INTO invoices (invoice_number,bike_id,external_customer_id,type,total,net,gross,sale_gross,delivery_charge,delivery_charged_to_customer,part_exchange_bike_id,part_exchange_value,vat_rate,is_export,status,issued_at)
  VALUES (_num,_bike,_cust,'sale',round(_balance,2),round((p->>'net')::numeric,2),round(_balance,2),round(_gross,2),round(coalesce(nullif(p->>'delivery_charge','')::numeric,0),2),coalesce((p->>'delivery_charged_to_customer')::boolean,false),_px,CASE WHEN _px IS NOT NULL THEN _pxtotal END,coalesce((p->>'vat_rate')::numeric,0),coalesce((p->>'is_export')::boolean,false),'issued',_issued) RETURNING id INTO _inv;
  UPDATE bikes SET part_exchange_invoice_id = _inv WHERE id = ANY(_pxids);
  UPDATE bikes SET sale_price = _gross,is_export = coalesce((p->>'is_export')::boolean,false),delivery_method = coalesce(nullif(p->>'delivery_method',''),delivery_method),delivery_cost = CASE WHEN _absorbed > 0 THEN coalesce(delivery_cost,0)+_absorbed ELSE delivery_cost END,condition_notes = CASE WHEN _note IS NOT NULL THEN concat_ws(E'\n\n',nullif(condition_notes,''),'Sale note: '||_note) ELSE condition_notes END WHERE id = _bike;
  PERFORM public._log_bike(_bike,'sale','sold','Sold for £'||to_char(_gross,'FM999,999,990.00')||' — invoice '||_num||CASE WHEN _px IS NOT NULL THEN ', '||cardinality(_pxids)||' part exchange bike(s) taken at £'||to_char(_pxtotal,'FM999,999,990.00') ELSE '' END,jsonb_build_object('invoice_id',_inv,'invoice_number',_num,'sale_gross',_gross,'balance',_balance,'part_exchange_bike_id',_px,'part_exchange_bike_ids',to_jsonb(_pxids),'note',_note));
  FOREACH _px IN ARRAY _pxids LOOP
    SELECT purchase_price INTO _pxval FROM bikes WHERE id = _px;
    PERFORM public._log_bike(_px,'bike','created','Taken in part exchange against invoice '||_num||' at £'||to_char(_pxval,'FM999,999,990.00'),jsonb_build_object('invoice_id',_inv));
  END LOOP;
  DELETE FROM sale_drafts WHERE bike_id = _bike;
  RETURN jsonb_build_object('invoice_id',_inv,'invoice_number',_num,'part_exchange_bike_id',_pxids[1],'part_exchange_bike_ids',to_jsonb(_pxids),'customer_id',_cust);
END $fn$;

CREATE OR REPLACE FUNCTION public.record_stock_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $fn$
DECLARE
 _kind text := coalesce(p->>'kind','bike'); _gross numeric; _total numeric := 0; _parts jsonb := coalesce(p->'part_exchange_parts','[]'::jsonb); _bikes jsonb := coalesce(p->'part_exchanges','[]'::jsonb); _e jsonb; _d jsonb; _v numeric; _r jsonb; _inv uuid; _id uuid; _cust uuid; _when timestamptz; _partids uuid[] := ARRAY[]::uuid[]; _bikeids uuid[] := ARRAY[]::uuid[]; _delivery numeric := 0; _position integer := 0; _consigned boolean := false; _c numeric; _ctotal numeric := 0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to record a sale'; END IF;
 IF _kind NOT IN ('bike','part') THEN RAISE EXCEPTION 'Choose a bike or part sale'; END IF;
 _gross := round(nullif(p->>'sale_gross','')::numeric,2);
 IF _gross IS NULL OR _gross <= 0 OR _gross::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Enter a sale price above zero'; END IF;
 IF _kind='bike' THEN SELECT coalesce(b.source='customer_consignment',false) INTO _consigned FROM bikes b WHERE b.id=nullif(p->>'bike_id','')::uuid; _consigned := coalesce(_consigned,false); END IF;
 IF jsonb_typeof(_parts) <> 'array' OR jsonb_typeof(_bikes) <> 'array' THEN RAISE EXCEPTION 'Part exchanges must be lists'; END IF;
 IF jsonb_array_length(_parts)+jsonb_array_length(_bikes)>20 THEN RAISE EXCEPTION 'A sale can contain up to 20 incoming items'; END IF;
 FOR _e IN SELECT value FROM jsonb_array_elements(_parts || _bikes) LOOP
  _v := round(nullif(_e->>'value','')::numeric,2);
  IF _v IS NULL OR _v<=0 OR _v::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Enter an allowance greater than zero for every incoming item'; END IF;
  _total := _total+_v;
  _c := CASE WHEN _consigned THEN round(coalesce(nullif(_e->>'consignor_value','')::numeric,_v),2) ELSE _v END;
  IF _c<0 OR _c::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Enter a valid amount credited to the consignor for every incoming item'; END IF;
  _ctotal := _ctotal+_c;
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
  IF _consigned THEN _v := round(coalesce(nullif(_e->>'consignor_value','')::numeric,_v),2); END IF;
  INSERT INTO parts(type,brand,description,part_number,cost_price,quantity,stock_status,part_exchange_invoice_id,purchase_vat_treatment,finance_scheme)
  VALUES('secondhand_bought',nullif(trim(_e->>'brand'),''),trim(_e->>'description'),nullif(trim(_e->>'part_number'),''),_v,1,'in_stock',_inv,coalesce(_e->>'purchase_vat_treatment','margin_scheme'),CASE WHEN coalesce(_e->>'purchase_vat_treatment','margin_scheme')='margin_scheme' THEN 'margin_scheme'::public.finance_scheme ELSE 'vat_qualifying'::public.finance_scheme END) RETURNING id INTO _id;
  _partids := array_append(_partids,_id);
 END LOOP;
 FOR _e IN SELECT value FROM jsonb_array_elements(_bikes) LOOP
  _position:=_position+1;
  _id:=_bikeids[_position];
  _d:=_e->'bike';
  UPDATE public.bikes SET purchase_vat_treatment=coalesce(_d->>'purchase_vat_treatment',CASE WHEN _d->>'finance_scheme'='vat_qualifying' THEN 'standard_20' ELSE 'margin_scheme' END) WHERE id=_id;
 END LOOP;
 UPDATE invoices SET total=_gross+_delivery-_total,gross=_gross+_delivery-_total,part_exchange_value=CASE WHEN _total>0 THEN _total ELSE NULL END,part_exchange_bike_id=_bikeids[1] WHERE id=_inv;
 IF _kind='bike' AND cardinality(_partids)>0 THEN PERFORM public._log_bike((p->>'bike_id')::uuid,'sale','part_exchange','Incoming parts taken against invoice '||(_r->>'invoice_number'),jsonb_build_object('invoice_id',_inv,'part_exchange_part_ids',to_jsonb(_partids),'part_exchange_value',_total)); END IF;
 IF _consigned AND jsonb_array_length(_parts)+jsonb_array_length(_bikes)>0 THEN
  UPDATE public.bikes SET consignor_part_exchange_value=_ctotal,consignor_sale_adjustment=_ctotal-_total WHERE id=(p->>'bike_id')::uuid;
  IF _ctotal<>_total THEN PERFORM public._log_bike((p->>'bike_id')::uuid,'sale','part_exchange','Consignor credited £'||to_char(_ctotal,'FM999,999,990.00')||' for the part exchange; buyer allowed £'||to_char(_total,'FM999,999,990.00'),jsonb_build_object('invoice_id',_inv,'consignor_part_exchange_value',_ctotal,'part_exchange_value',_total)); END IF;
 END IF;
 RETURN _r || jsonb_build_object('part_exchange_part_ids',to_jsonb(_partids),'part_exchange_bike_ids',to_jsonb(_bikeids),'part_exchange_bike_id',_bikeids[1],'part_exchange_value',_total,'consignor_part_exchange_value',CASE WHEN _consigned AND _total>0 THEN _ctotal END,'balance',_gross+_delivery-_total);
END $fn$;

CREATE OR REPLACE FUNCTION public.validate_consignment_record()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $fn$
DECLARE b public.bikes; owner_business uuid; payout numeric; proceeds numeric;
BEGIN
 SELECT business_id INTO owner_business FROM public.external_owners WHERE id=NEW.owner_id;
 IF owner_business IS NULL OR owner_business IS DISTINCT FROM NEW.business_id THEN RAISE EXCEPTION 'Consignor must belong to this dealership'; END IF;
 IF TG_TABLE_NAME='consignment_portals' THEN
  IF NEW.token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid portal token'; END IF;
  IF TG_OP='UPDATE' AND NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Portal owner cannot change'; END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO b FROM public.bikes WHERE id=NEW.bike_id;
 IF b.id IS NULL OR b.business_id IS DISTINCT FROM NEW.business_id OR b.external_owner_id IS DISTINCT FROM NEW.owner_id OR b.source <> 'customer_consignment' THEN RAISE EXCEPTION 'Bike must belong to this consignor and dealership'; END IF;
 IF NEW.commission_type NOT IN ('percentage','fixed') OR NEW.commission_value < 0 OR NEW.agreed_deductions < 0 OR NEW.reserve_price < 0 OR (NEW.commission_type='percentage' AND NEW.commission_value>100) OR NEW.commission_value::text='NaN' OR NEW.agreed_deductions::text='NaN' OR NEW.reserve_price::text='NaN' THEN RAISE EXCEPTION 'Enter valid non-negative amounts; percentage must not exceed 100'; END IF;
 IF length(NEW.public_update)>4000 OR length(NEW.deduction_description)>1000 THEN RAISE EXCEPTION 'Update or deduction description too long'; END IF;
 IF TG_OP='UPDATE' AND OLD.paid_at IS NOT NULL AND (NEW.bike_id,NEW.owner_id,NEW.reserve_price,NEW.commission_type,NEW.commission_value,NEW.agreed_deductions,NEW.deduction_description,NEW.paid_at,NEW.payout_reference,NEW.paid_amount) IS DISTINCT FROM (OLD.bike_id,OLD.owner_id,OLD.reserve_price,OLD.commission_type,OLD.commission_value,OLD.agreed_deductions,OLD.deduction_description,OLD.paid_at,OLD.payout_reference,OLD.paid_amount) THEN RAISE EXCEPTION 'Completed payout terms cannot change'; END IF;
 IF NEW.paid_at IS NOT NULL THEN
  IF b.status NOT IN ('sold','collected','delivered') OR b.sale_price IS NULL OR b.sale_price<0 THEN RAISE EXCEPTION 'Record the bike sale before marking payout'; END IF;
  IF NEW.paid_at>now() OR length(trim(coalesce(NEW.payout_reference,'')))=0 THEN RAISE EXCEPTION 'Payout needs a payment reference and cannot be future-dated'; END IF;
  -- Proceeds are the buyer's cash plus whatever the consignor is credited for a part exchange.
  proceeds:=b.sale_price+coalesce(b.consignor_sale_adjustment,0);
  payout:=round(proceeds - CASE WHEN NEW.commission_type='percentage' THEN round(proceeds*NEW.commission_value/100,2) ELSE NEW.commission_value END - NEW.agreed_deductions,2);
  IF payout<0 THEN RAISE EXCEPTION 'Deductions exceed sale proceeds'; END IF;
  IF TG_OP='INSERT' OR OLD.paid_at IS NULL THEN NEW.paid_amount:=payout; END IF;
 ELSE NEW.paid_amount:=NULL;
 END IF;
 RETURN NEW;
END $fn$;