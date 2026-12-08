CREATE OR REPLACE FUNCTION public.reprice_unpaid_bike_invoices() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _i public.invoices%ROWTYPE; _tot record; _registered boolean; _setting jsonb;
BEGIN
 IF NEW.sale_price IS NOT DISTINCT FROM OLD.sale_price OR NEW.sale_price IS NULL THEN RETURN NEW; END IF;
 IF NEW.sale_price < 0 THEN RAISE EXCEPTION 'Sale price cannot be negative'; END IF;
 IF auth.uid() IS NOT NULL THEN
   IF NEW.business_id IS DISTINCT FROM public.current_business_id() OR NOT public.has_any_role(ARRAY['admin','owner','accountant','customer_service']::public.user_role[]) THEN RAISE EXCEPTION 'Only authorised dealership staff can change the sale price'; END IF;
 ELSIF coalesce(auth.role(),'') NOT IN ('','service_role') THEN RAISE EXCEPTION 'Sign in to update a sale price'; END IF;
 SELECT value INTO _setting FROM public.app_settings WHERE business_id=NEW.business_id AND key='vat_registered:'||NEW.business_id::text;
 _registered := _setting IS DISTINCT FROM 'false'::jsonb;
 FOR _i IN SELECT * FROM public.invoices WHERE bike_id=NEW.id AND business_id=NEW.business_id AND type='sale' AND status IN ('draft','issued','overdue') AND paid_at IS NULL FOR UPDATE LOOP
   IF _i.sale_gross IS NOT DISTINCT FROM round(NEW.sale_price,2) THEN CONTINUE; END IF;
   SELECT * INTO _tot FROM public.invoice_reprice_totals(NEW.sale_price,CASE WHEN _i.delivery_charged_to_customer THEN coalesce(_i.delivery_charge,0) ELSE 0 END,coalesce(_i.part_exchange_value,0),coalesce(_i.vat_rate,0),_i.is_export,coalesce(_i.finance_scheme,NEW.finance_scheme)='margin_scheme',_registered);
   UPDATE public.invoices SET sale_gross=_tot.sale_gross,gross=_tot.gross,total=_tot.total,net=_tot.net,updated_at=now() WHERE id=_i.id;
   PERFORM public.enqueue_invoice_price_sync(_i.id);
   INSERT INTO public.bike_activity(bike_id,business_id,kind,action,summary,detail,actor_id) VALUES(NEW.id,NEW.business_id,'price_change','invoice_repriced','Unpaid invoice '||_i.invoice_number||' updated to match the bike sale price',jsonb_build_object('invoice_id',_i.id,'from',_i.sale_gross,'to',_tot.sale_gross),public.current_profile_id());
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reprice_unpaid_bike_invoices() FROM PUBLIC, anon, authenticated;