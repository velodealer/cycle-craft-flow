-- Read-only live regression: no staff, balances or bikes are changed.
DO $$
DECLARE
  _investor uuid;
  _business uuid;
  _manager uuid;
  _rows integer;
BEGIN
  SELECT p.user_id,p.business_id INTO _investor,_business
  FROM public.profiles p
  WHERE p.deleted_at IS NULL AND p.role='mechanic'::public.user_role
    AND EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role='investor'::public.user_role)
  ORDER BY p.user_id LIMIT 1;
  IF _investor IS NULL THEN RAISE EXCEPTION 'A mechanic/investor fixture is required'; END IF;
  SELECT p.user_id INTO _manager FROM public.profiles p
  WHERE p.business_id=_business AND p.deleted_at IS NULL AND p.role IN ('admin','owner') ORDER BY p.user_id LIMIT 1;
  IF _manager IS NULL THEN RAISE EXCEPTION 'A same-dealership manager fixture is required'; END IF;

  PERFORM set_config('request.jwt.claim.sub',_manager::text,true);
  SELECT count(*) INTO _rows FROM public.dealership_investors() d WHERE d.user_id=_investor;
  IF _rows<>1 THEN RAISE EXCEPTION 'A mechanic/investor must appear exactly once'; END IF;
  IF EXISTS(SELECT 1 FROM public.dealership_investors() d JOIN public.profiles p ON p.user_id=d.user_id WHERE p.business_id<>_business OR p.deleted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Directory exposed a foreign or removed investor';
  END IF;

  PERFORM set_config('request.jwt.claim.sub',_investor::text,true);
  BEGIN
    PERFORM 1 FROM public.dealership_investors();
    RAISE EXCEPTION 'Mechanic/investor unexpectedly gained the manager directory';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'Only dealership owners, admins and accountants can view investors' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub','',true);
  BEGIN
    PERFORM 1 FROM public.dealership_investors();
    RAISE EXCEPTION 'Signed-out caller unexpectedly gained the directory';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'Only dealership owners, admins and accountants can view investors' THEN RAISE; END IF;
  END;
END $$;