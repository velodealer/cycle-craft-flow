REVOKE ALL ON public.investor_memberships FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.investor_memberships TO authenticated;
-- Protected implementations stay outside the exposed API. Public entry points run with caller privileges.
ALTER FUNCTION public.my_investor_portfolios() SET SCHEMA investor_private;
CREATE FUNCTION public.my_investor_portfolios() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT investor_private.my_investor_portfolios(); $$;
REVOKE ALL ON FUNCTION public.my_investor_portfolios() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_investor_portfolios() TO authenticated;
ALTER FUNCTION public.dealership_investors() SET SCHEMA investor_private;
CREATE FUNCTION public.dealership_investors() RETURNS TABLE(user_id uuid,name text,email text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM investor_private.dealership_investors(); $$;
REVOKE ALL ON FUNCTION public.dealership_investors() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dealership_investors() TO authenticated;
GRANT USAGE ON SCHEMA investor_private TO authenticated;
REVOKE ALL ON FUNCTION investor_private.my_investor_portfolios(),investor_private.dealership_investors() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION investor_private.my_investor_portfolios(),investor_private.dealership_investors() TO authenticated;