CREATE TABLE public.investor_memberships (
 business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
 investor_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(business_id,investor_id));
GRANT SELECT ON public.investor_memberships TO authenticated;
GRANT ALL ON public.investor_memberships TO service_role;
ALTER TABLE public.investor_memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public.investor_memberships AS RESTRICTIVE FOR ALL TO authenticated USING (business_id=(select public.current_business_id()) AND (select public.current_business_status())='active') WITH CHECK (business_id=(select public.current_business_id()) AND (select public.current_business_status())='active');
CREATE POLICY managers_read ON public.investor_memberships FOR SELECT TO authenticated USING ((select public.has_any_role(ARRAY['owner','admin','accountant']::public.user_role[])));
CREATE INDEX investor_memberships_investor_idx ON public.investor_memberships(investor_id);
CREATE TRIGGER investor_memberships_updated BEFORE UPDATE ON public.investor_memberships FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER investor_memberships_default BEFORE INSERT ON public.investor_memberships FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();
CREATE TRIGGER investor_memberships_tenant BEFORE UPDATE ON public.investor_memberships FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();

CREATE FUNCTION investor_private.belongs_to_dealership(_investor uuid,_business uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=_investor AND p.deleted_at IS NULL AND
 ((p.business_id=_business AND (p.role='investor' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=_business AND s.role='investor'))) OR EXISTS(SELECT 1 FROM public.investor_memberships m WHERE m.investor_id=p.user_id AND m.business_id=_business)))
 AND (auth.uid() IS NULL OR auth.uid()=_investor OR (_business=public.current_business_id() AND public.has_any_role(ARRAY['owner','admin','accountant']::public.user_role[])));
$$;
REVOKE ALL ON FUNCTION investor_private.belongs_to_dealership(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION investor_private.belongs_to_dealership(uuid,uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION investor_private.is_dealership_investor(_investor_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT auth.uid() IS NOT NULL AND investor_private.belongs_to_dealership(_investor_id,public.current_business_id()); $$;

CREATE OR REPLACE FUNCTION public.dealership_investors() RETURNS TABLE(user_id uuid,name text,email text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(ARRAY['admin','owner','accountant']::public.user_role[]) THEN RAISE EXCEPTION 'Only dealership owners, admins and accountants can view investors'; END IF;
 IF public.current_business_status() IS DISTINCT FROM 'active' THEN RAISE EXCEPTION 'Dealership access is not active'; END IF;
 RETURN QUERY SELECT p.user_id,p.name,p.email FROM public.profiles p WHERE p.deleted_at IS NULL AND investor_private.belongs_to_dealership(p.user_id,public.current_business_id()) ORDER BY p.name,p.user_id;
END $$;
REVOKE ALL ON FUNCTION public.dealership_investors() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dealership_investors() TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_investor_bike() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.source='investor' THEN
  IF NEW.investor_id IS NULL THEN RAISE EXCEPTION 'Investor bikes require investor_id'; END IF;
  IF NEW.profit_share_pct IS NULL OR NEW.profit_share_pct<0 OR NEW.profit_share_pct>100 THEN RAISE EXCEPTION 'Investor bikes require profit_share_pct between 0 and 100'; END IF;
  IF TG_OP='UPDATE' THEN
   IF NEW.source IS NOT DISTINCT FROM OLD.source AND NEW.investor_id IS NOT DISTINCT FROM OLD.investor_id AND NEW.business_id IS NOT DISTINCT FROM OLD.business_id AND NEW.profit_share_pct IS NOT DISTINCT FROM OLD.profit_share_pct THEN RETURN NEW; END IF;
  END IF;
  IF NOT investor_private.belongs_to_dealership(NEW.investor_id,NEW.business_id) THEN RAISE EXCEPTION 'Investor must belong to this dealership'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_investor_bike() FROM PUBLIC,anon,authenticated;

-- Change only the verified membership predicates; all financial validation remains in place.
DO $$ DECLARE n text; d text; old_pred text; BEGIN
 FOREACH n IN ARRAY ARRAY['validate_investor_account','validate_investor_legacy_import','validate_investor_payout','validate_investor_status'] LOOP
  SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=n;
  IF n='validate_investor_account' THEN
   d:=regexp_replace(d,'  SELECT p.business_id INTO _investor_business.*?IF _investor_business IS NULL OR _investor_business <> NEW.business_id THEN','  IF NOT investor_private.belongs_to_dealership(NEW.investor_id,NEW.business_id) THEN','s');
  ELSE
   old_pred:=CASE WHEN n='validate_investor_status' THEN 'NOT EXISTS (SELECT 1' ELSE 'NOT EXISTS(SELECT 1' END;
   d:=replace(d,old_pred||' FROM public.profiles p WHERE p.user_id=NEW.investor_id AND p.business_id=NEW.business_id AND p.deleted_at IS NULL AND (p.role=''investor'' OR EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.business_id=p.business_id AND s.role=''investor'')))','NOT investor_private.belongs_to_dealership(NEW.investor_id,NEW.business_id)');
  END IF;
  IF position('investor_private.belongs_to_dealership' IN d)=0 THEN RAISE EXCEPTION 'Membership patch did not match %',n; END IF;
  EXECUTE d;
 END LOOP;
END $$;

-- Allocation retains invoker permissions; the protected directory provides the permitted external identity.
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='allocate_bike_to_investor';
 d:=regexp_replace(d,'  SELECT p.name, p.business_id INTO _investor_name, _investor_business.*?AND p.business_id = public.current_business_id\(\);','  SELECT p.name, public.current_business_id() INTO _investor_name, _investor_business FROM public.dealership_investors() p WHERE p.user_id=_investor_id;','s');
 IF position('FROM public.dealership_investors()' IN d)=0 THEN RAISE EXCEPTION 'Allocation patch did not match'; END IF;
 EXECUTE d;
END $$;

CREATE FUNCTION public.my_investor_portfolios() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=auth.uid() AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Sign in to view investments'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
 'business_id',b.id,'business_name',b.name,
 'vat_registered',coalesce((SELECT NOT (a.value='false'::jsonb OR a.value='"false"'::jsonb) FROM public.app_settings a WHERE a.key='vat_registered:'||b.id::text),true),
 'opening_balance',(SELECT a.opening_balance FROM public.investor_accounts a WHERE a.business_id=b.id AND a.investor_id=auth.uid()),
 'bikes',coalesce((SELECT jsonb_agg(jsonb_build_object(
 'id',k.id,'reference',k.reference,'make',k.make,'model',k.model,'year',k.year,'size',k.size,'status',k.status,'sold_at',k.sold_at,'purchase_price',k.purchase_price,'purchase_cost',k.purchase_cost,'purchase_price_from_components',k.purchase_price_from_components,'component_parts_cost',k.component_parts_cost,'collection_cost',k.collection_cost,'delivery_cost',k.delivery_cost,'sale_price',k.sale_price,'asking_price',k.asking_price,'profit_share_pct',k.profit_share_pct,'finance_scheme',k.finance_scheme,'purchase_vat_treatment',k.purchase_vat_treatment,'is_export',k.is_export,'intake_date',k.intake_date,'purchase_date',k.purchase_date,'photos',k.photos,'listing_photos',k.listing_photos,'listing_description',k.listing_description,
 'jobs',coalesce((SELECT jsonb_agg(jsonb_build_object('bike_id',j.bike_id,'title',j.title,'status',j.status,'actual_cost',j.actual_cost,'estimated_cost',j.estimated_cost,'completed_at',j.completed_at)) FROM public.jobs j WHERE j.business_id=b.id AND j.bike_id=k.id),'[]'::jsonb),
 'parts',coalesce((SELECT jsonb_agg(jsonb_build_object('bike_id',p.bike_id,'cost_price',p.cost_price,'quantity',p.quantity,'purchase_vat_treatment',p.purchase_vat_treatment)) FROM public.parts p WHERE p.business_id=b.id AND p.bike_id=k.id),'[]'::jsonb),
 'collections',coalesce((SELECT jsonb_agg(jsonb_build_object('status',c.status,'direction',c.direction,'created_at',c.created_at)) FROM public.bike_collections c WHERE c.business_id=b.id AND c.bike_id=k.id),'[]'::jsonb),
 'fulfilment',coalesce((SELECT jsonb_agg(jsonb_build_object('stage',f.stage,'timestamp',f.timestamp)) FROM public.fulfilment_events f WHERE f.business_id=b.id AND f.bike_id=k.id),'[]'::jsonb)
 ) ORDER BY k.intake_date DESC,k.id) FROM public.bikes k WHERE k.business_id=b.id AND k.investor_id=auth.uid() AND k.source='investor'),'[]'::jsonb),
 'payouts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'investor_id',p.investor_id,'amount',p.amount,'paid_on',p.paid_on,'note',p.note,'created_at',p.created_at) ORDER BY p.paid_on DESC,p.id) FROM public.investor_payouts p WHERE p.business_id=b.id AND p.investor_id=auth.uid()),'[]'::jsonb),
 'legacy',coalesce((SELECT jsonb_agg(jsonb_build_object('id',l.id,'investor_id',l.investor_id,'source_name',l.source_name,'entries',l.entries,'removed_indices',l.removed_indices,'balance_adjustment',l.balance_adjustment,'created_at',l.created_at) ORDER BY l.created_at DESC,l.id) FROM public.investor_legacy_imports l WHERE l.business_id=b.id AND l.investor_id=auth.uid()),'[]'::jsonb)
 ) ORDER BY b.name,b.id),'[]'::jsonb) INTO result FROM public.businesses b WHERE b.status='active' AND investor_private.belongs_to_dealership(auth.uid(),b.id);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.my_investor_portfolios() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_investor_portfolios() TO authenticated;
COMMENT ON FUNCTION public.my_investor_portfolios() IS 'Caller-owned read-only investment projection; no buyer, contact, staff, credential or unallocated stock fields.';