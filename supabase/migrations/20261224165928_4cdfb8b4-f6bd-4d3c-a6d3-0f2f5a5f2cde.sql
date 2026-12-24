DROP POLICY "Owners insert Shopify standards" ON public.app_settings;
DROP POLICY "Owners update Shopify standards" ON public.app_settings;
ALTER POLICY "Admins can insert app settings" ON public.app_settings WITH CHECK ((SELECT public.has_role('admin')) OR ((SELECT public.has_role('owner')) AND business_id = (SELECT public.current_business_id()) AND key = 'shopify_standards:' || business_id::text));
ALTER POLICY "Admins can update app settings" ON public.app_settings USING ((SELECT public.has_role('admin')) OR ((SELECT public.has_role('owner')) AND business_id = (SELECT public.current_business_id()) AND key = 'shopify_standards:' || business_id::text)) WITH CHECK ((SELECT public.has_role('admin')) OR ((SELECT public.has_role('owner')) AND business_id = (SELECT public.current_business_id()) AND key = 'shopify_standards:' || business_id::text));

CREATE OR REPLACE FUNCTION public.import_shopify_handles(_handles jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE _count integer; _unmatched jsonb;
BEGIN
  IF NOT public.has_any_role(ARRAY['admin','owner']::public.user_role[]) THEN RAISE EXCEPTION 'Only an admin or owner can import Shopify handles'; END IF;
  IF jsonb_typeof(_handles) IS DISTINCT FROM 'array' OR jsonb_array_length(_handles) > 10000 THEN RAISE EXCEPTION 'Upload up to 10,000 handles'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(_handles) r WHERE jsonb_typeof(r->'sku') IS DISTINCT FROM 'string' OR jsonb_typeof(r->'handle') IS DISTINCT FROM 'string' OR length(r->>'sku') NOT BETWEEN 1 AND 255 OR length(r->>'handle') NOT BETWEEN 1 AND 255 OR (r->>'handle') !~ '^[a-zA-Z0-9][a-zA-Z0-9_-]*$') THEN RAISE EXCEPTION 'Invalid SKU or handle'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(_handles) r GROUP BY r->>'sku' HAVING count(*) > 1) THEN RAISE EXCEPTION 'Duplicate SKU in the import'; END IF;
  IF EXISTS (SELECT 1 FROM bikes b JOIN jsonb_to_recordset(_handles) AS r(sku text, handle text) ON r.sku = coalesce(nullif(b.reference,''), b.id::text) WHERE b.business_id = public.current_business_id() GROUP BY r.sku HAVING count(*) > 1) THEN RAISE EXCEPTION 'A SKU matches more than one bike; correct its reference first'; END IF;
  UPDATE bikes b SET shopify_handle = r.handle FROM jsonb_to_recordset(_handles) AS r(sku text, handle text)
  WHERE b.business_id = public.current_business_id() AND NOT b.is_demo AND r.sku = coalesce(nullif(b.reference,''), b.id::text);
  GET DIAGNOSTICS _count = ROW_COUNT;
  SELECT coalesce(jsonb_agg(r.sku), '[]'::jsonb) INTO _unmatched FROM jsonb_to_recordset(_handles) AS r(sku text, handle text)
  WHERE NOT EXISTS (SELECT 1 FROM bikes b WHERE b.business_id = public.current_business_id() AND NOT b.is_demo AND r.sku = coalesce(nullif(b.reference,''), b.id::text));
  RETURN jsonb_build_object('imported', _count, 'unmatched', _unmatched);
END $$;
REVOKE ALL ON FUNCTION public.import_shopify_handles(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_shopify_handles(jsonb) TO authenticated;