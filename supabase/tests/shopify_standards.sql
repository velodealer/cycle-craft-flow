-- All writes are rolled back by the caught exception; safe against the connected database.
DO $$
DECLARE bike uuid; tenant uuid; manager uuid; mechanic uuid; other_manager uuid; ref text; result jsonb; blocked boolean;
BEGIN
  SELECT id,business_id,reference INTO STRICT bike,tenant,ref FROM bikes WHERE reference='BPS-CIN-0CSU';
  SELECT user_id INTO STRICT manager FROM profiles WHERE business_id=tenant AND role='admin' AND deleted_at IS NULL LIMIT 1;
  SELECT p.user_id INTO STRICT mechanic FROM profiles p WHERE business_id=tenant AND role='mechanic' AND deleted_at IS NULL
    AND NOT EXISTS(SELECT 1 FROM staff_roles s WHERE s.profile_id=p.id AND s.role IN ('admin','owner','accountant')) LIMIT 1;
  SELECT user_id INTO STRICT other_manager FROM profiles WHERE business_id<>tenant AND role='admin' AND deleted_at IS NULL LIMIT 1;
  BEGIN
    UPDATE bikes SET shopify_handle=NULL WHERE id=bike;
    PERFORM set_config('request.jwt.claim.sub',manager::text,true);
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    IF reserve_shopify_handle(bike,'first-handle') <> 'first-handle' THEN RAISE EXCEPTION 'first handle not saved'; END IF;
    IF reserve_shopify_handle(bike,'changed-title') <> 'first-handle' THEN RAISE EXCEPTION 'title changed handle'; END IF;
    result := import_shopify_handles(jsonb_build_array(jsonb_build_object('sku',ref,'handle','existing-shopify-handle'),jsonb_build_object('sku','NO-SUCH-SKU','handle','unmatched')));
    IF (result->>'imported')::integer <> 1 OR result->'unmatched' <> '["NO-SUCH-SKU"]'::jsonb THEN RAISE EXCEPTION 'import summary incorrect: %', result; END IF;
    IF reserve_shopify_handle(bike,'changed-title') <> 'existing-shopify-handle' THEN RAISE EXCEPTION 'imported handle not reused'; END IF;
    blocked:=false;
    BEGIN PERFORM import_shopify_handles('[{"sku":"X","handle":"x"},{"sku":"X","handle":"y"}]'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'duplicate SKU accepted'; END IF;
    blocked:=false;
    BEGIN UPDATE app_settings SET value='{"enabled":"yes","cost_basis":"total"}' WHERE key='shopify_standards:'||tenant::text; EXCEPTION WHEN OTHERS THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'invalid standards accepted'; END IF;
    EXECUTE 'RESET ROLE';
    PERFORM set_config('request.jwt.claim.sub',mechanic::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    blocked:=false;
    BEGIN PERFORM import_shopify_handles(jsonb_build_array(jsonb_build_object('sku',ref,'handle','mechanic-import'))); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'mechanic imported handles'; END IF;
    IF has_any_role(ARRAY['admin','owner','accountant']::user_role[]) THEN RAISE EXCEPTION 'mechanic can export cost'; END IF;
    EXECUTE 'RESET ROLE';
    PERFORM set_config('request.jwt.claim.sub',other_manager::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    blocked:=false;
    BEGIN PERFORM reserve_shopify_handle(bike,'cross-tenant'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'cross-tenant handle save accepted'; END IF;
    result:=import_shopify_handles(jsonb_build_array(jsonb_build_object('sku',ref,'handle','cross-tenant')));
    IF (result->>'imported')::integer <> 0 THEN RAISE EXCEPTION 'cross-tenant import changed a bike'; END IF;
    EXECUTE 'RESET ROLE';
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback successful Shopify tests';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Shopify handles, manager import, mechanic cost and tenant isolation checks passed; all writes rolled back';
  END;
END $$;
