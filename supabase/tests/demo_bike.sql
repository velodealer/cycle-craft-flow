-- Rollback-only regressions for the walkthrough demo bike. Nothing written here survives.
DO $$
DECLARE
  manager uuid := '28c049e1-5790-4d2d-b4f6-3b3cb0b86780';
  broximo uuid := '3eb6de56-eb88-4836-b854-6891f01dce67';
  demo uuid; px uuid; real_bike uuid; r jsonb; inv record; rejected boolean; msg text;
  counter_before bigint; time_before bigint; queue_before bigint; setting_before text; real_before text; n bigint;
BEGIN
  SELECT next_number INTO counter_before FROM public.invoice_counters WHERE business_id = broximo;
  SELECT count(*) INTO time_before FROM public.task_time_entries WHERE business_id = broximo;
  SELECT count(*) INTO queue_before FROM net.http_request_queue;
  SELECT md5(coalesce(value::text, '')) INTO setting_before FROM public.app_settings WHERE key = 'onboarding:' || broximo::text;
  SELECT md5(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'sale_price', sale_price, 'purchase_price', purchase_price, 'is_demo', is_demo) ORDER BY id)::text)
    INTO real_before FROM public.bikes WHERE business_id = broximo;
  IF counter_before IS NULL THEN RAISE EXCEPTION 'Fixture: Broximo has no invoice counter'; END IF;

    PERFORM set_config('request.jwt.claim.sub', manager::text, true);
    SET LOCAL ROLE authenticated;

    -- Check 6: an existing dealership has no walkthrough and is never asked to start one.
    r := public.walkthrough_status();
    IF r->'setting'->'walkthrough' IS NOT NULL AND r->'setting'->'walkthrough' <> 'null'::jsonb THEN RAISE EXCEPTION 'Existing dealership already has a walkthrough'; END IF;
    IF NOT coalesce((r->'setting'->>'completed')::boolean, false) THEN RAISE EXCEPTION 'Existing dealership would be sent to setup'; END IF;
    r := public.walkthrough_save('start_first');
    IF r->'walkthrough' IS NOT NULL AND r->'walkthrough' <> 'null'::jsonb THEN RAISE EXCEPTION 'First walkthrough started on an existing dealership'; END IF;

    -- Check 1: a first walkthrough in progress cannot be closed until the practice sale exists.
    RESET ROLE;
    UPDATE public.app_settings SET value = value || jsonb_build_object('walkthrough', jsonb_build_object('mode','first','started_by',manager,'finished',false,'flags','{}'::jsonb))
      WHERE key = 'onboarding:' || broximo::text;
    SET LOCAL ROLE authenticated;
    rejected := false;
    BEGIN PERFORM public.walkthrough_save('finish'); EXCEPTION WHEN OTHERS THEN rejected := SQLERRM LIKE 'Finish all eight steps%'; END;
    IF NOT rejected THEN RAISE EXCEPTION 'A first walkthrough was closed before step 8'; END IF;

    -- A real bike can never be turned into a demo bike.
    SELECT id INTO real_bike FROM public.bikes WHERE source = 'owned' AND sold_at IS NULL AND NOT is_demo AND part_exchange_invoice_id IS NULL
      AND status NOT IN ('sold','collected','delivered','split_for_parts') ORDER BY id LIMIT 1;
    IF real_bike IS NULL THEN RAISE EXCEPTION 'Fixture: no real unsold bike'; END IF;
    rejected := false;
    BEGIN UPDATE public.bikes SET is_demo = true WHERE id = real_bike; EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'A real bike was switched to demo'; END IF;

    -- The demo bike.
    INSERT INTO public.bikes (make, model, source, status, is_demo, is_electric, has_rear_shock, has_suspension_fork, has_dropper, has_accessories, purchase_price, asking_price, finance_scheme)
    VALUES ('Trek', 'Domane SL 6', 'owned', 'pending_intake', true, false, false, false, false, false, 1200, 1800, 'margin_scheme') RETURNING id INTO demo;
    rejected := false;
    BEGIN INSERT INTO public.bikes (make, model, source, status, is_demo, is_electric, has_rear_shock, has_suspension_fork, has_dropper, has_accessories)
      VALUES ('Second', 'Demo', 'owned', 'pending_intake', true, false, false, false, false, false);
    EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'A second demo bike was allowed'; END IF;
    rejected := false;
    BEGIN UPDATE public.bikes SET is_demo = false WHERE id = demo; EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'The demo mark was switched off'; END IF;
    rejected := false;
    BEGIN UPDATE public.bikes SET source = 'investor' WHERE id = demo; EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'The demo bike became an investor bike'; END IF;

    -- Check 3: nothing that leads to a connected service can be recorded against it.
    FOREACH msg IN ARRAY ARRAY['ebay_listings','shopify_listings','squarespace_listings','bike_collections','consignment_agreements'] LOOP
      rejected := false;
      BEGIN EXECUTE format('INSERT INTO public.%I (bike_id) VALUES ($1)', msg) USING demo;
      -- Refused either by the demo guard or, for tables signed-in users cannot write at all, by missing permission.
      EXCEPTION WHEN OTHERS THEN rejected := SQLERRM LIKE 'Demo bikes cannot%' OR SQLSTATE = '42501'; END;
      IF NOT rejected THEN RAISE EXCEPTION 'A % row was accepted for the demo bike', msg; END IF;
    END LOOP;
    rejected := false;
    BEGIN UPDATE public.bikes SET shopify_manual_listed_at = now() WHERE id = demo; EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'The demo bike was marked as listed on Shopify'; END IF;

    -- Check 4: moving it through the workshop records no staff time.
    UPDATE public.bikes SET status = 'cleaning', frame_number = 'DEMO12345678' WHERE id = demo;
    UPDATE public.bikes SET status = 'inspection' WHERE id = demo;
    UPDATE public.bikes SET status = 'photos' WHERE id = demo;
    UPDATE public.bikes SET status = 'ready' WHERE id = demo;

    -- Demo and real bikes cannot be exchanged against each other, and no stock parts come in on a practice sale.
    rejected := false;
    BEGIN PERFORM public.record_stock_sale(jsonb_build_object('kind','bike','bike_id',demo,'sale_gross',1800,'balance',1300,'net',1800,'vat_rate',0,
      'part_exchanges', jsonb_build_array(jsonb_build_object('bike_id', real_bike, 'value', 500))));
    EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'A real bike was taken against the demo sale'; END IF;
    rejected := false;
    BEGIN PERFORM public.record_stock_sale(jsonb_build_object('kind','bike','bike_id',demo,'sale_gross',1800,'balance',1700,'net',1800,'vat_rate',0,
      'part_exchange_parts', jsonb_build_array(jsonb_build_object('description','Wheelset','value',100))));
    EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'A stock part was taken against the demo sale'; END IF;

    -- Check 7: the practice sale with a £500 part exchange.
    r := public.record_stock_sale(jsonb_build_object('kind','bike','bike_id',demo,'sale_gross',1800,'balance',1300,'net',1800,'vat_rate',0,
      'new_customer', jsonb_build_object('name','Demo customer'),
      'part_exchanges', jsonb_build_array(jsonb_build_object('bike_id', null, 'value', 500,
        'bike', jsonb_build_object('make','Specialized','model','Allez Sport','year','2021','frame_number','DEMO87654321','bike_type','road')))));
    IF r->>'invoice_number' NOT LIKE 'DEMO-%' THEN RAISE EXCEPTION 'Practice invoice used a real number: %', r->>'invoice_number'; END IF;
    SELECT * INTO inv FROM public.invoices WHERE id = (r->>'invoice_id')::uuid;
    IF NOT inv.is_demo OR inv.total <> 1300 OR inv.part_exchange_value <> 500 OR inv.sale_gross <> 1800 THEN
      RAISE EXCEPTION 'Practice invoice wrong: demo %, total %, allowance %', inv.is_demo, inv.total, inv.part_exchange_value; END IF;
    px := (r->>'part_exchange_bike_id')::uuid;
    IF NOT EXISTS (SELECT 1 FROM public.bikes WHERE id = px AND is_demo AND status = 'intake' AND purchase_price = 500 AND acquired_via = 'part_exchange') THEN
      RAISE EXCEPTION 'Part exchange bike is not a demo bike in Intake costing 500'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.external_owners WHERE id = inv.external_customer_id AND is_demo) THEN RAISE EXCEPTION 'Practice sale used a real customer'; END IF;
    -- A real sale cannot take the demo part-exchange bike.
    rejected := false;
    BEGIN UPDATE public.bikes SET part_exchange_invoice_id = NULL WHERE id = px;
      PERFORM public.record_stock_sale(jsonb_build_object('kind','bike','bike_id',real_bike,'sale_gross',1800,'balance',1300,'net',1800,'vat_rate',0,
        'new_customer', jsonb_build_object('name','Regression only'),
        'part_exchanges', jsonb_build_array(jsonb_build_object('bike_id', px, 'value', 500))));
    EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'The demo bike was taken against a real sale'; END IF;
    -- Changing the demo sale price never queues an accounting update.
    UPDATE public.bikes SET sale_price = 1750 WHERE id = demo;

    -- A demo invoice keeps its DEMO number, and a real invoice can never take one.
    rejected := false;
    BEGIN UPDATE public.invoices SET invoice_number = 'INV-999999' WHERE id = inv.id; EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'Demo invoice was renumbered'; END IF;

    -- With all eight steps done (the practice sale exists) the first walkthrough can be finished.
    r := public.walkthrough_save('finish');
    IF NOT (r->'walkthrough'->>'finished')::boolean THEN RAISE EXCEPTION 'First walkthrough could not be finished after step 8'; END IF;

    -- Replay can be started, flagged and closed by a manager; unknown steps are refused.
    r := public.walkthrough_save('start_replay');
    IF r->'walkthrough'->>'mode' <> 'replay' THEN RAISE EXCEPTION 'Replay did not start'; END IF;
    PERFORM public.walkthrough_save('flag', 'label_printed');
    rejected := false;
    BEGIN PERFORM public.walkthrough_save('flag', 'completed'); EXCEPTION WHEN OTHERS THEN rejected := true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'Unknown walkthrough flag accepted'; END IF;
    r := public.walkthrough_save('finish');
    IF NOT (r->'walkthrough'->>'finished')::boolean THEN RAISE EXCEPTION 'Replay could not be closed'; END IF;
    RESET ROLE;

    -- Checks 3 and 4, measured: no staff time, no invoice number used, no outbound request queued.
    SELECT count(*) INTO n FROM public.task_time_entries WHERE business_id = broximo;
    IF n <> time_before THEN RAISE EXCEPTION 'Demo bike recorded staff time'; END IF;
    SELECT next_number INTO n FROM public.invoice_counters WHERE business_id = broximo;
    IF n <> counter_before THEN RAISE EXCEPTION 'Demo sale used an invoice number'; END IF;
    SELECT count(*) INTO n FROM net.http_request_queue;
    IF n <> queue_before THEN RAISE EXCEPTION 'Demo sale queued an outbound request'; END IF;
    -- With full server access the demo guard itself must still refuse every one of these tables.
    FOREACH msg IN ARRAY ARRAY['ebay_listings','shopify_listings','squarespace_listings','bike_collections','consignment_agreements'] LOOP
      rejected := false;
      BEGIN EXECUTE format('INSERT INTO public.%I (bike_id) VALUES ($1)', msg) USING demo;
      EXCEPTION WHEN OTHERS THEN rejected := SQLERRM LIKE 'Demo bikes cannot%'; END;
      IF NOT rejected THEN RAISE EXCEPTION 'Server access could add a % row for the demo bike', msg; END IF;
    END LOOP;

      -- Check 5: removal (same order as the walkthrough-demo function) leaves nothing behind.
      RESET ROLE;
      UPDATE public.bikes SET part_exchange_invoice_id = NULL WHERE business_id = broximo AND is_demo;
      DELETE FROM public.invoices WHERE business_id = broximo AND is_demo;
      DELETE FROM public.parts WHERE bike_id IN (demo, px) OR stripped_from_bike_id IN (demo, px);
      DELETE FROM public.jobs WHERE bike_id IN (demo, px);
      DELETE FROM public.bikes WHERE business_id = broximo AND is_demo;
      DELETE FROM public.external_owners WHERE business_id = broximo AND is_demo;
      IF EXISTS (SELECT 1 FROM public.bikes WHERE is_demo AND business_id = broximo)
         OR EXISTS (SELECT 1 FROM public.invoices WHERE is_demo AND business_id = broximo)
         OR EXISTS (SELECT 1 FROM public.external_owners WHERE is_demo AND business_id = broximo)
         OR EXISTS (SELECT 1 FROM public.bike_activity WHERE bike_id IN (demo, px))
         OR EXISTS (SELECT 1 FROM public.jobs WHERE bike_id IN (demo, px))
         OR EXISTS (SELECT 1 FROM public.task_time_entries WHERE bike_id IN (demo, px))
         OR EXISTS (SELECT 1 FROM public.sale_drafts WHERE bike_id IN (demo, px)) THEN
        RAISE EXCEPTION 'Removing the demo bike left records behind';
      END IF;
      RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = 'rollback test fixtures';
EXCEPTION WHEN SQLSTATE 'ZX001' THEN
  RESET ROLE;
  -- Everything above was rolled back: the dealership is exactly as it was.
  IF (SELECT next_number FROM public.invoice_counters WHERE business_id = broximo) <> counter_before THEN RAISE EXCEPTION 'Invoice counter changed'; END IF;
  IF (SELECT count(*) FROM public.task_time_entries WHERE business_id = broximo) <> time_before THEN RAISE EXCEPTION 'Staff time changed'; END IF;
  IF EXISTS (SELECT 1 FROM public.bikes WHERE is_demo) OR EXISTS (SELECT 1 FROM public.invoices WHERE is_demo) OR EXISTS (SELECT 1 FROM public.external_owners WHERE is_demo) THEN RAISE EXCEPTION 'Demo rows survived the test'; END IF;
  IF (SELECT md5(coalesce(value::text, '')) FROM public.app_settings WHERE key = 'onboarding:' || broximo::text) IS DISTINCT FROM setting_before THEN RAISE EXCEPTION 'Setup record changed'; END IF;
  IF (SELECT md5(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'sale_price', sale_price, 'purchase_price', purchase_price, 'is_demo', is_demo) ORDER BY id)::text)
      FROM public.bikes WHERE business_id = broximo) IS DISTINCT FROM real_before THEN RAISE EXCEPTION 'Real bikes changed'; END IF;
  IF has_function_privilege('anon', 'public.walkthrough_save(text,text)', 'EXECUTE') OR has_function_privilege('anon', 'public.walkthrough_status()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Walkthrough actions are open to anonymous callers'; END IF;
END $$;
