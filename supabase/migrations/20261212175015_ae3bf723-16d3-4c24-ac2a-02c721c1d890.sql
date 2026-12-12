CREATE TABLE public.investor_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL DEFAULT public.current_business_id() REFERENCES public.businesses(id) ON DELETE CASCADE,
  investor_id uuid NOT NULL UNIQUE REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  opening_balance numeric NOT NULL DEFAULT 0,
  notes text,
  updated_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.investor_accounts TO authenticated;
GRANT ALL ON public.investor_accounts TO service_role;

ALTER TABLE public.investor_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Investors and managers can read accounts"
ON public.investor_accounts FOR SELECT TO authenticated
USING (
  investor_id = (SELECT auth.uid())
  OR (SELECT public.has_any_role(ARRAY['admin'::public.user_role, 'owner'::public.user_role, 'accountant'::public.user_role]))
);

CREATE POLICY "Owners and admins can create accounts"
ON public.investor_accounts FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_any_role(ARRAY['admin'::public.user_role, 'owner'::public.user_role])));

CREATE POLICY "Owners and admins can update accounts"
ON public.investor_accounts FOR UPDATE TO authenticated
USING ((SELECT public.has_any_role(ARRAY['admin'::public.user_role, 'owner'::public.user_role])))
WITH CHECK ((SELECT public.has_any_role(ARRAY['admin'::public.user_role, 'owner'::public.user_role])));

CREATE POLICY "tenant_scope"
ON public.investor_accounts AS RESTRICTIVE FOR ALL TO authenticated
USING (
  business_id = (SELECT public.current_business_id())
  AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status()) = 'active')
)
WITH CHECK (
  business_id = (SELECT public.current_business_id())
  AND ((SELECT public.is_super_admin()) OR (SELECT public.current_business_status()) = 'active')
);

CREATE INDEX investor_accounts_business_id_idx ON public.investor_accounts(business_id);

CREATE TRIGGER set_investor_accounts_business_id
BEFORE INSERT ON public.investor_accounts
FOR EACH ROW EXECUTE FUNCTION public.set_business_id_default();

CREATE TRIGGER guard_investor_accounts_business_id
BEFORE UPDATE ON public.investor_accounts
FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();

CREATE TRIGGER update_investor_accounts_updated_at
BEFORE UPDATE ON public.investor_accounts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.validate_investor_account()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE _investor_business uuid;
BEGIN
  IF NEW.opening_balance IS NULL OR NEW.opening_balance < 0 THEN
    RAISE EXCEPTION 'Opening balance must be zero or greater';
  END IF;
  IF NEW.notes IS NOT NULL AND length(NEW.notes) > 1000 THEN
    RAISE EXCEPTION 'Investor notes must be 1000 characters or fewer';
  END IF;
  SELECT p.business_id INTO _investor_business
  FROM public.profiles p
  WHERE p.user_id = NEW.investor_id
    AND p.deleted_at IS NULL
    AND p.role = 'investor'::public.user_role;
  IF _investor_business IS NULL OR _investor_business <> NEW.business_id THEN
    RAISE EXCEPTION 'Investor must belong to this dealership';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_investor_account_values
BEFORE INSERT OR UPDATE ON public.investor_accounts
FOR EACH ROW EXECUTE FUNCTION public.validate_investor_account();

CREATE POLICY "Managers can view dealership investors"
ON public.profiles FOR SELECT TO authenticated
USING (
  role = 'investor'::public.user_role
  AND (SELECT public.has_any_role(ARRAY['admin'::public.user_role, 'owner'::public.user_role, 'accountant'::public.user_role]))
);

DROP POLICY "Staff can view all bikes" ON public.bikes;
CREATE POLICY "Staff can view all bikes"
ON public.bikes FOR SELECT TO authenticated
USING ((SELECT public.has_any_role(ARRAY['admin'::public.user_role, 'mechanic'::public.user_role, 'detailer'::public.user_role, 'accountant'::public.user_role, 'owner'::public.user_role])));

CREATE POLICY "Dealership owners can allocate bikes"
ON public.bikes FOR UPDATE TO authenticated
USING ((SELECT public.has_role('owner'::public.user_role)))
WITH CHECK ((SELECT public.has_role('owner'::public.user_role)));

DROP POLICY "Staff can view jobs" ON public.jobs;
CREATE POLICY "Staff can view jobs"
ON public.jobs FOR SELECT TO authenticated
USING ((SELECT public.has_any_role(ARRAY['admin'::public.user_role, 'mechanic'::public.user_role, 'detailer'::public.user_role, 'accountant'::public.user_role, 'owner'::public.user_role])));

DROP POLICY "Staff can view parts" ON public.parts;
CREATE POLICY "Staff can view parts"
ON public.parts FOR SELECT TO authenticated
USING ((SELECT public.has_any_role(ARRAY['admin'::public.user_role, 'mechanic'::public.user_role, 'detailer'::public.user_role, 'accountant'::public.user_role, 'owner'::public.user_role])));

CREATE OR REPLACE FUNCTION public.validate_investor_bike()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE _investor_business uuid;
BEGIN
  IF NEW.source = 'investor'::public.bike_source THEN
    IF NEW.investor_id IS NULL THEN
      RAISE EXCEPTION 'Investor bikes require investor_id';
    END IF;
    IF NEW.profit_share_pct IS NULL OR NEW.profit_share_pct < 0 OR NEW.profit_share_pct > 100 THEN
      RAISE EXCEPTION 'Investor bikes require profit_share_pct between 0 and 100';
    END IF;
    SELECT p.business_id INTO _investor_business
    FROM public.profiles p
    WHERE p.user_id = NEW.investor_id
      AND p.deleted_at IS NULL
      AND p.role = 'investor'::public.user_role;
    IF _investor_business IS NULL OR _investor_business <> NEW.business_id THEN
      RAISE EXCEPTION 'Investor must belong to this dealership';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_investor_opening_balance(
  _investor_id uuid,
  _opening_balance numeric,
  _notes text DEFAULT NULL
)
RETURNS public.investor_accounts
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE _account public.investor_accounts;
BEGIN
  IF NOT public.has_any_role(ARRAY['admin'::public.user_role, 'owner'::public.user_role]) THEN
    RAISE EXCEPTION 'Only dealership owners and admins can set an opening balance';
  END IF;
  IF _opening_balance IS NULL OR _opening_balance < 0 THEN
    RAISE EXCEPTION 'Opening balance must be zero or greater';
  END IF;
  INSERT INTO public.investor_accounts (investor_id, opening_balance, notes, updated_by)
  VALUES (_investor_id, _opening_balance, NULLIF(btrim(_notes), ''), auth.uid())
  ON CONFLICT (investor_id) DO UPDATE
  SET opening_balance = EXCLUDED.opening_balance,
      notes = EXCLUDED.notes,
      updated_by = auth.uid()
  RETURNING * INTO _account;
  RETURN _account;
END;
$$;

CREATE OR REPLACE FUNCTION public.allocate_bike_to_investor(
  _bike_id uuid,
  _investor_id uuid,
  _profit_share_pct numeric
)
RETURNS public.bikes
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _bike public.bikes;
  _result public.bikes;
  _investor_name text;
  _investor_business uuid;
BEGIN
  IF NOT public.has_any_role(ARRAY['admin'::public.user_role, 'owner'::public.user_role]) THEN
    RAISE EXCEPTION 'Only dealership owners and admins can allocate bikes';
  END IF;
  IF _profit_share_pct IS NULL OR _profit_share_pct < 0 OR _profit_share_pct > 100 THEN
    RAISE EXCEPTION 'Profit share must be between 0 and 100';
  END IF;

  SELECT p.name, p.business_id INTO _investor_name, _investor_business
  FROM public.profiles p
  WHERE p.user_id = _investor_id
    AND p.deleted_at IS NULL
    AND p.role = 'investor'::public.user_role
    AND p.business_id = public.current_business_id();
  IF _investor_business IS NULL THEN
    RAISE EXCEPTION 'Investor not found in this dealership';
  END IF;

  SELECT * INTO _bike FROM public.bikes WHERE id = _bike_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bike not found or you cannot access it';
  END IF;
  IF _bike.source <> 'owned'::public.bike_source THEN
    RAISE EXCEPTION 'Only a dealership-owned bike can be allocated from stock';
  END IF;
  IF _bike.sold_at IS NOT NULL OR _bike.status IN ('sold'::public.bike_status, 'collected'::public.bike_status, 'delivered'::public.bike_status, 'split_for_parts'::public.bike_status) THEN
    RAISE EXCEPTION 'Sold, completed or stripped bikes cannot be allocated';
  END IF;

  UPDATE public.bikes
  SET source = 'investor'::public.bike_source,
      investor_id = _investor_id,
      external_owner_id = NULL,
      owner_id = NULL,
      profit_share_pct = _profit_share_pct,
      purchase_cost = COALESCE(purchase_cost, purchase_price),
      updated_at = now()
  WHERE id = _bike_id
  RETURNING * INTO _result;

  INSERT INTO public.bike_activity (bike_id, business_id, kind, action, summary, detail, actor_id)
  VALUES (
    _bike_id,
    _bike.business_id,
    'ownership',
    'investor_allocated',
    'Bike allocated to investor ' || _investor_name,
    jsonb_build_object('previous_source', _bike.source, 'investor_id', _investor_id, 'profit_share_pct', _profit_share_pct),
    public.current_profile_id()
  );

  RETURN _result;
END;
$$;

REVOKE ALL ON FUNCTION public.set_investor_opening_balance(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_investor_opening_balance(uuid, numeric, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.allocate_bike_to_investor(uuid, uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.allocate_bike_to_investor(uuid, uuid, numeric) TO authenticated, service_role;