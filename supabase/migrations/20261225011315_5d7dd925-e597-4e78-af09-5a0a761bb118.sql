CREATE OR REPLACE FUNCTION public.read_historical_parts() RETURNS SETOF public.historical_parts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin','accountant','customer_service']::public.user_role[]) OR (public.has_role('mechanic'::public.user_role) AND NOT public.has_any_role(ARRAY['owner','admin','accountant']::public.user_role[])) OR public.current_business_status() IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'Not permitted' USING ERRCODE = '42501';
 END IF;
 RETURN QUERY SELECT h.* FROM public.historical_parts h WHERE h.business_id = public.current_business_id() ORDER BY h.created_at DESC, h.id;
END; $$;
REVOKE ALL ON FUNCTION public.read_historical_parts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_historical_parts() TO authenticated;