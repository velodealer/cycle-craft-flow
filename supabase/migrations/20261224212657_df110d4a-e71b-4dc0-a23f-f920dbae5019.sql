CREATE OR REPLACE FUNCTION public.parts_supplier_import_finish(p_import uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '120s'
AS $function$
DECLARE v public.parts_supplier_imports; v_counts jsonb; v_srp boolean;
BEGIN
  v := public._parts_supplier_import_check(p_import);
  PERFORM 1 FROM public.parts_suppliers WHERE id = v.supplier_id FOR UPDATE;
  -- freshly staged rows have no planner statistics: without this the swap below scans the holding table once per part
  ANALYZE public.parts_supplier_import_rows;
  v_counts := public._parts_supplier_import_counts(p_import, v.supplier_id);
  IF (v_counts->>'staged')::int <> v.expected_rows THEN
    RAISE EXCEPTION 'The upload did not finish (% of % parts arrived). Nothing was changed — please upload the file again.', v_counts->>'staged', v.expected_rows;
  END IF;
  IF v.price_only THEN
    IF (v_counts->>'matched')::int = 0 THEN
      RAISE EXCEPTION 'None of the part codes in this file are in the saved list. Nothing was changed.';
    END IF;
    v_srp := nullif(v.column_map->>'srp', '') IS NOT NULL;
    -- prices only: names, barcodes, VAT markers and listed/delisted state stay as saved
    UPDATE public.parts_supplier_prices p
       SET trade_price = r.trade_price, srp = CASE WHEN v_srp THEN r.srp ELSE p.srp END,
           price_breaks = coalesce(r.price_breaks, p.price_breaks), updated_at = now()
      FROM public.parts_supplier_import_rows r
     WHERE r.import_id = p_import AND p.supplier_id = v.supplier_id AND p.product_code = r.product_code
       AND (p.trade_price IS DISTINCT FROM r.trade_price OR (v_srp AND p.srp IS DISTINCT FROM r.srp)
            OR (r.price_breaks IS NOT NULL AND p.price_breaks IS DISTINCT FROM r.price_breaks));
    UPDATE public.parts_suppliers SET price_column_map = coalesce(v.column_map, price_column_map), last_import_at = now(),
           last_import_file = v.file_name WHERE id = v.supplier_id;
    UPDATE public.parts_supplier_imports SET status = 'done', finished_at = now(), row_count = (v_counts->>'matched')::int,
           new_count = 0, changed_count = (v_counts->>'changed')::int, delisted_count = 0
     WHERE id = p_import;
    DELETE FROM public.parts_supplier_import_rows WHERE import_id = p_import;
    RETURN v_counts;
  END IF;
  -- a part identical to the saved one is not rewritten, so a repeat upload stays quick
  INSERT INTO public.parts_supplier_prices AS p (business_id, supplier_id, product_code, name, barcode, srp, trade_price, price_breaks, vat_exempt, image_url, brand, category, stock)
  SELECT v.business_id, v.supplier_id, r.product_code, r.name, r.barcode, r.srp, r.trade_price, r.price_breaks, r.vat_exempt, r.image_url, r.brand, r.category, r.stock
    FROM public.parts_supplier_import_rows r WHERE r.import_id = p_import
  ON CONFLICT (supplier_id, product_code) DO UPDATE SET
    updated_at = CASE WHEN p.trade_price IS DISTINCT FROM EXCLUDED.trade_price OR p.srp IS DISTINCT FROM EXCLUDED.srp
                        OR p.delisted_at IS NOT NULL THEN now() ELSE p.updated_at END,
    name = EXCLUDED.name, barcode = EXCLUDED.barcode, srp = EXCLUDED.srp, trade_price = EXCLUDED.trade_price,
    price_breaks = EXCLUDED.price_breaks, vat_exempt = EXCLUDED.vat_exempt, delisted_at = NULL,
    image_url = EXCLUDED.image_url, brand = EXCLUDED.brand, category = EXCLUDED.category, stock = EXCLUDED.stock
  WHERE p.delisted_at IS NOT NULL
     OR (p.name, p.barcode, p.srp, p.trade_price, p.price_breaks, p.vat_exempt, p.image_url, p.brand, p.category, p.stock)
        IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.barcode, EXCLUDED.srp, EXCLUDED.trade_price, EXCLUDED.price_breaks, EXCLUDED.vat_exempt,
                          EXCLUDED.image_url, EXCLUDED.brand, EXCLUDED.category, EXCLUDED.stock);
  UPDATE public.parts_supplier_prices p SET delisted_at = now(), updated_at = now()
   WHERE p.supplier_id = v.supplier_id AND p.delisted_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.parts_supplier_import_rows r WHERE r.import_id = p_import AND r.product_code = p.product_code);
  UPDATE public.parts_suppliers SET column_map = coalesce(v.column_map, column_map), last_import_at = now(),
         last_import_file = v.file_name, last_import_rows = v.expected_rows WHERE id = v.supplier_id;
  UPDATE public.parts_supplier_imports SET status = 'done', finished_at = now(), row_count = v.expected_rows,
         new_count = (v_counts->>'new')::int, changed_count = (v_counts->>'changed')::int, delisted_count = (v_counts->>'delisted')::int
   WHERE id = p_import;
  DELETE FROM public.parts_supplier_import_rows WHERE import_id = p_import;
  RETURN v_counts;
END $function$;

CREATE OR REPLACE FUNCTION public.parts_supplier_import_cancel(p_import uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '30s'
AS $function$
DECLARE v public.parts_supplier_imports;
BEGIN
  v := public._parts_supplier_import_check(p_import);
  DELETE FROM public.parts_supplier_import_rows WHERE import_id = p_import;
  UPDATE public.parts_supplier_imports SET status = 'cancelled', finished_at = now() WHERE id = p_import;
  -- descriptions are saved as rows arrive: drop the ones whose part never made it into the list
  DELETE FROM public.parts_supplier_part_details d
   WHERE d.supplier_id = v.supplier_id
     AND NOT EXISTS (SELECT 1 FROM public.parts_supplier_prices p WHERE p.supplier_id = d.supplier_id AND p.product_code = d.product_code);
END $function$;

-- PostgREST applies a function's own statement_timeout in place of the role's 8 seconds
ALTER FUNCTION public.parts_supplier_import_rows(uuid, jsonb) SET statement_timeout TO '30s';
ALTER FUNCTION public.parts_supplier_import_preview(uuid) SET statement_timeout TO '30s';

-- leftovers from uploads abandoned before this fix
DELETE FROM public.parts_supplier_part_details d
 WHERE NOT EXISTS (SELECT 1 FROM public.parts_supplier_prices p WHERE p.supplier_id = d.supplier_id AND p.product_code = d.product_code)
   AND NOT EXISTS (SELECT 1 FROM public.parts_supplier_imports i WHERE i.supplier_id = d.supplier_id AND i.status = 'staging');