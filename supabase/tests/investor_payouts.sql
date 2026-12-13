-- All financial test fixtures are rolled back; no real payout is retained.
DO $$
DECLARE manager uuid; investor uuid; tenant uuid; other_investor uuid; request uuid:=gen_random_uuid(); rejected boolean; original_count bigint;
BEGIN
 SELECT p.user_id,p.business_id INTO manager,tenant FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id WHERE p.deleted_at IS NULL AND b.status='active' AND (p.role IN ('owner','admin') OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('owner','admin'))) AND EXISTS(SELECT 1 FROM public.profiles i WHERE i.business_id=p.business_id AND i.deleted_at IS NULL AND (i.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=i.id AND s.role='investor'))) LIMIT 1;
 SELECT p.user_id INTO investor FROM public.profiles p WHERE p.business_id=tenant AND p.deleted_at IS NULL AND (p.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role='investor')) LIMIT 1;
 SELECT p.user_id INTO other_investor FROM public.profiles p WHERE p.business_id<>tenant AND p.deleted_at IS NULL LIMIT 1;
 IF manager IS NULL OR investor IS NULL THEN RAISE EXCEPTION 'No active investor dealership for regression checks'; END IF;
 SELECT count(*) INTO original_count FROM public.investor_payouts;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM public.record_investor_payout(request,investor,125.50,'2026-12-13','Regression only');
  IF NOT EXISTS(SELECT 1 FROM public.investor_payouts WHERE id=request AND amount=125.50 AND business_id=tenant AND created_by=manager) THEN RAISE EXCEPTION 'Manager could not record or read payout'; END IF;
  PERFORM public.record_investor_payout(request,investor,125.50,'2026-12-13','Regression only');
  IF (SELECT count(*) FROM public.investor_payouts WHERE id=request)<>1 THEN RAISE EXCEPTION 'Retry duplicated payout'; END IF;
  rejected:=false;
  BEGIN PERFORM public.record_investor_payout(request,investor,200,'2026-12-13','Regression only'); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%already used%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Changed retry was accepted'; END IF;
  rejected:=false;
  BEGIN PERFORM public.record_investor_payout(gen_random_uuid(),investor,-5,'2026-12-13',null); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%greater than zero%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Negative payout accepted'; END IF;
  rejected:=false;
  BEGIN PERFORM public.record_investor_payout(gen_random_uuid(),investor,1.001,'2026-12-13',null); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%decimal places%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Fractional penny accepted'; END IF;
  rejected:=false;
  BEGIN PERFORM public.record_investor_payout(gen_random_uuid(),coalesce(other_investor,gen_random_uuid()),10,'2026-12-13',null); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Investor must belong%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Foreign investor accepted'; END IF;
  PERFORM set_config('request.jwt.claim.sub',investor::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.investor_payouts WHERE id=request) THEN RAISE EXCEPTION 'Investor cannot read own payout'; END IF;
  rejected:=false;
  BEGIN PERFORM public.record_investor_payout(gen_random_uuid(),investor,10,'2026-12-13',null); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Only dealership owners and admins%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Investor could record payout'; END IF;
  PERFORM set_config('request.jwt.claim.sub',coalesce(other_investor,gen_random_uuid())::text,true);
  IF EXISTS(SELECT 1 FROM public.investor_payouts WHERE id=request) THEN RAISE EXCEPTION 'Payout leaked to unrelated identity'; END IF;
  RAISE EXCEPTION USING ERRCODE='PZ001',MESSAGE='rollback payout fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
 END;
 IF (SELECT count(*) FROM public.investor_payouts)<>original_count THEN RAISE EXCEPTION 'Fixtures were not rolled back'; END IF;
 IF has_table_privilege('anon','public.investor_payouts','SELECT') OR has_table_privilege('authenticated','public.investor_payouts','UPDATE') OR has_table_privilege('authenticated','public.investor_payouts','DELETE') OR has_function_privilege('anon','public.record_investor_payout(uuid,uuid,numeric,date,text)','EXECUTE') THEN RAISE EXCEPTION 'Payout privileges too broad'; END IF;
 RAISE NOTICE 'Payout access, validation and retry checks passed; all fixtures rolled back';
END $$;
