ALTER POLICY payout_insert ON public.investor_payouts WITH CHECK ((SELECT public.has_any_role(ARRAY['owner','admin']::public.user_role[])) AND created_by=(SELECT auth.uid()));
CREATE OR REPLACE FUNCTION public.record_investor_payout(_id uuid,_investor_id uuid,_amount numeric,_paid_on date,_note text DEFAULT NULL) RETURNS public.investor_payouts LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE existing public.investor_payouts;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners and admins can record investor payouts'; END IF;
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