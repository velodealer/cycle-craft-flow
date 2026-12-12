CREATE OR REPLACE FUNCTION public.consignment_cost_price(_asking numeric, _commission_type text, _commission_value numeric, _parts numeric, _labour numeric, _collection numeric, _delivery numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT CASE WHEN _asking IS NULL OR _commission_type IS NULL OR _commission_value IS NULL THEN NULL ELSE round(_asking - CASE WHEN _commission_type = 'percentage' THEN round(_asking * _commission_value / 100, 2) ELSE _commission_value END - coalesce(_parts,0) - coalesce(_labour,0) - coalesce(_collection,0) - coalesce(_delivery,0),2) END;
$$;
REVOKE ALL ON FUNCTION public.consignment_cost_price(numeric,text,numeric,numeric,numeric,numeric,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consignment_cost_price(numeric,text,numeric,numeric,numeric,numeric,numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.derive_consignment_cost_price()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE _type text; _commission numeric; _parts numeric; _labour numeric;
BEGIN
 IF NEW.source <> 'customer_consignment' THEN RETURN NEW; END IF;
 SELECT a.commission_type,a.commission_value INTO _type,_commission FROM public.consignment_agreements a WHERE a.bike_id=NEW.id AND a.business_id=NEW.business_id AND a.owner_id=NEW.external_owner_id;
 SELECT coalesce(sum(p.cost_price * coalesce(p.quantity,1)),0) INTO _parts FROM public.parts p WHERE p.bike_id=NEW.id AND p.business_id=NEW.business_id;
 SELECT _parts+coalesce(sum(c.cost_price),0) INTO _parts FROM public.bike_component_costs c WHERE c.bike_id=NEW.id AND c.business_id=NEW.business_id;
 SELECT coalesce(sum(coalesce(j.actual_cost,j.estimated_cost,0)),0) INTO _labour FROM public.jobs j WHERE j.bike_id=NEW.id AND j.business_id=NEW.business_id;
 NEW.purchase_price:=public.consignment_cost_price(NEW.asking_price,_type,_commission,_parts,_labour,NEW.collection_cost,NEW.delivery_cost);
 NEW.purchase_cost:=NEW.purchase_price;
 NEW.purchase_price_from_components:=false;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.derive_consignment_cost_price() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER zz_derive_consignment_cost_price BEFORE INSERT OR UPDATE OF source,external_owner_id,asking_price,purchase_price,purchase_cost,purchase_price_from_components,collection_cost,delivery_cost ON public.bikes FOR EACH ROW EXECUTE FUNCTION public.derive_consignment_cost_price();

CREATE OR REPLACE FUNCTION public.guard_component_build_purchase_price()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.source='customer_consignment' OR current_setting('velo.component_cost_sync',true)='on' THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.purchase_price_from_components THEN RAISE EXCEPTION 'Component build pricing is enabled by entering fitted component costs'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.purchase_price_from_components IS DISTINCT FROM OLD.purchase_price_from_components THEN RAISE EXCEPTION 'Change fitted component costs instead of the component pricing flag'; END IF;
 IF OLD.purchase_price_from_components AND NEW.purchase_price IS DISTINCT FROM OLD.purchase_price THEN RAISE EXCEPTION 'Purchase price is calculated from fitted component build costs. Edit those costs on the bike specification.'; END IF;
 RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_related_consignment_cost()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public,pg_temp AS $$
DECLARE _old_bike uuid; _new_bike uuid; _old_business uuid; _new_business uuid; _id uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN _old_bike:=OLD.bike_id; _old_business:=OLD.business_id; END IF;
 IF TG_OP<>'DELETE' THEN _new_bike:=NEW.bike_id; _new_business:=NEW.business_id; END IF;
 FOR _id IN SELECT DISTINCT id FROM unnest(ARRAY[_old_bike,_new_bike]) AS ids(id) WHERE id IS NOT NULL ORDER BY id LOOP
  UPDATE public.bikes b SET purchase_price=b.purchase_price WHERE b.id=_id AND b.source='customer_consignment' AND ((_id=_old_bike AND b.business_id=_old_business) OR (_id=_new_bike AND b.business_id=_new_business));
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.refresh_related_consignment_cost() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER refresh_consignment_cost AFTER INSERT OR UPDATE OF bike_id,owner_id,commission_type,commission_value OR DELETE ON public.consignment_agreements FOR EACH ROW EXECUTE FUNCTION public.refresh_related_consignment_cost();
CREATE TRIGGER refresh_consignment_cost AFTER INSERT OR UPDATE OF bike_id,cost_price,quantity OR DELETE ON public.parts FOR EACH ROW EXECUTE FUNCTION public.refresh_related_consignment_cost();
CREATE TRIGGER refresh_consignment_cost AFTER INSERT OR UPDATE OF bike_id,actual_cost,estimated_cost OR DELETE ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.refresh_related_consignment_cost();
CREATE TRIGGER zz_refresh_consignment_cost AFTER INSERT OR UPDATE OF bike_id,cost_price OR DELETE ON public.bike_component_costs FOR EACH ROW EXECUTE FUNCTION public.refresh_related_consignment_cost();

UPDATE public.bikes SET purchase_price=purchase_price WHERE source='customer_consignment';