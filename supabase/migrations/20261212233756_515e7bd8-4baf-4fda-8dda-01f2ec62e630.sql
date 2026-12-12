CREATE SCHEMA IF NOT EXISTS investor_private;
REVOKE ALL ON SCHEMA investor_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA investor_private TO authenticated,service_role;
ALTER FUNCTION public.is_dealership_investor(uuid) SET SCHEMA investor_private;
CREATE OR REPLACE FUNCTION public.dealership_investors() RETURNS TABLE(user_id uuid,name text,email text) LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners, admins and accountants can view investors'; END IF;
 IF public.current_business_status()<>'active' THEN RAISE EXCEPTION 'Dealership access is not active'; END IF;
 RETURN QUERY SELECT p.user_id,p.name,p.email FROM public.profiles p WHERE p.business_id=public.current_business_id() AND p.deleted_at IS NULL AND investor_private.is_dealership_investor(p.user_id) ORDER BY p.name,p.user_id;
END;
$$;