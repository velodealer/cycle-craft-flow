CREATE TABLE public.investor_status (
 investor_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 business_id uuid NOT NULL DEFAULT public.current_business_id() REFERENCES public.businesses(id) ON DELETE CASCADE,
 is_active boolean NOT NULL DEFAULT true,
 updated_by uuid DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.investor_status TO authenticated;
GRANT ALL ON public.investor_status TO service_role;
ALTER TABLE public.investor_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY status_read ON public.investor_status FOR SELECT TO authenticated USING (investor_id=(SELECT auth.uid()) OR (SELECT public.has_any_role(ARRAY['owner','admin','accountant']::public.user_role[])));
CREATE POLICY status_insert ON public.investor_status FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[])));
CREATE POLICY status_update ON public.investor_status FOR UPDATE TO authenticated USING ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[]))) WITH CHECK ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[])));
CREATE POLICY tenant_scope ON public.investor_status AS RESTRICTIVE FOR ALL TO authenticated USING (business_id=(SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status())='active')) WITH CHECK (business_id=(SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status())='active'));
CREATE INDEX investor_status_business_idx ON public.investor_status(business_id);
CREATE FUNCTION public.validate_investor_status() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.investor_id IS DISTINCT FROM OLD.investor_id THEN RAISE EXCEPTION 'Investor identity cannot change'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=NEW.investor_id AND p.business_id=NEW.business_id AND p.deleted_at IS NULL AND (p.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role='investor'))) THEN RAISE EXCEPTION 'Investor must belong to this dealership'; END IF;
 NEW.updated_by:=auth.uid(); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_investor_status() FROM PUBLIC, anon;
CREATE TRIGGER a_set_business BEFORE INSERT ON public.investor_status FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();
CREATE TRIGGER b_guard_business BEFORE UPDATE ON public.investor_status FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();
CREATE TRIGGER c_validate_status BEFORE INSERT OR UPDATE ON public.investor_status FOR EACH ROW EXECUTE FUNCTION public.validate_investor_status();
CREATE TRIGGER update_timestamp BEFORE UPDATE ON public.investor_status FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE FUNCTION public.set_investor_status(_investor_id uuid,_is_active boolean) RETURNS public.investor_status LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE result public.investor_status;
BEGIN
 IF NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners and admins can change investor status'; END IF;
 IF _is_active IS NULL THEN RAISE EXCEPTION 'Choose active or inactive'; END IF;
 INSERT INTO public.investor_status(investor_id,is_active) VALUES(_investor_id,_is_active) ON CONFLICT(investor_id) DO UPDATE SET is_active=EXCLUDED.is_active RETURNING * INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.set_investor_status(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_investor_status(uuid,boolean) TO authenticated,service_role;