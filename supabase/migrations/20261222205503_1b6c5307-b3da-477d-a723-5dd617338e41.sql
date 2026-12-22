CREATE OR REPLACE FUNCTION walkthrough_private.is_founder() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_any_role(ARRAY['owner']::public.user_role[])
    OR (public.has_any_role(ARRAY['admin']::public.user_role[]) AND auth.uid() = (
      SELECT p.user_id FROM public.profiles p
      WHERE p.business_id = public.current_business_id() AND p.deleted_at IS NULL
      ORDER BY p.created_at, p.id LIMIT 1))
  )
$$;
REVOKE ALL ON FUNCTION walkthrough_private.is_founder() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION walkthrough_private.is_founder() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION walkthrough_private.status() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'setting', (SELECT s.value FROM public.app_settings s WHERE s.key = 'onboarding:' || public.current_business_id()::text),
    'is_founder', walkthrough_private.is_founder(),
    'user_id', auth.uid())
  WHERE auth.uid() IS NOT NULL AND public.current_business_id() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION walkthrough_private.status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION walkthrough_private.status() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.walkthrough_status() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT walkthrough_private.status() $$;
REVOKE ALL ON FUNCTION public.walkthrough_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.walkthrough_status() TO authenticated, service_role;

DO $do$
DECLARE _def text; _new text;
BEGIN
  _def := pg_get_functiondef('walkthrough_private.save(text,text)'::regprocedure);
  _new := replace(_def, E'_owner := public.has_any_role(ARRAY[''owner'']::public.user_role[]);', '_owner := walkthrough_private.is_founder();');
  IF _new = _def THEN RAISE EXCEPTION 'save patch 1 failed'; END IF; _def := _new;
  _new := replace(_def, 'Only the dealership owner starts the first walkthrough', 'Only the person who created the dealership starts the first walkthrough');
  IF _new = _def THEN RAISE EXCEPTION 'save patch 2 failed'; END IF; _def := _new;
  _new := replace(_def, E'IF NOT EXISTS (SELECT 1 FROM public.app_settings WHERE key = ''bike_reference_prefix:'' || _biz::text)',
    E'IF NOT EXISTS (SELECT 1 FROM public.app_settings WHERE key = ''shop_address:'' || _biz::text AND length(trim(value #>> ''{}'')) >= 5)\n       OR NOT EXISTS (SELECT 1 FROM public.app_settings WHERE key = ''bike_reference_prefix:'' || _biz::text)');
  IF _new = _def THEN RAISE EXCEPTION 'save patch 3 failed'; END IF; _def := _new;
  _new := replace(_def, 'Finish the prefix, VAT and bay steps first', 'Finish the address, prefix, VAT and bay steps first');
  EXECUTE _new;

  _def := pg_get_functiondef('public.admin_dealership_stats(timestamptz,timestamptz)'::regprocedure);
  _new := replace(_def, 'FROM bikes bk WHERE bk.business_id = b.id', 'FROM bikes bk WHERE NOT bk.is_demo AND bk.business_id = b.id');
  IF _new = _def THEN RAISE EXCEPTION 'stats patch 1 failed'; END IF; _def := _new;
  _new := replace(_def, 'FROM jobs j WHERE j.business_id = b.id', 'FROM jobs j WHERE NOT EXISTS (SELECT 1 FROM bikes d WHERE d.id = j.bike_id AND d.is_demo) AND j.business_id = b.id');
  IF _new = _def THEN RAISE EXCEPTION 'stats patch 2 failed'; END IF;
  EXECUTE _new;

  _def := pg_get_functiondef('public.admin_platform_overview()'::regprocedure);
  _new := replace(_def, '(SELECT count(*) FROM bikes)', '(SELECT count(*) FROM bikes WHERE NOT is_demo)');
  IF _new = _def THEN RAISE EXCEPTION 'overview patch 1 failed'; END IF; _def := _new;
  _new := replace(_def, 'FROM bikes WHERE sold_at >', 'FROM bikes WHERE NOT is_demo AND sold_at >');
  IF _new = _def THEN RAISE EXCEPTION 'overview patch 2 failed'; END IF;
  EXECUTE _new;
END $do$;

-- The shop address must be real text.
DO $do$
DECLARE _def text; _new text;
BEGIN
  _def := pg_get_functiondef('public.validate_app_setting()'::regprocedure);
  _new := replace(_def, E'  ELSIF _k = ''vat_registered'' THEN',
    E'  ELSIF _k = ''shop_address'' THEN\n    IF jsonb_typeof(NEW.value) <> ''string'' OR length(trim(NEW.value #>> ''{}'')) NOT BETWEEN 5 AND 500 THEN\n      RAISE EXCEPTION ''Shop address must be between 5 and 500 characters'';\n    END IF;\n  ELSIF _k = ''vat_registered'' THEN');
  IF _new = _def THEN RAISE EXCEPTION 'validate patch failed'; END IF;
  EXECUTE _new;
END $do$;