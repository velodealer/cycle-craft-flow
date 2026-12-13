DO $$
DECLARE manager uuid; tenant uuid; investor uuid; reader uuid; foreign_id uuid; rejected boolean; original_accounts jsonb; original_statuses jsonb;
BEGIN
 SELECT p.user_id,p.business_id INTO manager,tenant FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id WHERE b.status='active' AND p.deleted_at IS NULL AND (p.role IN ('owner','admin') OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role IN ('owner','admin'))) AND EXISTS(SELECT 1 FROM public.profiles i WHERE i.business_id=p.business_id AND i.deleted_at IS NULL AND (i.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=i.id AND s.business_id=i.business_id AND s.role='investor'))) LIMIT 1;
 SELECT p.user_id INTO investor FROM public.profiles p WHERE p.business_id=tenant AND p.deleted_at IS NULL AND (p.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role='investor')) LIMIT 1;
 SELECT p.user_id INTO reader FROM public.profiles p WHERE p.business_id=tenant AND p.deleted_at IS NULL AND p.role NOT IN ('owner','admin') AND NOT EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('owner','admin')) LIMIT 1;
 SELECT p.user_id INTO foreign_id FROM public.profiles p WHERE p.business_id<>tenant AND p.deleted_at IS NULL LIMIT 1;
 IF manager IS NULL OR investor IS NULL OR reader IS NULL THEN RAISE EXCEPTION 'No suitable status regression fixture'; END IF;
 SELECT jsonb_agg(to_jsonb(a) ORDER BY a.investor_id) INTO original_accounts FROM public.investor_accounts a;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY s.investor_id) INTO original_statuses FROM public.investor_status s;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM public.set_investor_status(investor,false);
  IF NOT EXISTS(SELECT 1 FROM public.investor_status WHERE investor_id=investor AND is_active=false AND business_id=tenant AND updated_by=manager) THEN RAISE EXCEPTION 'Inactive save/read failed'; END IF;
  PERFORM public.set_investor_status(investor,false);
  IF (SELECT count(*) FROM public.investor_status WHERE investor_id=investor)<>1 THEN RAISE EXCEPTION 'Retry duplicated status'; END IF;
  PERFORM public.set_investor_status(investor,true);
  IF NOT EXISTS(SELECT 1 FROM public.investor_status WHERE investor_id=investor AND is_active=true) THEN RAISE EXCEPTION 'Reactivation failed'; END IF;
  rejected:=false;
  BEGIN PERFORM public.set_investor_status(coalesce(foreign_id,gen_random_uuid()),false); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Investor must belong%' OR SQLERRM LIKE '%row-level security%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Foreign investor accepted'; END IF;
  PERFORM set_config('request.jwt.claim.sub',reader::text,true);
  rejected:=false;
  BEGIN PERFORM public.set_investor_status(investor,false); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Only dealership owners and admins%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Nonmanager could change status'; END IF;
  IF foreign_id IS NOT NULL THEN
   PERFORM set_config('request.jwt.claim.sub',foreign_id::text,true);
   IF EXISTS(SELECT 1 FROM public.investor_status WHERE investor_id=investor) THEN RAISE EXCEPTION 'Status leaked across dealerships'; END IF;
  END IF;
  RAISE EXCEPTION USING ERRCODE='PZ001',MESSAGE='rollback investor status fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
 END;
 IF original_accounts IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.investor_id) FROM public.investor_accounts a) THEN RAISE EXCEPTION 'Opening accounts changed'; END IF;
 IF original_statuses IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.investor_id) FROM public.investor_status s) THEN RAISE EXCEPTION 'Status fixtures retained'; END IF;
 IF has_table_privilege('anon','public.investor_status','SELECT') OR has_function_privilege('anon','public.set_investor_status(uuid,boolean)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous status access'; END IF;
 RAISE NOTICE 'Investor status permissions, retry, reactivation, isolation and unchanged balances passed; all fixtures rolled back';
END $$;