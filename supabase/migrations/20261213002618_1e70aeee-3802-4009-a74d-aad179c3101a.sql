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