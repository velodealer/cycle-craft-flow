CREATE FUNCTION public.manage_investor_bike(_bike_id uuid,_investor_id uuid,_action text,_profit_share_pct numeric DEFAULT NULL,_expected_share numeric DEFAULT NULL) RETURNS public.bikes LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE b public.bikes; result public.bikes;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners and admins can change investor allocations'; END IF;
 IF _action IS NULL OR _action NOT IN ('share','remove') THEN RAISE EXCEPTION 'Choose profit split or allocation removal'; END IF;
 SELECT * INTO b FROM public.bikes WHERE id=_bike_id AND business_id=public.current_business_id() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Bike not found or you cannot access it'; END IF;
 IF b.source<>'investor' OR b.investor_id IS DISTINCT FROM _investor_id THEN RAISE EXCEPTION 'This bike is no longer allocated to this investor. Refresh and try again'; END IF;
 IF b.sold_at IS NOT NULL OR b.status IN ('sold','collected','delivered','split_for_parts') THEN RAISE EXCEPTION 'Completed or archived investments cannot be changed'; END IF;
 IF _action='share' THEN
  IF _profit_share_pct IS NULL OR _profit_share_pct::text IN ('NaN','Infinity','-Infinity') OR _profit_share_pct<0 OR _profit_share_pct>100 OR _profit_share_pct<>round(_profit_share_pct,2) THEN RAISE EXCEPTION 'Profit share must be between 0 and 100 with no more than two decimal places'; END IF;
  IF b.profit_share_pct IS NOT DISTINCT FROM _profit_share_pct THEN RETURN b; END IF;
 END IF;
 IF b.profit_share_pct IS DISTINCT FROM _expected_share THEN RAISE EXCEPTION 'The profit split has changed. Refresh before saving'; END IF;
 IF _action='share' THEN
  UPDATE public.bikes SET profit_share_pct=_profit_share_pct WHERE id=b.id RETURNING * INTO result;
 ELSE
  UPDATE public.bikes SET source='owned',investor_id=NULL,profit_share_pct=NULL,owner_id=NULL,external_owner_id=NULL WHERE id=b.id RETURNING * INTO result;
 END IF;
 PERFORM public._log_bike(b.id,'ownership',CASE WHEN _action='share' THEN 'investor_share_changed' ELSE 'investor_removed' END,CASE WHEN _action='share' THEN 'Investor profit split updated' ELSE 'Investor allocation removed; returned to dealership stock' END,jsonb_build_object('previous_investor_id',b.investor_id,'previous_source',b.source,'previous_profit_share_pct',b.profit_share_pct,'investor_id',result.investor_id,'source',result.source,'profit_share_pct',result.profit_share_pct));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.manage_investor_bike(uuid,uuid,text,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manage_investor_bike(uuid,uuid,text,numeric,numeric) TO authenticated;
CREATE FUNCTION public.guard_investor_allocation_change() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND (OLD.source='investor' OR NEW.source='investor') AND (OLD.source IS DISTINCT FROM NEW.source OR OLD.investor_id IS DISTINCT FROM NEW.investor_id OR OLD.profit_share_pct IS DISTINCT FROM NEW.profit_share_pct) THEN
  IF NOT public.has_any_role(ARRAY['owner','admin']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners and admins can change investor allocations'; END IF;
  IF OLD.source='investor' AND (OLD.sold_at IS NOT NULL OR OLD.status IN ('sold','collected','delivered','split_for_parts')) THEN RAISE EXCEPTION 'Completed or archived investments cannot be changed'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_investor_allocation_change() FROM PUBLIC,anon;
CREATE TRIGGER guard_investor_allocation BEFORE UPDATE ON public.bikes FOR EACH ROW EXECUTE FUNCTION public.guard_investor_allocation_change();