DO $fix$
DECLARE biz constant uuid := '3eb6de56-eb88-4836-b854-6891f01dce67'; n int; n2 int;
BEGIN
  CREATE TABLE app_private.component_merge_map_v1 AS SELECT * FROM app_private.component_merge_map;
  REVOKE ALL ON app_private.component_merge_map_v1 FROM PUBLIC, anon, authenticated;

  DELETE FROM app_private.component_merge_map WHERE old_id IN (
    '1bd5881c-281e-4b47-aefd-c01fc56be3ab','adf4d89f-6a33-4af8-bdb8-079c51892751','25481017-7a13-4e81-92c1-6872c08eb239',
    '4c726ca9-a44a-45ef-84b5-56de46a465e7','0e93f936-1f40-42c2-94dd-fd5c8ce28345','026adab5-b70a-481d-9b32-b74ba8820b77',
    '6c6a1f08-185e-48af-beb9-4a43919ff921','034441da-3951-4e0c-8806-ee12459f792a','cb3cb6cb-9404-4599-b366-03252d972a35',
    'f9a69cbc-a88e-42f3-91ee-5ef4e367a9dd',
    -- these two become the kept entry of their group, replacing one that states a size the others do not
    '06b31bdc-3f5b-4ad7-b9c6-53dad0d8ec72','895fd291-7e0d-413b-b0af-6dd386d5f45e');
  UPDATE app_private.component_merge_map SET kept_id = '06b31bdc-3f5b-4ad7-b9c6-53dad0d8ec72' WHERE kept_id = 'f1941ac0-e2f7-420b-9dff-629221a4c743';
  UPDATE app_private.component_merge_map SET kept_id = '895fd291-7e0d-413b-b0af-6dd386d5f45e' WHERE kept_id = '27918751-fac0-45c9-a956-b7ab1bd64376';

  SELECT count(*), count(DISTINCT kept_id) INTO n, n2 FROM app_private.component_merge_map;
  IF n <> 125 OR n2 <> 73 THEN RAISE EXCEPTION 'merge list is % into %, expected 125 into 73', n, n2; END IF;
  IF EXISTS (SELECT 1 FROM app_private.component_merge_map m
             LEFT JOIN public.components o ON o.id = m.old_id LEFT JOIN public.components k ON k.id = m.kept_id
             WHERE o.id IS NULL OR k.id IS NULL OR o.business_id <> biz OR k.business_id <> biz OR o.category_id <> k.category_id)
     OR EXISTS (SELECT 1 FROM app_private.component_merge_map a JOIN app_private.component_merge_map b ON a.old_id = b.kept_id)
     -- no new merges: every pair was together in the original list
     OR EXISTS (SELECT 1 FROM app_private.component_merge_map m
                WHERE NOT EXISTS (SELECT 1 FROM app_private.component_merge_map_v1 a, app_private.component_merge_map_v1 b
                                  WHERE a.kept_id = b.kept_id AND m.old_id IN (a.old_id, a.kept_id) AND m.kept_id IN (b.old_id, b.kept_id))) THEN
    RAISE EXCEPTION 'corrected merge list is not a subset of the approved one';
  END IF;

  ALTER TABLE public.bike_components DISABLE TRIGGER trg_shopify_manual_components;
  UPDATE public.bike_components bc SET brand = b.brand, model = b.model, mpn = b.mpn, attributes = b.attributes,
         description = NULL, weight_g = NULL, spec_frozen = false
  FROM app_private.component_merge_backup_bike_components b
  WHERE b.id = bc.id AND bc.business_id = biz AND bc.spec_frozen AND bc.component_id = b.component_id
    AND bc.component_id NOT IN (SELECT old_id FROM app_private.component_merge_map UNION SELECT kept_id FROM app_private.component_merge_map);
  ALTER TABLE public.bike_components ENABLE TRIGGER trg_shopify_manual_components;

  -- every fitted part still on a merge-group entry holds its wording; none outside does
  IF EXISTS (SELECT 1 FROM public.bike_components bc WHERE bc.business_id = biz AND bc.spec_frozen <>
             (bc.component_id IN (SELECT old_id FROM app_private.component_merge_map UNION SELECT kept_id FROM app_private.component_merge_map))) THEN
    RAISE EXCEPTION 'saved wording does not line up with the merge list'; END IF;

  SELECT count(*) INTO n FROM app_private.component_merge_backup_shown s
  LEFT JOIN public.bike_components bc ON bc.id = s.id LEFT JOIN public.components c ON c.id = bc.component_id
  WHERE bc.id IS NULL OR s.shown IS DISTINCT FROM md5(jsonb_build_array(
        CASE WHEN bc.spec_frozen THEN bc.brand WHEN nullif(btrim(bc.brand), '') IS NOT NULL THEN bc.brand ELSE c.brand END,
        CASE WHEN bc.spec_frozen THEN bc.model WHEN nullif(btrim(bc.model), '') IS NOT NULL THEN bc.model ELSE c.model END,
        CASE WHEN bc.spec_frozen THEN bc.mpn WHEN nullif(btrim(bc.mpn), '') IS NOT NULL THEN bc.mpn ELSE c.mpn END,
        CASE WHEN bc.spec_frozen THEN bc.description ELSE c.description END,
        CASE WHEN bc.spec_frozen THEN bc.weight_g ELSE c.weight_g END,
        CASE WHEN bc.spec_frozen THEN (CASE WHEN jsonb_typeof(bc.attributes) = 'object' THEN bc.attributes END)
             WHEN jsonb_typeof(bc.attributes) = 'object' AND bc.attributes <> '{}'::jsonb
               THEN (CASE WHEN jsonb_typeof(c.attributes) = 'object' THEN c.attributes ELSE '{}'::jsonb END) || bc.attributes
             WHEN jsonb_typeof(c.attributes) = 'object' THEN c.attributes END)::text);
  IF n <> 0 THEN RAISE EXCEPTION '% fitted parts would show different wording', n; END IF;
  IF (SELECT count(*) FROM public.bike_components WHERE business_id = biz) <> (SELECT count(*) FROM app_private.component_merge_backup_shown) THEN
    RAISE EXCEPTION 'fitted part count changed'; END IF;
  IF (SELECT count(*) FROM public.components WHERE business_id = biz) <> (SELECT count(*) FROM app_private.component_merge_backup_components) THEN
    RAISE EXCEPTION 'component count changed'; END IF;
  IF EXISTS (SELECT 1 FROM app_private.component_merge_backup_bikes b JOIN public.bikes x ON x.id = b.id
             WHERE (x.shopify_manual_stale, x.spec_values, x.purchase_price, x.component_parts_cost)
               IS DISTINCT FROM (b.shopify_manual_stale, b.spec_values, b.purchase_price, b.component_parts_cost)) THEN
    RAISE EXCEPTION 'a bike changed'; END IF;
  IF EXISTS ((SELECT id, bike_component_id, cost_price, cost_scope FROM app_private.component_merge_backup_costs
              EXCEPT SELECT id, bike_component_id, cost_price, cost_scope FROM public.bike_component_costs WHERE business_id = biz)
             UNION ALL
             (SELECT id, bike_component_id, cost_price, cost_scope FROM public.bike_component_costs WHERE business_id = biz
              EXCEPT SELECT id, bike_component_id, cost_price, cost_scope FROM app_private.component_merge_backup_costs)) THEN
    RAISE EXCEPTION 'a cost row changed'; END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.bike_components'::regclass AND NOT tgisinternal AND tgenabled <> 'O') THEN
    RAISE EXCEPTION 'a trigger was left switched off'; END IF;
END $fix$;