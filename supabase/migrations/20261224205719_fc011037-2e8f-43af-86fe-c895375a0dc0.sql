CREATE OR REPLACE FUNCTION public.guard_invoice_cancellation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v uuid; oldv uuid; linked uuid; oldlinked uuid; frozen boolean;
BEGIN
 IF current_setting('app.invoice_cancellation',true)='on' THEN IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF; END IF;
 IF TG_TABLE_NAME='invoices' THEN
   IF TG_OP='INSERT' THEN
     IF NEW.cancellation_requested_at IS NOT NULL OR EXISTS(SELECT 1 FROM public.invoices i WHERE i.cancellation_requested_at IS NOT NULL AND i.status<>'cancelled' AND ((i.bike_id IS NOT NULL AND i.bike_id=NEW.bike_id) OR (i.part_id IS NOT NULL AND i.part_id=NEW.part_id))) THEN RAISE EXCEPTION 'Invoice cancellation is in progress'; END IF;
     RETURN NEW;
   END IF;
   IF TG_OP='UPDATE' AND NEW.cancellation_requested_at IS DISTINCT FROM OLD.cancellation_requested_at THEN RAISE EXCEPTION 'Use invoice cancellation to change its cancellation state'; END IF;
   IF OLD.status='cancelled' OR OLD.cancellation_requested_at IS NOT NULL THEN RAISE EXCEPTION 'Invoice is cancelled or cancellation is in progress'; END IF;
   IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF TG_OP<>'DELETE' THEN v:=(to_jsonb(NEW)->>'bike_id')::uuid; linked:=(to_jsonb(NEW)->>'part_exchange_invoice_id')::uuid; END IF;
 IF TG_OP<>'INSERT' THEN oldv:=(to_jsonb(OLD)->>'bike_id')::uuid; oldlinked:=(to_jsonb(OLD)->>'part_exchange_invoice_id')::uuid; END IF;
 IF TG_TABLE_NAME='bikes' THEN IF TG_OP<>'DELETE' THEN v:=NEW.id; END IF; IF TG_OP<>'INSERT' THEN oldv:=OLD.id; END IF; END IF;
 SELECT EXISTS(SELECT 1 FROM public.invoices i WHERE i.cancellation_requested_at IS NOT NULL AND i.status<>'cancelled' AND (i.id IN (linked,oldlinked) OR i.bike_id IN (v,oldv) OR i.part_exchange_bike_id IN (v,oldv) OR (TG_TABLE_NAME='parts' AND i.part_id=(CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END->>'id')::uuid) OR EXISTS(SELECT 1 FROM public.bikes px WHERE px.id IN (v,oldv) AND px.part_exchange_invoice_id=i.id))) INTO frozen;
 IF frozen THEN RAISE EXCEPTION 'Invoice cancellation is in progress; finish it before changing this stock'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
REVOKE ALL ON FUNCTION public.guard_invoice_cancellation() FROM PUBLIC,anon,authenticated;
DROP TRIGGER guard_invoice_cancellation ON public.invoices;
CREATE TRIGGER guard_invoice_cancellation BEFORE INSERT OR UPDATE OR DELETE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.guard_invoice_cancellation();