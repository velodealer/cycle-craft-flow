-- Run against the connected database; the inner exception rolls back every test write.
DO $$
DECLARE
  tenant uuid; manager uuid; mechanic uuid; other_manager uuid;
  sup uuid; imp uuid; price uuid; counts jsonb; r record; res jsonb; lot uuid; rest uuid; blocked boolean; n integer;
BEGIN
  SELECT business_id INTO STRICT tenant FROM public.bikes WHERE reference='BPS-CIN-0CSU';
  SELECT user_id INTO STRICT manager FROM public.profiles WHERE business_id=tenant AND role='admin' AND deleted_at IS NULL LIMIT 1;
  SELECT p.user_id INTO STRICT mechanic FROM public.profiles p WHERE p.business_id=tenant AND p.role='mechanic' AND p.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('admin','owner','accountant')) LIMIT 1;
  SELECT user_id INTO STRICT other_manager FROM public.profiles WHERE business_id<>tenant AND role='admin' AND deleted_at IS NULL LIMIT 1;
  BEGIN
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    PERFORM set_config('request.jwt.claim.sub',manager::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';

    -- supplier + full upload: staged, previewed, then swapped in
    INSERT INTO public.parts_suppliers(name) VALUES ('Rollback Test Supplier') RETURNING id INTO sup;
    imp := public.parts_supplier_import_start(sup,'list.csv','{"product_code":"Code","name":"Name","trade_price":"Trade","srp":"SRP"}',2,false);
    PERFORM public.parts_supplier_import_rows(imp,'[{"product_code":"RB-1","name":"Rollback Tube 700c","barcode":"05021646001003","trade_price":10,"srp":20,"brand":"RB","details":{"Weight":"100g","Trade Price 2":"9.00"}}]');
    blocked:=false;
    BEGIN PERFORM public.parts_supplier_import_finish(imp);
    EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM LIKE '%did not finish%'; END;
    IF NOT blocked THEN RAISE EXCEPTION 'A cut-off upload replaced the list'; END IF;
    PERFORM public.parts_supplier_import_rows(imp,'[{"product_code":"RB-2","name":"Rollback Tyre","trade_price":30,"srp":25}]');
    counts := public.parts_supplier_import_preview(imp);
    IF (counts->>'new')::int<>2 OR (counts->>'staged')::int<>2 THEN RAISE EXCEPTION 'Preview counts wrong: %',counts; END IF;
    PERFORM public.parts_supplier_import_finish(imp);

    -- search: manager sees prices; exact barcode and code-without-punctuation match
    SELECT * INTO r FROM public.parts_supplier_search('rollback tube',sup);
    IF r.id IS NULL OR r.trade_price<>10 OR r.total_count<>1 OR r.fuzzy OR NOT r.has_details THEN RAISE EXCEPTION 'Manager search wrong'; END IF;
    price := r.id;
    IF (SELECT count(*) FROM public.parts_supplier_search('rb1',sup))<>1 THEN RAISE EXCEPTION 'Code without punctuation did not match'; END IF;
    SELECT * INTO r FROM public.parts_supplier_search('rolback tyr',sup);
    IF r.id IS NULL OR NOT r.fuzzy THEN RAISE EXCEPTION 'Closest-name fallback missing'; END IF;

    -- prices-only upload changes price, never names or listing
    imp := public.parts_supplier_import_start(sup,'prices.csv','{"product_code":"Code","trade_price":"Trade"}',1,true);
    PERFORM public.parts_supplier_import_rows(imp,'[{"product_code":"RB-1","name":"","trade_price":12}]');
    PERFORM public.parts_supplier_import_finish(imp);
    SELECT * INTO r FROM public.parts_supplier_search('RB-1',sup);
    IF r.trade_price<>12 OR r.name<>'Rollback Tube 700c' OR r.srp<>20 THEN RAISE EXCEPTION 'Prices-only upload changed more than the trade price'; END IF;
    IF (SELECT count(*) FROM public.parts_supplier_search('',sup))<>2 THEN RAISE EXCEPTION 'Prices-only upload delisted parts'; END IF;

    -- mechanic: can search, scan and receive, never sees or sets money
    PERFORM set_config('request.jwt.claim.sub',mechanic::text,true);
    SELECT * INTO r FROM public.parts_supplier_search('rollback tube',sup,25,0,false,NULL,NULL,NULL,'trade_desc');
    IF r.id IS NULL OR r.trade_price IS NOT NULL OR r.srp IS NOT NULL OR r.price_breaks IS NOT NULL THEN RAISE EXCEPTION 'Mechanic received supplier prices'; END IF;
    IF public.parts_supplier_part_details_get(price) ? 'Trade Price 2' OR NOT public.parts_supplier_part_details_get(price) ? 'Weight' THEN RAISE EXCEPTION 'Mechanic details not stripped of prices'; END IF;
    res := public.parts_barcode_lookup('5021646001003');
    IF jsonb_array_length(res->'supplier')<>1 OR (res->'supplier'->0->>'trade_price') IS NOT NULL THEN RAISE EXCEPTION 'Mechanic barcode lookup wrong: %',res; END IF;
    blocked:=false;
    BEGIN PERFORM public.parts_supplier_import_start(sup,'x.csv','{}',1,false);
    EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Mechanic could upload a price list'; END IF;
    res := public.parts_stock_receive(jsonb_build_array(jsonb_build_object('supplier_price_id',price,'qty',3,'unit_cost',0.01,'sale_price',0.01)));
    lot := (res->'part_ids'->>0)::uuid;
    PERFORM set_config('request.jwt.claim.sub',manager::text,true);
    SELECT quantity,cost_price,sale_price,purchase_vat_treatment,barcode,business_id INTO r FROM public.parts WHERE id=lot;
    -- trade 12 ex VAT -> 14.40 inc VAT; selling halfway between 14.40 and 20 -> 16.99
    IF r.quantity<>3 OR r.cost_price<>14.40 OR r.sale_price<>16.99 OR r.purchase_vat_treatment<>'standard_20' OR r.barcode<>'05021646001003' OR r.business_id<>tenant THEN
      RAISE EXCEPTION 'Received stock wrong: %',to_jsonb(r); END IF;

    -- scanning an existing line costs the new delivery from the current list, not the old line; an explicit manager cost wins
    UPDATE public.parts SET cost_price=1 WHERE id=lot;
    IF (SELECT cost_price FROM public.parts WHERE id=(public.parts_stock_receive(jsonb_build_array(jsonb_build_object('part_id',lot,'qty',1)))->'part_ids'->>0)::uuid)<>14.40 THEN RAISE EXCEPTION 'Scan of an existing line used the old cost'; END IF;
    IF (SELECT cost_price FROM public.parts WHERE id=(public.parts_stock_receive(jsonb_build_array(jsonb_build_object('part_id',lot,'qty',1,'unit_cost',9)))->'part_ids'->>0)::uuid)<>9 THEN RAISE EXCEPTION 'Explicit cost ignored'; END IF;
    DELETE FROM public.parts WHERE supplier_price_id=price AND id<>lot;
    UPDATE public.parts SET cost_price=14.40 WHERE id=lot;

    -- a scan now finds the stock line; a count replaces its number; history explains both
    res := public.parts_barcode_lookup('5021646001003');
    IF jsonb_array_length(res->'stock')<>1 OR (res->'stock'->0->>'id')::uuid<>lot THEN RAISE EXCEPTION 'Stock barcode lookup wrong'; END IF;
    PERFORM public.parts_stock_adjust(lot,5,'Stock count by scan');
    blocked:=false;
    BEGIN PERFORM public.parts_stock_adjust(lot,0,NULL);
    EXCEPTION WHEN raise_exception THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'A zero count was accepted'; END IF;
    IF (SELECT array_agg(movement||':'||qty_change||':'||qty_after ORDER BY created_at, qty_after) FROM public.part_stock_movements WHERE part_id=lot)
       IS DISTINCT FROM ARRAY['receive:3:3','adjust:2:5'] THEN RAISE EXCEPTION 'Stock history wrong'; END IF;

    -- using one unit leaves the rest in stock as their own line, with the history
    UPDATE public.parts SET stock_status='sold' WHERE id=lot;
    SELECT id INTO STRICT rest FROM public.parts WHERE supplier_price_id=price AND stock_status='in_stock';
    IF (SELECT quantity FROM public.parts WHERE id=lot)<>1 OR (SELECT quantity FROM public.parts WHERE id=rest)<>4 THEN RAISE EXCEPTION 'Using one unit did not split the line'; END IF;
    SELECT count(*) INTO n FROM public.part_stock_movements WHERE part_id=rest;
    IF n<>3 THEN RAISE EXCEPTION 'History did not follow the remaining stock'; END IF;

    -- another dealership sees and reaches nothing
    PERFORM set_config('request.jwt.claim.sub',other_manager::text,true);
    IF EXISTS (SELECT 1 FROM public.parts_suppliers WHERE id=sup) OR EXISTS (SELECT 1 FROM public.part_stock_movements WHERE part_id=rest)
       OR EXISTS (SELECT 1 FROM public.parts_supplier_search('rollback',NULL)) THEN RAISE EXCEPTION 'Another dealership can see supplier data'; END IF;
    IF jsonb_array_length(public.parts_barcode_lookup('5021646001003')->'supplier')<>0 THEN RAISE EXCEPTION 'Another dealership can scan this supplier part'; END IF;
    blocked:=false;
    BEGIN PERFORM public.parts_stock_receive(jsonb_build_array(jsonb_build_object('supplier_price_id',price,'qty',1)));
    EXCEPTION WHEN raise_exception THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Another dealership received this supplier part'; END IF;
    blocked:=false;
    BEGIN PERFORM public.parts_stock_adjust(rest,9,NULL);
    EXCEPTION WHEN raise_exception THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Another dealership counted this stock'; END IF;
    -- supplier prices are never readable directly
    blocked:=false;
    BEGIN PERFORM 1 FROM public.parts_supplier_prices LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Supplier prices are readable directly'; END IF;

    RAISE EXCEPTION 'ROLLBACK_OK';
  EXCEPTION WHEN OTHERS THEN
    EXECUTE 'RESET ROLE';
    IF SQLERRM <> 'ROLLBACK_OK' THEN RAISE; END IF;
  END;
END $$;
