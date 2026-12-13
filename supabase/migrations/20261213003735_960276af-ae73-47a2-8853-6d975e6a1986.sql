REVOKE ALL ON public.investor_legacy_imports FROM authenticated;
GRANT INSERT, DELETE ON public.investor_legacy_imports TO authenticated;
GRANT SELECT(id,business_id,investor_id,source_name,entries,balance_adjustment,created_at,updated_at) ON public.investor_legacy_imports TO authenticated;
CREATE OR REPLACE FUNCTION public.lock_investor_legacy_import() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN PERFORM pg_advisory_xact_lock(hashtextextended(NEW.investor_id::text,0)); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.lock_investor_legacy_import() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lock_investor_legacy_import() TO authenticated, service_role;
CREATE TRIGGER a_lock_legacy_import BEFORE INSERT ON public.investor_legacy_imports FOR EACH ROW EXECUTE FUNCTION public.lock_investor_legacy_import();