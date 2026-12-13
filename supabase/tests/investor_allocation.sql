-- Rollback-only regression checks; no investor or stock changes are retained.
DO $$
DECLARE manager uuid; tenant uuid; investor uuid; mechanic uuid; original public.bikes; changed public.bikes; rejected boolean; count_before bigint;
BEGIN
 SELECT p.user_id,p.business_id INTO manager,tenant FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id WHERE p.deleted_at IS NULL AND b.status='active' AND (p.role IN ('owner','admin') OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('owner','admin'))) AND EXISTS(SELECT 1 FROM public.bikes i WHERE i.business_id=p.business_id AND i.source='investor' AND i.sold_at IS NULL AND i.status NOT IN ('sold','collected','delivered','split_for_parts')) LIMIT 1;
 SELECT b.* INTO original FROM public.bikes b JOIN public.profiles p ON p.user_id=b.investor_id WHERE b.business_id=tenant AND b.source='investor' AND b.sold_at IS NULL AND b.status NOT IN ('sold','collected','delivered','split_for_parts') AND p.role NOT IN ('owner','admin') AND NOT EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('owner','admin')) LIMIT 1;
 investor:=original.investor_id;
 SELECT p.user_id INTO mechanic FROM public.profiles p WHERE p.business_id=tenant AND p.deleted_at IS NULL AND p.role='mechanic' AND NOT EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('owner','admin')) LIMIT 1;
 IF manager IS NULL OR original.id IS NULL THEN RAISE EXCEPTION 'No allocated unsold bike for regression checks'; END IF;
 SELECT count(*) INTO count_before FROM public.bike_activity WHERE bike_id=original.id;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',manager::text,true); PERFORM set_config('request.jwt.claim.role','authenticated',true); EXECUTE 'SET LOCAL ROLE authenticated';
  changed:=public.manage_investor_bike(original.id,investor,'share',37.25,original.profit_share_pct);
  IF changed.profit_share_pct<>37.25 OR changed.purchase_price IS DISTINCT FROM original.purchase_price OR changed.purchase_cost IS DISTINCT FROM original.purchase_cost OR changed.status<>original.status THEN RAISE EXCEPTION 'Share edit altered bike cost or stage'; END IF;
  changed:=public.manage_investor_bike(original.id,investor,'share',37.25,original.profit_share_pct);
  rejected:=false;
  BEGIN PERFORM public.manage_investor_bike(original.id,investor,'share',101,37.25); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%between 0 and 100%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Invalid split accepted'; END IF;
  rejected:=false;
  BEGIN PERFORM public.manage_investor_bike(original.id,investor,'share',40,12); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%split has changed%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Stale split accepted'; END IF;
  rejected:=false;
  BEGIN PERFORM public.manage_investor_bike(original.id,gen_random_uuid(),'remove',null,37.25); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%no longer allocated%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Wrong investor accepted'; END IF;
  UPDATE public.bikes SET sold_at=now() WHERE id=original.id;
  rejected:=false;
  BEGIN PERFORM public.manage_investor_bike(original.id,investor,'share',40,37.25); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Completed or archived%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Completed return changed'; END IF;
  rejected:=false;
  BEGIN UPDATE public.bikes SET profit_share_pct=40 WHERE id=original.id; EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Completed or archived%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Direct write bypassed sold protection'; END IF;
  UPDATE public.bikes SET sold_at=original.sold_at WHERE id=original.id;
  IF mechanic IS NOT NULL THEN
   PERFORM set_config('request.jwt.claim.sub',mechanic::text,true);
   rejected:=false;
   BEGIN UPDATE public.bikes SET profit_share_pct=40 WHERE id=original.id; EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Only dealership owners and admins%' THEN rejected:=true; ELSE RAISE; END IF; END;
   IF NOT rejected THEN RAISE EXCEPTION 'Mechanic changed investor split'; END IF;
  END IF;
  PERFORM set_config('request.jwt.claim.sub',investor::text,true);
  rejected:=false;
  BEGIN PERFORM public.manage_investor_bike(original.id,investor,'remove',null,37.25); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Only dealership owners and admins%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Investor removed allocation'; END IF;
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  changed:=public.manage_investor_bike(original.id,investor,'remove',null,37.25);
  IF changed.source<>'owned' OR changed.investor_id IS NOT NULL OR changed.profit_share_pct IS NOT NULL OR changed.purchase_price IS DISTINCT FROM original.purchase_price OR changed.purchase_cost IS DISTINCT FROM original.purchase_cost OR changed.status<>original.status THEN RAISE EXCEPTION 'Removal did not preserve bike values'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.bike_activity WHERE bike_id=original.id AND action='investor_removed' AND detail->>'previous_investor_id'=investor::text) THEN RAISE EXCEPTION 'Removal audit missing'; END IF;
  RAISE EXCEPTION USING ERRCODE='PZ001',MESSAGE='rollback allocation fixtures';
 EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
 END;
 IF (SELECT count(*) FROM public.bike_activity WHERE bike_id=original.id)<>count_before THEN RAISE EXCEPTION 'Activity fixtures did not roll back'; END IF;
 IF has_function_privilege('anon','public.manage_investor_bike(uuid,uuid,text,numeric,numeric)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous allocation access'; END IF;
 RAISE NOTICE 'Allocation changes, cost preservation, locks and permissions passed; all fixtures rolled back';
END $$;
