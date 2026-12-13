ALTER TABLE public.investor_legacy_imports ADD COLUMN removed_indices integer[] NOT NULL DEFAULT '{}';
GRANT UPDATE (removed_indices) ON public.investor_legacy_imports TO authenticated;
CREATE POLICY legacy_remove_bike ON public.investor_legacy_imports FOR UPDATE TO authenticated USING ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[]))) WITH CHECK ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[])));
CREATE FUNCTION public.guard_legacy_removals() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF cardinality(NEW.removed_indices)<>0 THEN RAISE EXCEPTION 'New imports cannot contain removed bikes'; END IF;
 ELSE
  IF NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Only dealership owners and admins can remove legacy bikes'; END IF;
  IF (to_jsonb(NEW)-'removed_indices'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'removed_indices'-'updated_at') THEN RAISE EXCEPTION 'Original legacy investment records cannot be edited'; END IF;
  IF NOT NEW.removed_indices @> OLD.removed_indices THEN RAISE EXCEPTION 'Removed legacy bikes cannot be restored'; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM unnest(NEW.removed_indices) n WHERE n IS NULL OR n<0 OR n>=jsonb_array_length(NEW.entries)) OR cardinality(NEW.removed_indices)<>(SELECT count(DISTINCT n) FROM unnest(NEW.removed_indices) n) THEN RAISE EXCEPTION 'Invalid legacy bike removal'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_legacy_removals() FROM PUBLIC,anon;
CREATE TRIGGER guard_legacy_removals BEFORE INSERT OR UPDATE ON public.investor_legacy_imports FOR EACH ROW EXECUTE FUNCTION public.guard_legacy_removals();
CREATE FUNCTION public.remove_legacy_investment(_import_id uuid,_investor_id uuid,_index integer) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE r public.investor_legacy_imports;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners and admins can remove legacy bikes'; END IF;
 SELECT * INTO r FROM public.investor_legacy_imports WHERE id=_import_id AND investor_id=_investor_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Legacy import not found or access denied'; END IF;
 IF _index IS NULL OR _index<0 OR _index>=jsonb_array_length(r.entries) THEN RAISE EXCEPTION 'Legacy bike not found'; END IF;
 IF _index=ANY(r.removed_indices) THEN RETURN; END IF;
 UPDATE public.investor_legacy_imports SET removed_indices=array_append(removed_indices,_index) WHERE id=r.id;
END $$;
REVOKE ALL ON FUNCTION public.remove_legacy_investment(uuid,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.remove_legacy_investment(uuid,uuid,integer) TO authenticated;