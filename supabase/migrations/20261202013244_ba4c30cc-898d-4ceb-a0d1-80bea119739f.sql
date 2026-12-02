CREATE OR REPLACE FUNCTION public.set_bike_reference()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_base text; v_candidate text; v_n int := 1;
  v_old_serial text; v_new_serial text; v_force boolean; v_lock text;
BEGIN
  v_new_serial := COALESCE(NULLIF(TRIM(COALESCE(NEW.frame_number, '')), ''), NULLIF(TRIM(COALESCE(NEW.serial_number, '')), ''));
  IF TG_OP = 'INSERT' THEN
    IF NEW.reference IS NOT NULL AND NEW.reference <> '' THEN RETURN NEW; END IF;
  ELSE
    v_force := NEW.reference IS NULL OR NEW.reference = '';
    IF NOT v_force THEN
      v_old_serial := COALESCE(NULLIF(TRIM(COALESCE(OLD.frame_number, '')), ''), NULLIF(TRIM(COALESCE(OLD.serial_number, '')), ''));
      IF v_new_serial IS NULL OR v_new_serial IS NOT DISTINCT FROM v_old_serial THEN RETURN NEW; END IF;
      IF NEW.reference IS DISTINCT FROM OLD.reference THEN RETURN NEW; END IF;
    END IF;
    v_lock := public.bike_reference_lock_reason(NEW.id, NEW.status::text, NEW.shopify_manual_listed_at);
    IF v_lock IS NOT NULL THEN
      IF v_force THEN
        RAISE EXCEPTION 'This bike ID cannot be changed because %. Existing sale and listing references must stay unchanged.', v_lock USING ERRCODE = 'P0001';
      END IF;
      RETURN NEW;
    END IF;
  END IF;
  v_base := public.generate_bike_reference(NEW.make, v_new_serial, NEW.id, COALESCE(NEW.business_id, public.current_business_id()));
  IF TG_OP = 'UPDATE' AND OLD.reference IS NOT NULL
     AND (OLD.reference = v_base OR OLD.reference ~ ('^' || v_base || '-[0-9]+$')) THEN
    NEW.reference := OLD.reference;
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('bike-reference:' || v_base, 0));
  v_candidate := v_base;
  WHILE EXISTS (SELECT 1 FROM public.bikes WHERE reference = v_candidate AND id <> NEW.id) LOOP
    v_n := v_n + 1; v_candidate := v_base || '-' || v_n::text;
  END LOOP;
  NEW.reference := v_candidate;
  IF TG_OP = 'UPDATE' AND OLD.reference IS DISTINCT FROM v_candidate THEN
    INSERT INTO public.bike_activity (bike_id, business_id, kind, action, summary, detail, actor_id)
    VALUES (NEW.id, NEW.business_id, 'detail_change', 'reference_changed',
      'Bike ID changed from ' || COALESCE(OLD.reference, '—') || ' to ' || v_candidate,
      jsonb_build_object('from', OLD.reference, 'to', v_candidate), public.current_profile_id());
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_bike_reference() FROM PUBLIC, anon, authenticated;