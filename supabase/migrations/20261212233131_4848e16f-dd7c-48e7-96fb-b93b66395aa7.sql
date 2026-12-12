CREATE OR REPLACE FUNCTION public.is_dealership_investor(_investor_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL
 AND (auth.uid()=_investor_id OR public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]))
 AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=_investor_id AND p.deleted_at IS NULL AND p.business_id=public.current_business_id() AND (p.role='investor'::public.user_role OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role='investor'::public.user_role)));
$$;
REVOKE ALL ON FUNCTION public.is_dealership_investor(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.is_dealership_investor(uuid) TO authenticated,service_role;
ALTER POLICY "Managers can view dealership investors" ON public.profiles TO authenticated USING (deleted_at IS NULL AND (SELECT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[])) AND public.is_dealership_investor(user_id));
CREATE OR REPLACE FUNCTION public.dealership_investors() RETURNS TABLE(user_id uuid,name text,email text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners, admins and accountants can view investors'; END IF;
 IF public.current_business_status()<>'active' THEN RAISE EXCEPTION 'Dealership access is not active'; END IF;
 RETURN QUERY SELECT p.user_id,p.name,p.email FROM public.profiles p WHERE p.business_id=public.current_business_id() AND p.deleted_at IS NULL AND (p.role='investor'::public.user_role OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role='investor'::public.user_role)) ORDER BY p.name,p.user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.dealership_investors() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dealership_investors() TO authenticated,service_role;
DO $$ DECLARE _function text; _definition text; _old text := 'p.role = ''investor''::public.user_role'; _new text := '(p.role = ''investor''::public.user_role OR EXISTS (SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role=''investor''::public.user_role))'; BEGIN
 FOREACH _function IN ARRAY ARRAY['public.allocate_bike_to_investor(uuid,uuid,numeric)','public.validate_investor_account()','public.validate_investor_bike()'] LOOP
  SELECT pg_get_functiondef(_function::regprocedure) INTO _definition;
  IF strpos(_definition,_old)=0 THEN RAISE EXCEPTION 'Expected investor membership check missing in %',_function; END IF;
  EXECUTE replace(_definition,_old,_new);
 END LOOP;
END $$;