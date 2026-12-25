CREATE TABLE public.historical_parts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL DEFAULT public.current_business_id() REFERENCES public.businesses(id) ON DELETE CASCADE,
 source_handle text NOT NULL,
 variant_key text NOT NULL DEFAULT 'Default Title',
 title text NOT NULL,
 brand text,
 category text,
 sku text,
 barcode text,
 catalogue_price numeric(12,2),
 photos text[] NOT NULL DEFAULT '{}',
 source_file text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id, source_handle, variant_key)
);
GRANT SELECT, INSERT, DELETE ON public.historical_parts TO authenticated;
GRANT ALL ON public.historical_parts TO service_role;
REVOKE ALL ON public.historical_parts FROM anon;
ALTER TABLE public.historical_parts ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.historical_parts AS RESTRICTIVE FOR ALL TO authenticated
 USING (business_id = (SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status()) = 'active'))
 WITH CHECK (business_id = (SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status()) = 'active'));
CREATE POLICY archive_read ON public.historical_parts FOR SELECT TO authenticated
 USING ((SELECT public.has_any_role(ARRAY['owner','admin','accountant','customer_service']::public.user_role[])));
CREATE POLICY archive_import ON public.historical_parts FOR INSERT TO authenticated
 WITH CHECK ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[])));
CREATE POLICY archive_remove ON public.historical_parts FOR DELETE TO authenticated
 USING ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[])));
CREATE INDEX historical_parts_business_created_idx ON public.historical_parts(business_id, created_at DESC, id);
CREATE TRIGGER set_business_id_default_trigger BEFORE INSERT ON public.historical_parts FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();
CREATE TRIGGER guard_business_id_change BEFORE UPDATE OF business_id ON public.historical_parts FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();
CREATE TRIGGER update_historical_parts_updated_at BEFORE UPDATE ON public.historical_parts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
COMMENT ON TABLE public.historical_parts IS 'Previously sold catalogue archive only: catalogue_price is not sale revenue; no stock, accounting or invoice links. Retained until manager removal or dealership deletion; no buyer or staff personal data.';