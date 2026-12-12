CREATE OR REPLACE FUNCTION public.clear_component_cost_on_swap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.bike_component_costs
  WHERE bike_component_id = NEW.id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_component_cost_on_swap() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER clear_component_cost_on_swap_trigger
AFTER UPDATE OF component_id ON public.bike_components
FOR EACH ROW
WHEN (OLD.component_id IS DISTINCT FROM NEW.component_id)
EXECUTE FUNCTION public.clear_component_cost_on_swap();