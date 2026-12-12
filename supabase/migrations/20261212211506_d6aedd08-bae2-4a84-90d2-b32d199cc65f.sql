INSERT INTO public.component_categories(slug, name, sort_order)
VALUES ('groupsets', 'Groupset', 65) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.slot_categories(slot, category_slug, label, sort_order)
VALUES ('groupset', 'groupsets', 'Groupset', 65) ON CONFLICT (slot) DO NOTHING;

CREATE OR REPLACE FUNCTION public.guard_complete_groupset_slots()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE _slots text[] := ARRAY['crank','cassette','chain','front_derailleur','rear_derailleur','shifters','brakes','disc_rotors','brake_levers']; _conflicts text;
BEGIN
  IF NEW.slot <> 'groupset' AND NOT (NEW.slot = ANY(_slots)) THEN RETURN NEW; END IF;
  PERFORM 1 FROM public.bikes WHERE id = NEW.bike_id FOR UPDATE;
  IF NEW.slot = 'groupset' THEN
    SELECT string_agg(bc.slot, ', ' ORDER BY bc.slot) INTO _conflicts
    FROM public.bike_components bc WHERE bc.bike_id = NEW.bike_id AND bc.slot = ANY(_slots);
    IF _conflicts IS NOT NULL THEN
      RAISE EXCEPTION 'Remove or return the existing drivetrain/brake components before fitting a complete groupset: %', _conflicts;
    END IF;
  ELSIF EXISTS (SELECT 1 FROM public.bike_components bc WHERE bc.bike_id = NEW.bike_id AND bc.slot = 'groupset') THEN
    RAISE EXCEPTION 'Remove the complete groupset before fitting individual drivetrain or brake components';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_complete_groupset_slots() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_complete_groupset_slots_trigger
BEFORE INSERT OR UPDATE OF slot, component_id ON public.bike_components
FOR EACH ROW EXECUTE FUNCTION public.guard_complete_groupset_slots();

CREATE OR REPLACE FUNCTION public.sync_complete_groupset_description()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE _bike uuid := COALESCE(NEW.bike_id, OLD.bike_id); _name text; _spec jsonb;
BEGIN
  IF COALESCE(NEW.slot, OLD.slot) <> 'groupset' THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT btrim(regexp_replace(COALESCE(NEW.model, c.model, NEW.brand, c.brand, ''), '\s*\([^)]*\)\s*$', ''))
    INTO _name FROM public.components c WHERE c.id = NEW.component_id;
  END IF;
  SELECT COALESCE(spec_values, '{}'::jsonb) INTO _spec FROM public.bikes WHERE id = _bike;
  IF _spec IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP = 'DELETE' THEN
    _spec := _spec #- ARRAY['drivetrain','groupset'];
  ELSE
    _spec := jsonb_set(_spec, '{drivetrain}',
      CASE WHEN jsonb_typeof(_spec->'drivetrain') = 'object' THEN _spec->'drivetrain' ELSE '{}'::jsonb END
      || jsonb_build_object('groupset', COALESCE(_name, '')), true);
  END IF;
  UPDATE public.bikes SET spec_values = _spec WHERE id = _bike AND spec_values IS DISTINCT FROM _spec;
  RETURN COALESCE(NEW, OLD);
END $$;
REVOKE ALL ON FUNCTION public.sync_complete_groupset_description() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sync_complete_groupset_description_trigger
AFTER INSERT OR UPDATE OF component_id, brand, model OR DELETE ON public.bike_components
FOR EACH ROW EXECUTE FUNCTION public.sync_complete_groupset_description();

CREATE OR REPLACE FUNCTION public.fit_stock_groupset(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE _bike uuid := (p->>'bike_id')::uuid; _part uuid := (p->>'part_id')::uuid; _status text; _stock record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to fit a groupset'; END IF;
  SELECT status::text INTO _status FROM public.bikes WHERE id = _bike FOR UPDATE;
  IF _status IS NULL THEN RAISE EXCEPTION 'Bike not found in this dealership'; END IF;
  IF _status IN ('sold','collected','delivered','split_for_parts') THEN
    RAISE EXCEPTION 'A groupset can only be fitted to an unsold bike that has not been split for parts';
  END IF;
  SELECT description, quantity INTO _stock FROM public.parts
  WHERE id = _part AND bike_id IS NULL AND stock_status = 'in_stock' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That groupset is no longer in stock'; END IF;
  IF _stock.description !~* '^\s*(drivetrain|groupset)\s*:' THEN
    RAISE EXCEPTION 'Select a complete drivetrain or groupset stock item';
  END IF;
  IF _stock.quantity IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'A complete groupset stock item must have quantity 1'; END IF;
  RETURN public.fit_stock_part(p || jsonb_build_object('slot', 'groupset', 'slot_label', 'Groupset', 'category_slug', 'groupsets', 'position', NULL, 'return_old', false));
END $$;
REVOKE ALL ON FUNCTION public.fit_stock_groupset(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fit_stock_groupset(jsonb) TO authenticated;