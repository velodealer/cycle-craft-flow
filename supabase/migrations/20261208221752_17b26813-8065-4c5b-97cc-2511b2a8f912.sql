CREATE OR REPLACE FUNCTION public.invoice_reprice_totals(_sale numeric, _delivery numeric, _part_exchange numeric, _vat_rate numeric, _export boolean, _margin boolean, _registered boolean)
RETURNS TABLE(sale_gross numeric, gross numeric, total numeric, net numeric)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT round(_sale,2), round(greatest(0,_sale+_delivery-_part_exchange),2), round(greatest(0,_sale+_delivery-_part_exchange),2),
 round(CASE WHEN _export OR NOT _registered THEN _sale+_delivery WHEN _margin THEN _sale+_delivery/1.2 ELSE (_sale+_delivery)/(1+greatest(0,_vat_rate)/100) END,2)
$$;
REVOKE ALL ON FUNCTION public.invoice_reprice_totals(numeric,numeric,numeric,numeric,boolean,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invoice_reprice_totals(numeric,numeric,numeric,numeric,boolean,boolean,boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enqueue_invoice_price_sync(_invoice uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _i public.invoices%ROWTYPE; _token text; _provider text; _function text;
BEGIN
 SELECT * INTO _i FROM public.invoices WHERE id=_invoice;
 IF NOT FOUND OR _i.type <> 'sale' OR _i.status NOT IN ('draft','issued','overdue') OR _i.paid_at IS NOT NULL THEN RETURN; END IF;
 SELECT token INTO _token FROM public.scheduler_token WHERE id=1;
 IF _token IS NULL OR length(_token)<32 THEN RAISE EXCEPTION 'Private accounting event token is unavailable'; END IF;
 FOR _provider IN SELECT name FROM public.integrations WHERE business_id=_i.business_id AND is_active=true AND name IN ('quickbooks','xero') LOOP
   _function := CASE _provider WHEN 'quickbooks' THEN 'quickbooks-sync-invoice' ELSE 'xero-sync-invoice' END;
   IF _provider='quickbooks' THEN
     UPDATE public.invoices SET sync_status='price_pending',sync_error='Invoice price update: awaiting QuickBooks; retry if the update does not complete' WHERE id=_invoice;
   ELSE
     UPDATE public.invoices SET xero_sync_status='price_pending',xero_sync_error='Invoice price update: awaiting Xero; retry if the update does not complete' WHERE id=_invoice;
   END IF;
   PERFORM net.http_post(url:='https://hgztcymscgyuekgsyyfe.supabase.co/functions/v1/'||_function,
     headers:=jsonb_build_object('Content-Type','application/json','apikey','eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhnenRjeW1zY2d5dWVrZ3N5eWZlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc2NzMzOTUsImV4cCI6MjA3MzI0OTM5NX0.azFxlBJhK02umfWuYxWyh9ZlIzRhVEqOV5Fk3jUZtPk','x-cron-token',_token),
     body:=jsonb_build_object('invoice_id',_invoice,'price_sync',true),timeout_milliseconds:=10000);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_invoice_price_sync(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_invoice_price_sync(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.reprice_unpaid_bike_invoices() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _i public.invoices%ROWTYPE; _tot record; _registered boolean; _setting jsonb;
BEGIN
 IF NEW.sale_price IS NOT DISTINCT FROM OLD.sale_price OR NEW.sale_price IS NULL THEN RETURN NEW; END IF;
 IF NEW.sale_price < 0 THEN RAISE EXCEPTION 'Sale price cannot be negative'; END IF;
 IF auth.uid() IS NOT NULL THEN
   IF NEW.business_id IS DISTINCT FROM public.current_business_id() OR NOT public.has_any_role(ARRAY['admin','owner','accountant','customer_service']::public.user_role[]) THEN
     RAISE EXCEPTION 'Only authorised dealership staff can change the sale price';
   END IF;
 ELSIF coalesce(auth.role(),'') NOT IN ('','service_role') THEN
   RAISE EXCEPTION 'Sign in to update a sale price';
 END IF;
 SELECT value INTO _setting FROM public.app_settings WHERE business_id=NEW.business_id AND key='vat_registered:'||NEW.business_id::text;
 _registered := _setting IS DISTINCT FROM 'false'::jsonb;
 FOR _i IN SELECT * FROM public.invoices WHERE bike_id=NEW.id AND business_id=NEW.business_id AND type='sale' AND status IN ('draft','issued','overdue') AND paid_at IS NULL FOR UPDATE LOOP
   IF _i.sale_gross IS NOT DISTINCT FROM round(NEW.sale_price,2) THEN CONTINUE; END IF;
   SELECT * INTO _tot FROM public.invoice_reprice_totals(NEW.sale_price,CASE WHEN _i.delivery_charged_to_customer THEN coalesce(_i.delivery_charge,0) ELSE 0 END,coalesce(_i.part_exchange_value,0),coalesce(_i.vat_rate,0),_i.is_export,coalesce(_i.finance_scheme,NEW.finance_scheme)='margin_scheme',_registered);
   UPDATE public.invoices SET sale_gross=_tot.sale_gross,gross=_tot.gross,total=_tot.total,net=_tot.net,updated_at=now() WHERE id=_i.id;
   PERFORM public.enqueue_invoice_price_sync(_i.id);
   PERFORM public._log_bike(NEW.id,'price_change','invoice_repriced','Unpaid invoice '||_i.invoice_number||' updated to match the bike sale price',jsonb_build_object('invoice_id',_i.id,'from',_i.sale_gross,'to',_tot.sale_gross));
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reprice_unpaid_bike_invoices() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER reprice_unpaid_bike_invoices AFTER UPDATE OF sale_price ON public.bikes FOR EACH ROW EXECUTE FUNCTION public.reprice_unpaid_bike_invoices();