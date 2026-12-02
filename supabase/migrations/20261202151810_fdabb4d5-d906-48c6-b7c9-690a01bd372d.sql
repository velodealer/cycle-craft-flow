ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS book_minutes integer CHECK (book_minutes IS NULL OR book_minutes BETWEEN 0 AND 2880);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS shift_minutes integer CHECK (shift_minutes IS NULL OR shift_minutes BETWEEN 0 AND 1440);

CREATE TABLE public.task_time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  bike_id uuid REFERENCES public.bikes(id) ON DELETE CASCADE,
  job_id uuid REFERENCES public.jobs(id) ON DELETE CASCADE,
  task_type text NOT NULL CHECK (task_type IN ('intake','cleaning','inspection','photos','listing','repair')),
  label text,
  book_minutes integer NOT NULL CHECK (book_minutes BETWEEN 0 AND 2880),
  completed_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'auto',
  adjusted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  adjust_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX task_time_entries_profile_day_idx ON public.task_time_entries (profile_id, completed_at);
CREATE INDEX task_time_entries_business_idx ON public.task_time_entries (business_id, completed_at);
CREATE INDEX task_time_entries_bike_idx ON public.task_time_entries (bike_id);
CREATE INDEX task_time_entries_adjusted_by_idx ON public.task_time_entries (adjusted_by);
CREATE UNIQUE INDEX task_time_entries_job_uniq ON public.task_time_entries (job_id) WHERE job_id IS NOT NULL;
CREATE UNIQUE INDEX task_time_entries_stage_uniq ON public.task_time_entries (bike_id, task_type) WHERE job_id IS NULL;

GRANT SELECT, UPDATE ON public.task_time_entries TO authenticated;
GRANT ALL ON public.task_time_entries TO service_role;
ALTER TABLE public.task_time_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_scope ON public.task_time_entries AS RESTRICTIVE FOR ALL TO authenticated
  USING (business_id = (SELECT current_business_id()) AND ((SELECT is_super_admin()) OR (SELECT current_business_status()) = 'active'))
  WITH CHECK (business_id = (SELECT current_business_id()));
CREATE POLICY "Own entries or managers can view" ON public.task_time_entries FOR SELECT TO authenticated
  USING (profile_id = (SELECT current_profile_id()) OR (SELECT has_any_role(ARRAY['admin','owner']::user_role[])));
CREATE POLICY "Managers can correct entries" ON public.task_time_entries FOR UPDATE TO authenticated
  USING ((SELECT has_any_role(ARRAY['admin','owner']::user_role[])))
  WITH CHECK ((SELECT has_any_role(ARRAY['admin','owner']::user_role[])) AND adjust_reason IS NOT NULL AND length(trim(adjust_reason)) > 0);

CREATE TRIGGER task_time_entries_updated_at BEFORE UPDATE ON public.task_time_entries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER task_time_entries_guard_business BEFORE UPDATE ON public.task_time_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_business_id_change();

CREATE OR REPLACE FUNCTION public.book_minutes_for(_business uuid, _task text)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT (value->>_task)::integer FROM public.app_settings WHERE key = 'book_times:' || _business::text AND jsonb_typeof(value->_task) = 'number'),
    CASE _task WHEN 'intake' THEN 15 WHEN 'cleaning' THEN 45 WHEN 'inspection' THEN 30
      WHEN 'photos' THEN 20 WHEN 'listing' THEN 15 ELSE 60 END)
$$;
REVOKE EXECUTE ON FUNCTION public.book_minutes_for(uuid, text) FROM public, anon;

CREATE OR REPLACE FUNCTION public.record_stage_time()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _task text; _who uuid := public.current_profile_id();
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status OR _who IS NULL THEN RETURN NEW; END IF;
  _task := CASE OLD.status::text
    WHEN 'pending_intake' THEN 'intake' WHEN 'intake' THEN 'intake'
    WHEN 'cleaning' THEN 'cleaning' WHEN 'inspection' THEN 'inspection'
    WHEN 'photos' THEN 'photos' WHEN 'ready' THEN 'listing' ELSE NULL END;
  IF _task = 'listing' AND NEW.status::text <> 'listed' THEN _task := NULL; END IF;
  IF _task IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.task_time_entries (business_id, profile_id, bike_id, task_type, book_minutes)
  VALUES (NEW.business_id, _who, NEW.id, _task, public.book_minutes_for(NEW.business_id, _task))
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.record_stage_time() FROM public, anon, authenticated;
CREATE TRIGGER bikes_record_stage_time AFTER UPDATE OF status ON public.bikes
  FOR EACH ROW EXECUTE FUNCTION public.record_stage_time();

CREATE OR REPLACE FUNCTION public.record_job_time()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _who uuid := COALESCE(NEW.assigned_to, public.current_profile_id());
BEGIN
  IF NEW.status NOT IN ('complete','completed') OR OLD.status IN ('complete','completed') OR _who IS NULL THEN RETURN NEW; END IF;
  IF NEW.type = 'detailing' THEN
    INSERT INTO public.task_time_entries (business_id, profile_id, bike_id, task_type, book_minutes, completed_at)
    VALUES (NEW.business_id, _who, NEW.bike_id, 'cleaning', public.book_minutes_for(NEW.business_id, 'cleaning'), COALESCE(NEW.completed_at, now()))
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.task_time_entries (business_id, profile_id, bike_id, job_id, task_type, label, book_minutes, completed_at)
    VALUES (NEW.business_id, _who, NEW.bike_id, NEW.id, 'repair', NEW.title,
      COALESCE(NEW.book_minutes, public.book_minutes_for(NEW.business_id, 'repair')), COALESCE(NEW.completed_at, now()))
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.record_job_time() FROM public, anon, authenticated;
CREATE TRIGGER jobs_record_time AFTER UPDATE OF status ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.record_job_time();

CREATE OR REPLACE FUNCTION public.validate_app_setting()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE _k text := split_part(NEW.key, ':', 1); _ch text;
BEGIN
  IF _k = 'default_delivery_charge' THEN
    IF jsonb_typeof(NEW.value) <> 'number' OR (NEW.value #>> '{}')::numeric < 0 OR (NEW.value #>> '{}')::numeric > 10000 THEN
      RAISE EXCEPTION 'Delivery charge must be a number between 0 and 10,000';
    END IF;
  ELSIF _k = 'vat_registered' THEN
    IF jsonb_typeof(NEW.value) <> 'boolean' THEN RAISE EXCEPTION 'VAT registered must be yes or no'; END IF;
  ELSIF _k = 'bike_reference_prefix' THEN
    IF jsonb_typeof(NEW.value) <> 'string' OR (NEW.value #>> '{}') !~ '^[A-Za-z0-9]{1,6}$' THEN
      RAISE EXCEPTION 'Bike reference prefix must be 1 to 6 letters or numbers';
    END IF;
  ELSIF _k = 'listing_channels' AND NEW.value ? 'markups' THEN
    FOR _ch IN SELECT jsonb_object_keys(NEW.value->'markups') LOOP
      IF coalesce((NEW.value->'markups'->_ch->>'pct')::numeric, 0) NOT BETWEEN -50 AND 300 THEN
        RAISE EXCEPTION 'Mark-up for % must be between -50%% and 300%%', _ch;
      END IF;
    END LOOP;
  ELSIF _k = 'book_times' THEN
    IF jsonb_typeof(NEW.value) <> 'object' THEN RAISE EXCEPTION 'Book times must be a list of minutes'; END IF;
    FOR _ch IN SELECT jsonb_object_keys(NEW.value) LOOP
      IF _ch NOT IN ('intake','cleaning','inspection','photos','listing','repair')
         OR jsonb_typeof(NEW.value->_ch) <> 'number'
         OR (NEW.value->>_ch)::numeric NOT BETWEEN 0 AND 2880 THEN
        RAISE EXCEPTION 'Book time for % must be between 0 and 2,880 minutes', _ch;
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $function$;