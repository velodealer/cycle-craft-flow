DO $$
DECLARE manager uuid; dealer uuid; other_manager uuid; mechanic uuid; v_part uuid; denied boolean;
BEGIN
 SELECT p.user_id,p.business_id INTO manager,dealer FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id WHERE p.deleted_at IS NULL AND p.role IN ('owner','admin') AND b.status='active' ORDER BY p.role DESC LIMIT 1;
 SELECT p.user_id INTO other_manager FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id WHERE p.deleted_at IS NULL AND p.role IN ('owner','admin') AND b.status='active' AND p.business_id<>dealer LIMIT 1;
 SELECT p.user_id INTO mechanic FROM public.profiles p WHERE p.deleted_at IS NULL AND p.role='mechanic' AND NOT EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('admin','owner')) LIMIT 1;
 IF manager IS NULL OR other_manager IS NULL OR mechanic IS NULL THEN RAISE EXCEPTION 'Deletion test needs existing managers and a mechanic'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  INSERT INTO public.parts(business_id,type,description,quantity,stock_status) VALUES(dealer,'new_resale','Temporary deletion regression test',1,'in_stock') RETURNING parts.id INTO v_part;
  PERFORM public.delete_stock_part(v_part);
  IF EXISTS(SELECT 1 FROM public.parts WHERE parts.id=v_part) THEN RAISE EXCEPTION 'Manager deletion failed'; END IF;
  INSERT INTO public.parts(business_id,type,description,quantity,stock_status,quickbooks_purchase_journal_id) VALUES(dealer,'new_resale','Temporary protected deletion test',1,'in_stock','regression-test') RETURNING parts.id INTO v_part;
  denied:=false;
  BEGIN PERFORM public.delete_stock_part(v_part); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%accounting postings%' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'Accounting protection failed'; END IF;
  PERFORM set_config('request.jwt.claim.sub',other_manager::text,true);
  denied:=false;
  BEGIN PERFORM public.delete_stock_part(v_part); EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%not found%' THEN denied:=true; ELSE RAISE; END IF; END;
  IF NOT denied THEN RAISE EXCEPTION 'Tenant protection failed'; END IF;
  PERFORM set_config('request.jwt.claim.sub',mechanic::text,true);
  denied:=false;
  BEGIN PERFORM public.delete_stock_part(v_part); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Mechanic protection failed'; END IF;
  PERFORM set_config('request.jwt.claim.sub','',true);
  denied:=false;
  BEGIN PERFORM public.delete_stock_part(v_part); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Unauthenticated protection failed'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Rollback successful regression test';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END; $$;