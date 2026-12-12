-- Run with the migration tool. All fixture edits roll back; no sales or orders are placed.
DO $$
DECLARE
 b public.bikes; a public.consignment_agreements; _parts numeric; _labour numeric;
 _base numeric; _job uuid:=gen_random_uuid(); _part uuid:=gen_random_uuid(); _actual numeric; _other uuid;
BEGIN
 IF public.consignment_cost_price(2000,'percentage',10,100,50,20,30) IS DISTINCT FROM 1600 THEN RAISE EXCEPTION 'Percentage or all-cost deduction failed'; END IF;
 IF public.consignment_cost_price(2000,'fixed',125,100,50,20,30) IS DISTINCT FROM 1675 THEN RAISE EXCEPTION 'Fixed commission failed'; END IF;
 IF public.consignment_cost_price(999,'percentage',5,0,0,0,0) IS DISTINCT FROM 949.05 THEN RAISE EXCEPTION 'Penny rounding failed'; END IF;
 IF public.consignment_cost_price(NULL,'percentage',5,0,0,0,0) IS NOT NULL THEN RAISE EXCEPTION 'Missing asking price became zero'; END IF;
 IF public.consignment_cost_price(999,NULL,NULL,0,0,0,0) IS NOT NULL THEN RAISE EXCEPTION 'Missing agreement inferred a cost'; END IF;
 IF public.consignment_cost_price(100,'fixed',200,10,0,0,0) IS DISTINCT FROM -110 THEN RAISE EXCEPTION 'Formula was incorrectly clamped'; END IF;
 SELECT bike.* INTO b FROM public.bikes bike JOIN public.consignment_agreements agreement ON agreement.bike_id=bike.id AND agreement.business_id=bike.business_id WHERE bike.source='customer_consignment' AND agreement.paid_at IS NULL AND bike.status NOT IN ('sold','collected','delivered','split_for_parts') ORDER BY bike.reference LIMIT 1;
 IF b.id IS NULL THEN RAISE EXCEPTION 'No unpaid consignment bike available for rollback tests'; END IF;
 SELECT id INTO _other FROM public.bikes WHERE business_id=b.business_id AND id<>b.id ORDER BY id LIMIT 1;
 IF _other IS NULL THEN RAISE EXCEPTION 'No same-dealership bike available for move tests'; END IF;
 SELECT * INTO a FROM public.consignment_agreements WHERE bike_id=b.id AND business_id=b.business_id;
 SELECT coalesce(sum(cost_price*coalesce(quantity,1)),0) INTO _parts FROM public.parts WHERE bike_id=b.id AND business_id=b.business_id;
 SELECT _parts+coalesce(sum(cost_price),0) INTO _parts FROM public.bike_component_costs WHERE bike_id=b.id AND business_id=b.business_id;
 SELECT coalesce(sum(coalesce(actual_cost,estimated_cost,0)),0) INTO _labour FROM public.jobs WHERE bike_id=b.id AND business_id=b.business_id;
 BEGIN
  UPDATE public.consignment_agreements SET commission_type='percentage',commission_value=10,agreed_deductions=0 WHERE id=a.id;
  UPDATE public.bikes SET asking_price=2000,collection_cost=20,delivery_cost=30,purchase_price=1 WHERE id=b.id;
  _base:=round(1750-_parts-_labour,2);
  SELECT purchase_price INTO _actual FROM public.bikes WHERE id=b.id;
  IF _actual IS DISTINCT FROM _base THEN RAISE EXCEPTION 'Asking/logistics updates or manual override failed: %, expected %',_actual,_base; END IF;
  UPDATE public.consignment_agreements SET agreed_deductions=500 WHERE id=a.id;
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM _base THEN RAISE EXCEPTION 'Agreement deductions counted again'; END IF;
  UPDATE public.consignment_agreements SET commission_type='fixed',commission_value=125 WHERE id=a.id;
  _base:=round(1825-_parts-_labour,2);
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM _base THEN RAISE EXCEPTION 'Agreement change did not refresh cost'; END IF;
  INSERT INTO public.jobs(id,business_id,bike_id,type,title,estimated_cost,status) VALUES (_job,b.business_id,b.id,'workshop','Rollback consignment cost test',50,'pending');
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM (_base-50) THEN RAISE EXCEPTION 'Estimated labour insert failed'; END IF;
  UPDATE public.jobs SET actual_cost=25 WHERE id=_job;
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM (_base-25) THEN RAISE EXCEPTION 'Actual labour did not replace estimate'; END IF;
  UPDATE public.jobs SET bike_id=_other WHERE id=_job;
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM _base THEN RAISE EXCEPTION 'Moved labour did not refresh original bike'; END IF;
  UPDATE public.jobs SET bike_id=b.id WHERE id=_job;
  DELETE FROM public.jobs WHERE id=_job;
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM _base THEN RAISE EXCEPTION 'Deleted labour did not refresh cost'; END IF;
  INSERT INTO public.parts(id,business_id,bike_id,type,description,cost_price,quantity,stock_status) VALUES (_part,b.business_id,b.id,'new_fitted','Rollback consignment cost test',100,2,'in_stock');
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM (_base-200) THEN RAISE EXCEPTION 'Part quantity insert failed'; END IF;
  UPDATE public.parts SET quantity=1,cost_price=75 WHERE id=_part;
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM (_base-75) THEN RAISE EXCEPTION 'Part price/quantity edit failed'; END IF;
  UPDATE public.parts SET bike_id=NULL WHERE id=_part;
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM _base THEN RAISE EXCEPTION 'Moved part did not refresh original bike'; END IF;
  UPDATE public.parts SET bike_id=b.id WHERE id=_part;
  DELETE FROM public.parts WHERE id=_part;
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS DISTINCT FROM _base THEN RAISE EXCEPTION 'Deleted part did not refresh cost'; END IF;
  UPDATE public.bikes SET asking_price=NULL WHERE id=b.id;
  IF EXISTS(SELECT 1 FROM public.bikes WHERE id=b.id AND (purchase_price IS NOT NULL OR purchase_cost IS NOT NULL)) THEN RAISE EXCEPTION 'Missing asking price retained stale cost'; END IF;
  UPDATE public.bikes SET asking_price=2000 WHERE id=b.id;
  DELETE FROM public.consignment_agreements WHERE id=a.id;
  IF (SELECT purchase_price FROM public.bikes WHERE id=b.id) IS NOT NULL THEN RAISE EXCEPTION 'Deleted agreement retained cost'; END IF;
  IF (SELECT status FROM public.bikes WHERE id=b.id) IS DISTINCT FROM b.status THEN RAISE EXCEPTION 'Cost update changed bike stage'; END IF;
  RAISE SQLSTATE 'ZX001' USING MESSAGE='Consignment cost regression tests passed; rollback all fixture edits';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Consignment cost regression tests passed; fixture edits rolled back';
 END;
END $$;