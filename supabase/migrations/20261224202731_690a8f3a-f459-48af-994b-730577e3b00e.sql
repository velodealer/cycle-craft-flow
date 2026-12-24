REVOKE ALL ON public.parts_suppliers, public.parts_supplier_prices, public.parts_supplier_part_details, public.parts_supplier_imports,
  public.parts_supplier_import_rows, public.part_stock_movements FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.parts_suppliers TO authenticated;
GRANT SELECT ON public.parts_supplier_imports, public.part_stock_movements TO authenticated;