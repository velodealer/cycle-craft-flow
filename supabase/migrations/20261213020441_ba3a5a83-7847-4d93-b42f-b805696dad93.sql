ALTER TABLE public.bikes ADD COLUMN consigned_on date;
CREATE FUNCTION public.validate_bike_tracking_dates() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.consigned_on IS NOT NULL AND (TG_OP='INSERT' OR NEW.consigned_on IS DISTINCT FROM OLD.consigned_on) THEN
  IF NEW.source<>'customer_consignment' THEN RAISE EXCEPTION 'Consigned on is only for customer consignment bikes'; END IF;
  IF NEW.consigned_on>CURRENT_DATE THEN RAISE EXCEPTION 'Consigned on cannot be in the future'; END IF;
 END IF;
 IF NEW.source='customer_consignment' AND NEW.purchase_date IS NOT NULL AND (TG_OP='INSERT' OR NEW.purchase_date IS DISTINCT FROM OLD.purchase_date) THEN RAISE EXCEPTION 'Use Consigned on instead of a purchase date for consignment bikes'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_bike_tracking_dates() FROM PUBLIC,anon;
CREATE TRIGGER validate_bike_tracking_dates BEFORE INSERT OR UPDATE ON public.bikes FOR EACH ROW EXECUTE FUNCTION public.validate_bike_tracking_dates();