ALTER TABLE public.bike_component_costs ALTER COLUMN bike_component_id DROP NOT NULL;
ALTER TABLE public.bike_component_costs ADD COLUMN cost_scope text;
CREATE UNIQUE INDEX bike_component_costs_scope_idx ON public.bike_component_costs(bike_id, cost_scope) WHERE cost_scope IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_bike_component_cost()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _component_business uuid;
  _component_bike uuid;
  _bike_business uuid;
  _slots text[] := ARRAY['groupset','crank','cassette','chain','front_derailleur','rear_derailleur','shifters','bottom_bracket','power_meter','groupset_battery'];
BEGIN
  IF NEW.cost_price IS NULL OR NEW.cost_price < 0 OR NEW.cost_price::text IN ('NaN','Infinity','-Infinity') THEN
    RAISE EXCEPTION 'Component build cost must be a finite number of zero or greater';
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW.bike_component_id IS DISTINCT FROM OLD.bike_component_id OR NEW.bike_id IS DISTINCT FROM OLD.bike_id OR NEW.business_id IS DISTINCT FROM OLD.business_id OR NEW.cost_scope IS DISTINCT FROM OLD.cost_scope) THEN
    RAISE EXCEPTION 'Component cost ownership cannot be changed';
  END IF;
  SELECT business_id INTO _bike_business FROM public.bikes WHERE id = NEW.bike_id FOR UPDATE;
  IF _bike_business IS NULL OR _bike_business <> NEW.business_id THEN
    RAISE EXCEPTION 'Cost must belong to this bike and dealership';
  END IF;
  IF NEW.cost_scope IS NOT NULL THEN
    IF NEW.cost_scope <> 'drivetrain' OR NEW.bike_component_id IS NOT NULL THEN
      RAISE EXCEPTION 'Only a combined drivetrain cost may omit the fitted component';
    END IF;
    IF EXISTS (SELECT 1 FROM public.bike_component_costs c JOIN public.bike_components bc ON bc.id = c.bike_component_id WHERE c.bike_id = NEW.bike_id AND bc.slot = ANY(_slots)) THEN
      RAISE EXCEPTION 'Save the combined drivetrain cost to replace individual drivetrain costs';
    END IF;
  ELSE
    SELECT bc.business_id, bc.bike_id INTO _component_business, _component_bike FROM public.bike_components bc WHERE bc.id = NEW.bike_component_id;
    IF _component_business IS NULL OR _component_business <> NEW.business_id OR _component_bike <> NEW.bike_id THEN
      RAISE EXCEPTION 'Fitted component must belong to this bike and dealership';
    END IF;
    IF EXISTS (SELECT 1 FROM public.bike_components bc WHERE bc.id = NEW.bike_component_id AND bc.slot = ANY(_slots)) AND EXISTS (SELECT 1 FROM public.bike_component_costs c WHERE c.bike_id = NEW.bike_id AND c.cost_scope = 'drivetrain') THEN
      RAISE EXCEPTION 'Edit the combined drivetrain cost instead of adding an individual drivetrain cost';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_bike_component_cost() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_bike_component_costs(_bike_id uuid, _costs jsonb)
RETURNS numeric LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _business_id uuid;
  _component_id uuid;
  _cost numeric;
  _entry record;
  _slots text[] := ARRAY['groupset','crank','cassette','chain','front_derailleur','rear_derailleur','shifters','bottom_bracket','power_meter','groupset_battery'];
BEGIN
  IF NOT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]) THEN
    RAISE EXCEPTION 'Only owners, administrators and accountants can edit component build costs';
  END IF;
  IF _costs IS NULL OR jsonb_typeof(_costs) <> 'object' THEN
    RAISE EXCEPTION 'Component costs must be supplied as an object';
  END IF;
  SELECT b.business_id INTO _business_id FROM public.bikes b WHERE b.id = _bike_id FOR UPDATE;
  IF _business_id IS NULL THEN RAISE EXCEPTION 'Bike not found in this dealership'; END IF;
  IF _costs ? 'drivetrain' THEN
    IF EXISTS (SELECT 1 FROM public.bike_components bc WHERE bc.bike_id = _bike_id AND bc.slot = ANY(_slots) AND _costs ? bc.id::text AND jsonb_typeof(_costs->bc.id::text) <> 'null') THEN
      RAISE EXCEPTION 'Supply one drivetrain cost, not individual drivetrain costs as well';
    END IF;
    DELETE FROM public.bike_component_costs c USING public.bike_components bc WHERE c.bike_component_id = bc.id AND c.bike_id = _bike_id AND bc.slot = ANY(_slots);
    IF jsonb_typeof(_costs->'drivetrain') = 'null' THEN
      DELETE FROM public.bike_component_costs WHERE bike_id = _bike_id AND cost_scope = 'drivetrain';
    ELSE
      IF jsonb_typeof(_costs->'drivetrain') <> 'number' THEN RAISE EXCEPTION 'Drivetrain cost must be a number'; END IF;
      _cost := (_costs->>'drivetrain')::numeric;
      INSERT INTO public.bike_component_costs(business_id,bike_id,bike_component_id,cost_scope,cost_price)
      VALUES (_business_id,_bike_id,NULL,'drivetrain',_cost)
      ON CONFLICT (bike_id,cost_scope) WHERE cost_scope IS NOT NULL DO UPDATE SET cost_price = EXCLUDED.cost_price;
    END IF;
  END IF;
  FOR _entry IN SELECT key, value FROM jsonb_each(_costs) WHERE key <> 'drivetrain' LOOP
    _component_id := _entry.key::uuid;
    IF NOT EXISTS (SELECT 1 FROM public.bike_components bc WHERE bc.id = _component_id AND bc.bike_id = _bike_id AND bc.business_id = _business_id) THEN
      RAISE EXCEPTION 'Every fitted component must belong to the selected bike';
    END IF;
    IF jsonb_typeof(_entry.value) = 'null' THEN
      DELETE FROM public.bike_component_costs WHERE bike_component_id = _component_id;
    ELSE
      _cost := (_entry.value #>> '{}')::numeric;
      IF _cost IS NULL OR _cost < 0 OR _cost::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Component build costs must be finite numbers of zero or greater'; END IF;
      INSERT INTO public.bike_component_costs(business_id,bike_id,bike_component_id,cost_price) VALUES (_business_id,_bike_id,_component_id,_cost)
      ON CONFLICT (bike_component_id) DO UPDATE SET cost_price = EXCLUDED.cost_price;
    END IF;
  END LOOP;
  RETURN (SELECT b.purchase_price FROM public.bikes b WHERE b.id = _bike_id);
END;
$$;
REVOKE ALL ON FUNCTION public.save_bike_component_costs(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_bike_component_costs(uuid,jsonb) TO authenticated;