-- Live regression check; every bike edit is rolled back by the inner exception.
DO $$
DECLARE
  staff uuid := 'aaeacdd9-7a96-4336-a3d9-d2c52e32736d';
  original public.bikes;
  changed public.bikes;
  manager uuid;
  rejected boolean;
  touched integer;
BEGIN
  SELECT * INTO STRICT original FROM public.bikes
  WHERE id = '6832f318-c4b9-44d5-8448-4ed6db0a5eb7';
  SELECT p.user_id INTO manager FROM public.profiles p
  WHERE p.business_id = original.business_id AND p.deleted_at IS NULL
    AND (p.role IN ('owner','admin') OR EXISTS (
      SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id
        AND s.role IN ('owner','admin') AND s.business_id=p.business_id
    )) LIMIT 1;
  IF manager IS NULL THEN RAISE EXCEPTION 'Missing manager fixture'; END IF;
  IF original.source <> 'investor' OR original.investor_id = staff THEN
    RAISE EXCEPTION 'Expected a bike allocated to another investor';
  END IF;
  BEGIN
    PERFORM set_config('request.jwt.claim.sub',staff::text,true);
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    IF NOT public.has_role('mechanic') OR NOT public.has_role('investor') THEN
      RAISE EXCEPTION 'Dual-role fixture lost a role';
    END IF;
    IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id=original.investor_id) THEN
      RAISE EXCEPTION 'Mechanic unexpectedly sees another investor profile';
    END IF;
    UPDATE public.bikes SET status='cleaning', accessories_included='intake regression'
      WHERE id=original.id RETURNING * INTO changed;
    IF changed.id IS NULL OR changed.status <> 'cleaning'
      OR changed.investor_id IS DISTINCT FROM original.investor_id
      OR changed.profit_share_pct IS DISTINCT FROM original.profit_share_pct
      OR changed.purchase_price IS DISTINCT FROM original.purchase_price THEN
      RAISE EXCEPTION 'Intake failed or altered investment values';
    END IF;
    -- Subsequent workshop/checklist edits share the same validation trigger.
    UPDATE public.bikes SET accessories_included='workshop regression' WHERE id=original.id;
    GET DIAGNOSTICS touched = ROW_COUNT;
    IF touched <> 1 THEN RAISE EXCEPTION 'Workshop edit failed'; END IF;
    rejected := false;
    BEGIN
      UPDATE public.bikes SET profit_share_pct=37 WHERE id=original.id;
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM LIKE '%Only dealership owners and admins%' THEN rejected:=true; ELSE RAISE; END IF;
    END;
    IF NOT rejected THEN RAISE EXCEPTION 'Mechanic changed investor allocation'; END IF;
    PERFORM set_config('request.jwt.claim.sub',manager::text,true);
    -- A legitimate allocation to a dual-role staff member validates privately.
    UPDATE public.bikes SET investor_id=staff, profit_share_pct=37 WHERE id=original.id;
    rejected := false;
    BEGIN
      UPDATE public.bikes SET investor_id=gen_random_uuid() WHERE id=original.id;
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM LIKE '%Investor must belong to this dealership%' THEN rejected:=true; ELSE RAISE; END IF;
    END;
    IF NOT rejected THEN RAISE EXCEPTION 'Invalid investor accepted'; END IF;
    rejected := false;
    BEGIN
      UPDATE public.bikes SET profit_share_pct=101 WHERE id=original.id;
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM LIKE '%between 0 and 100%' THEN rejected:=true; ELSE RAISE; END IF;
    END;
    IF NOT rejected THEN RAISE EXCEPTION 'Invalid profit share accepted'; END IF;
    RAISE EXCEPTION USING ERRCODE='PZ001', MESSAGE='rollback intake fixtures';
  EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
  END;
  SELECT * INTO changed FROM public.bikes WHERE id=original.id;
  IF changed.status IS DISTINCT FROM original.status
    OR changed.investor_id IS DISTINCT FROM original.investor_id
    OR changed.profit_share_pct IS DISTINCT FROM original.profit_share_pct
    OR changed.accessories_included IS DISTINCT FROM original.accessories_included THEN
    RAISE EXCEPTION 'Regression changes were not rolled back';
  END IF;
  IF has_function_privilege('authenticated','public.validate_investor_bike()','EXECUTE')
    OR has_function_privilege('anon','public.validate_investor_bike()','EXECUTE') THEN
    RAISE EXCEPTION 'Private validation is directly callable';
  END IF;
  RAISE NOTICE 'Dual-role intake, workshop, privacy, allocation and validation passed; all edits rolled back';
END $$;