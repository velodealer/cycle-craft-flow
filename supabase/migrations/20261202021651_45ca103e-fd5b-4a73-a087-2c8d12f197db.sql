CREATE TABLE public.consignment_portals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id uuid NOT NULL DEFAULT public.current_business_id() REFERENCES public.businesses(id), owner_id uuid NOT NULL UNIQUE REFERENCES public.external_owners(id) ON DELETE CASCADE, token text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(32),'hex'), enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.consignment_portals TO authenticated;
GRANT ALL ON public.consignment_portals TO service_role;
ALTER TABLE public.consignment_portals ENABLE ROW LEVEL SECURITY;
CREATE POLICY managers ON public.consignment_portals FOR ALL TO authenticated USING ((SELECT public.has_any_role(ARRAY['admin','accountant']::public.user_role[]))) WITH CHECK ((SELECT public.has_any_role(ARRAY['admin','accountant']::public.user_role[])));
CREATE POLICY tenant_scope ON public.consignment_portals AS RESTRICTIVE FOR ALL TO authenticated USING (business_id=(SELECT public.current_business_id()) AND (SELECT public.current_business_status())='active') WITH CHECK (business_id=(SELECT public.current_business_id()) AND (SELECT public.current_business_status())='active');
CREATE INDEX consignment_portals_business_idx ON public.consignment_portals(business_id);
CREATE TRIGGER tenant_default BEFORE INSERT ON public.consignment_portals FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();
CREATE TRIGGER tenant_freeze BEFORE UPDATE ON public.consignment_portals FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();
CREATE TRIGGER updated_at BEFORE UPDATE ON public.consignment_portals FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.consignment_agreements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id uuid NOT NULL DEFAULT public.current_business_id() REFERENCES public.businesses(id), bike_id uuid NOT NULL UNIQUE REFERENCES public.bikes(id) ON DELETE CASCADE, owner_id uuid NOT NULL REFERENCES public.external_owners(id), reserve_price numeric(12,2), commission_type text NOT NULL DEFAULT 'percentage', commission_value numeric(12,2) NOT NULL DEFAULT 0, agreed_deductions numeric(12,2) NOT NULL DEFAULT 0, deduction_description text NOT NULL DEFAULT '', public_update text NOT NULL DEFAULT '', paid_at timestamptz, payout_reference text, paid_amount numeric(12,2), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.consignment_agreements TO authenticated;
GRANT ALL ON public.consignment_agreements TO service_role;
ALTER TABLE public.consignment_agreements ENABLE ROW LEVEL SECURITY;
CREATE POLICY managers ON public.consignment_agreements FOR ALL TO authenticated USING ((SELECT public.has_any_role(ARRAY['admin','accountant']::public.user_role[]))) WITH CHECK ((SELECT public.has_any_role(ARRAY['admin','accountant']::public.user_role[])));
CREATE POLICY tenant_scope ON public.consignment_agreements AS RESTRICTIVE FOR ALL TO authenticated USING (business_id=(SELECT public.current_business_id()) AND (SELECT public.current_business_status())='active') WITH CHECK (business_id=(SELECT public.current_business_id()) AND (SELECT public.current_business_status())='active');
CREATE INDEX consignment_agreements_business_idx ON public.consignment_agreements(business_id);
CREATE INDEX consignment_agreements_owner_idx ON public.consignment_agreements(owner_id);
CREATE TRIGGER tenant_default BEFORE INSERT ON public.consignment_agreements FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();
CREATE TRIGGER tenant_freeze BEFORE UPDATE ON public.consignment_agreements FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();
CREATE TRIGGER updated_at BEFORE UPDATE ON public.consignment_agreements FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE FUNCTION public.validate_consignment_record() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE b public.bikes; owner_business uuid; payout numeric;
BEGIN
 SELECT business_id INTO owner_business FROM public.external_owners WHERE id=NEW.owner_id;
 IF owner_business IS NULL OR owner_business IS DISTINCT FROM NEW.business_id THEN RAISE EXCEPTION 'Consignor must belong to this dealership'; END IF;
 IF TG_TABLE_NAME='consignment_portals' THEN
  IF NEW.token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid portal token'; END IF;
  IF TG_OP='UPDATE' AND NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Portal owner cannot change'; END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO b FROM public.bikes WHERE id=NEW.bike_id;
 IF b.id IS NULL OR b.business_id IS DISTINCT FROM NEW.business_id OR b.external_owner_id IS DISTINCT FROM NEW.owner_id OR b.source <> 'customer_consignment' THEN RAISE EXCEPTION 'Bike must belong to this consignor and dealership'; END IF;
 IF NEW.commission_type NOT IN ('percentage','fixed') OR NEW.commission_value < 0 OR NEW.agreed_deductions < 0 OR NEW.reserve_price < 0 OR (NEW.commission_type='percentage' AND NEW.commission_value>100) OR NEW.commission_value::text='NaN' OR NEW.agreed_deductions::text='NaN' OR NEW.reserve_price::text='NaN' THEN RAISE EXCEPTION 'Enter valid non-negative amounts; percentage must not exceed 100'; END IF;
 IF length(NEW.public_update)>4000 OR length(NEW.deduction_description)>1000 THEN RAISE EXCEPTION 'Update or deduction description too long'; END IF;
 IF TG_OP='UPDATE' AND OLD.paid_at IS NOT NULL AND (NEW.bike_id,NEW.owner_id,NEW.reserve_price,NEW.commission_type,NEW.commission_value,NEW.agreed_deductions,NEW.deduction_description,NEW.paid_at,NEW.payout_reference,NEW.paid_amount) IS DISTINCT FROM (OLD.bike_id,OLD.owner_id,OLD.reserve_price,OLD.commission_type,OLD.commission_value,OLD.agreed_deductions,OLD.deduction_description,OLD.paid_at,OLD.payout_reference,OLD.paid_amount) THEN RAISE EXCEPTION 'Completed payout terms cannot change'; END IF;
 IF NEW.paid_at IS NOT NULL THEN
  IF b.status NOT IN ('sold','collected','delivered') OR b.sale_price IS NULL OR b.sale_price<0 THEN RAISE EXCEPTION 'Record the bike sale before marking payout'; END IF;
  IF NEW.paid_at>now() OR length(trim(coalesce(NEW.payout_reference,'')))=0 THEN RAISE EXCEPTION 'Payout needs a payment reference and cannot be future-dated'; END IF;
  payout:=round(b.sale_price - CASE WHEN NEW.commission_type='percentage' THEN round(b.sale_price*NEW.commission_value/100,2) ELSE NEW.commission_value END - NEW.agreed_deductions,2);
  IF payout<0 THEN RAISE EXCEPTION 'Deductions exceed sale proceeds'; END IF;
  IF TG_OP='INSERT' OR OLD.paid_at IS NULL THEN NEW.paid_amount:=payout; END IF;
 ELSE NEW.paid_amount:=NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_record BEFORE INSERT OR UPDATE ON public.consignment_portals FOR EACH ROW EXECUTE FUNCTION public.validate_consignment_record();
CREATE TRIGGER validate_record BEFORE INSERT OR UPDATE ON public.consignment_agreements FOR EACH ROW EXECUTE FUNCTION public.validate_consignment_record();