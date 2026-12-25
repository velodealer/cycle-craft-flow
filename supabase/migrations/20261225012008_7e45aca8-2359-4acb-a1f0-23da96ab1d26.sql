CREATE OR REPLACE FUNCTION public.delete_stock_part(p_part uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE part public.parts; reason text; n integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) OR public.current_business_status() IS DISTINCT FROM 'active' THEN RAISE EXCEPTION 'Only an owner or administrator in an active dealership can delete stock parts.' USING ERRCODE='42501'; END IF;
 SELECT * INTO part FROM public.parts WHERE id=p_part AND business_id=public.current_business_id() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Part not found or no longer accessible'; END IF;
 reason := public.stock_part_delete_blocker(to_jsonb(part));
 IF reason IS NOT NULL THEN RAISE EXCEPTION '%', reason; END IF;
 IF EXISTS(SELECT 1 FROM public.invoices WHERE part_id=p_part) OR EXISTS(SELECT 1 FROM public.ebay_orders WHERE part_id=p_part) OR EXISTS(SELECT 1 FROM public.inspection_faults WHERE part_id=p_part) THEN RAISE EXCEPTION 'This part is linked to a sale or inspection and must be kept.'; END IF;
 DELETE FROM public.parts WHERE id=p_part AND business_id=public.current_business_id();
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'Part could not be deleted'; END IF;
END; $$;
REVOKE ALL ON FUNCTION public.delete_stock_part(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_stock_part(uuid) TO authenticated;
DROP POLICY "Owners delete unused stock parts" ON public.parts;