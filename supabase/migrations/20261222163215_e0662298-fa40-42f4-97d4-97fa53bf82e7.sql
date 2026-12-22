CREATE OR REPLACE FUNCTION public.validate_investor_bike()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE _investor_business uuid;
BEGIN
  IF NEW.source = 'investor'::public.bike_source THEN
    IF NEW.investor_id IS NULL THEN
      RAISE EXCEPTION 'Investor bikes require investor_id';
    END IF;
    IF NEW.profit_share_pct IS NULL OR NEW.profit_share_pct < 0 OR NEW.profit_share_pct > 100 THEN
      RAISE EXCEPTION 'Investor bikes require profit_share_pct between 0 and 100';
    END IF;
    -- Ordinary workflow edits must not depend on visibility of investor profiles.
    -- Allocation and tenant changes still receive the full private lookup below.
    IF TG_OP = 'UPDATE' THEN
      IF NEW.source IS NOT DISTINCT FROM OLD.source
         AND NEW.investor_id IS NOT DISTINCT FROM OLD.investor_id
         AND NEW.business_id IS NOT DISTINCT FROM OLD.business_id
         AND NEW.profit_share_pct IS NOT DISTINCT FROM OLD.profit_share_pct THEN
        RETURN NEW;
      END IF;
    END IF;
    SELECT p.business_id INTO _investor_business
    FROM public.profiles p
    WHERE p.user_id = NEW.investor_id
      AND p.deleted_at IS NULL
      AND (p.role = 'investor'::public.user_role OR EXISTS (
        SELECT 1 FROM public.staff_roles s
        WHERE s.profile_id = p.id AND s.business_id = p.business_id
          AND s.role = 'investor'::public.user_role
      ));
    IF _investor_business IS NULL OR _investor_business <> NEW.business_id THEN
      RAISE EXCEPTION 'Investor must belong to this dealership';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
-- This is a trigger-only private lookup, never a callable investor directory.
REVOKE ALL ON FUNCTION public.validate_investor_bike() FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.validate_investor_bike() IS 'Trigger-only investor validation: private tenant-scoped lookup on allocation changes; ordinary workflow edits retain existing allocation without exposing profiles.';