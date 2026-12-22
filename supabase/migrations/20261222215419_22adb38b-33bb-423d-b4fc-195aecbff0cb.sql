CREATE SCHEMA IF NOT EXISTS app_private;
GRANT USAGE ON SCHEMA app_private TO authenticated, service_role;

-- True when the given login belongs to the caller's dealership. Runs with elevated
-- rights because mechanics cannot read colleagues' profiles, which made the photo
-- policies refuse replacements of a colleague's photo.
CREATE OR REPLACE FUNCTION app_private.same_dealership_user(_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT _user IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles pr
    WHERE pr.user_id = _user AND pr.business_id = (SELECT public.current_business_id())
  );
$$;
REVOKE ALL ON FUNCTION app_private.same_dealership_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.same_dealership_user(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Own dealership update bike photos" ON storage.objects;
CREATE POLICY "Own dealership update bike photos" ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
USING (
  bucket_id <> 'bike-photos' OR public.is_super_admin()
  OR (name LIKE 'typeform/%' AND EXISTS (SELECT 1 FROM public.typeform_submissions s WHERE s.response_id = split_part(objects.name, '/', 2) AND s.business_id = public.current_business_id()))
  OR split_part(name, '/', 1) = (SELECT public.current_business_id())::text
  OR app_private.same_dealership_user(owner)
);

DROP POLICY IF EXISTS "Own dealership delete bike photos" ON storage.objects;
CREATE POLICY "Own dealership delete bike photos" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
USING (
  bucket_id <> 'bike-photos' OR public.is_super_admin()
  OR (name LIKE 'typeform/%' AND EXISTS (SELECT 1 FROM public.typeform_submissions s WHERE s.response_id = split_part(objects.name, '/', 2) AND s.business_id = public.current_business_id()))
  OR split_part(name, '/', 1) = (SELECT public.current_business_id())::text
  OR app_private.same_dealership_user(owner)
);

DROP POLICY IF EXISTS "Own dealership update job photos" ON storage.objects;
CREATE POLICY "Own dealership update job photos" ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
USING (
  bucket_id <> 'job-photos' OR public.is_super_admin()
  OR (name LIKE 'typeform/%' AND EXISTS (SELECT 1 FROM public.typeform_submissions s WHERE s.response_id = split_part(objects.name, '/', 2) AND s.business_id = public.current_business_id()))
  OR app_private.same_dealership_user(owner)
);

DROP POLICY IF EXISTS "Own dealership delete job photos" ON storage.objects;
CREATE POLICY "Own dealership delete job photos" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
USING (
  bucket_id <> 'job-photos' OR public.is_super_admin()
  OR (name LIKE 'typeform/%' AND EXISTS (SELECT 1 FROM public.typeform_submissions s WHERE s.response_id = split_part(objects.name, '/', 2) AND s.business_id = public.current_business_id()))
  OR app_private.same_dealership_user(owner)
);

DROP POLICY IF EXISTS "Own dealership update fulfilment photos" ON storage.objects;
CREATE POLICY "Own dealership update fulfilment photos" ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
USING (
  bucket_id <> 'fulfilment-photos' OR public.is_super_admin()
  OR (name LIKE 'typeform/%' AND EXISTS (SELECT 1 FROM public.typeform_submissions s WHERE s.response_id = split_part(objects.name, '/', 2) AND s.business_id = public.current_business_id()))
  OR app_private.same_dealership_user(owner)
);

DROP POLICY IF EXISTS "Own dealership delete fulfilment photos" ON storage.objects;
CREATE POLICY "Own dealership delete fulfilment photos" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
USING (
  bucket_id <> 'fulfilment-photos' OR public.is_super_admin()
  OR (name LIKE 'typeform/%' AND EXISTS (SELECT 1 FROM public.typeform_submissions s WHERE s.response_id = split_part(objects.name, '/', 2) AND s.business_id = public.current_business_id()))
  OR app_private.same_dealership_user(owner)
);