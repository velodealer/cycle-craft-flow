REVOKE ALL ON public.investor_legacy_imports FROM PUBLIC, anon;
REVOKE SELECT, UPDATE ON public.investor_legacy_imports FROM authenticated;
GRANT SELECT(id,business_id,investor_id,source_name,entries,balance_adjustment,created_at,updated_at) ON public.investor_legacy_imports TO authenticated;