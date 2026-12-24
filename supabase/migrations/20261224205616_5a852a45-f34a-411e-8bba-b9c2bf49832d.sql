ALTER TABLE public.invoices ADD COLUMN cancellation_requested_at timestamptz;
CREATE OR REPLACE FUNCTION public.cancel_invoice_state(p_invoice uuid, p_actor uuid, p_finish boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE i public.invoices; b public.bikes; a public.profiles; px uuid[]; np int; nb int;
BEGIN
 SELECT * INTO a FROM public.profiles WHERE id=p_actor AND deleted_at IS NULL;
 IF NOT FOUND OR NOT (a.role IN ('owner','admin') OR EXISTS (SELECT 1 FROM public.staff_roles s WHERE s.profile_id=a.id AND s.business_id=a.business_id AND s.role IN ('owner','admin'))) THEN RAISE EXCEPTION 'Only owners and admins can cancel invoices'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.businesses WHERE id=a.business_id AND status='active') THEN RAISE EXCEPTION 'Dealership is not active'; END IF;
 SELECT * INTO i FROM public.invoices WHERE id=p_invoice AND business_id=a.business_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
 IF i.status='cancelled' THEN RETURN jsonb_build_object('ok',true,'already_cancelled',true); END IF;
 IF i.status='paid' OR i.paid_at IS NOT NULL THEN RAISE EXCEPTION 'Paid-in-full invoices cannot be cancelled'; END IF;
 IF p_finish AND i.cancellation_requested_at IS NULL THEN RAISE EXCEPTION 'Start cancellation first'; END IF;
 SELECT coalesce(array_agg(id),'{}'::uuid[]) INTO px FROM public.bikes WHERE part_exchange_invoice_id=i.id OR id=i.part_exchange_bike_id;
 PERFORM 1 FROM public.bikes WHERE id=i.bike_id OR id=ANY(px) FOR UPDATE;
 PERFORM 1 FROM public.parts WHERE id=i.part_id OR part_exchange_invoice_id=i.id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.bikes WHERE id=ANY(px) AND (business_id<>i.business_id OR status NOT IN ('pending_intake','intake','awaiting_collection') OR sold_at IS NOT NULL)) OR EXISTS(SELECT 1 FROM public.invoices WHERE id<>i.id AND status<>'cancelled' AND (bike_id=ANY(px) OR part_exchange_bike_id=ANY(px))) OR EXISTS(SELECT 1 FROM public.parts WHERE bike_id=ANY(px) OR stripped_from_bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.bike_components WHERE bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.bike_photos WHERE bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.inspections WHERE bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.jobs WHERE bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.ebay_listings WHERE bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.shopify_listings WHERE bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.squarespace_listings WHERE bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.quotes WHERE bike_id=ANY(px)) OR EXISTS(SELECT 1 FROM public.consignment_agreements WHERE bike_id=ANY(px)) THEN RAISE EXCEPTION 'An incoming part-exchange bike has been worked on, listed or sold. Resolve its return before cancelling'; END IF;
 IF EXISTS(SELECT 1 FROM public.parts p WHERE p.part_exchange_invoice_id=i.id AND (p.business_id<>i.business_id OR p.stock_status<>'in_stock' OR p.bike_id IS NOT NULL OR p.for_sale OR p.ebay_item_id IS NOT NULL OR p.shopify_product_id IS NOT NULL)) OR EXISTS(SELECT 1 FROM public.invoices n JOIN public.parts p ON p.id=n.part_id WHERE p.part_exchange_invoice_id=i.id AND n.id<>i.id AND n.status<>'cancelled') THEN RAISE EXCEPTION 'An incoming part has been fitted, reserved, listed or sold. Resolve its return first'; END IF;
 SELECT * INTO b FROM public.bikes WHERE id=i.bike_id;
 IF FOUND AND (b.business_id<>i.business_id OR b.status IN ('collected','delivered','split_for_parts')) THEN RAISE EXCEPTION 'The sold bike must be returned before cancelling'; END IF;
 IF EXISTS(SELECT 1 FROM public.invoices WHERE id<>i.id AND status<>'cancelled' AND ((i.type='sale' AND bike_id=i.bike_id AND type='sale') OR (i.type='part_sale' AND part_id=i.part_id))) THEN RAISE EXCEPTION 'Another active sale exists for this stock'; END IF;
 IF EXISTS(SELECT 1 FROM public.bike_collections WHERE (bike_id=ANY(px) OR (i.type='sale' AND bike_id=i.bike_id AND direction='outbound')) AND order_id IS NOT NULL AND status<>'cancelled') THEN RAISE EXCEPTION 'Cancel the Cycle Courier booking first, then retry invoice cancellation'; END IF;
 PERFORM set_config('app.invoice_cancellation','on',true);
 IF NOT p_finish THEN
   UPDATE public.invoices SET cancellation_requested_at=coalesce(cancellation_requested_at,now()) WHERE id=i.id;
   RETURN jsonb_build_object('ok',true,'pending',true);
 END IF;
 SELECT count(*) INTO nb FROM public.bikes WHERE id=ANY(px);
 SELECT count(*) INTO np FROM public.parts WHERE part_exchange_invoice_id=i.id;
 UPDATE public.invoices SET status='cancelled', part_exchange_bike_id=NULL, sync_status='cancelled', xero_sync_status='cancelled', sync_error=NULL, xero_sync_error=NULL WHERE id=i.id;
 DELETE FROM public.parts WHERE part_exchange_invoice_id=i.id;
 DELETE FROM public.bikes WHERE id=ANY(px);
 IF i.type='sale' AND i.bike_id IS NOT NULL THEN
   UPDATE public.bikes SET status='ready',sale_price=NULL,sold_at=NULL,delivery_method=NULL WHERE id=i.bike_id AND business_id=i.business_id;
   UPDATE public.bike_collections SET status='cancelled' WHERE bike_id=i.bike_id AND direction='outbound' AND order_id IS NULL AND status NOT IN ('delivered','cancelled');
   INSERT INTO public.bike_activity(bike_id,business_id,kind,action,summary,detail,actor_id) VALUES(i.bike_id,i.business_id,'sale','invoice_cancelled','Invoice '||i.invoice_number||' cancelled — customer did not pay in full', jsonb_build_object('invoice_id',i.id,'deposit_amount',i.deposit_amount,'part_exchange_value',i.part_exchange_value,'returned_bikes',nb,'returned_parts',np),a.id);
 ELSIF i.type='part_sale' AND i.part_id IS NOT NULL THEN
   UPDATE public.parts SET stock_status='in_stock',sale_price=NULL WHERE id=i.part_id AND business_id=i.business_id;
 END IF;
 RETURN jsonb_build_object('ok',true,'bike_id',i.bike_id,'returned_bikes',nb,'returned_parts',np);
END $$;
REVOKE ALL ON FUNCTION public.cancel_invoice_state(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_invoice_state(uuid,uuid,boolean) TO service_role;
CREATE OR REPLACE FUNCTION public.guard_invoice_cancellation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v uuid; linked uuid; frozen boolean;
BEGIN
 IF current_setting('app.invoice_cancellation',true)='on' AND current_user<>'authenticated' THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='invoices' THEN
   IF TG_OP='UPDATE' AND NEW.cancellation_requested_at IS DISTINCT FROM OLD.cancellation_requested_at THEN RAISE EXCEPTION 'Use invoice cancellation to change its cancellation state'; END IF;
   IF TG_OP<>'INSERT' AND (OLD.status='cancelled' OR OLD.cancellation_requested_at IS NOT NULL) THEN RAISE EXCEPTION 'Invoice is cancelled or cancellation is in progress'; END IF;
   IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF TG_OP='DELETE' THEN v:=(to_jsonb(OLD)->>'bike_id')::uuid; ELSE v:=(to_jsonb(NEW)->>'bike_id')::uuid; END IF;
 IF TG_TABLE_NAME='bikes' THEN v:=CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END; END IF;
 IF TG_TABLE_NAME IN ('bikes','parts') THEN linked:=(CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END->>'part_exchange_invoice_id')::uuid; END IF;
 SELECT EXISTS(SELECT 1 FROM public.invoices i WHERE i.cancellation_requested_at IS NOT NULL AND i.status<>'cancelled' AND (i.id=linked OR i.bike_id=v OR i.part_exchange_bike_id=v OR (TG_TABLE_NAME='parts' AND i.part_id=(CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END->>'id')::uuid) OR EXISTS(SELECT 1 FROM public.bikes px WHERE px.id=v AND px.part_exchange_invoice_id=i.id))) INTO frozen;
 IF frozen THEN RAISE EXCEPTION 'Invoice cancellation is in progress; finish it before changing this stock'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER guard_invoice_cancellation BEFORE UPDATE OR DELETE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.guard_invoice_cancellation();
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['bikes','parts','bike_components','bike_photos','inspections','jobs','ebay_listings','shopify_listings','squarespace_listings','quotes','bike_collections'] LOOP EXECUTE format('CREATE TRIGGER guard_invoice_cancellation BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_invoice_cancellation()',t); END LOOP; END $$;