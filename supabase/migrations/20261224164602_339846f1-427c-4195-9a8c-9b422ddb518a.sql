CREATE POLICY "Owners insert Shopify standards" ON public.app_settings FOR INSERT TO authenticated WITH CHECK (public.has_role('owner') AND business_id = public.current_business_id() AND key = 'shopify_standards:' || business_id::text);
CREATE POLICY "Owners update Shopify standards" ON public.app_settings FOR UPDATE TO authenticated USING (public.has_role('owner') AND business_id = public.current_business_id() AND key = 'shopify_standards:' || business_id::text) WITH CHECK (public.has_role('owner') AND business_id = public.current_business_id() AND key = 'shopify_standards:' || business_id::text);

CREATE OR REPLACE FUNCTION public.reserve_shopify_handle(_bike_id uuid, _handle text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE _saved text;
BEGIN
  IF _handle IS NULL OR length(_handle) NOT BETWEEN 1 AND 255 OR _handle !~ '^[a-z0-9][a-z0-9_-]*$' THEN
    RAISE EXCEPTION 'Invalid Shopify handle';
  END IF;
  UPDATE public.bikes SET shopify_handle = _handle
    WHERE id = _bike_id AND business_id = public.current_business_id() AND (shopify_handle IS NULL OR shopify_handle = '');
  SELECT shopify_handle INTO _saved FROM public.bikes WHERE id = _bike_id AND business_id = public.current_business_id();
  IF _saved IS NULL OR _saved = '' THEN RAISE EXCEPTION 'Could not save the Shopify handle'; END IF;
  RETURN _saved;
END $$;
REVOKE ALL ON FUNCTION public.reserve_shopify_handle(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reserve_shopify_handle(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_shopify_standards_setting()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF split_part(NEW.key, ':', 1) = 'shopify_standards' AND (NEW.business_id IS NULL OR NEW.key <> 'shopify_standards:' || NEW.business_id::text) THEN
    RAISE EXCEPTION 'Shopify standards must belong to their dealership';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_shopify_standards_setting BEFORE INSERT OR UPDATE ON public.app_settings FOR EACH ROW EXECUTE FUNCTION public.guard_shopify_standards_setting();