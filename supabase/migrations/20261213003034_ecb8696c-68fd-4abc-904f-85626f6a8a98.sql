CREATE TABLE public.investor_legacy_imports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL DEFAULT public.current_business_id() REFERENCES public.businesses(id) ON DELETE CASCADE,
 investor_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 source_name text NOT NULL,
 entries jsonb NOT NULL,
 balance_adjustment numeric(12,2) NOT NULL DEFAULT 0,
 fingerprint text NOT NULL,
 created_by uuid NOT NULL DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(business_id, investor_id, fingerprint)
);
GRANT SELECT, INSERT, DELETE ON public.investor_legacy_imports TO authenticated;
GRANT ALL ON public.investor_legacy_imports TO service_role;
ALTER TABLE public.investor_legacy_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.investor_legacy_imports AS RESTRICTIVE FOR ALL TO authenticated USING (business_id=(SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status())='active')) WITH CHECK (business_id=(SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status())='active'));
CREATE POLICY legacy_read ON public.investor_legacy_imports FOR SELECT TO authenticated USING (investor_id=(SELECT auth.uid()) OR (SELECT public.has_any_role(ARRAY['owner','admin','accountant']::public.user_role[])));
CREATE POLICY legacy_insert ON public.investor_legacy_imports FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[])));
CREATE POLICY legacy_delete ON public.investor_legacy_imports FOR DELETE TO authenticated USING ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[])));
CREATE INDEX investor_legacy_investor_idx ON public.investor_legacy_imports(investor_id);
CREATE INDEX investor_legacy_business_idx ON public.investor_legacy_imports(business_id);
CREATE TRIGGER set_legacy_business BEFORE INSERT ON public.investor_legacy_imports FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();
CREATE TRIGGER guard_legacy_business BEFORE UPDATE ON public.investor_legacy_imports FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();
CREATE TRIGGER update_legacy_timestamp BEFORE UPDATE ON public.investor_legacy_imports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.validate_investor_legacy_import() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE e jsonb; k text; n numeric;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=NEW.investor_id AND p.business_id=NEW.business_id AND p.deleted_at IS NULL AND (p.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role='investor'))) THEN RAISE EXCEPTION 'Investor must belong to this dealership'; END IF;
 IF jsonb_typeof(NEW.entries) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Historic investments must be a list'; END IF;
 IF jsonb_array_length(NEW.entries) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Import between 1 and 500 historic investments'; END IF;
 IF length(btrim(NEW.source_name)) NOT BETWEEN 1 AND 200 OR abs(NEW.balance_adjustment)>999999999 THEN RAISE EXCEPTION 'Invalid file name or balance adjustment'; END IF;
 FOR e IN SELECT value FROM jsonb_array_elements(NEW.entries) LOOP
  IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR length(btrim(e->>'bike')) NOT BETWEEN 1 AND 200 OR e->>'bike' IS NULL THEN RAISE EXCEPTION 'Each historic investment needs a bike name'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(e) x WHERE x NOT IN ('bike','purchase','sale','investor_return','net_profit')) THEN RAISE EXCEPTION 'Unexpected historic investment field'; END IF;
  FOREACH k IN ARRAY ARRAY['purchase','sale','investor_return','net_profit'] LOOP
   IF k='net_profit' AND (NOT e ? k OR e->k='null'::jsonb) THEN CONTINUE; END IF;
   IF jsonb_typeof(e->k) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Historic financial values must be numbers'; END IF;
   n:=(e->>k)::numeric;
   IF abs(n)>999999999 OR n<>round(n,2) OR (k IN ('purchase','sale') AND n<0) THEN RAISE EXCEPTION 'Invalid historic financial amount'; END IF;
  END LOOP;
 END LOOP;
 IF (SELECT count(*) FROM jsonb_array_elements(NEW.entries)) <> (SELECT count(DISTINCT value) FROM jsonb_array_elements(NEW.entries)) THEN RAISE EXCEPTION 'This file contains duplicate investments'; END IF;
 SELECT jsonb_agg(value ORDER BY value::text) INTO NEW.entries FROM jsonb_array_elements(NEW.entries);
 NEW.fingerprint:=md5(NEW.entries::text);
 IF EXISTS(SELECT 1 FROM public.investor_legacy_imports i, jsonb_array_elements(i.entries) old_e, jsonb_array_elements(NEW.entries) new_e WHERE i.business_id=NEW.business_id AND i.investor_id=NEW.investor_id AND i.id<>NEW.id AND old_e=new_e) THEN RAISE EXCEPTION 'This file contains investments already imported. Remove the earlier import before replacing it'; END IF;
 NEW.created_by:=auth.uid();
 RETURN NEW;
END $$;
CREATE TRIGGER validate_legacy_values BEFORE INSERT ON public.investor_legacy_imports FOR EACH ROW EXECUTE FUNCTION public.validate_investor_legacy_import();
CREATE OR REPLACE FUNCTION public.import_investor_legacy(_investor_id uuid, _source_name text, _entries jsonb, _opening_balance numeric DEFAULT NULL, _balance_adjustment numeric DEFAULT 0) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE _id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['admin','owner']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners and admins can import historic investments'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_investor_id::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.investor_accounts WHERE investor_id=_investor_id) THEN
  IF _opening_balance IS NULL THEN RAISE EXCEPTION 'Set the original opening balance before importing'; END IF;
  PERFORM public.set_investor_opening_balance(_investor_id,_opening_balance,'Original funds recorded from legacy import');
 END IF;
 INSERT INTO public.investor_legacy_imports(investor_id,source_name,entries,balance_adjustment,fingerprint) VALUES(_investor_id,_source_name,_entries,coalesce(_balance_adjustment,0),'') RETURNING id INTO _id;
 RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.import_investor_legacy(uuid,text,jsonb,numeric,numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_investor_legacy(uuid,text,jsonb,numeric,numeric) TO authenticated;
REVOKE ALL ON FUNCTION public.validate_investor_legacy_import() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_investor_legacy_import() TO authenticated, service_role;