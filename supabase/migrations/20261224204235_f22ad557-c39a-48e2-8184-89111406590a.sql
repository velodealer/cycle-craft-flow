CREATE OR REPLACE FUNCTION public.parts_stock_receive(p_lines jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_biz uuid := public._parts_biz(); v_money boolean; ln jsonb; v_q integer; v_cost numeric; v_sale numeric; v_bc text; v_bay uuid;
  v_t public.parts; v_p public.parts_supplier_prices; v_s public.parts_suppliers; v_id uuid; v_ids uuid[] := '{}'; v_name text; v_vat text;
  v_price_id uuid; v_listed boolean;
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
    v_t := NULL; v_price_id := nullif(ln->>'supplier_price_id', '')::uuid; v_listed := false;
    IF nullif(ln->>'part_id', '') IS NOT NULL THEN
      SELECT * INTO v_t FROM public.parts WHERE id = (ln->>'part_id')::uuid AND business_id = v_biz;
      IF NOT FOUND THEN RAISE EXCEPTION 'That part is not in your stock'; END IF;
      v_price_id := v_t.supplier_price_id;
    END IF;
    IF v_price_id IS NOT NULL THEN
      SELECT * INTO v_p FROM public.parts_supplier_prices WHERE id = v_price_id AND business_id = v_biz AND delisted_at IS NULL;
      IF FOUND THEN
        SELECT * INTO v_s FROM public.parts_suppliers WHERE id = v_p.supplier_id AND archived_at IS NULL;
        v_listed := FOUND;
      END IF;
      -- an existing stock line whose supplier part has gone copies the line instead; a fresh pick must still be listed
      IF NOT v_listed AND v_t.id IS NULL THEN RAISE EXCEPTION 'That supplier part is no longer listed. Choose a different part.'; END IF;
    END IF;
    IF v_listed THEN
      -- the current list, not an older stock line or the browser, supplies cost and selling price
      INSERT INTO public.parts (business_id, type, brand, description, part_number, cost_price, sale_price, quantity, stock_status, storage_bay_id,
        purchase_vat_treatment, finance_scheme, barcode, image_url, supplier_price_id, low_stock_level)
      VALUES (v_biz, 'new_resale', nullif(left(v_p.brand, 200), ''), left(v_p.name, 2000), left(v_p.product_code, 100),
        -- costs are stored VAT-inclusive with their treatment, as the Add part form stores them
        coalesce(v_cost, round(v_p.trade_price * CASE WHEN v_s.trade_includes_vat OR v_p.vat_exempt THEN 1 ELSE 1.2 END, 2)),
        coalesce(v_sale, public._parts_supplier_customer_price(v_p.trade_price, v_p.srp, v_p.vat_exempt, v_s.trade_includes_vat, v_s.srp_includes_vat), v_t.sale_price),
        v_q, 'in_stock', coalesce(v_bay, v_t.storage_bay_id), CASE WHEN v_p.vat_exempt THEN 'no_vat' ELSE 'standard_20' END, 'vat_qualifying',
        coalesce(v_t.barcode, v_bc, nullif(left(btrim(coalesce(v_p.barcode, '')), 60), '')),
        CASE WHEN v_p.image_url ~* '^https://' THEN v_p.image_url END, v_p.id,
        coalesce(v_t.low_stock_level, (SELECT low_stock_level FROM public.parts WHERE business_id = v_biz AND supplier_price_id = v_p.id AND low_stock_level IS NOT NULL ORDER BY created_at DESC LIMIT 1)))
      RETURNING id INTO v_id;
    ELSIF v_t.id IS NOT NULL THEN
      INSERT INTO public.parts (business_id, type, brand, description, part_number, cost_price, sale_price, quantity, stock_status, storage_bay_id,
        purchase_vat_treatment, finance_scheme, barcode, image_url, supplier_price_id, low_stock_level)
      VALUES (v_biz, 'new_resale', v_t.brand, v_t.description, v_t.part_number, coalesce(v_cost, v_t.cost_price), coalesce(v_sale, v_t.sale_price), v_q, 'in_stock',
        coalesce(v_bay, v_t.storage_bay_id), v_t.purchase_vat_treatment, v_t.finance_scheme, coalesce(v_t.barcode, v_bc), v_t.image_url, v_t.supplier_price_id, v_t.low_stock_level)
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