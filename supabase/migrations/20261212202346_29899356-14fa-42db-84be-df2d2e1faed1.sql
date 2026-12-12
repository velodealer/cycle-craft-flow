ALTER TABLE public.bikes
  ADD COLUMN purchase_price_from_components boolean NOT NULL DEFAULT false;

CREATE TABLE public.bike_component_costs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  business_id uuid NOT NULL DEFAULT public.current_business_id() REFERENCES public.businesses(id) ON DELETE CASCADE,
  bike_id uuid NOT NULL REFERENCES public.bikes(id) ON DELETE CASCADE,
  bike_component_id uuid NOT NULL UNIQUE REFERENCES public.bike_components(id) ON DELETE CASCADE,
  cost_price numeric NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.bike_component_costs TO authenticated;
GRANT ALL ON public.bike_component_costs TO service_role;

ALTER TABLE public.bike_component_costs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Managers can view component build costs"
ON public.bike_component_costs FOR SELECT TO authenticated
USING (public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]));

CREATE POLICY "Managers can add component build costs"
ON public.bike_component_costs FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]));

CREATE POLICY "Managers can edit component build costs"
ON public.bike_component_costs FOR UPDATE TO authenticated
USING (public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]))
WITH CHECK (public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]));

CREATE POLICY "Managers can remove component build costs"
ON public.bike_component_costs FOR DELETE TO authenticated
USING (public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]));

CREATE POLICY tenant_scope ON public.bike_component_costs AS RESTRICTIVE FOR ALL TO authenticated
USING (business_id = (SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status()) = 'active'))
WITH CHECK (business_id = (SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status()) = 'active'));

CREATE INDEX bike_component_costs_business_id_idx ON public.bike_component_costs(business_id);
CREATE INDEX bike_component_costs_bike_id_idx ON public.bike_component_costs(bike_id);

CREATE TRIGGER update_bike_component_costs_updated_at
BEFORE UPDATE ON public.bike_component_costs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.validate_bike_component_cost()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _component_business uuid;
  _component_bike uuid;
BEGIN
  IF NEW.cost_price IS NULL OR NEW.cost_price < 0 OR NEW.cost_price = 'NaN'::numeric THEN
    RAISE EXCEPTION 'Component build cost must be a number of zero or greater';
  END IF;
  IF TG_OP = 'UPDATE' AND (
    NEW.bike_component_id IS DISTINCT FROM OLD.bike_component_id OR
    NEW.bike_id IS DISTINCT FROM OLD.bike_id OR
    NEW.business_id IS DISTINCT FROM OLD.business_id
  ) THEN
    RAISE EXCEPTION 'Component cost ownership cannot be changed';
  END IF;
  SELECT bc.business_id, bc.bike_id
  INTO _component_business, _component_bike
  FROM public.bike_components bc
  WHERE bc.id = NEW.bike_component_id;
  IF _component_business IS NULL OR _component_business <> NEW.business_id OR _component_bike <> NEW.bike_id THEN
    RAISE EXCEPTION 'Fitted component must belong to this bike and dealership';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_bike_component_cost_trigger
BEFORE INSERT OR UPDATE ON public.bike_component_costs
FOR EACH ROW EXECUTE FUNCTION public.validate_bike_component_cost();

CREATE OR REPLACE FUNCTION public.sync_bike_component_build_cost()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _bike_id uuid := COALESCE(NEW.bike_id, OLD.bike_id);
  _total numeric;
  _cost_count integer;
BEGIN
  PERFORM 1 FROM public.bikes WHERE id = _bike_id FOR UPDATE;
  SELECT COALESCE(sum(c.cost_price), 0), count(*)
  INTO _total, _cost_count
  FROM public.bike_component_costs c
  WHERE c.bike_id = _bike_id;

  PERFORM set_config('velo.component_cost_sync', 'on', true);
  UPDATE public.bikes
  SET purchase_price = CASE WHEN _cost_count > 0 THEN round(_total, 2) ELSE NULL END,
      purchase_price_from_components = _cost_count > 0
  WHERE id = _bike_id
    AND (
      purchase_price IS DISTINCT FROM CASE WHEN _cost_count > 0 THEN round(_total, 2) ELSE NULL END OR
      purchase_price_from_components IS DISTINCT FROM (_cost_count > 0)
    );
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.sync_bike_component_build_cost() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER sync_bike_component_build_cost_trigger
AFTER INSERT OR UPDATE OF cost_price OR DELETE ON public.bike_component_costs
FOR EACH ROW EXECUTE FUNCTION public.sync_bike_component_build_cost();

CREATE OR REPLACE FUNCTION public.guard_component_build_purchase_price()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_setting('velo.component_cost_sync', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.purchase_price_from_components THEN
      RAISE EXCEPTION 'Component build pricing is enabled by entering fitted component costs';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.purchase_price_from_components IS DISTINCT FROM OLD.purchase_price_from_components THEN
    RAISE EXCEPTION 'Change fitted component costs instead of the component pricing flag';
  END IF;
  IF OLD.purchase_price_from_components AND NEW.purchase_price IS DISTINCT FROM OLD.purchase_price THEN
    RAISE EXCEPTION 'Purchase price is calculated from fitted component build costs. Edit those costs on the bike specification.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_component_build_purchase_price_trigger
BEFORE INSERT OR UPDATE OF purchase_price, purchase_price_from_components ON public.bikes
FOR EACH ROW EXECUTE FUNCTION public.guard_component_build_purchase_price();

CREATE OR REPLACE FUNCTION public.save_bike_component_costs(_bike_id uuid, _costs jsonb)
RETURNS numeric
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _business_id uuid;
  _component_id uuid;
  _cost numeric;
  _entry record;
BEGIN
  IF NOT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]) THEN
    RAISE EXCEPTION 'Only owners, administrators and accountants can edit component build costs';
  END IF;
  IF _costs IS NULL OR jsonb_typeof(_costs) <> 'object' THEN
    RAISE EXCEPTION 'Component costs must be supplied as an object';
  END IF;
  SELECT b.business_id INTO _business_id FROM public.bikes b WHERE b.id = _bike_id;
  IF _business_id IS NULL THEN
    RAISE EXCEPTION 'Bike not found in this dealership';
  END IF;

  FOR _entry IN SELECT key, value FROM jsonb_each(_costs)
  LOOP
    _component_id := _entry.key::uuid;
    IF NOT EXISTS (
      SELECT 1 FROM public.bike_components bc
      WHERE bc.id = _component_id AND bc.bike_id = _bike_id AND bc.business_id = _business_id
    ) THEN
      RAISE EXCEPTION 'Every fitted component must belong to the selected bike';
    END IF;
    IF jsonb_typeof(_entry.value) = 'null' THEN
      DELETE FROM public.bike_component_costs WHERE bike_component_id = _component_id;
    ELSE
      _cost := (_entry.value #>> '{}')::numeric;
      IF _cost IS NULL OR _cost < 0 OR _cost = 'NaN'::numeric THEN
        RAISE EXCEPTION 'Component build costs must be numbers of zero or greater';
      END IF;
      INSERT INTO public.bike_component_costs (business_id, bike_id, bike_component_id, cost_price)
      VALUES (_business_id, _bike_id, _component_id, _cost)
      ON CONFLICT (bike_component_id)
      DO UPDATE SET cost_price = EXCLUDED.cost_price;
    END IF;
  END LOOP;

  RETURN (SELECT b.purchase_price FROM public.bikes b WHERE b.id = _bike_id);
END;
$$;

REVOKE ALL ON FUNCTION public.save_bike_component_costs(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_bike_component_costs(uuid, jsonb) TO authenticated;