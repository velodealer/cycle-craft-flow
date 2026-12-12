-- Run via migration tool; nested transaction rolls back all stock, invoice and activity fixtures.
DO $$
DECLARE _user uuid; _business uuid; _part uuid:=gen_random_uuid(); _result jsonb; _incoming uuid; _bike uuid; _rejected boolean;
BEGIN
 SELECT p.user_id,p.business_id INTO _user,_business FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id WHERE p.role='admin' AND p.deleted_at IS NULL AND b.status='active' ORDER BY p.id LIMIT 1;
 IF _user IS NULL THEN RAISE EXCEPTION 'No active dealership admin available for rollback tests'; END IF;
 PERFORM set_config('request.jwt.claim.sub',_user::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
 BEGIN
  INSERT INTO public.parts(id,business_id,type,description,cost_price,quantity,stock_status,purchase_vat_treatment,finance_scheme) VALUES(_part,_business,'new_resale','Rollback purchase VAT test',120,1,'in_stock','standard_20','vat_qualifying');
  _rejected:=false;
  BEGIN UPDATE public.parts SET purchase_vat_treatment='invented' WHERE id=_part; EXCEPTION WHEN raise_exception THEN _rejected:=true; END;
  IF NOT _rejected THEN RAISE EXCEPTION 'Invalid purchase treatment accepted'; END IF;
  _rejected:=false;
  BEGIN UPDATE public.parts SET finance_scheme='margin_scheme' WHERE id=_part; EXCEPTION WHEN raise_exception THEN _rejected:=true; END;
  IF NOT _rejected THEN RAISE EXCEPTION 'Standard VAT stock accepted margin resale'; END IF;
  _rejected:=false;
  BEGIN PERFORM public.record_part_sale(_part,240,'margin_scheme',false,'Rollback test',current_date); EXCEPTION WHEN raise_exception THEN _rejected:=true; END;
  IF NOT _rejected THEN RAISE EXCEPTION 'Sale RPC accepted invalid margin scheme'; END IF;
  _result:=public.record_stock_sale(jsonb_build_object('kind','part','part_id',_part,'sale_gross',240,'finance_scheme','vat_qualifying','part_exchange_parts',jsonb_build_array(jsonb_build_object('description','Incoming standard VAT part','value',60,'purchase_vat_treatment','standard_20')),'part_exchanges',jsonb_build_array(jsonb_build_object('value',60,'bike',jsonb_build_object('make','Test','model','Incoming bike','finance_scheme','vat_qualifying','purchase_vat_treatment','no_vat')))));
  _incoming:=(_result->'part_exchange_part_ids'->>0)::uuid; _bike:=(_result->'part_exchange_bike_ids'->>0)::uuid;
  IF (SELECT purchase_vat_treatment FROM public.parts WHERE id=_incoming) IS DISTINCT FROM 'standard_20' THEN RAISE EXCEPTION 'Incoming part VAT was lost'; END IF;
  IF (SELECT cost_price FROM public.parts WHERE id=_incoming) IS DISTINCT FROM 60::numeric THEN RAISE EXCEPTION 'Allowance was incorrectly reduced by purchase VAT'; END IF;
  IF (SELECT purchase_vat_treatment FROM public.bikes WHERE id=_bike) IS DISTINCT FROM 'no_vat' THEN RAISE EXCEPTION 'Incoming bike VAT was lost'; END IF;
  IF (SELECT total FROM public.invoices WHERE id=(_result->>'invoice_id')::uuid) IS DISTINCT FROM 120::numeric THEN RAISE EXCEPTION 'VAT changed cash balance'; END IF;
  IF (SELECT sale_gross FROM public.invoices WHERE id=(_result->>'invoice_id')::uuid) IS DISTINCT FROM 240::numeric THEN RAISE EXCEPTION 'VAT changed full sale value'; END IF;
  UPDATE public.parts SET quickbooks_purchase_journal_id='rollback-test-posting' WHERE id=_incoming;
  _rejected:=false;
  BEGIN UPDATE public.parts SET purchase_vat_treatment='no_vat' WHERE id=_incoming; EXCEPTION WHEN raise_exception THEN _rejected:=true; END;
  IF NOT _rejected THEN RAISE EXCEPTION 'Posted purchase treatment was editable'; END IF;
  RAISE SQLSTATE 'ZX001' USING MESSAGE='Purchase VAT transaction checks passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Purchase VAT transaction checks passed; all fixtures rolled back'; END;
END $$;