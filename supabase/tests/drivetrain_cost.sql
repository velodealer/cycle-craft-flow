-- Run against the connected database; the inner exception rolls back every test write.
DO $$
DECLARE
  bike uuid;
  tenant uuid;
  manager uuid;
  mechanic uuid;
  other_manager uuid;
  crank uuid;
  baseline numeric;
  before_parts jsonb;
  after_parts jsonb;
  changed public.bikes;
  blocked boolean;
BEGIN
  SELECT id,business_id INTO STRICT bike,tenant FROM public.bikes WHERE reference='BPS-CIN-0CSU';
  SELECT user_id INTO STRICT manager FROM public.profiles WHERE business_id=tenant AND role='admin' AND deleted_at IS NULL LIMIT 1;
  SELECT p.user_id INTO STRICT mechanic FROM public.profiles p WHERE p.business_id=tenant AND p.role='mechanic' AND p.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('admin','owner','accountant')) LIMIT 1;
  SELECT user_id INTO STRICT other_manager FROM public.profiles WHERE business_id<>tenant AND role='admin' AND deleted_at IS NULL LIMIT 1;
  SELECT id INTO STRICT crank FROM public.bike_components WHERE bike_id=bike AND slot='crank';
  SELECT jsonb_agg(to_jsonb(bc) ORDER BY bc.id) INTO before_parts FROM public.bike_components bc WHERE bc.bike_id=bike;
  BEGIN
    PERFORM set_config('request.jwt.claim.sub',manager::text,true);
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM public.save_bike_component_costs(bike,'{"drivetrain":null}');
    SELECT purchase_price INTO baseline FROM public.bikes WHERE id=bike;
    PERFORM public.save_bike_component_costs(bike,jsonb_build_object(crank::text,100));
    PERFORM public.save_bike_component_costs(bike,'{"drivetrain":500}');
    SELECT * INTO changed FROM public.bikes WHERE id=bike;
    IF changed.purchase_price<>baseline+500 OR changed.component_parts_cost<>0 OR NOT changed.purchase_price_from_components THEN
      RAISE EXCEPTION 'Combined cost did not count once in build acquisition';
    END IF;
    IF EXISTS (SELECT 1 FROM public.bike_component_costs WHERE bike_component_id=crank) THEN RAISE EXCEPTION 'Individual cost was not replaced'; END IF;
    SELECT jsonb_agg(to_jsonb(bc) ORDER BY bc.id) INTO after_parts FROM public.bike_components bc WHERE bc.bike_id=bike;
    IF before_parts IS DISTINCT FROM after_parts THEN RAISE EXCEPTION 'Combined cost changed fitted specifications'; END IF;
    blocked:=false;
    BEGIN
      PERFORM public.save_bike_component_costs(bike,jsonb_build_object(crank::text,10));
    EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%combined drivetrain cost%'; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Individual cost double counting accepted'; END IF;
    blocked:=false;
    BEGIN PERFORM public.save_bike_component_costs(bike,'{"drivetrain":-1}');
    EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%finite number%'; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Negative cost accepted'; END IF;
    blocked:=false;
    PERFORM set_config('request.jwt.claim.sub',other_manager::text,true);
    BEGIN PERFORM public.save_bike_component_costs(bike,'{"drivetrain":500}');
    EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%Bike not found%'; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Another dealership cost accepted'; END IF;
    PERFORM set_config('request.jwt.claim.sub',mechanic::text,true);
    IF EXISTS (SELECT 1 FROM public.bike_component_costs WHERE bike_id=bike) THEN RAISE EXCEPTION 'Mechanic can read costs'; END IF;
    blocked:=false;
    BEGIN PERFORM public.save_bike_component_costs(bike,'{"drivetrain":600}');
    EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%Only owners%'; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Mechanic can save costs'; END IF;
    PERFORM set_config('request.jwt.claim.sub',manager::text,true);
    PERFORM public.save_bike_component_costs(bike,'{"drivetrain":null}');
    SELECT * INTO changed FROM public.bikes WHERE id=bike;
    IF changed.purchase_price IS DISTINCT FROM baseline THEN RAISE EXCEPTION 'Clearing cost changed other build costs'; END IF;
    DELETE FROM public.bike_component_costs WHERE bike_id=bike;
    UPDATE public.bikes SET purchase_price=1000 WHERE id=bike;
    PERFORM public.save_bike_component_costs(bike,'{"drivetrain":500}');
    SELECT * INTO changed FROM public.bikes WHERE id=bike;
    IF changed.purchase_price<>1000 OR changed.component_parts_cost<>500 OR changed.purchase_price_from_components THEN RAISE EXCEPTION 'Purchased bike acquisition changed'; END IF;
    PERFORM public.save_bike_component_costs(bike,'{"drivetrain":0}');
    IF NOT EXISTS (SELECT 1 FROM public.bike_component_costs WHERE bike_id=bike AND cost_scope='drivetrain' AND cost_price=0) THEN RAISE EXCEPTION 'Zero cost not retained'; END IF;
    PERFORM public.save_bike_component_costs(bike,'{"drivetrain":null}');
    SELECT * INTO changed FROM public.bikes WHERE id=bike;
    IF changed.purchase_price<>1000 OR changed.component_parts_cost<>0 THEN RAISE EXCEPTION 'Clearing cost changed purchased acquisition'; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='All drivetrain cost tests passed; rollback';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN
    RAISE NOTICE 'PASS: combined cost, unchanged specs, replacement not double count, negative/zero/clear, build vs purchased acquisition, mechanic privacy and tenant isolation; all writes rolled back';
  END;
END;
$$;