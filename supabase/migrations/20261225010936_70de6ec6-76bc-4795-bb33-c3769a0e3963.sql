REVOKE ALL ON public.historical_parts FROM authenticated, anon, PUBLIC;
CREATE FUNCTION public.read_historical_parts() RETURNS SETOF public.historical_parts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin','accountant','customer_service']::public.user_role[]) OR public.current_business_status() IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'Not permitted' USING ERRCODE = '42501';
 END IF;
 RETURN QUERY SELECT h.* FROM public.historical_parts h WHERE h.business_id = public.current_business_id() ORDER BY h.created_at DESC, h.id;
END; $$;
REVOKE ALL ON FUNCTION public.read_historical_parts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_historical_parts() TO authenticated;
CREATE FUNCTION public.import_historical_parts(p_rows jsonb, p_file text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) OR public.current_business_status() IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'Not permitted' USING ERRCODE = '42501';
 END IF;
 IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 5000 OR p_file IS NULL OR length(p_file) NOT BETWEEN 1 AND 255 THEN RAISE EXCEPTION 'Invalid import'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rows) AS r(source_handle text,variant_key text,title text,catalogue_price numeric,photos text[]) WHERE coalesce(length(btrim(r.source_handle)),0) NOT BETWEEN 1 AND 1000 OR coalesce(length(btrim(r.variant_key)),0) NOT BETWEEN 1 AND 1000 OR coalesce(length(btrim(r.title)),0) NOT BETWEEN 1 AND 2000 OR r.catalogue_price < 0 OR r.catalogue_price > 9999999999.99 OR EXISTS(SELECT 1 FROM unnest(r.photos) p WHERE p IS NULL OR p !~ '^https://')) THEN RAISE EXCEPTION 'Invalid archive entry'; END IF;
 INSERT INTO public.historical_parts(business_id,source_handle,variant_key,title,brand,category,sku,barcode,catalogue_price,photos,source_file)
 SELECT public.current_business_id(),r.source_handle,r.variant_key,r.title,r.brand,r.category,r.sku,r.barcode,r.catalogue_price,coalesce(r.photos,'{}'),p_file
 FROM jsonb_to_recordset(p_rows) AS r(source_handle text,variant_key text,title text,brand text,category text,sku text,barcode text,catalogue_price numeric,photos text[])
 ON CONFLICT(business_id,source_handle,variant_key) DO NOTHING;
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.import_historical_parts(jsonb,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_historical_parts(jsonb,text) TO authenticated;