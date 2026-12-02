-- Run against the connected database using supabase--run_sql.
-- All fixture edits and activity entries are rolled back by the nested block.
DO $$
DECLARE
  b public.bikes%ROWTYPE;
  other public.bikes%ROWTYPE;
  ref text;
  saved public.bikes%ROWTYPE;
  expected text;
  before_ref text;
  blocked boolean := false;
BEGIN
  BEGIN
    SELECT * INTO b FROM public.bikes
      WHERE status NOT IN ('sold','collected','delivered','listed')
        AND shopify_manual_listed_at IS NULL
        AND public.bike_reference_lock_reason(id, status::text, shopify_manual_listed_at) IS NULL
      ORDER BY id LIMIT 1;
    IF b.id IS NULL THEN RAISE EXCEPTION 'Test requires an editable unsold bike'; END IF;
    SELECT * INTO other FROM public.bikes
      WHERE id <> b.id AND business_id = b.business_id AND status NOT IN ('sold','collected','delivered','listed')
        AND shopify_manual_listed_at IS NULL
        AND public.bike_reference_lock_reason(id, status::text, shopify_manual_listed_at) IS NULL
      ORDER BY id LIMIT 1;
    IF other.id IS NULL THEN RAISE EXCEPTION 'Collision test requires a second editable unsold bike'; END IF;

    -- Serial number is optional; an explicit regenerate uses the UUID fallback.
    UPDATE public.bikes SET frame_number = NULL, serial_number = NULL WHERE id = b.id;
    ref := public.regenerate_bike_reference(b.id);
    expected := public.generate_bike_reference(b.make, NULL, b.id, b.business_id);
    IF ref <> expected AND ref !~ ('^' || expected || '-[0-9]+$') THEN
      RAISE EXCEPTION 'Missing serial number must still generate a unique ID';
    END IF;

    -- Entering a serial automatically updates the suffix.
    UPDATE public.bikes SET serial_number = 'REGRESSION123Q731' WHERE id = b.id RETURNING reference INTO ref;
    expected := public.generate_bike_reference(b.make, 'REGRESSION123Q731', b.id, b.business_id);
    IF ref <> expected AND ref !~ ('^' || expected || '-[0-9]+$') THEN
      RAISE EXCEPTION 'Entering a serial must regenerate the ID';
    END IF;

    -- Changing that serial automatically updates it again.
    UPDATE public.bikes SET serial_number = 'REGRESSION123Q732' WHERE id = b.id RETURNING reference INTO ref;
    expected := public.generate_bike_reference(b.make, 'REGRESSION123Q732', b.id, b.business_id);
    IF ref <> expected AND ref !~ ('^' || expected || '-[0-9]+$') THEN
      RAISE EXCEPTION 'Changing a serial must regenerate the ID';
    END IF;

    -- Frame number is the primary serial when both fields are present.
    UPDATE public.bikes SET frame_number = 'FRAME123Q733' WHERE id = b.id RETURNING reference INTO ref;
    expected := public.generate_bike_reference(b.make, 'FRAME123Q733', b.id, b.business_id);
    IF ref <> expected AND ref !~ ('^' || expected || '-[0-9]+$') THEN
      RAISE EXCEPTION 'Entering a frame number must regenerate the ID';
    END IF;
    UPDATE public.bikes SET frame_number = 'FRAME123Q734' WHERE id = b.id RETURNING reference INTO ref;
    expected := public.generate_bike_reference(b.make, 'FRAME123Q734', b.id, b.business_id);
    IF ref <> expected AND ref !~ ('^' || expected || '-[0-9]+$') THEN
      RAISE EXCEPTION 'Changing a frame number must regenerate the ID';
    END IF;

    -- The quick manual action is idempotent and never changes stage or price.
    before_ref := ref;
    ref := public.regenerate_bike_reference(b.id);
    SELECT * INTO saved FROM public.bikes WHERE id = b.id;
    IF ref IS DISTINCT FROM before_ref OR saved.status IS DISTINCT FROM b.status
       OR saved.asking_price IS DISTINCT FROM b.asking_price THEN
      RAISE EXCEPTION 'Regenerate must preserve matching ID, bike stage and asking price';
    END IF;

    -- Duplicate serial endings produce a different ID, never an error.
    UPDATE public.bikes SET make = b.make,
      frame_number = 'OTHER123Q734', serial_number = NULL WHERE id = other.id RETURNING reference INTO ref;
    IF ref = before_ref OR ref !~ ('^' || expected || '(-[0-9]+)?$') THEN
      RAISE EXCEPTION 'Duplicate serial endings must allocate a unique suffix';
    END IF;

    -- Unrelated edits do not regenerate the ID.
    UPDATE public.bikes SET model = model WHERE id = b.id RETURNING reference INTO ref;
    IF ref IS DISTINCT FROM before_ref THEN RAISE EXCEPTION 'Unrelated edits must preserve the ID'; END IF;

    -- Every reference change is recorded against the bike dealership.
    IF NOT EXISTS (SELECT 1 FROM public.bike_activity WHERE bike_id = b.id
      AND business_id = b.business_id AND action = 'reference_changed'
      AND detail->>'to' = before_ref) THEN
      RAISE EXCEPTION 'Regenerated IDs must have dealership-scoped history';
    END IF;

    -- Live CSV listings must retain their ID even when their serial changes.
    UPDATE public.bikes SET shopify_manual_listed_at = now() WHERE id = b.id;
    UPDATE public.bikes SET frame_number = 'FRAME123Q735' WHERE id = b.id RETURNING reference INTO ref;
    IF ref IS DISTINCT FROM before_ref THEN RAISE EXCEPTION 'Live listings must retain their matching ID'; END IF;
    BEGIN
      PERFORM public.regenerate_bike_reference(b.id);
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      IF SQLERRM NOT LIKE '%uploaded to Shopify by CSV%' THEN RAISE; END IF;
      blocked := true;
    END;
    IF NOT blocked THEN RAISE EXCEPTION 'Manual regenerate must protect a live listing'; END IF;

    -- Success rolls back fixture edits, just like a failed assertion does.
    RAISE EXCEPTION USING ERRCODE = 'ZT001', MESSAGE = 'Rollback successful regression test';
  EXCEPTION WHEN SQLSTATE 'ZT001' THEN NULL;
  END;
END $$;
SELECT 'Bike reference regression checks passed; all test edits rolled back' AS result;