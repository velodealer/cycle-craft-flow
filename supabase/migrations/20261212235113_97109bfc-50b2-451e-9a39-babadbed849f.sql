ALTER TABLE public.bikes ADD COLUMN component_parts_cost numeric(12,2) NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.bikes.component_parts_cost IS 'Calculated additional fitted-component costs for purchased bikes; component-only acquisition builds store zero to avoid double counting.';
CREATE OR REPLACE FUNCTION public.guard_component_build_purchase_price() RETURNS trigger LANGUAGE plpgsql SET search_path TO public AS $$
BEGIN
 IF current_setting('velo.component_cost_sync',true)='on' THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.component_parts_cost<>0 THEN RAISE EXCEPTION 'Additional component costs are calculated from the fitted component costs'; END IF;
  IF NEW.purchase_price_from_components THEN RAISE EXCEPTION 'Component build pricing is enabled by entering fitted component costs'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.component_parts_cost IS DISTINCT FROM OLD.component_parts_cost THEN RAISE EXCEPTION 'Additional component costs are calculated from the fitted component costs'; END IF;
 IF NEW.source='customer_consignment' THEN RETURN NEW; END IF;
 IF NEW.purchase_price_from_components IS DISTINCT FROM OLD.purchase_price_from_components THEN RAISE EXCEPTION 'Change fitted component costs instead of the component pricing flag'; END IF;
 IF OLD.purchase_price_from_components AND NEW.purchase_price IS DISTINCT FROM OLD.purchase_price THEN RAISE EXCEPTION 'Purchase price is calculated from fitted component build costs. Edit those costs on the bike specification.'; END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER guard_component_build_purchase_price_trigger ON public.bikes;
CREATE TRIGGER guard_component_build_purchase_price_trigger BEFORE INSERT OR UPDATE OF purchase_price, purchase_price_from_components, component_parts_cost ON public.bikes FOR EACH ROW EXECUTE FUNCTION public.guard_component_build_purchase_price();
CREATE OR REPLACE FUNCTION public.sync_bike_component_build_cost() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public, pg_temp AS $$
DECLARE
 _bike_id uuid := COALESCE(NEW.bike_id,OLD.bike_id);
 _bike public.bikes%ROWTYPE;
 _total numeric;
 _count integer;
 _build boolean;
 _purchase numeric;
 _additional numeric;
 _previous text := coalesce(current_setting('velo.component_cost_sync',true),'off');
BEGIN
 SELECT * INTO _bike FROM public.bikes WHERE id=_bike_id FOR UPDATE;
 IF NOT FOUND THEN RETURN COALESCE(NEW,OLD); END IF;
 SELECT round(coalesce(sum(c.cost_price),0),2),count(*) INTO _total,_count FROM public.bike_component_costs c WHERE c.bike_id=_bike_id AND c.business_id=_bike.business_id;
 _build := _bike.source<>'customer_consignment' AND (_bike.purchase_price_from_components OR (_count>0 AND _bike.purchase_price IS NULL AND _bike.purchase_cost IS NULL AND _bike.component_parts_cost=0));
 _purchase := CASE WHEN _build THEN CASE WHEN _count>0 THEN _total ELSE NULL END ELSE _bike.purchase_price END;
 _additional := CASE WHEN _build THEN 0 ELSE _total END;
 PERFORM set_config('velo.component_cost_sync','on',true);
 UPDATE public.bikes SET purchase_price=_purchase, purchase_price_from_components=(_build AND _count>0), component_parts_cost=_additional WHERE id=_bike_id AND business_id=_bike.business_id AND (purchase_price IS DISTINCT FROM _purchase OR purchase_price_from_components IS DISTINCT FROM (_build AND _count>0) OR component_parts_cost IS DISTINCT FROM _additional);
 PERFORM set_config('velo.component_cost_sync',_previous,true);
 RETURN COALESCE(NEW,OLD);
END;
$$;
REVOKE ALL ON FUNCTION public.sync_bike_component_build_cost() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_component_build_purchase_price() FROM PUBLIC, anon, authenticated;
DO $$
DECLARE _previous text := coalesce(current_setting('velo.component_cost_sync',true),'off');
BEGIN
 PERFORM set_config('velo.component_cost_sync','on',true);
 UPDATE public.bikes b SET component_parts_cost=(SELECT round(coalesce(sum(c.cost_price),0),2) FROM public.bike_component_costs c WHERE c.bike_id=b.id AND c.business_id=b.business_id) WHERE NOT b.purchase_price_from_components AND EXISTS(SELECT 1 FROM public.bike_component_costs c WHERE c.bike_id=b.id AND c.business_id=b.business_id);
 PERFORM set_config('velo.component_cost_sync',_previous,true);
END;
$$;