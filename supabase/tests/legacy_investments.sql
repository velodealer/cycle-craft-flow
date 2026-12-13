-- Run as the database owner; the nested rollback leaves financial and stock data unchanged.
DO $$
DECLARE manager uuid; investor uuid; tenant uuid; imported uuid; before_imports bigint; before_bikes bigint; original_balance numeric; rejected boolean;
BEGIN
 SELECT p.user_id,p.business_id INTO manager,tenant FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id
 WHERE p.deleted_at IS NULL AND b.status='active' AND (p.role IN ('owner','admin') OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('owner','admin')))
 AND EXISTS(SELECT 1 FROM public.profiles i WHERE i.business_id=p.business_id AND i.deleted_at IS NULL AND (i.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=i.id AND s.role='investor'))) LIMIT 1;
 SELECT p.user_id INTO investor FROM public.profiles p WHERE p.business_id=tenant AND p.deleted_at IS NULL AND (p.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role='investor')) LIMIT 1;
 IF manager IS NULL OR investor IS NULL THEN RAISE EXCEPTION 'No active investor dealership for regression checks'; END IF;
 SELECT count(*) INTO before_imports FROM public.investor_legacy_imports;
 SELECT count(*) INTO before_bikes FROM public.bikes WHERE business_id=tenant;
 SELECT opening_balance INTO original_balance FROM public.investor_accounts WHERE investor_id=investor;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  imported:=public.import_investor_legacy(investor,'regression-only.csv','[{"bike":"Legacy regression A","purchase":2500,"sale":3065,"investor_return":168.33,"net_profit":336.67}]'::jsonb,2500,0.01);
  IF NOT EXISTS(SELECT 1 FROM public.investor_legacy_imports WHERE id=imported AND business_id=tenant AND balance_adjustment=0.01) THEN RAISE EXCEPTION 'Manager could not read own import'; END IF;
  IF original_balance IS NOT NULL AND (SELECT opening_balance FROM public.investor_accounts WHERE investor_id=investor)<>original_balance THEN RAISE EXCEPTION 'Existing balance was overwritten'; END IF;
  rejected:=false;
  BEGIN PERFORM public.import_investor_legacy(investor,'renamed.csv','[{"net_profit":336.67,"sale":3065,"purchase":2500,"bike":"Legacy regression A","investor_return":168.33}]'::jsonb,9999,0); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%already imported%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Duplicate import was accepted'; END IF;
  rejected:=false;
  BEGIN PERFORM public.import_investor_legacy(investor,'bad.csv','[{"bike":"Invalid money","purchase":-10,"sale":20,"investor_return":5}]'::jsonb,null,0); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Invalid historic financial amount%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Invalid amount was accepted'; END IF;
  rejected:=false;
  BEGIN PERFORM public.import_investor_legacy(investor,'extra.csv','[{"bike":"Hidden personal fields","purchase":10,"sale":20,"investor_return":5,"email":"not allowed"}]'::jsonb,null,0); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Unexpected historic investment field%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Hidden fields were accepted'; END IF;
  IF (SELECT count(*) FROM public.bikes WHERE business_id=tenant)<>before_bikes THEN RAISE EXCEPTION 'Import created a stock bike'; END IF;
  PERFORM public.remove_legacy_investment(imported,investor,0);
  PERFORM public.remove_legacy_investment(imported,investor,0);
  IF (SELECT removed_indices FROM public.investor_legacy_imports WHERE id=imported) <> ARRAY[0] THEN RAISE EXCEPTION 'Removal retry duplicated the marker'; END IF;
  IF (SELECT jsonb_array_length(entries) FROM public.investor_legacy_imports WHERE id=imported)<>1 THEN RAISE EXCEPTION 'Removal destroyed audit history'; END IF;
  rejected:=false;
  BEGIN PERFORM public.remove_legacy_investment(imported,investor,1); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Legacy bike not found%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Invalid bike index accepted'; END IF;
  rejected:=false;
  BEGIN UPDATE public.investor_legacy_imports SET removed_indices='{}' WHERE id=imported; EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%cannot be restored%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Removal marker could be reversed'; END IF;
  PERFORM set_config('request.jwt.claim.sub',investor::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.investor_legacy_imports WHERE id=imported) THEN RAISE EXCEPTION 'Investor could not read own history'; END IF;
  PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  rejected:=false;
  BEGIN PERFORM public.remove_legacy_investment(imported,investor,0); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Only dealership owners and admins%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Unrelated caller could remove legacy bike'; END IF;
  IF EXISTS(SELECT 1 FROM public.investor_legacy_imports WHERE id=imported) THEN RAISE EXCEPTION 'History leaked to an unrelated identity'; END IF;
  rejected:=false;
  BEGIN PERFORM public.import_investor_legacy(investor,'outsider.csv','[{"bike":"Outsider","purchase":10,"sale":20,"investor_return":5}]'::jsonb,null,0); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Only dealership owners and admins%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Unrelated caller could import history'; END IF;
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  DELETE FROM public.investor_legacy_imports WHERE id=imported;
  IF EXISTS(SELECT 1 FROM public.investor_legacy_imports WHERE id=imported) THEN RAISE EXCEPTION 'Manager could not remove import'; END IF;
  RAISE EXCEPTION USING ERRCODE='PZ001', MESSAGE='rollback regression fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
 END;
 IF (SELECT count(*) FROM public.investor_legacy_imports)<>before_imports THEN RAISE EXCEPTION 'Regression fixture did not roll back'; END IF;
 IF has_table_privilege('anon','public.investor_legacy_imports','SELECT') OR has_table_privilege('authenticated','public.investor_legacy_imports','TRUNCATE') OR has_column_privilege('authenticated','public.investor_legacy_imports','fingerprint','SELECT') THEN RAISE EXCEPTION 'Unexpected legacy privileges'; END IF;
 RAISE NOTICE 'Legacy import regression checks passed; all fixtures rolled back';
END $$;
