ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE TABLE public.staff_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.user_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_id, role)
);
CREATE INDEX staff_roles_business_idx ON public.staff_roles(business_id);
GRANT SELECT ON public.staff_roles TO authenticated;
GRANT ALL ON public.staff_roles TO service_role;
ALTER TABLE public.staff_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.staff_roles AS RESTRICTIVE FOR ALL TO authenticated
  USING (business_id = (SELECT public.current_business_id()) OR (SELECT public.is_super_admin()));
CREATE POLICY "Read own or managers read dealership" ON public.staff_roles FOR SELECT TO authenticated
  USING (profile_id = (SELECT public.current_profile_id())
         OR (SELECT public.has_any_role(ARRAY['admin','owner']::public.user_role[]))
         OR (SELECT public.is_super_admin()));

INSERT INTO public.staff_roles (business_id, profile_id, role)
SELECT business_id, id, role FROM public.profiles WHERE role IS NOT NULL
ON CONFLICT DO NOTHING;

-- keep primary role mirrored into staff_roles
CREATE OR REPLACE FUNCTION public.sync_primary_staff_role() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.role IS NOT NULL THEN
    INSERT INTO public.staff_roles (business_id, profile_id, role)
    VALUES (NEW.business_id, NEW.id, NEW.role) ON CONFLICT (profile_id, role) DO NOTHING;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.business_id IS DISTINCT FROM OLD.business_id THEN
    UPDATE public.staff_roles SET business_id = NEW.business_id WHERE profile_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.sync_primary_staff_role() FROM public, anon, authenticated;
CREATE TRIGGER profiles_sync_primary_role AFTER INSERT OR UPDATE OF role, business_id ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_primary_staff_role();

CREATE OR REPLACE FUNCTION public.has_role(required_role user_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.deleted_at IS NULL
      AND (p.role = required_role OR EXISTS (SELECT 1 FROM public.staff_roles s WHERE s.profile_id = p.id AND s.role = required_role))
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(roles user_role[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.deleted_at IS NULL
      AND (p.role = ANY(roles) OR EXISTS (SELECT 1 FROM public.staff_roles s WHERE s.profile_id = p.id AND s.role = ANY(roles)))
  );
$$;