CREATE OR REPLACE FUNCTION public.unfreeze_on_component_swap()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- a swap that did not supply its own frozen wording drops the old part's wording
  IF NEW.spec_frozen AND OLD.spec_frozen
     AND NEW.description IS NOT DISTINCT FROM OLD.description
     AND NEW.weight_g IS NOT DISTINCT FROM OLD.weight_g THEN
    NEW.spec_frozen := false; NEW.description := NULL; NEW.weight_g := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.unfreeze_on_component_swap() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS unfreeze_on_component_swap_trigger ON public.bike_components;
CREATE TRIGGER unfreeze_on_component_swap_trigger BEFORE UPDATE OF component_id ON public.bike_components
FOR EACH ROW WHEN (OLD.component_id IS DISTINCT FROM NEW.component_id)
EXECUTE FUNCTION public.unfreeze_on_component_swap();