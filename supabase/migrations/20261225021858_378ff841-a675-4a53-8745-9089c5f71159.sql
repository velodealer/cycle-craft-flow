DO $merge$
DECLARE
  biz constant uuid := '3eb6de56-eb88-4836-b854-6891f01dce67';
  wording constant text[] := '{brand,model,mpn,attributes,description,weight_g,spec_frozen}';
  n int; n2 int; fp_before text; fp_after text;
BEGIN
  PERFORM set_config('lock_timeout', '10s', true);

  -- ===== 0. Nothing may have drifted since step 2 (all read-only) =====
  SELECT count(*), count(DISTINCT kept_id) INTO n, n2 FROM app_private.component_merge_map;
  IF n <> 125 OR n2 <> 73 THEN RAISE EXCEPTION 'merge list is % into %, expected 125 into 73', n, n2; END IF;
  IF EXISTS (SELECT 1 FROM app_private.component_merge_map a JOIN app_private.component_merge_map b ON a.old_id = b.kept_id) THEN
    RAISE EXCEPTION 'an entry is both merged and kept'; END IF;

  SELECT count(*) INTO n FROM public.components c
    FULL JOIN app_private.component_merge_backup_components k USING (id)
   WHERE (c.id IS NULL OR c.business_id = biz)
     AND (to_jsonb(c) - 'updated_at') IS DISTINCT FROM (to_jsonb(k) - 'updated_at');
  IF n <> 0 THEN RAISE EXCEPTION 'drift: % components edited, added or removed since the backup', n; END IF;

  SELECT count(*) INTO n FROM public.bike_components c
    FULL JOIN app_private.component_merge_backup_bike_components k USING (id)
   WHERE (c.id IS NULL OR c.business_id = biz)
     AND (to_jsonb(c) - wording) IS DISTINCT FROM (to_jsonb(k) - wording);
  IF n <> 0 THEN RAISE EXCEPTION 'drift: % fitted parts added, removed or swapped since the backup', n; END IF;

  SELECT count(*) INTO n FROM public.bike_components c
    JOIN app_private.component_merge_backup_bike_components k USING (id)
   WHERE NOT c.spec_frozen AND to_jsonb(c) IS DISTINCT FROM to_jsonb(k);
  IF n <> 0 THEN RAISE EXCEPTION 'drift: % fitted parts edited since the backup', n; END IF;

  IF EXISTS (SELECT 1 FROM public.bike_components bc WHERE bc.business_id = biz AND bc.spec_frozen <>
             (bc.component_id IN (SELECT old_id FROM app_private.component_merge_map UNION SELECT kept_id FROM app_private.component_merge_map))) THEN
    RAISE EXCEPTION 'drift: saved wording does not line up with the merge list'; END IF;

  IF EXISTS (SELECT 1 FROM public.bike_components bc WHERE bc.business_id IS DISTINCT FROM biz
              AND bc.component_id IN (SELECT old_id FROM app_private.component_merge_map UNION SELECT kept_id FROM app_private.component_merge_map))
     OR EXISTS (SELECT 1 FROM app_private.component_merge_map m
                LEFT JOIN public.components o ON o.id = m.old_id LEFT JOIN public.components k ON k.id = m.kept_id
                WHERE o.id IS NULL OR k.id IS NULL OR o.business_id <> biz OR k.business_id <> biz OR o.category_id <> k.category_id) THEN
    RAISE EXCEPTION 'the merge list reaches outside this dealership or across categories'; END IF;

  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid IN ('public.bike_components'::regclass, 'public.components'::regclass)
              AND NOT tgisinternal AND tgenabled <> 'O') THEN
    RAISE EXCEPTION 'a trigger was already switched off before the merge'; END IF;

  IF EXISTS (SELECT 1 FROM app_private.component_merge_backup_bikes b LEFT JOIN public.bikes x ON x.id = b.id
             WHERE x.id IS NULL OR (x.shopify_manual_stale, x.spec_values, x.purchase_price, x.component_parts_cost)
               IS DISTINCT FROM (b.shopify_manual_stale, b.spec_values, b.purchase_price, b.component_parts_cost)) THEN
    RAISE EXCEPTION 'drift: a bike changed since the backup'; END IF;

  IF EXISTS ((SELECT id, bike_component_id, cost_price, cost_scope FROM app_private.component_merge_backup_costs
              EXCEPT SELECT id, bike_component_id, cost_price, cost_scope FROM public.bike_component_costs WHERE business_id = biz)
             UNION ALL
             (SELECT id, bike_component_id, cost_price, cost_scope FROM public.bike_component_costs WHERE business_id = biz
              EXCEPT SELECT id, bike_component_id, cost_price, cost_scope FROM app_private.component_merge_backup_costs)) THEN
    RAISE EXCEPTION 'drift: a cost row changed since the backup'; END IF;

  -- fingerprint of every other dealership
  SELECT md5(
    coalesce((SELECT string_agg(md5(to_jsonb(c)::text), '' ORDER BY c.id) FROM public.components c WHERE c.business_id IS DISTINCT FROM biz), '') ||
    coalesce((SELECT string_agg(md5(to_jsonb(c)::text), '' ORDER BY c.id) FROM public.bike_components c WHERE c.business_id IS DISTINCT FROM biz), '') ||
    coalesce((SELECT string_agg(md5(to_jsonb(c)::text), '' ORDER BY c.id) FROM public.bike_component_costs c WHERE c.business_id IS DISTINCT FROM biz), ''))
  INTO fp_before;

  -- ===== 1. Tidy kept entries: add a spec only when every entry in the group that states it agrees; kept entry's own values win =====
  UPDATE public.components k
     SET attributes = add.a || (CASE WHEN jsonb_typeof(k.attributes) = 'object' THEN k.attributes ELSE '{}'::jsonb END)
    FROM (SELECT kept_id, jsonb_object_agg(key, val) a FROM (
            SELECT m.kept_id, e.key, min(e.value::text)::jsonb val
              FROM app_private.component_merge_map m
              JOIN public.components o ON o.id = m.old_id
             CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(o.attributes) = 'object' THEN o.attributes ELSE '{}'::jsonb END) e
             GROUP BY m.kept_id, e.key
            HAVING count(DISTINCT e.value::text) = 1) x
          GROUP BY kept_id) add
   WHERE k.id = add.kept_id AND k.business_id = biz
     AND NOT ((CASE WHEN jsonb_typeof(k.attributes) = 'object' THEN k.attributes ELSE '{}'::jsonb END) @> add.a);

  -- ===== 2. Repoint fitted parts with the three triggers off =====
  ALTER TABLE public.bike_components DISABLE TRIGGER clear_component_cost_on_swap_trigger;
  ALTER TABLE public.bike_components DISABLE TRIGGER trg_shopify_manual_components;
  ALTER TABLE public.bike_components DISABLE TRIGGER unfreeze_on_component_swap_trigger;

  UPDATE public.bike_components bc SET component_id = m.kept_id
    FROM app_private.component_merge_map m
   WHERE bc.component_id = m.old_id AND bc.business_id = biz;
  GET DIAGNOSTICS n = ROW_COUNT;

  ALTER TABLE public.bike_components ENABLE TRIGGER clear_component_cost_on_swap_trigger;
  ALTER TABLE public.bike_components ENABLE TRIGGER trg_shopify_manual_components;
  ALTER TABLE public.bike_components ENABLE TRIGGER unfreeze_on_component_swap_trigger;

  IF n <> 117 THEN RAISE EXCEPTION '% fitted parts moved, expected 117', n; END IF;

  -- ===== 3. Remove the merged entries (the foreign key refuses if anything still points at one) =====
  DELETE FROM public.components c USING app_private.component_merge_map m WHERE c.id = m.old_id AND c.business_id = biz;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 125 THEN RAISE EXCEPTION '% entries removed, expected 125', n; END IF;

  -- ===== 4. Checks; any failure undoes everything =====
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid IN ('public.bike_components'::regclass, 'public.components'::regclass)
              AND NOT tgisinternal AND tgenabled <> 'O') THEN
    RAISE EXCEPTION 'a trigger was left switched off'; END IF;

  SELECT count(*) INTO n FROM public.components WHERE business_id = biz;
  IF n <> 1292 THEN RAISE EXCEPTION '% components left, expected 1,292', n; END IF;

  -- every remaining entry is as backed up; kept entries may only have gained specs
  SELECT count(*) INTO n FROM public.components c
    LEFT JOIN app_private.component_merge_backup_components b USING (id)
   WHERE c.business_id = biz AND (b.id IS NULL
      OR (to_jsonb(c) - '{updated_at,attributes}'::text[]) IS DISTINCT FROM (to_jsonb(b) - '{updated_at,attributes}'::text[])
      OR (c.id NOT IN (SELECT kept_id FROM app_private.component_merge_map) AND c.attributes IS DISTINCT FROM b.attributes)
      OR (c.id IN (SELECT kept_id FROM app_private.component_merge_map)
          AND NOT (c.attributes @> (CASE WHEN jsonb_typeof(b.attributes) = 'object' THEN b.attributes ELSE '{}'::jsonb END))));
  IF n <> 0 THEN RAISE EXCEPTION '% remaining components differ from the backup', n; END IF;

  -- fitted parts: same rows, same everything, only the component moved as listed
  SELECT count(*) INTO n FROM public.bike_components WHERE business_id = biz;
  IF n <> (SELECT count(*) FROM app_private.component_merge_backup_bike_components) THEN RAISE EXCEPTION 'fitted part count changed'; END IF;
  SELECT count(*) INTO n FROM app_private.component_merge_backup_bike_components b
    LEFT JOIN public.bike_components c ON c.id = b.id
    LEFT JOIN app_private.component_merge_map m ON m.old_id = b.component_id
   WHERE c.id IS NULL
      OR c.component_id IS DISTINCT FROM coalesce(m.kept_id, b.component_id)
      OR (to_jsonb(c) - wording - 'component_id') IS DISTINCT FROM (to_jsonb(b) - wording - 'component_id');
  IF n <> 0 THEN RAISE EXCEPTION '% fitted parts are not where the list says', n; END IF;
  IF EXISTS (SELECT 1 FROM public.bike_components bc WHERE bc.business_id = biz
              AND bc.spec_frozen <> (bc.component_id IN (SELECT kept_id FROM app_private.component_merge_map))) THEN
    RAISE EXCEPTION 'saved wording does not line up with the kept entries'; END IF;

  -- identical wording on every fitted part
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

  IF EXISTS (SELECT 1 FROM app_private.component_merge_backup_bikes b LEFT JOIN public.bikes x ON x.id = b.id
             WHERE x.id IS NULL OR (x.shopify_manual_stale, x.spec_values, x.purchase_price, x.component_parts_cost)
               IS DISTINCT FROM (b.shopify_manual_stale, b.spec_values, b.purchase_price, b.component_parts_cost)) THEN
    RAISE EXCEPTION 'a bike or Shopify marker changed'; END IF;

  IF EXISTS ((SELECT id, bike_component_id, cost_price, cost_scope FROM app_private.component_merge_backup_costs
              EXCEPT SELECT id, bike_component_id, cost_price, cost_scope FROM public.bike_component_costs WHERE business_id = biz)
             UNION ALL
             (SELECT id, bike_component_id, cost_price, cost_scope FROM public.bike_component_costs WHERE business_id = biz
              EXCEPT SELECT id, bike_component_id, cost_price, cost_scope FROM app_private.component_merge_backup_costs)) THEN
    RAISE EXCEPTION 'a cost row changed'; END IF;
  IF (SELECT count(*) FROM public.bike_component_costs WHERE business_id = biz) <> 13
     OR (SELECT sum(cost_price) FROM public.bike_component_costs WHERE business_id = biz) <> 6914.42 THEN
    RAISE EXCEPTION 'cost rows are not 13 totalling 6,914.42'; END IF;

  SELECT md5(
    coalesce((SELECT string_agg(md5(to_jsonb(c)::text), '' ORDER BY c.id) FROM public.components c WHERE c.business_id IS DISTINCT FROM biz), '') ||
    coalesce((SELECT string_agg(md5(to_jsonb(c)::text), '' ORDER BY c.id) FROM public.bike_components c WHERE c.business_id IS DISTINCT FROM biz), '') ||
    coalesce((SELECT string_agg(md5(to_jsonb(c)::text), '' ORDER BY c.id) FROM public.bike_component_costs c WHERE c.business_id IS DISTINCT FROM biz), ''))
  INTO fp_after;
  IF fp_after IS DISTINCT FROM fp_before THEN RAISE EXCEPTION 'another dealership''s rows changed during the merge'; END IF;
END $merge$;