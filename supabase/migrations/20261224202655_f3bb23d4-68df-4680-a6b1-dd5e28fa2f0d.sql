CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- ---------- helpers (called only inside the SECURITY DEFINER functions below) ----------
CREATE FUNCTION public._parts_biz() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN auth.uid() IS NOT NULL AND (public.is_super_admin() OR public.current_business_status() = 'active') THEN public.current_business_id() END
$$;
CREATE FUNCTION public._parts_can_stock() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_any_role(ARRAY['admin','owner','mechanic','accountant','customer_service']::public.user_role[])
$$;
CREATE FUNCTION public._parts_can_manage_suppliers() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[])
$$;
-- Mirrors hidesFinancials in src/lib/staffRoles.ts: a mechanic sees money only with a finance role too.
CREATE FUNCTION public._parts_sees_money() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT public.has_role('mechanic'::public.user_role) OR public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[])
$$;
-- Mirrors customerPrice in src/lib/supplierPricing.ts: halfway between trade and retail, both inc VAT, nearest .99.
CREATE FUNCTION public._parts_supplier_customer_price(p_trade numeric, p_srp numeric, p_exempt boolean, p_trade_inc boolean, p_srp_inc boolean)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_srp IS NULL OR p_srp <= 0 OR r < t THEN NULL
    ELSE greatest(99, round((round((t + r) / 2 * 100) - 99) / 100) * 100 + 99) / 100 END
  FROM (SELECT p_trade * CASE WHEN p_trade_inc OR p_exempt THEN 1 ELSE 1.2 END AS t,
               p_srp * CASE WHEN p_srp_inc OR p_exempt THEN 1 ELSE 1.2 END AS r) x
$$;
-- Mirrors stockLabel(...).out in src/lib/supplierPricing.ts.
CREATE FUNCTION public._parts_supplier_stock_out(p_stock text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN btrim(coalesce(p_stock, '')) ~ '^-?\d+(\.\d+)?\+?$' THEN replace(btrim(p_stock), '+', '')::numeric <= 0
              ELSE btrim(coalesce(p_stock, '')) ~* '^(n|no|false|out of stock|oos)$' END
$$;
REVOKE EXECUTE ON FUNCTION public._parts_biz(), public._parts_can_stock(), public._parts_can_manage_suppliers(), public._parts_sees_money(),
  public._parts_supplier_customer_price(numeric, numeric, boolean, boolean, boolean), public._parts_supplier_stock_out(text) FROM PUBLIC, anon, authenticated;

-- ---------- suppliers ----------
CREATE TABLE public.parts_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  account_code text CHECK (account_code IS NULL OR length(account_code) <= 60),
  trade_includes_vat boolean NOT NULL DEFAULT false,
  srp_includes_vat boolean NOT NULL DEFAULT true,
  image_base_url text CHECK (image_base_url IS NULL OR (image_base_url ~* '^https://' AND length(image_base_url) <= 300)),
  column_map jsonb,
  price_column_map jsonb,
  last_import_at timestamptz,
  last_import_file text,
  last_import_rows integer,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX parts_suppliers_name_uidx ON public.parts_suppliers (business_id, lower(btrim(name))) WHERE archived_at IS NULL;
GRANT SELECT, INSERT, UPDATE ON public.parts_suppliers TO authenticated;
GRANT ALL ON public.parts_suppliers TO service_role;
ALTER TABLE public.parts_suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.parts_suppliers AS RESTRICTIVE FOR ALL TO authenticated
  USING (business_id = (SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status()) = 'active'))
  WITH CHECK (business_id = (SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status()) = 'active'));
CREATE POLICY "Parts staff view suppliers" ON public.parts_suppliers FOR SELECT TO authenticated
  USING ((SELECT public.has_any_role(ARRAY['admin','owner','mechanic','accountant','customer_service']::public.user_role[])));
CREATE POLICY "Managers add suppliers" ON public.parts_suppliers FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[])));
CREATE POLICY "Managers update suppliers" ON public.parts_suppliers FOR UPDATE TO authenticated
  USING ((SELECT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[])))
  WITH CHECK ((SELECT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[])));
CREATE TRIGGER set_business_id_default_trigger BEFORE INSERT ON public.parts_suppliers FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();
CREATE TRIGGER guard_business_id_change BEFORE UPDATE OF business_id ON public.parts_suppliers FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();
CREATE TRIGGER update_parts_suppliers_updated_at BEFORE UPDATE ON public.parts_suppliers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------- supplier parts: reached only through the functions below, so trade prices never reach a mechanic ----------
CREATE TABLE public.parts_supplier_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.parts_suppliers(id) ON DELETE CASCADE,
  product_code text NOT NULL,
  name text NOT NULL,
  barcode text,
  srp numeric(12,2),
  trade_price numeric(12,2) NOT NULL,
  price_breaks jsonb,
  vat_exempt boolean NOT NULL DEFAULT false,
  image_url text,
  brand text,
  category text,
  stock text,
  delisted_at timestamptz,
  barcode_key text GENERATED ALWAYS AS (nullif(ltrim(regexp_replace(upper(barcode), '[^0-9A-Z]+', '', 'g'), '0'), '')) STORED,
  code_key text GENERATED ALWAYS AS (regexp_replace(lower(product_code), '[^a-z0-9]+', '', 'g')) STORED,
  search_text text GENERATED ALWAYS AS (lower(product_code || ' ' || name || ' ' || coalesce(barcode, '') || ' ' || coalesce(brand, '') || ' ' || coalesce(category, ''))) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, product_code)
);
CREATE INDEX parts_supplier_prices_business_idx ON public.parts_supplier_prices (business_id, name);
CREATE INDEX parts_supplier_prices_barcode_key_idx ON public.parts_supplier_prices (business_id, barcode_key) WHERE barcode_key IS NOT NULL;
CREATE INDEX parts_supplier_prices_search_idx ON public.parts_supplier_prices USING gin (search_text extensions.gin_trgm_ops);
GRANT ALL ON public.parts_supplier_prices TO service_role;
ALTER TABLE public.parts_supplier_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.parts_supplier_prices AS RESTRICTIVE FOR ALL TO authenticated
  USING (business_id = (SELECT public.current_business_id())) WITH CHECK (business_id = (SELECT public.current_business_id()));

CREATE TABLE public.parts_supplier_part_details (
  supplier_id uuid NOT NULL REFERENCES public.parts_suppliers(id) ON DELETE CASCADE,
  product_code text NOT NULL,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  details jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (supplier_id, product_code)
);
CREATE INDEX parts_supplier_part_details_business_idx ON public.parts_supplier_part_details (business_id);
GRANT ALL ON public.parts_supplier_part_details TO service_role;
ALTER TABLE public.parts_supplier_part_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.parts_supplier_part_details AS RESTRICTIVE FOR ALL TO authenticated
  USING (business_id = (SELECT public.current_business_id())) WITH CHECK (business_id = (SELECT public.current_business_id()));

CREATE TABLE public.parts_supplier_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.parts_suppliers(id) ON DELETE CASCADE,
  file_name text,
  status text NOT NULL DEFAULT 'staging' CHECK (status IN ('staging','done','cancelled')),
  price_only boolean NOT NULL DEFAULT false,
  column_map jsonb,
  expected_rows integer NOT NULL,
  row_count integer, new_count integer, changed_count integer, delisted_count integer,
  created_by uuid, created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX parts_supplier_imports_supplier_idx ON public.parts_supplier_imports (supplier_id, created_at DESC);
CREATE INDEX parts_supplier_imports_business_idx ON public.parts_supplier_imports (business_id);
GRANT SELECT ON public.parts_supplier_imports TO authenticated;
GRANT ALL ON public.parts_supplier_imports TO service_role;
ALTER TABLE public.parts_supplier_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.parts_supplier_imports AS RESTRICTIVE FOR ALL TO authenticated
  USING (business_id = (SELECT public.current_business_id())) WITH CHECK (business_id = (SELECT public.current_business_id()));
CREATE POLICY "Parts staff view supplier uploads" ON public.parts_supplier_imports FOR SELECT TO authenticated
  USING ((SELECT public.has_any_role(ARRAY['admin','owner','mechanic','accountant','customer_service']::public.user_role[])));

-- Holding area: rows wait here until the upload is confirmed.
CREATE TABLE public.parts_supplier_import_rows (
  import_id uuid NOT NULL REFERENCES public.parts_supplier_imports(id) ON DELETE CASCADE,
  product_code text NOT NULL,
  name text NOT NULL,
  barcode text,
  srp numeric(12,2),
  trade_price numeric(12,2) NOT NULL,
  price_breaks jsonb,
  vat_exempt boolean NOT NULL DEFAULT false,
  image_url text, brand text, category text, stock text,
  PRIMARY KEY (import_id, product_code)
);
GRANT ALL ON public.parts_supplier_import_rows TO service_role;
ALTER TABLE public.parts_supplier_import_rows ENABLE ROW LEVEL SECURITY;

-- ---------- stock room columns and history ----------
ALTER TABLE public.parts
  ADD COLUMN barcode text CHECK (barcode IS NULL OR length(barcode) <= 60),
  ADD COLUMN barcode_key text GENERATED ALWAYS AS (nullif(ltrim(regexp_replace(upper(barcode), '[^0-9A-Z]+', '', 'g'), '0'), '')) STORED,
  ADD COLUMN image_url text CHECK (image_url IS NULL OR (image_url ~* '^https://' AND length(image_url) <= 600)),
  ADD COLUMN supplier_price_id uuid REFERENCES public.parts_supplier_prices(id) ON DELETE SET NULL,
  ADD COLUMN low_stock_level integer CHECK (low_stock_level IS NULL OR low_stock_level BETWEEN 0 AND 9999);
CREATE INDEX parts_barcode_key_idx ON public.parts (business_id, barcode_key) WHERE barcode_key IS NOT NULL;
CREATE INDEX parts_supplier_price_idx ON public.parts (supplier_price_id) WHERE supplier_price_id IS NOT NULL;

CREATE TABLE public.part_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  part_id uuid NOT NULL REFERENCES public.parts(id) ON DELETE CASCADE,
  movement text NOT NULL CHECK (movement IN ('receive','adjust','consume')),
  qty_change integer NOT NULL,
  qty_after integer NOT NULL,
  reason text,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX part_stock_movements_part_idx ON public.part_stock_movements (part_id, created_at DESC);
CREATE INDEX part_stock_movements_business_idx ON public.part_stock_movements (business_id);
GRANT SELECT ON public.part_stock_movements TO authenticated;
GRANT ALL ON public.part_stock_movements TO service_role;
ALTER TABLE public.part_stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.part_stock_movements AS RESTRICTIVE FOR ALL TO authenticated
  USING (business_id = (SELECT public.current_business_id())) WITH CHECK (business_id = (SELECT public.current_business_id()));
CREATE POLICY "Parts staff view stock history" ON public.part_stock_movements FOR SELECT TO authenticated
  USING ((SELECT public.has_any_role(ARRAY['admin','owner','mechanic','accountant','customer_service']::public.user_role[])));

-- One unit of a multi-unit line fitted or sold: the rest stay in stock as their own line, on every path
-- (fit, sale, marketplace sale, manual edit), so existing money functions keep treating a line as one unit.
CREATE FUNCTION public.parts_split_on_consume() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rest uuid;
BEGIN
  IF OLD.quantity > 1 AND NEW.quantity = OLD.quantity AND OLD.bike_id IS NULL AND OLD.stock_status = 'in_stock'
     AND (NEW.bike_id IS NOT NULL OR NEW.stock_status = 'sold') THEN
    INSERT INTO public.parts (business_id, type, brand, description, part_number, cost_price, sale_price, stock_status, quantity,
      stripped_from_bike_id, storage_bay_id, created_at, listing_title, listing_description, listing_condition, listing_photos, ebay_category_id,
      part_exchange_invoice_id, quickbooks_purchase_journal_id, xero_purchase_journal_id, xero_purchase_vat_journal_id,
      purchase_vat_treatment, finance_scheme, barcode, image_url, supplier_price_id, low_stock_level)
    VALUES (OLD.business_id, OLD.type, OLD.brand, OLD.description, OLD.part_number, OLD.cost_price, OLD.sale_price, 'in_stock', OLD.quantity - 1,
      OLD.stripped_from_bike_id, OLD.storage_bay_id, OLD.created_at, OLD.listing_title, OLD.listing_description, OLD.listing_condition, OLD.listing_photos, OLD.ebay_category_id,
      OLD.part_exchange_invoice_id, OLD.quickbooks_purchase_journal_id, OLD.xero_purchase_journal_id, OLD.xero_purchase_vat_journal_id,
      OLD.purchase_vat_treatment, OLD.finance_scheme, OLD.barcode, OLD.image_url, OLD.supplier_price_id, OLD.low_stock_level)
    RETURNING id INTO v_rest;
    UPDATE public.part_stock_movements SET part_id = v_rest WHERE part_id = OLD.id;
    INSERT INTO public.part_stock_movements (business_id, part_id, movement, qty_change, qty_after, reason, created_by_name)
    VALUES (OLD.business_id, v_rest, 'consume', -1, OLD.quantity - 1, CASE WHEN NEW.bike_id IS NOT NULL THEN 'Fitted to a bike' ELSE 'Sold' END,
      (SELECT name FROM public.profiles WHERE user_id = auth.uid()));
    NEW.quantity := 1;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.parts_split_on_consume() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER parts_split_on_consume BEFORE UPDATE OF bike_id, stock_status ON public.parts FOR EACH ROW EXECUTE FUNCTION public.parts_split_on_consume();

-- ---------- price list uploads: staged in chunks, swapped in one go ----------
CREATE FUNCTION public._parts_supplier_import_check(p_import uuid) RETURNS public.parts_supplier_imports
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.parts_supplier_imports;
BEGIN
  SELECT * INTO v FROM public.parts_supplier_imports WHERE id = p_import AND business_id = public._parts_biz();
  IF NOT FOUND THEN RAISE EXCEPTION 'Upload not found'; END IF;
  IF NOT public._parts_can_manage_suppliers() OR v.created_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'You cannot change this upload' USING ERRCODE = '42501';
  END IF;
  IF v.status <> 'staging' THEN RAISE EXCEPTION 'This upload has already been finished or cancelled'; END IF;
  RETURN v;
END $$;
REVOKE EXECUTE ON FUNCTION public._parts_supplier_import_check(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.parts_supplier_import_start(p_supplier uuid, p_file_name text, p_column_map jsonb, p_expected_rows integer, p_price_only boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_biz uuid := public._parts_biz(); v_id uuid;
BEGIN
  IF v_biz IS NULL OR NOT public._parts_can_manage_suppliers() THEN
    RAISE EXCEPTION 'You cannot upload price lists' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.parts_suppliers WHERE id = p_supplier AND business_id = v_biz AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Supplier not found'; END IF;
  IF p_expected_rows IS NULL OR p_expected_rows < 1 OR p_expected_rows > 200000 THEN
    RAISE EXCEPTION 'A price list must have between 1 and 200,000 parts';
  END IF;
  IF coalesce(p_price_only, false) AND NOT EXISTS (SELECT 1 FROM public.parts_supplier_prices WHERE supplier_id = p_supplier) THEN
    RAISE EXCEPTION 'This supplier has no saved parts yet. Upload their full list with part names first.';
  END IF;
  -- one upload in progress per supplier: an abandoned one is cleared
  DELETE FROM public.parts_supplier_import_rows r USING public.parts_supplier_imports i
   WHERE r.import_id = i.id AND i.supplier_id = p_supplier AND i.status = 'staging';
  UPDATE public.parts_supplier_imports SET status = 'cancelled', finished_at = now() WHERE supplier_id = p_supplier AND status = 'staging';
  INSERT INTO public.parts_supplier_imports (business_id, supplier_id, file_name, column_map, expected_rows, price_only, created_by, created_by_name)
  VALUES (v_biz, p_supplier, left(p_file_name, 200), p_column_map, p_expected_rows, coalesce(p_price_only, false), auth.uid(),
    (SELECT name FROM public.profiles WHERE user_id = auth.uid()))
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE FUNCTION public.parts_supplier_import_rows(p_import uuid, p_rows jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.parts_supplier_imports; v_n integer;
BEGIN
  v := public._parts_supplier_import_check(p_import);
  IF jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) > 2000 THEN RAISE EXCEPTION 'Send at most 2,000 rows at a time'; END IF;
  -- a prices-only file has no names: the saved part keeps its own
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(product_code text, name text, barcode text, srp numeric, trade_price numeric, details jsonb)
             WHERE coalesce(btrim(x.product_code), '') = '' OR length(x.product_code) > 100
                OR (NOT v.price_only AND coalesce(btrim(x.name), '') = '') OR length(coalesce(x.name, '')) > 500 OR length(coalesce(x.barcode, '')) > 60
                OR x.trade_price IS NULL OR x.trade_price < 0 OR x.trade_price > 1000000
                OR x.srp < 0 OR x.srp > 1000000
                OR (x.details IS NOT NULL AND jsonb_typeof(x.details) NOT IN ('object', 'null'))
                OR length(coalesce(x.details::text, '')) > 40000) THEN
    RAISE EXCEPTION 'Some rows have a missing code, name or trade price, or too much detail';
  END IF;
  INSERT INTO public.parts_supplier_import_rows (import_id, product_code, name, barcode, srp, trade_price, price_breaks, vat_exempt, image_url, brand, category, stock)
  SELECT DISTINCT ON (btrim(x.product_code)) p_import, btrim(x.product_code), coalesce(btrim(x.name), ''), nullif(btrim(x.barcode), ''), x.srp, x.trade_price,
         CASE WHEN jsonb_typeof(x.price_breaks) = 'array' AND jsonb_array_length(x.price_breaks) BETWEEN 1 AND 8 THEN x.price_breaks END,
         coalesce(x.vat_exempt, false),
         CASE WHEN x.image_url ~* '^https://[^\s"<>]+$' AND length(x.image_url) <= 600 THEN x.image_url END,
         nullif(left(btrim(x.brand), 200), ''), nullif(left(btrim(x.category), 300), ''), nullif(left(btrim(x.stock), 40), '')
    FROM jsonb_to_recordset(p_rows) AS x(product_code text, name text, barcode text, srp numeric, trade_price numeric, price_breaks jsonb, vat_exempt boolean,
                                         image_url text, brand text, category text, stock text)
  ON CONFLICT (import_id, product_code) DO UPDATE SET name = EXCLUDED.name, barcode = EXCLUDED.barcode, srp = EXCLUDED.srp,
    trade_price = EXCLUDED.trade_price, price_breaks = EXCLUDED.price_breaks, vat_exempt = EXCLUDED.vat_exempt,
    image_url = EXCLUDED.image_url, brand = EXCLUDED.brand, category = EXCLUDED.category, stock = EXCLUDED.stock;
  SELECT count(*) INTO v_n FROM public.parts_supplier_import_rows WHERE import_id = p_import;
  IF v_n > v.expected_rows THEN RAISE EXCEPTION 'More rows were sent than this upload said it had'; END IF;
  -- Descriptive columns are saved as each group arrives, so the final swap of prices stays small and quick.
  INSERT INTO public.parts_supplier_part_details AS d (supplier_id, product_code, business_id, details)
  SELECT DISTINCT ON (btrim(x.product_code)) v.supplier_id, btrim(x.product_code), v.business_id, x.details
    FROM jsonb_to_recordset(p_rows) AS x(product_code text, details jsonb)
   WHERE jsonb_typeof(x.details) = 'object' AND x.details <> '{}'::jsonb
     AND (NOT v.price_only OR EXISTS (SELECT 1 FROM public.parts_supplier_part_details o WHERE o.supplier_id = v.supplier_id AND o.product_code = btrim(x.product_code)))
  ON CONFLICT (supplier_id, product_code) DO UPDATE SET
    details = CASE WHEN v.price_only THEN d.details || EXCLUDED.details ELSE EXCLUDED.details END, updated_at = now()
  WHERE CASE WHEN v.price_only THEN NOT d.details @> EXCLUDED.details ELSE d.details IS DISTINCT FROM EXCLUDED.details END;
  RETURN v_n;
END $$;

CREATE FUNCTION public._parts_supplier_import_counts(p_import uuid, p_supplier uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_price_only boolean; v_srp boolean;
BEGIN
  SELECT price_only, nullif(column_map->>'srp', '') IS NOT NULL INTO v_price_only, v_srp FROM public.parts_supplier_imports WHERE id = p_import;
  IF coalesce(v_price_only, false) THEN
    RETURN jsonb_build_object(
      'price_only', true, 'new', 0, 'delisted', 0,
      'staged', (SELECT count(*) FROM public.parts_supplier_import_rows WHERE import_id = p_import),
      'matched', (SELECT count(*) FROM public.parts_supplier_import_rows r JOIN public.parts_supplier_prices p
                    ON p.supplier_id = p_supplier AND p.product_code = r.product_code WHERE r.import_id = p_import),
      'changed', (SELECT count(*) FROM public.parts_supplier_import_rows r JOIN public.parts_supplier_prices p
                    ON p.supplier_id = p_supplier AND p.product_code = r.product_code
                  WHERE r.import_id = p_import AND (p.trade_price IS DISTINCT FROM r.trade_price OR (v_srp AND p.srp IS DISTINCT FROM r.srp))),
      'unmatched', (SELECT count(*) FROM public.parts_supplier_import_rows r WHERE r.import_id = p_import
                      AND NOT EXISTS (SELECT 1 FROM public.parts_supplier_prices p WHERE p.supplier_id = p_supplier AND p.product_code = r.product_code)),
      'current', (SELECT count(*) FROM public.parts_supplier_prices p WHERE p.supplier_id = p_supplier AND p.delisted_at IS NULL));
  END IF;
  RETURN jsonb_build_object(
    'staged', (SELECT count(*) FROM public.parts_supplier_import_rows WHERE import_id = p_import),
    'new', (SELECT count(*) FROM public.parts_supplier_import_rows r WHERE r.import_id = p_import
              AND NOT EXISTS (SELECT 1 FROM public.parts_supplier_prices p WHERE p.supplier_id = p_supplier AND p.product_code = r.product_code AND p.delisted_at IS NULL)),
    'changed', (SELECT count(*) FROM public.parts_supplier_import_rows r JOIN public.parts_supplier_prices p
                  ON p.supplier_id = p_supplier AND p.product_code = r.product_code AND p.delisted_at IS NULL
                WHERE r.import_id = p_import AND (p.trade_price IS DISTINCT FROM r.trade_price OR p.srp IS DISTINCT FROM r.srp)),
    'delisted', (SELECT count(*) FROM public.parts_supplier_prices p WHERE p.supplier_id = p_supplier AND p.delisted_at IS NULL
                   AND NOT EXISTS (SELECT 1 FROM public.parts_supplier_import_rows r WHERE r.import_id = p_import AND r.product_code = p.product_code)),
    'current', (SELECT count(*) FROM public.parts_supplier_prices p WHERE p.supplier_id = p_supplier AND p.delisted_at IS NULL));
END $$;
REVOKE EXECUTE ON FUNCTION public._parts_supplier_import_counts(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.parts_supplier_import_preview(p_import uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.parts_supplier_imports;
BEGIN
  v := public._parts_supplier_import_check(p_import);
  RETURN public._parts_supplier_import_counts(p_import, v.supplier_id) || jsonb_build_object('expected', v.expected_rows);
END $$;

CREATE FUNCTION public.parts_supplier_import_cancel(p_import uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._parts_supplier_import_check(p_import);
  DELETE FROM public.parts_supplier_import_rows WHERE import_id = p_import;
  UPDATE public.parts_supplier_imports SET status = 'cancelled', finished_at = now() WHERE id = p_import;
END $$;

CREATE FUNCTION public.parts_supplier_import_finish(p_import uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.parts_supplier_imports; v_counts jsonb; v_srp boolean;
BEGIN
  v := public._parts_supplier_import_check(p_import);
  PERFORM 1 FROM public.parts_suppliers WHERE id = v.supplier_id FOR UPDATE;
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
END $$;

-- ---------- reading supplier parts ----------
-- SECURITY DEFINER with one check at the top: a per-row policy check on tens of thousands of parts is too slow,
-- and it lets prices be stripped for callers who must not see money.
CREATE FUNCTION public.parts_supplier_search(p_query text, p_supplier uuid DEFAULT NULL, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0,
  p_include_delisted boolean DEFAULT false, p_brand text DEFAULT NULL, p_category text DEFAULT NULL, p_stock text DEFAULT NULL, p_sort text DEFAULT 'name_asc')
RETURNS TABLE(id uuid, supplier_id uuid, supplier_name text, trade_includes_vat boolean, srp_includes_vat boolean, product_code text, name text, barcode text,
  srp numeric, trade_price numeric, vat_exempt boolean, price_breaks jsonb, delisted_at timestamptz, image_url text, brand text, category text, stock text,
  has_details boolean, total_count bigint, fuzzy boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_biz uuid := public._parts_biz(); v_money boolean; v_q text := lower(btrim(left(coalesce(p_query, ''), 200)));
  v_patterns text[]; v_key text; v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100); v_offset integer := greatest(coalesce(p_offset, 0), 0);
BEGIN
  IF v_biz IS NULL OR NOT public._parts_can_stock() THEN
    RAISE EXCEPTION 'You cannot view supplier price lists' USING ERRCODE = '42501';
  END IF;
  v_money := public._parts_sees_money();
  SELECT array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%') INTO v_patterns
    FROM (SELECT DISTINCT w FROM regexp_split_to_table(v_q, '\s+') w WHERE w <> '' LIMIT 8) x;
  v_key := regexp_replace(v_q, '[^a-z0-9]+', '', 'g');
  RETURN QUERY
  SELECT p.id, p.supplier_id, s.name, s.trade_includes_vat, s.srp_includes_vat, p.product_code, p.name, p.barcode,
         CASE WHEN v_money THEN p.srp END, CASE WHEN v_money THEN p.trade_price END, p.vat_exempt, CASE WHEN v_money THEN p.price_breaks END,
         p.delisted_at, p.image_url, p.brand, p.category, p.stock,
         EXISTS (SELECT 1 FROM public.parts_supplier_part_details d WHERE d.supplier_id = p.supplier_id AND d.product_code = p.product_code),
         count(*) OVER (), false
    FROM public.parts_supplier_prices p JOIN public.parts_suppliers s ON s.id = p.supplier_id
   WHERE p.business_id = v_biz AND s.archived_at IS NULL
     AND (p_supplier IS NULL OR p.supplier_id = p_supplier)
     AND (coalesce(p_include_delisted, false) OR p.delisted_at IS NULL)
     AND (p_brand IS NULL OR p.brand = p_brand) AND (p_category IS NULL OR p.category = p_category)
     AND (p_stock IS NULL OR (p.stock IS NOT NULL AND (p_stock = 'out') = public._parts_supplier_stock_out(p.stock)))
     AND (v_patterns IS NULL OR p.search_text LIKE ALL (v_patterns) OR (length(v_key) >= 3 AND p.code_key LIKE '%' || v_key || '%'))
   ORDER BY
     CASE WHEN v_q <> '' AND (lower(p.product_code) = v_q OR p.barcode = v_q OR (v_key <> '' AND p.code_key = v_key)) THEN 0 ELSE 1 END,
     CASE WHEN p_sort = 'name_desc' THEN p.name END DESC,
     CASE WHEN p_sort = 'code_asc' THEN p.product_code END ASC,
     CASE WHEN p_sort = 'code_desc' THEN p.product_code END DESC,
     -- money sorts only for callers who may see money, so order never leaks prices
     CASE WHEN v_money AND p_sort = 'trade_asc' THEN p.trade_price END ASC NULLS LAST,
     CASE WHEN v_money AND p_sort = 'trade_desc' THEN p.trade_price END DESC NULLS LAST,
     CASE WHEN v_money AND p_sort = 'retail_asc' THEN p.srp END ASC NULLS LAST,
     CASE WHEN v_money AND p_sort = 'retail_desc' THEN p.srp END DESC NULLS LAST,
     p.name, p.id
   LIMIT v_limit OFFSET v_offset;
  IF FOUND OR v_patterns IS NULL OR v_offset > 0 THEN RETURN; END IF;
  -- nothing matched exactly: the closest names instead
  RETURN QUERY
  SELECT p.id, p.supplier_id, s.name, s.trade_includes_vat, s.srp_includes_vat, p.product_code, p.name, p.barcode,
         CASE WHEN v_money THEN p.srp END, CASE WHEN v_money THEN p.trade_price END, p.vat_exempt, CASE WHEN v_money THEN p.price_breaks END,
         p.delisted_at, p.image_url, p.brand, p.category, p.stock,
         EXISTS (SELECT 1 FROM public.parts_supplier_part_details d WHERE d.supplier_id = p.supplier_id AND d.product_code = p.product_code),
         count(*) OVER (), true
    FROM public.parts_supplier_prices p JOIN public.parts_suppliers s ON s.id = p.supplier_id
   WHERE p.business_id = v_biz AND s.archived_at IS NULL
     AND (p_supplier IS NULL OR p.supplier_id = p_supplier)
     AND (coalesce(p_include_delisted, false) OR p.delisted_at IS NULL)
     AND (p_brand IS NULL OR p.brand = p_brand) AND (p_category IS NULL OR p.category = p_category)
     AND extensions.word_similarity(v_q, p.search_text) > 0.35
   ORDER BY extensions.word_similarity(v_q, p.search_text) DESC, p.name, p.id
   LIMIT 10;
END $$;

CREATE FUNCTION public.parts_supplier_filters(p_supplier uuid DEFAULT NULL, p_include_delisted boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_biz uuid := public._parts_biz();
BEGIN
  IF v_biz IS NULL OR NOT public._parts_can_stock() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'brands', coalesce((SELECT jsonb_agg(b ORDER BY b) FROM (SELECT DISTINCT p.brand b FROM public.parts_supplier_prices p JOIN public.parts_suppliers s ON s.id = p.supplier_id
       WHERE p.business_id = v_biz AND s.archived_at IS NULL AND p.brand IS NOT NULL AND (p_supplier IS NULL OR p.supplier_id = p_supplier)
         AND (coalesce(p_include_delisted, false) OR p.delisted_at IS NULL) LIMIT 2000) x), '[]'::jsonb),
    'categories', coalesce((SELECT jsonb_agg(c ORDER BY c) FROM (SELECT DISTINCT p.category c FROM public.parts_supplier_prices p JOIN public.parts_suppliers s ON s.id = p.supplier_id
       WHERE p.business_id = v_biz AND s.archived_at IS NULL AND p.category IS NOT NULL AND (p_supplier IS NULL OR p.supplier_id = p_supplier)
         AND (coalesce(p_include_delisted, false) OR p.delisted_at IS NULL) LIMIT 2000) x), '[]'::jsonb));
END $$;

CREATE FUNCTION public.parts_supplier_part_details_get(p_price_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_biz uuid := public._parts_biz(); v jsonb;
BEGIN
  IF v_biz IS NULL OR NOT public._parts_can_stock() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  SELECT d.details INTO v FROM public.parts_supplier_prices p
    JOIN public.parts_supplier_part_details d ON d.supplier_id = p.supplier_id AND d.product_code = p.product_code
   WHERE p.id = p_price_id AND p.business_id = v_biz;
  IF v IS NULL OR public._parts_sees_money() THEN RETURN v; END IF;
  -- a supplier's other columns can repeat prices under their own headings
  RETURN (SELECT coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) FROM jsonb_each(v) e
           WHERE e.key !~* '(price|cost|trade|rrp|srp|retail|margin|discount|£)');
END $$;

-- One scan: the stock lines and supplier products carrying this barcode.
CREATE FUNCTION public.parts_barcode_lookup(p_code text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_biz uuid := public._parts_biz(); v_money boolean;
  v_key text := nullif(ltrim(regexp_replace(upper(left(coalesce(p_code, ''), 80)), '[^0-9A-Z]+', '', 'g'), '0'), '');
BEGIN
  IF v_biz IS NULL OR NOT public._parts_can_stock() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  IF v_key IS NULL OR length(v_key) < 4 THEN RETURN jsonb_build_object('stock', '[]'::jsonb, 'supplier', '[]'::jsonb); END IF;
  v_money := public._parts_sees_money();
  RETURN jsonb_build_object(
    'stock', coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM (
        SELECT id, brand, description, part_number, quantity, barcode, image_url, supplier_price_id, storage_bay_id, low_stock_level, created_at
          FROM public.parts WHERE business_id = v_biz AND barcode_key = v_key AND bike_id IS NULL AND stock_status = 'in_stock'
         ORDER BY created_at DESC LIMIT 20) i), '[]'::jsonb),
    'supplier', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (
        SELECT p.id, p.supplier_id, s.name AS supplier_name, s.trade_includes_vat, s.srp_includes_vat, p.product_code, p.name, p.barcode,
               CASE WHEN v_money THEN p.srp END AS srp, CASE WHEN v_money THEN p.trade_price END AS trade_price, p.vat_exempt,
               CASE WHEN v_money THEN p.price_breaks END AS price_breaks, p.delisted_at, p.image_url, p.brand, p.category, p.stock
          FROM public.parts_supplier_prices p JOIN public.parts_suppliers s ON s.id = p.supplier_id
         WHERE p.business_id = v_biz AND s.archived_at IS NULL AND p.delisted_at IS NULL AND p.barcode_key = v_key
         ORDER BY s.name, p.name LIMIT 20) x), '[]'::jsonb));
END $$;

-- ---------- stock in and stock count ----------
-- Each receipt is its own stock line (its own cost and purchase posting). A supplier line sends only
-- supplier_price_id: the list, not the browser, supplies details, cost and selling price.
CREATE FUNCTION public.parts_stock_receive(p_lines jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_biz uuid := public._parts_biz(); v_money boolean; ln jsonb; v_q integer; v_cost numeric; v_sale numeric; v_bc text; v_bay uuid;
  v_t public.parts; v_p public.parts_supplier_prices; v_s public.parts_suppliers; v_id uuid; v_ids uuid[] := '{}'; v_name text; v_vat text;
BEGIN
  IF v_biz IS NULL OR NOT public._parts_can_stock() THEN RAISE EXCEPTION 'You cannot add stock' USING ERRCODE = '42501'; END IF;
  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN RAISE EXCEPTION 'Add at least one part'; END IF;
  IF jsonb_array_length(p_lines) > 50 THEN RAISE EXCEPTION 'Too many lines at once'; END IF;
  v_money := public._parts_sees_money();
  SELECT name INTO v_name FROM public.profiles WHERE user_id = auth.uid();
  FOR ln IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    IF coalesce(ln->>'qty', '') !~ '^\d{1,4}$' OR (ln->>'qty')::integer < 1 THEN RAISE EXCEPTION 'Enter how many arrived (a whole number, 1 to 9999)'; END IF;
    v_q := (ln->>'qty')::integer;
    v_bc := nullif(left(btrim(coalesce(ln->>'barcode', '')), 60), '');
    v_bay := nullif(ln->>'storage_bay_id', '')::uuid;
    IF v_bay IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.storage_bays WHERE id = v_bay AND business_id = v_biz) THEN RAISE EXCEPTION 'Storage bay not found'; END IF;
    -- a caller who must not see money cannot set it either
    v_cost := CASE WHEN v_money THEN round(nullif(ln->>'unit_cost', '')::numeric, 2) END;
    v_sale := CASE WHEN v_money THEN round(nullif(ln->>'sale_price', '')::numeric, 2) END;
    IF coalesce(v_cost, 0) < 0 OR coalesce(v_sale, 0) < 0 OR coalesce(v_cost, 0) > 1000000 OR coalesce(v_sale, 0) > 1000000 THEN RAISE EXCEPTION 'Enter valid prices'; END IF;
    IF nullif(ln->>'part_id', '') IS NOT NULL THEN
      SELECT * INTO v_t FROM public.parts WHERE id = (ln->>'part_id')::uuid AND business_id = v_biz;
      IF NOT FOUND THEN RAISE EXCEPTION 'That part is not in your stock'; END IF;
      INSERT INTO public.parts (business_id, type, brand, description, part_number, cost_price, sale_price, quantity, stock_status, storage_bay_id,
        purchase_vat_treatment, finance_scheme, barcode, image_url, supplier_price_id, low_stock_level)
      VALUES (v_biz, 'new_resale', v_t.brand, v_t.description, v_t.part_number, coalesce(v_cost, v_t.cost_price), coalesce(v_sale, v_t.sale_price), v_q, 'in_stock',
        coalesce(v_bay, v_t.storage_bay_id), v_t.purchase_vat_treatment, v_t.finance_scheme, coalesce(v_t.barcode, v_bc), v_t.image_url, v_t.supplier_price_id, v_t.low_stock_level)
      RETURNING id INTO v_id;
    ELSIF nullif(ln->>'supplier_price_id', '') IS NOT NULL THEN
      SELECT * INTO v_p FROM public.parts_supplier_prices WHERE id = (ln->>'supplier_price_id')::uuid AND business_id = v_biz AND delisted_at IS NULL;
      IF NOT FOUND THEN RAISE EXCEPTION 'That supplier part is no longer listed. Choose a different part.'; END IF;
      SELECT * INTO v_s FROM public.parts_suppliers WHERE id = v_p.supplier_id AND archived_at IS NULL;
      IF NOT FOUND THEN RAISE EXCEPTION 'That supplier has been removed'; END IF;
      INSERT INTO public.parts (business_id, type, brand, description, part_number, cost_price, sale_price, quantity, stock_status, storage_bay_id,
        purchase_vat_treatment, finance_scheme, barcode, image_url, supplier_price_id, low_stock_level)
      VALUES (v_biz, 'new_resale', nullif(left(v_p.brand, 200), ''), left(v_p.name, 2000), left(v_p.product_code, 100),
        -- costs are stored VAT-inclusive with their treatment, as the Add part form stores them
        coalesce(v_cost, round(v_p.trade_price * CASE WHEN v_s.trade_includes_vat OR v_p.vat_exempt THEN 1 ELSE 1.2 END, 2)),
        coalesce(v_sale, public._parts_supplier_customer_price(v_p.trade_price, v_p.srp, v_p.vat_exempt, v_s.trade_includes_vat, v_s.srp_includes_vat)),
        v_q, 'in_stock', v_bay, CASE WHEN v_p.vat_exempt THEN 'no_vat' ELSE 'standard_20' END, 'vat_qualifying',
        coalesce(v_bc, nullif(left(btrim(coalesce(v_p.barcode, '')), 60), '')),
        CASE WHEN v_p.image_url ~* '^https://' THEN v_p.image_url END, v_p.id,
        (SELECT low_stock_level FROM public.parts WHERE business_id = v_biz AND supplier_price_id = v_p.id AND low_stock_level IS NOT NULL ORDER BY created_at DESC LIMIT 1))
      RETURNING id INTO v_id;
    ELSE
      IF coalesce(btrim(ln->>'description'), '') = '' OR length(ln->>'description') > 2000 THEN RAISE EXCEPTION 'Give the part a name'; END IF;
      v_vat := CASE WHEN v_money THEN nullif(ln->>'purchase_vat_treatment', '') END;
      INSERT INTO public.parts (business_id, type, brand, description, part_number, cost_price, sale_price, quantity, stock_status, storage_bay_id,
        purchase_vat_treatment, finance_scheme, barcode)
      VALUES (v_biz, 'new_resale', nullif(left(btrim(coalesce(ln->>'brand', '')), 200), ''), btrim(ln->>'description'),
        nullif(left(btrim(coalesce(ln->>'part_number', '')), 100), ''), v_cost, v_sale, v_q, 'in_stock', v_bay, v_vat,
        CASE v_vat WHEN 'margin_scheme' THEN 'margin_scheme'::public.finance_scheme WHEN 'standard_20' THEN 'vat_qualifying'::public.finance_scheme WHEN 'no_vat' THEN 'vat_qualifying'::public.finance_scheme END,
        v_bc)
      RETURNING id INTO v_id;
    END IF;
    INSERT INTO public.part_stock_movements (business_id, part_id, movement, qty_change, qty_after, reason, created_by_name)
    VALUES (v_biz, v_id, 'receive', v_q, v_q, 'Stock received', v_name);
    v_ids := v_ids || v_id;
  END LOOP;
  RETURN jsonb_build_object('part_ids', to_jsonb(v_ids));
END $$;

CREATE FUNCTION public.parts_stock_adjust(p_part uuid, p_quantity integer, p_reason text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_biz uuid := public._parts_biz(); v_old integer;
BEGIN
  IF v_biz IS NULL OR NOT public._parts_can_stock() THEN RAISE EXCEPTION 'You cannot change stock' USING ERRCODE = '42501'; END IF;
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 9999 THEN
    RAISE EXCEPTION 'Enter a count from 1 to 9999. If none are left, edit the part and mark it damaged.';
  END IF;
  SELECT quantity INTO v_old FROM public.parts WHERE id = p_part AND business_id = v_biz AND bike_id IS NULL AND stock_status = 'in_stock' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That part is no longer in stock'; END IF;
  IF v_old = p_quantity THEN RETURN jsonb_build_object('quantity', v_old, 'changed', false); END IF;
  UPDATE public.parts SET quantity = p_quantity WHERE id = p_part;
  INSERT INTO public.part_stock_movements (business_id, part_id, movement, qty_change, qty_after, reason, created_by_name)
  VALUES (v_biz, p_part, 'adjust', p_quantity - v_old, p_quantity, nullif(left(btrim(coalesce(p_reason, '')), 200), ''),
    (SELECT name FROM public.profiles WHERE user_id = auth.uid()));
  RETURN jsonb_build_object('quantity', p_quantity, 'changed', true);
END $$;

REVOKE EXECUTE ON FUNCTION public.parts_supplier_import_start(uuid, text, jsonb, integer, boolean), public.parts_supplier_import_rows(uuid, jsonb),
  public.parts_supplier_import_preview(uuid), public.parts_supplier_import_cancel(uuid), public.parts_supplier_import_finish(uuid),
  public.parts_supplier_search(text, uuid, integer, integer, boolean, text, text, text, text), public.parts_supplier_filters(uuid, boolean),
  public.parts_supplier_part_details_get(uuid), public.parts_barcode_lookup(text), public.parts_stock_receive(jsonb),
  public.parts_stock_adjust(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parts_supplier_import_start(uuid, text, jsonb, integer, boolean), public.parts_supplier_import_rows(uuid, jsonb),
  public.parts_supplier_import_preview(uuid), public.parts_supplier_import_cancel(uuid), public.parts_supplier_import_finish(uuid),
  public.parts_supplier_search(text, uuid, integer, integer, boolean, text, text, text, text), public.parts_supplier_filters(uuid, boolean),
  public.parts_supplier_part_details_get(uuid), public.parts_barcode_lookup(text), public.parts_stock_receive(jsonb),
  public.parts_stock_adjust(uuid, integer, text) TO authenticated, service_role;