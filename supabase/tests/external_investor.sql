-- Rollback-only cross-dealership investor regressions. No real financial records remain changed.
DO $$
DECLARE bilal uuid:='3ecece4f-19a1-4769-9085-05c8e05bf1b2'; broximo uuid:='3eb6de56-eb88-4836-b854-6891f01dce67'; manager uuid:='28c049e1-5790-4d2d-b4f6-3b3cb0b86780'; payload jsonb; before_hash text; rejected boolean; changed integer; row_id uuid;
BEGIN
 SELECT md5(jsonb_agg(to_jsonb(b) ORDER BY b.id)::text) INTO before_hash FROM public.bikes b WHERE investor_id=bilal;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',bilal::text,true);
  SET LOCAL ROLE authenticated;
  IF NOT public.has_role('owner') OR NOT public.has_role('admin') THEN RAISE EXCEPTION 'Eveloce dealer roles missing'; END IF;
  payload:=public.my_investor_portfolios();
  IF jsonb_array_length(payload)<>1 OR payload->0->>'business_id'<>broximo::text OR jsonb_array_length(payload->0->'bikes')<>3 THEN RAISE EXCEPTION 'Own portfolio missing or contains another dealership'; END IF;
  IF payload::text ~ 'customer_name|customer_email|pickup_address|delivery_address|performed_by|created_by|access_token|serial_number' THEN RAISE EXCEPTION 'Private fields leaked'; END IF;
  IF EXISTS(SELECT 1 FROM public.bikes WHERE business_id=broximo) OR EXISTS(SELECT 1 FROM public.jobs WHERE business_id=broximo) OR EXISTS(SELECT 1 FROM public.external_owners WHERE business_id=broximo) THEN RAISE EXCEPTION 'Cross-dealer direct read'; END IF;
  UPDATE public.bikes SET asking_price=1 WHERE business_id=broximo; GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>0 THEN RAISE EXCEPTION 'Cross-dealer write'; END IF;
  DELETE FROM public.bikes WHERE business_id=broximo; GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>0 THEN RAISE EXCEPTION 'Cross-dealer delete'; END IF;
  rejected:=false;
  BEGIN PERFORM public.record_investor_payout(gen_random_uuid(),bilal,1,current_date,'regression only'); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Eveloce could create a Broximo payout'; END IF;
  rejected:=false;
  BEGIN INSERT INTO public.investor_memberships(business_id,investor_id) VALUES(public.current_business_id(),bilal); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Self-granted investor membership'; END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  SET LOCAL ROLE authenticated;
  IF (SELECT count(*) FROM public.dealership_investors() WHERE user_id=bilal)<>1 THEN RAISE EXCEPTION 'Broximo directory missing external investor'; END IF;
  PERFORM public.set_investor_opening_balance(bilal,1000,'regression only');
  PERFORM public.record_investor_payout(gen_random_uuid(),bilal,1,current_date,'regression only');
  PERFORM public.set_investor_status(bilal,true);
  row_id:=public.import_investor_legacy(bilal,'external regression only.csv','[{"bike":"External historic regression","purchase":100,"sale":120,"investor_return":5,"net_profit":20}]'::jsonb,null,0);
  PERFORM public.remove_legacy_investment(row_id,bilal,0);
  SELECT id INTO row_id FROM public.bikes WHERE source='owned' AND sold_at IS NULL AND status NOT IN ('sold','collected','delivered','split_for_parts') ORDER BY id LIMIT 1;
  IF row_id IS NULL THEN RAISE EXCEPTION 'No rollback allocation fixture'; END IF;
  PERFORM public.allocate_bike_to_investor(row_id,bilal,25);
  PERFORM public.manage_investor_bike(row_id,bilal,'share',30,25);
  rejected:=false;
  BEGIN PERFORM public.set_investor_opening_balance(gen_random_uuid(),100,null); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Unknown investor accepted'; END IF;
  RESET ROLE;
  -- Force rollback of this nested subtransaction, including every test financial/stock write.
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback test fixtures';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 RESET ROLE;
 IF (SELECT md5(jsonb_agg(to_jsonb(b) ORDER BY b.id)::text) FROM public.bikes b WHERE investor_id=bilal) IS DISTINCT FROM before_hash THEN RAISE EXCEPTION 'Test changed investment rows'; END IF;
 IF has_function_privilege('anon','public.my_investor_portfolios()','EXECUTE') OR has_table_privilege('anon','public.investor_memberships','SELECT') OR has_table_privilege('authenticated','public.investor_memberships','INSERT') THEN RAISE EXCEPTION 'Overbroad grants'; END IF;
END $$;
