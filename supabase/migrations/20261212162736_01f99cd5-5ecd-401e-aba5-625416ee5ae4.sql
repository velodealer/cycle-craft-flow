CREATE OR REPLACE FUNCTION public.record_bike_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _bike uuid := (p->>'bike_id')::uuid;
  _b record; _cust uuid; _px uuid; _num text; _inv uuid; _issued timestamptz;
  _gross numeric := (p->>'sale_gross')::numeric;
  _balance numeric := (p->>'balance')::numeric;
  _pxval numeric := nullif(p->>'part_exchange_value','')::numeric;
  _absorbed numeric := coalesce(nullif(p->>'absorbed_delivery','')::numeric, 0);
  _note text := nullif(trim(coalesce(p->>'note','')), '');
BEGIN
  SELECT id, delivery_cost, condition_notes INTO _b FROM bikes WHERE id = _bike FOR UPDATE;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Bike not found'; END IF;
  IF _gross IS NULL OR _gross < 0 OR _balance IS NULL THEN RAISE EXCEPTION 'Sale price is missing or invalid'; END IF;
  IF _pxval IS NOT NULL AND _pxval < 0 THEN RAISE EXCEPTION 'Part exchange value cannot be negative'; END IF;
  IF EXISTS (SELECT 1 FROM invoices WHERE bike_id = _bike AND type = 'sale' AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'This bike already has a sale invoice. Mark its deposit or payment, or delete it first.';
  END IF;
  _issued := coalesce((p->>'issued_at')::timestamptz, now());

  _cust := nullif(p->>'customer_id','')::uuid;
  IF p ? 'new_customer' AND p->'new_customer' <> 'null'::jsonb THEN
    IF coalesce(trim(p->'new_customer'->>'name'),'') = '' THEN RAISE EXCEPTION 'Customer name is required'; END IF;
    INSERT INTO external_owners (name, email, phone, address)
    VALUES (trim(p->'new_customer'->>'name'), nullif(trim(p->'new_customer'->>'email'),''),
            nullif(trim(p->'new_customer'->>'phone'),''), nullif(trim(p->'new_customer'->>'address'),''))
    RETURNING id INTO _cust;
  END IF;

  IF _pxval IS NOT NULL THEN
    _px := nullif(p->>'part_exchange_bike_id','')::uuid;
    IF _px IS NOT NULL THEN
      UPDATE bikes SET purchase_price = _pxval WHERE id = _px;
      IF NOT FOUND THEN RAISE EXCEPTION 'Part exchange bike not found'; END IF;
    ELSIF p ? 'part_exchange' AND p->'part_exchange' <> 'null'::jsonb THEN
      IF coalesce(trim(p->'part_exchange'->>'make'),'') = '' OR coalesce(trim(p->'part_exchange'->>'model'),'') = '' THEN
        RAISE EXCEPTION 'Part exchange make and model are required';
      END IF;
      INSERT INTO bikes (
        make, model, frame_number, size, colour, year, bike_type, frame_material, gender, weight_kg,
        is_electric, has_rear_shock, has_suspension_fork, has_dropper, has_accessories,
        spec_values, catalog_source, catalog_source_id, catalog_size, catalog_data, catalog_synced_at,
        source, status, finance_scheme, purchase_price, purchase_date, intake_date, acquired_via, external_owner_id
      )
      VALUES (
        trim(p->'part_exchange'->>'make'), trim(p->'part_exchange'->>'model'),
        nullif(trim(p->'part_exchange'->>'frame_number'),''), nullif(trim(p->'part_exchange'->>'size'),''),
        nullif(trim(p->'part_exchange'->>'colour'),''), nullif(p->'part_exchange'->>'year','')::integer,
        nullif(trim(p->'part_exchange'->>'bike_type'),''), nullif(trim(p->'part_exchange'->>'frame_material'),''),
        nullif(trim(p->'part_exchange'->>'gender'),''), nullif(p->'part_exchange'->>'weight_kg','')::numeric,
        (p->'part_exchange'->>'is_electric')::boolean, (p->'part_exchange'->>'has_rear_shock')::boolean,
        (p->'part_exchange'->>'has_suspension_fork')::boolean, (p->'part_exchange'->>'has_dropper')::boolean,
        (p->'part_exchange'->>'has_accessories')::boolean,
        coalesce(p->'part_exchange'->'spec_values', '{}'::jsonb),
        nullif(trim(p->'part_exchange'->>'catalog_source'),''), nullif(trim(p->'part_exchange'->>'catalog_source_id'),''),
        nullif(trim(p->'part_exchange'->>'catalog_size'),''), p->'part_exchange'->'catalog_data',
        nullif(p->'part_exchange'->>'catalog_synced_at','')::timestamptz,
        'owned', 'intake', coalesce(nullif(p->'part_exchange'->>'finance_scheme',''),'margin_scheme')::finance_scheme,
        _pxval, _issued, _issued, 'part_exchange', _cust
      )
      RETURNING id INTO _px;
    END IF;
  END IF;

  _num := public.next_invoice_number(NULL);
  INSERT INTO invoices (invoice_number, bike_id, external_customer_id, type, total, net, gross, sale_gross,
    delivery_charge, delivery_charged_to_customer, part_exchange_bike_id, part_exchange_value, vat_rate, is_export,
    status, issued_at)
  VALUES (_num, _bike, _cust, 'sale', round(_balance,2), round((p->>'net')::numeric,2), round(_balance,2), round(_gross,2),
    round(coalesce(nullif(p->>'delivery_charge','')::numeric,0),2), coalesce((p->>'delivery_charged_to_customer')::boolean,false),
    _px, CASE WHEN _px IS NOT NULL THEN round(_pxval,2) END, coalesce((p->>'vat_rate')::numeric,0),
    coalesce((p->>'is_export')::boolean,false), 'issued', _issued)
  RETURNING id INTO _inv;

  IF _px IS NOT NULL THEN UPDATE bikes SET part_exchange_invoice_id = _inv WHERE id = _px; END IF;

  UPDATE bikes SET
    sale_price = _gross,
    is_export = coalesce((p->>'is_export')::boolean, false),
    delivery_method = coalesce(nullif(p->>'delivery_method',''), delivery_method),
    delivery_cost = CASE WHEN _absorbed > 0 THEN coalesce(delivery_cost,0) + _absorbed ELSE delivery_cost END,
    condition_notes = CASE WHEN _note IS NOT NULL THEN concat_ws(E'\n\n', nullif(condition_notes,''), 'Sale note: ' || _note) ELSE condition_notes END
  WHERE id = _bike;

  PERFORM public._log_bike(_bike, 'sale', 'sold',
    'Sold for £' || to_char(_gross,'FM999,999,990.00') || ' — invoice ' || _num ||
    CASE WHEN _px IS NOT NULL THEN ', part exchange taken at £' || to_char(_pxval,'FM999,999,990.00') ELSE '' END,
    jsonb_build_object('invoice_id', _inv, 'invoice_number', _num, 'sale_gross', _gross, 'balance', _balance,
                       'part_exchange_bike_id', _px, 'note', _note));
  IF _px IS NOT NULL THEN
    PERFORM public._log_bike(_px, 'bike', 'created',
      'Taken in part exchange against invoice ' || _num || ' at £' || to_char(_pxval,'FM999,999,990.00'),
      jsonb_build_object('invoice_id', _inv));
  END IF;
  DELETE FROM sale_drafts WHERE bike_id = _bike;

  RETURN jsonb_build_object('invoice_id', _inv, 'invoice_number', _num, 'part_exchange_bike_id', _px, 'customer_id', _cust);
END $function$;