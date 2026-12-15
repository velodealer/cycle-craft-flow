DO $$
DECLARE _owner uuid; _bike uuid; _own uuid; _r jsonb; _n numeric; _b record; rejected boolean;
BEGIN
 BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub','b1ae0981-e5fe-4cfa-946a-dd15e9623d48','role','authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub','b1ae0981-e5fe-4cfa-946a-dd15e9623d48', true);
  IF public.current_business_id() IS NULL THEN RAISE EXCEPTION 'Test fixture has no dealership'; END IF;
  INSERT INTO public.external_owners(name) VALUES('PX test consignor') RETURNING id INTO _owner;
  INSERT INTO public.bikes(make,model,source,status,asking_price,external_owner_id) VALUES('Test','Consigned','customer_consignment','listed',3000,_owner) RETURNING id INTO _bike;
  INSERT INTO public.consignment_agreements(bike_id,owner_id,commission_type,commission_value,agreed_deductions,deduction_description,public_update) VALUES(_bike,_owner,'percentage',10,0,'','');

  rejected:=false;
  BEGIN
   PERFORM public.record_stock_sale(jsonb_build_object('kind','bike','bike_id',_bike,'new_customer',jsonb_build_object('name','PX buyer'),'sale_gross',3000,'balance',2000,'net',3000,'vat_rate',0,
    'part_exchanges',jsonb_build_array(jsonb_build_object('value',1000,'consignor_value',-5,'bike',jsonb_build_object('make','Old','model','Bike')))));
  EXCEPTION WHEN raise_exception THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Negative consignor amount was accepted'; END IF;

  _r := public.record_stock_sale(jsonb_build_object('kind','bike','bike_id',_bike,'new_customer',jsonb_build_object('name','PX buyer'),'sale_gross',3000,'balance',2000,'net',3000,'vat_rate',0,
   'part_exchanges',jsonb_build_array(jsonb_build_object('value',1000,'consignor_value',800,'bike',jsonb_build_object('make','Old','model','Bike'))),
   'part_exchange_parts',jsonb_build_array(jsonb_build_object('description','Wheels','value',100))));
  SELECT total,part_exchange_value,sale_gross INTO _b FROM public.invoices WHERE id=(_r->>'invoice_id')::uuid;
  IF _b.total<>1900 OR _b.part_exchange_value<>1100 OR _b.sale_gross<>3000 THEN RAISE EXCEPTION 'Buyer invoice wrong: %', row_to_json(_b); END IF;
  SELECT purchase_price INTO _n FROM public.bikes WHERE id=(_r->>'part_exchange_bike_id')::uuid;
  IF _n<>800 THEN RAISE EXCEPTION 'Incoming bike cost should be 800, got %', _n; END IF;
  SELECT cost_price INTO _n FROM public.parts WHERE part_exchange_invoice_id=(_r->>'invoice_id')::uuid;
  IF _n<>100 THEN RAISE EXCEPTION 'Incoming part cost should be 100, got %', _n; END IF;
  SELECT sale_price,consignor_part_exchange_value,consignor_sale_adjustment INTO _b FROM public.bikes WHERE id=_bike;
  IF _b.sale_price<>3000 OR _b.consignor_part_exchange_value<>900 OR _b.consignor_sale_adjustment<>-200 THEN RAISE EXCEPTION 'Consignor amounts wrong: %', row_to_json(_b); END IF;

  UPDATE public.bikes SET status='sold' WHERE id=_bike;
  UPDATE public.consignment_agreements SET paid_at=now(),payout_reference='test' WHERE bike_id=_bike;
  SELECT paid_amount INTO _n FROM public.consignment_agreements WHERE bike_id=_bike;
  IF _n<>2520 THEN RAISE EXCEPTION 'Payout should be 2520 (2800 less 10%%), got %', _n; END IF;

  UPDATE public.bikes SET sale_price=NULL WHERE id=_bike;
  SELECT consignor_part_exchange_value,consignor_sale_adjustment INTO _b FROM public.bikes WHERE id=_bike;
  IF _b.consignor_part_exchange_value IS NOT NULL OR _b.consignor_sale_adjustment<>0 THEN RAISE EXCEPTION 'Undoing the sale did not clear consignor amounts'; END IF;

  INSERT INTO public.bikes(make,model,source,status,asking_price,purchase_price) VALUES('Test','Owned','owned','listed',3000,1500) RETURNING id INTO _own;
  _r := public.record_stock_sale(jsonb_build_object('kind','bike','bike_id',_own,'new_customer',jsonb_build_object('name','PX buyer 2'),'sale_gross',3000,'balance',2000,'net',3000,'vat_rate',0,
   'part_exchanges',jsonb_build_array(jsonb_build_object('value',1000,'consignor_value',800,'bike',jsonb_build_object('make','Old','model','Bike 2')))));
  SELECT purchase_price INTO _n FROM public.bikes WHERE id=(_r->>'part_exchange_bike_id')::uuid;
  IF _n<>1000 THEN RAISE EXCEPTION 'Owned-bike sale should keep the allowance as cost, got %', _n; END IF;
  SELECT consignor_part_exchange_value,consignor_sale_adjustment INTO _b FROM public.bikes WHERE id=_own;
  IF _b.consignor_part_exchange_value IS NOT NULL OR _b.consignor_sale_adjustment<>0 THEN RAISE EXCEPTION 'Owned bike gained consignor amounts'; END IF;

  RAISE SQLSTATE 'ZX001' USING MESSAGE='Tests passed; rollback fixture changes';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END $$;