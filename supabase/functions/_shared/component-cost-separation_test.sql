-- Live regression using existing fitted components; all test writes roll back in a subtransaction.
DO $$
DECLARE
  purchased uuid := '910ec9b1-93e5-4e78-bb75-3301c70d05dd';
  wheel uuid := '7f966763-f9a4-471a-96a2-4911d81c8a1b';
  built uuid := '24102eda-fe94-46f2-99f2-3502b4bf15b2';
  frame uuid := 'efddf70f-082b-48fd-9ef5-a7f3bfb5dae0';
  tenant uuid;
  manager uuid;
  result numeric;
  row public.bikes%ROWTYPE;
  blocked boolean := false;
BEGIN
  BEGIN
    SELECT business_id INTO STRICT tenant FROM public.bikes WHERE id=purchased AND purchase_price=708.91 AND NOT purchase_price_from_components AND component_parts_cost=325;
    SELECT user_id INTO STRICT manager FROM public.profiles WHERE business_id=tenant AND role='admin' AND deleted_at IS NULL LIMIT 1;
    PERFORM set_config('request.jwt.claim.sub',manager::text,true);
    result := public.save_bike_component_costs(purchased,jsonb_build_object(wheel::text,400));
    SELECT * INTO row FROM public.bikes WHERE id=purchased;
    IF result<>708.91 OR row.purchase_price<>708.91 OR row.component_parts_cost<>400 OR row.purchase_price_from_components THEN RAISE EXCEPTION 'Wheel edit replaced acquisition'; END IF;
    IF current_setting('velo.component_cost_sync',true)='on' THEN RAISE EXCEPTION 'Cost-sync guard leaked beyond its update'; END IF;
    BEGIN
      UPDATE public.bikes SET component_parts_cost=999 WHERE id=purchased;
    EXCEPTION WHEN raise_exception THEN blocked:=true;
    END;
    IF NOT blocked THEN RAISE EXCEPTION 'Direct edits to the derived total were accepted'; END IF;
    result := public.save_bike_component_costs(purchased,jsonb_build_object(wheel::text,NULL));
    SELECT * INTO row FROM public.bikes WHERE id=purchased;
    IF result<>708.91 OR row.purchase_price<>708.91 OR row.component_parts_cost<>0 OR row.purchase_price_from_components THEN RAISE EXCEPTION 'Clearing wheels cleared purchase price'; END IF;
    UPDATE public.bikes SET purchase_price=0 WHERE id=purchased;
    result := public.save_bike_component_costs(purchased,jsonb_build_object(wheel::text,325));
    SELECT * INTO row FROM public.bikes WHERE id=purchased;
    IF result<>0 OR row.component_parts_cost<>325 OR row.purchase_price_from_components THEN RAISE EXCEPTION 'Zero acquisition was treated as missing'; END IF;
    result := public.save_bike_component_costs(purchased,jsonb_build_object(wheel::text,NULL));
    UPDATE public.bikes SET purchase_price=NULL,purchase_cost=708.91 WHERE id=purchased;
    result := public.save_bike_component_costs(purchased,jsonb_build_object(wheel::text,325));
    SELECT * INTO row FROM public.bikes WHERE id=purchased;
    IF result IS NOT NULL OR row.purchase_cost<>708.91 OR row.component_parts_cost<>325 OR row.purchase_price_from_components THEN RAISE EXCEPTION 'Fallback purchase cost was overwritten'; END IF;
    UPDATE public.bikes SET purchase_price=800 WHERE id=purchased;
    SELECT * INTO row FROM public.bikes WHERE id=purchased;
    IF row.purchase_price<>800 OR row.component_parts_cost<>325 THEN RAISE EXCEPTION 'Manual acquisition edit lost added costs'; END IF;
    result := public.save_bike_component_costs(built,jsonb_build_object(frame::text,1800));
    SELECT * INTO row FROM public.bikes WHERE id=built;
    IF result<>1800 OR NOT row.purchase_price_from_components OR row.component_parts_cost<>0 THEN RAISE EXCEPTION 'Component-only build did not retain its acquisition total'; END IF;
    result := public.save_bike_component_costs(built,jsonb_build_object(frame::text,NULL));
    SELECT * INTO row FROM public.bikes WHERE id=built;
    IF result IS NOT NULL OR row.purchase_price_from_components OR row.component_parts_cost<>0 THEN RAISE EXCEPTION 'Clearing a component-only build did not release its purchase price'; END IF;
    result := public.save_bike_component_costs(built,jsonb_build_object(frame::text,1750));
    SELECT * INTO row FROM public.bikes WHERE id=built;
    IF result<>1750 OR NOT row.purchase_price_from_components OR row.component_parts_cost<>0 THEN RAISE EXCEPTION 'A build without acquisition did not start component-only pricing'; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Component-cost separation regressions passed; rolling test writes back';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN
    RAISE NOTICE 'PASS: acquisition preservation, extra cost edit/clear, zero/fallback acquisition, manual edit, derived-total guard, component-only edit/clear/restart';
  END;
END;
$$;

-- Source changes must also recompute the additional-cost total, without changing agreement terms.
DO $$
DECLARE row public.bikes%ROWTYPE;
BEGIN
  BEGIN
    UPDATE public.bikes SET source='customer_consignment',owner_id=NULL,external_owner_id='77bf2d39-a779-4fa4-8d5e-a12dbf1214d0' WHERE id='24102eda-fe94-46f2-99f2-3502b4bf15b2' AND purchase_price_from_components AND purchase_price=1750;
    IF NOT FOUND THEN RAISE EXCEPTION 'Component-only fixture is not available'; END IF;
    SELECT * INTO row FROM public.bikes WHERE id='24102eda-fe94-46f2-99f2-3502b4bf15b2';
    IF row.purchase_price_from_components OR row.component_parts_cost<>1750 OR row.purchase_price IS NOT NULL THEN RAISE EXCEPTION 'Consignment conversion lost component costs or invented a price without an agreement'; END IF;
    UPDATE public.bike_component_costs SET cost_price=1800 WHERE bike_component_id='efddf70f-082b-48fd-9ef5-a7f3bfb5dae0';
    SELECT * INTO row FROM public.bikes WHERE id='24102eda-fe94-46f2-99f2-3502b4bf15b2';
    IF row.component_parts_cost<>1800 OR row.purchase_price_from_components OR row.purchase_price IS NOT NULL THEN RAISE EXCEPTION 'Consignment cost edit lost the additional total'; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX002',MESSAGE='Consignment source-change regressions passed; rolling test writes back';
  EXCEPTION WHEN SQLSTATE 'ZX002' THEN RAISE NOTICE 'PASS: component-only to consignment conversion, cost edit and missing agreement handling';
  END;
END;
$$;