DO $$ DECLARE manager uuid:='28c049e1-5790-4d2d-b4f6-3b3cb0b86780'; bilal uuid:='3ecece4f-19a1-4769-9085-05c8e05bf1b2'; staff uuid:='aaeacdd9-7a96-4336-a3d9-d2c52e32736d'; legacy uuid; original public.bikes; changed public.bikes; rejected boolean; BEGIN
 SELECT * INTO STRICT original FROM public.bikes WHERE id='6832f318-c4b9-44d5-8448-4ed6db0a5eb7';
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',manager::text,true); SET LOCAL ROLE authenticated;
  PERFORM public.set_investor_opening_balance(bilal,1000,'regression only');
  legacy:=public.import_investor_legacy(bilal,'external regression only.csv','[{"bike":"External historic regression","purchase":100,"sale":120,"investor_return":5,"net_profit":20}]'::jsonb,null,0);
  PERFORM public.remove_legacy_investment(legacy,bilal,0);
  PERFORM set_config('request.jwt.claim.sub',staff::text,true);
  IF NOT public.has_role('mechanic') OR NOT public.has_role('investor') THEN RAISE EXCEPTION 'Existing dual roles lost'; END IF;
  IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=original.investor_id) THEN RAISE EXCEPTION 'Private investor profile visible'; END IF;
  UPDATE public.bikes SET status='cleaning',accessories_included='regression only' WHERE id=original.id RETURNING * INTO changed;
  IF changed.id IS NULL OR changed.investor_id IS DISTINCT FROM original.investor_id OR changed.profit_share_pct IS DISTINCT FROM original.profit_share_pct THEN RAISE EXCEPTION 'Mechanic intake failed'; END IF;
  rejected:=false; BEGIN UPDATE public.bikes SET profit_share_pct=37 WHERE id=original.id; EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE '%Only dealership owners and admins%' THEN rejected:=true; ELSE RAISE; END IF; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Mechanic changed allocation'; END IF;
  IF jsonb_array_length(public.my_investor_portfolios())=0 THEN RAISE EXCEPTION 'Dual-role investor portfolio missing'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='rollback fixtures';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 RESET ROLE;
 SELECT * INTO changed FROM public.bikes WHERE id=original.id;
 IF to_jsonb(changed) IS DISTINCT FROM to_jsonb(original) THEN RAISE EXCEPTION 'Intake fixture not rolled back'; END IF;
END $$;