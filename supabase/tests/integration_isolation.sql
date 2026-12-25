-- Rollback-only: each dealership's connections are its own.
BEGIN;
DO $$
DECLARE a uuid; b uuid; n int;
BEGIN
  INSERT INTO businesses (name, status) VALUES ('Isolation A', 'active') RETURNING id INTO a;
  INSERT INTO businesses (name, status) VALUES ('Isolation B', 'active') RETURNING id INTO b;
  INSERT INTO integrations (name, display_name, is_active, settings, business_id)
    VALUES ('typeform', 'Typeform', true, '{"account_display_name":"A"}', a);

  -- A second dealership has no connection of its own.
  SELECT count(*) INTO n FROM integrations WHERE name = 'typeform' AND business_id = b;
  ASSERT n = 0, 'dealership B must not have A''s connection';

  -- B can hold its own, separately.
  INSERT INTO integrations (name, display_name, is_active, settings, business_id)
    VALUES ('typeform', 'Typeform', true, '{"account_display_name":"B"}', b);

  -- One of each kind per dealership.
  BEGIN
    INSERT INTO integrations (name, display_name, is_active, settings, business_id)
      VALUES ('typeform', 'Typeform', true, '{}', a);
    RAISE EXCEPTION 'duplicate connection was accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;

  -- A connection must belong to a dealership (column rule, checked on the catalogue so
  -- the dealership-filling trigger cannot hide it).
  SELECT count(*) INTO n FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'integrations' AND column_name = 'business_id' AND is_nullable = 'NO';
  ASSERT n = 1, 'integrations.business_id must be required';
  SELECT count(*) INTO n FROM integrations WHERE business_id IS NULL;
  ASSERT n = 0, 'no connection may be without a dealership';
END $$;
ROLLBACK;

-- The real second dealership's RLS identity (rolled back), not a service-role view.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '91b833ae-03c8-4947-8e50-44dd68f1e1ee', true);
DO $$
DECLARE n integer; v jsonb;
BEGIN
  SELECT count(*) INTO n FROM integrations WHERE business_id = '3eb6de56-eb88-4836-b854-6891f01dce67';
  ASSERT n=0, 'Other dealership connections visible';
  SELECT count(*) INTO n FROM typeform_forms WHERE business_id = '3eb6de56-eb88-4836-b854-6891f01dce67';
  ASSERT n=0, 'Other dealership forms visible';
  SELECT get_integration_settings('quickbooks') INTO v;
  ASSERT v IS NULL, 'Other dealership settings visible';
  UPDATE integrations SET is_active=is_active WHERE name='quickbooks' AND business_id='3eb6de56-eb88-4836-b854-6891f01dce67';
  GET DIAGNOSTICS n=ROW_COUNT;
  ASSERT n=0, 'Other dealership connection was writable';
END $$;
ROLLBACK;
