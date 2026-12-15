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
      -- Hand-typed bikes carry no catalogue flags; the columns are NOT NULL, so default them to false.
      INSERT INTO bikes (
        make,model,frame_number,size,colour,year,bike_type,frame_material,gender,weight_kg,
        is_electric,has_rear_shock,has_suspension_fork,has_dropper,has_accessories,
        spec_values,catalog_source,catalog_source_id,catalog_size,catalog_data,catalog_synced_at,
        source,status,finance_scheme,purchase_price,purchase_date,intake_date,acquired_via,external_owner_id
      ) VALUES (
        trim(_detail->>'make'),trim(_detail->>'model'),nullif(trim(_detail->>'frame_number'),''),nullif(trim(_detail->>'size'),''),nullif(trim(_detail->>'colour'),''),nullif(_detail->>'year','')::integer,
        nullif(trim(_detail->>'bike_type'),''),nullif(trim(_detail->>'frame_material'),''),nullif(trim(_detail->>'gender'),''),nullif(_detail->>'weight_kg','')::numeric,
        coalesce((_detail->>'is_electric')::boolean,false),coalesce((_detail->>'has_rear_shock')::boolean,false),coalesce((_detail->>'has_suspension_fork')::boolean,false),coalesce((_detail->>'has_dropper')::boolean,false),coalesce((_detail->>'has_accessories')::boolean,false),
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