-- Run against the connected database; the inner exception rolls back every test write.
-- A full-size list must save inside the upload's time allowance, and a cancelled upload must leave nothing behind.
DO $$
DECLARE tenant uuid; manager uuid; sup uuid; imp uuid; t0 timestamptz; secs numeric; i int; payload jsonb; n int;
BEGIN
  SELECT business_id INTO STRICT tenant FROM public.bikes WHERE reference='BPS-CIN-0CSU';
  SELECT user_id INTO STRICT manager FROM public.profiles WHERE business_id=tenant AND role='admin' AND deleted_at IS NULL LIMIT 1;
  BEGIN
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    PERFORM set_config('request.jwt.claim.sub',manager::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    INSERT INTO public.parts_suppliers(name) VALUES ('Rollback Scale Supplier') RETURNING id INTO sup;

    -- cancelled upload: its descriptions go too
    imp := public.parts_supplier_import_start(sup,'a.csv','{"product_code":"Code","name":"Name","trade_price":"Trade"}',2,false);
    PERFORM public.parts_supplier_import_rows(imp,'[{"product_code":"SC-1","name":"Scale part","trade_price":1,"details":{"Colour":"Black"}}]');
    PERFORM public.parts_supplier_import_cancel(imp);
    EXECUTE 'RESET ROLE';
    SELECT count(*) INTO n FROM public.parts_supplier_part_details WHERE supplier_id=sup;
    IF n<>0 THEN RAISE EXCEPTION 'A cancelled upload left % descriptions behind',n; END IF;
    EXECUTE 'SET LOCAL ROLE authenticated';

    -- 18,000 parts in groups of 250, then the final save
    imp := public.parts_supplier_import_start(sup,'big.csv','{"product_code":"Code","name":"Name","trade_price":"Trade","srp":"SRP"}',18000,false);
    FOR i IN 0..71 LOOP
      SELECT jsonb_agg(jsonb_build_object('product_code','TT-'||g,'name','Timing part number '||g||' '||md5(g::text),'barcode',(5000000000000+g)::text,
        'trade_price',10+g%50,'srp',30+g%70,'brand','Brand'||g%40,'category','Cat '||g%25,'stock','Y','image_url','https://example.com/img/'||g||'.jpg',
        'details',jsonb_build_object('Long description',repeat(md5(g::text)||' ',45),'Colour','Black','Size','M'))) INTO payload
      FROM generate_series(i*250+1,(i+1)*250) g;
      t0 := clock_timestamp();
      PERFORM public.parts_supplier_import_rows(imp,payload);
      IF clock_timestamp()-t0 > interval '10 seconds' THEN RAISE EXCEPTION 'A group of 250 took too long'; END IF;
    END LOOP;
    t0 := clock_timestamp();
    PERFORM public.parts_supplier_import_finish(imp);
    secs := extract(epoch from clock_timestamp()-t0);
    IF secs > 60 THEN RAISE EXCEPTION 'Final save took % seconds (allowance is 120)',secs; END IF;
    IF (SELECT total_count FROM public.parts_supplier_search('',sup) LIMIT 1)<>18000 THEN RAISE EXCEPTION 'Not every part was saved'; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname='parts_supplier_import_finish' AND 'statement_timeout=120s'=ANY(proconfig)) THEN RAISE EXCEPTION 'Final save lost its time allowance'; END IF;
    -- the final save must not take a table lock on the shared holding area (that caused "lock timeout")
    IF (SELECT prosrc ~ 'ANALYZE\s+public' OR NOT 'lock_timeout=60s'=ANY(proconfig) FROM pg_proc WHERE proname='parts_supplier_import_finish') THEN RAISE EXCEPTION 'Final save can fail on a lock again'; END IF;
    RAISE NOTICE 'final save took % s',secs;
    RAISE EXCEPTION 'ROLLBACK_OK';
  EXCEPTION WHEN OTHERS THEN
    EXECUTE 'RESET ROLE';
    IF SQLERRM <> 'ROLLBACK_OK' THEN RAISE; END IF;
  END;
END $$;
