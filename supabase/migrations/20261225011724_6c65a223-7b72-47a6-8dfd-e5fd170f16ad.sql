CREATE FUNCTION public.stock_part_delete_blocker(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT CASE
 WHEN coalesce(p->>'stock_status','') NOT IN ('in_stock','damaged') OR p->>'bike_id' IS NOT NULL THEN 'Only unused stock parts can be deleted.'
 WHEN p->>'ebay_listing_status' = 'listed' OR p->>'shopify_listing_status' = 'listed' THEN 'End the live listings before deleting this part.'
 WHEN p->>'part_exchange_invoice_id' IS NOT NULL THEN 'This part is linked to a part-exchange invoice and must be kept.'
 WHEN EXISTS (SELECT 1 FROM jsonb_each_text(p) e WHERE e.key IN ('quickbooks_purchase_journal_id','xero_purchase_journal_id','xero_purchase_vat_journal_id','fit_qb_posting_id','fit_xero_posting_id') AND nullif(e.value,'') IS NOT NULL) THEN 'This part has accounting postings and must be kept. Mark it damaged instead if it is no longer usable.'
 END;
$$;
REVOKE ALL ON FUNCTION public.stock_part_delete_blocker(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stock_part_delete_blocker(jsonb) TO authenticated;
CREATE FUNCTION public.guard_stock_part_delete() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE reason text;
BEGIN
 IF auth.uid() IS NULL THEN RETURN OLD; END IF;
 IF NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN RAISE EXCEPTION 'Only an owner or administrator can delete stock parts.' USING ERRCODE='42501'; END IF;
 reason := public.stock_part_delete_blocker(to_jsonb(OLD));
 IF reason IS NOT NULL THEN RAISE EXCEPTION '%', reason; END IF;
 IF EXISTS(SELECT 1 FROM public.invoices WHERE part_id=OLD.id) OR EXISTS(SELECT 1 FROM public.ebay_orders WHERE part_id=OLD.id) OR EXISTS(SELECT 1 FROM public.inspection_faults WHERE part_id=OLD.id) THEN RAISE EXCEPTION 'This part is linked to a sale or inspection and must be kept.'; END IF;
 RETURN OLD;
END; $$;
REVOKE ALL ON FUNCTION public.guard_stock_part_delete() FROM PUBLIC, anon;
CREATE TRIGGER guard_stock_part_delete BEFORE DELETE ON public.parts FOR EACH ROW EXECUTE FUNCTION public.guard_stock_part_delete();
CREATE POLICY "Owners delete unused stock parts" ON public.parts FOR DELETE TO authenticated USING ((SELECT public.has_role('owner'::public.user_role)));
DO $$
DECLARE p jsonb := '{"stock_status":"in_stock"}'::jsonb; field text;
BEGIN
 IF public.stock_part_delete_blocker(p) IS NOT NULL OR public.stock_part_delete_blocker('{"stock_status":"damaged"}') IS NOT NULL THEN RAISE EXCEPTION 'Unused stock must be removable'; END IF;
 FOREACH field IN ARRAY ARRAY['bike_id','part_exchange_invoice_id','quickbooks_purchase_journal_id','xero_purchase_journal_id','xero_purchase_vat_journal_id','fit_qb_posting_id','fit_xero_posting_id'] LOOP
 IF public.stock_part_delete_blocker(p || jsonb_build_object(field,'linked')) IS NULL THEN RAISE EXCEPTION 'Missing deletion protection for %',field; END IF;
 END LOOP;
 IF public.stock_part_delete_blocker(p || '{"stock_status":"sold"}') IS NULL OR public.stock_part_delete_blocker(p || '{"stock_status":"reserved"}') IS NULL OR public.stock_part_delete_blocker(p || '{"ebay_listing_status":"listed"}') IS NULL OR public.stock_part_delete_blocker(p || '{"shopify_listing_status":"listed"}') IS NULL THEN RAISE EXCEPTION 'Missing stock or listing protection'; END IF;
END; $$;