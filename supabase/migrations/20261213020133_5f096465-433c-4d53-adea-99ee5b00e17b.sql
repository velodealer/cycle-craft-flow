GRANT SELECT (removed_indices) ON public.investor_legacy_imports TO authenticated;
CREATE OR REPLACE FUNCTION public.remove_legacy_investment(_import_id uuid,_investor_id uuid,_index integer) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE removed integer[]; entry_count integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners and admins can remove legacy bikes'; END IF;
 SELECT removed_indices,jsonb_array_length(entries) INTO removed,entry_count FROM public.investor_legacy_imports WHERE id=_import_id AND investor_id=_investor_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Legacy import not found or access denied'; END IF;
 IF _index IS NULL OR _index<0 OR _index>=entry_count THEN RAISE EXCEPTION 'Legacy bike not found'; END IF;
 IF _index=ANY(removed) THEN RETURN; END IF;
 UPDATE public.investor_legacy_imports SET removed_indices=array_append(removed_indices,_index) WHERE id=_import_id AND investor_id=_investor_id;
END $$;