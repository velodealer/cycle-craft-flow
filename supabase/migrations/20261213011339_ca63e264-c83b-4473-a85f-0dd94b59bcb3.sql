CREATE TABLE public.investor_payouts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
 investor_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 amount numeric NOT NULL,
 paid_on date NOT NULL,
 note text,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.investor_payouts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.investor_payouts TO authenticated;
GRANT ALL ON public.investor_payouts TO service_role;
ALTER TABLE public.investor_payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.investor_payouts AS RESTRICTIVE FOR ALL TO authenticated USING (business_id=(SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status())='active')) WITH CHECK (business_id=(SELECT public.current_business_id()) AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status())='active'));
CREATE POLICY payout_read ON public.investor_payouts FOR SELECT TO authenticated USING (investor_id=(SELECT auth.uid()) OR (SELECT public.has_any_role(ARRAY['owner','admin','accountant']::public.user_role[])));
CREATE POLICY payout_insert ON public.investor_payouts FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_role('owner'::public.user_role)) AND created_by=(SELECT auth.uid()));
CREATE INDEX investor_payouts_investor_idx ON public.investor_payouts(investor_id,paid_on DESC,id);
CREATE INDEX investor_payouts_business_idx ON public.investor_payouts(business_id);
CREATE TRIGGER a_set_business BEFORE INSERT ON public.investor_payouts FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();
CREATE TRIGGER a_guard_business BEFORE UPDATE ON public.investor_payouts FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();
CREATE FUNCTION public.validate_investor_payout() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF NEW.amount IS NULL OR NEW.amount::text IN ('NaN','Infinity','-Infinity') OR NEW.amount<=0 OR NEW.amount<>round(NEW.amount,2) THEN RAISE EXCEPTION 'Enter a payout greater than zero with no more than two decimal places'; END IF;
 IF NEW.paid_on IS NULL THEN RAISE EXCEPTION 'Enter the payout date'; END IF;
 NEW.note:=nullif(btrim(NEW.note),'');
 IF length(NEW.note)>500 THEN RAISE EXCEPTION 'Payout note must be 500 characters or fewer'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=NEW.investor_id AND p.business_id=NEW.business_id AND p.deleted_at IS NULL AND (p.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role='investor'))) THEN RAISE EXCEPTION 'Investor must belong to this dealership'; END IF;
 NEW.created_by:=auth.uid();
 NEW.created_at:=now(); NEW.updated_at:=now();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_investor_payout() FROM PUBLIC,anon;
CREATE TRIGGER b_validate BEFORE INSERT ON public.investor_payouts FOR EACH ROW EXECUTE FUNCTION public.validate_investor_payout();
CREATE TRIGGER update_timestamp BEFORE UPDATE ON public.investor_payouts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE FUNCTION public.record_investor_payout(_id uuid,_investor_id uuid,_amount numeric,_paid_on date,_note text DEFAULT NULL) RETURNS public.investor_payouts LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE existing public.investor_payouts;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role('owner'::public.user_role) THEN RAISE EXCEPTION 'Only dealership owners can record investor payouts'; END IF;
 IF _id IS NULL THEN RAISE EXCEPTION 'Payout reference is required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 SELECT * INTO existing FROM public.investor_payouts WHERE id=_id;
 IF FOUND THEN
  IF existing.investor_id IS DISTINCT FROM _investor_id OR existing.amount IS DISTINCT FROM _amount OR existing.paid_on IS DISTINCT FROM _paid_on OR existing.note IS DISTINCT FROM nullif(btrim(_note),'') THEN RAISE EXCEPTION 'This payout reference is already used for different details'; END IF;
  RETURN existing;
 END IF;
 INSERT INTO public.investor_payouts(id,investor_id,amount,paid_on,note,created_by) VALUES(_id,_investor_id,_amount,_paid_on,_note,auth.uid()) RETURNING * INTO existing;
 RETURN existing;
END $$;
REVOKE ALL ON FUNCTION public.record_investor_payout(uuid,uuid,numeric,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_investor_payout(uuid,uuid,numeric,date,text) TO authenticated;
