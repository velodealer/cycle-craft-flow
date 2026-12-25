-- Rollback of the component merge of 25 Dec 2026 (Broximo only). NOT RUN; run as database admin, as one transaction.
-- Puts back the 125 merged entries with their original IDs, restores the 73 kept entries' specs and points each
-- fitted part back to its original entry. Fitted parts changed after the merge keep their newer state.
-- Wording saved on each bike stays saved, so bikes keep showing exactly what they show now.
BEGIN;
SET LOCAL lock_timeout = '10s';
ALTER TABLE public.bike_components DISABLE TRIGGER clear_component_cost_on_swap_trigger;
ALTER TABLE public.bike_components DISABLE TRIGGER trg_shopify_manual_components;
ALTER TABLE public.bike_components DISABLE TRIGGER unfreeze_on_component_swap_trigger;

INSERT INTO public.components
SELECT b.* FROM app_private.component_merge_backup_components b
 WHERE b.id IN (SELECT old_id FROM app_private.component_merge_map)
ON CONFLICT (id) DO NOTHING;

UPDATE public.components c SET attributes = b.attributes
  FROM app_private.component_merge_backup_components b
 WHERE c.id = b.id AND c.id IN (SELECT kept_id FROM app_private.component_merge_map);

UPDATE public.bike_components bc SET component_id = b.component_id
  FROM app_private.component_merge_backup_bike_components b
  JOIN app_private.component_merge_map m ON m.old_id = b.component_id
 WHERE bc.id = b.id AND bc.component_id = m.kept_id;   -- expect 117, fewer if parts were changed since

ALTER TABLE public.bike_components ENABLE TRIGGER clear_component_cost_on_swap_trigger;
ALTER TABLE public.bike_components ENABLE TRIGGER trg_shopify_manual_components;
ALTER TABLE public.bike_components ENABLE TRIGGER unfreeze_on_component_swap_trigger;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.components WHERE id IN (SELECT old_id FROM app_private.component_merge_map)
        AND business_id = '3eb6de56-eb88-4836-b854-6891f01dce67') <> 125 THEN RAISE EXCEPTION 'not all 125 entries are back'; END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.bike_components'::regclass AND NOT tgisinternal AND tgenabled <> 'O')
    THEN RAISE EXCEPTION 'a trigger is still off'; END IF;
  IF (SELECT count(*) || '/' || sum(cost_price) FROM public.bike_component_costs
       WHERE id IN (SELECT id FROM app_private.component_merge_backup_costs)) <> '13/6914.42' THEN RAISE EXCEPTION 'cost rows changed'; END IF;
END $$;
COMMIT;
