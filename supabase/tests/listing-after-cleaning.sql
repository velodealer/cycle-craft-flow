-- Live regression check; every bike and activity write is rolled back.
DO $$
DECLARE
  original public.bikes;
  stage text;
  actual text;
  logged_from text;
BEGIN
  SELECT * INTO STRICT original FROM public.bikes
  WHERE is_demo = false AND status = 'inspection'
  ORDER BY reference LIMIT 1;
  BEGIN
    FOREACH stage IN ARRAY ARRAY['inspection','pending_approval','repair','photos','ready'] LOOP
      UPDATE public.bikes SET status = stage::public.bike_status WHERE id = original.id;
      PERFORM public.promote_bike_to_listed(original.id, 'rollback-test');
      SELECT status::text INTO actual FROM public.bikes WHERE id = original.id;
      IF actual <> 'listed' THEN RAISE EXCEPTION '% was not promoted', stage; END IF;
      SELECT detail->>'from' INTO logged_from FROM public.bike_activity
      WHERE bike_id = original.id AND action = 'auto_listed'
        AND detail->>'channel' = 'rollback-test' AND detail->>'from' = stage
      LIMIT 1;
      IF logged_from <> stage THEN RAISE EXCEPTION 'Wrong previous stage logged for %: %', stage, logged_from; END IF;
    END LOOP;
    UPDATE public.bikes SET status = 'inspection', shopify_manual_listed_at = NULL WHERE id = original.id;
    UPDATE public.bikes SET shopify_manual_listed_at = now() WHERE id = original.id;
    SELECT status::text INTO actual FROM public.bikes WHERE id = original.id;
    IF actual <> 'listed' THEN RAISE EXCEPTION 'Manual Shopify tick did not promote Inspection'; END IF;
    FOREACH stage IN ARRAY ARRAY['intake','cleaning','sold'] LOOP
      UPDATE public.bikes SET status = stage::public.bike_status WHERE id = original.id;
      PERFORM public.promote_bike_to_listed(original.id, 'rollback-test');
      SELECT status::text INTO actual FROM public.bikes WHERE id = original.id;
      IF actual <> stage THEN RAISE EXCEPTION '% was incorrectly promoted', stage; END IF;
    END LOOP;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback listing stage fixtures';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN
    RAISE NOTICE 'Post-cleaning promotion, refusal stages and history checks passed; all writes rolled back';
  END;
  SELECT status::text INTO actual FROM public.bikes WHERE id = original.id;
  IF actual IS DISTINCT FROM original.status::text THEN
    RAISE EXCEPTION 'Regression changes were not rolled back';
  END IF;
END $$;
