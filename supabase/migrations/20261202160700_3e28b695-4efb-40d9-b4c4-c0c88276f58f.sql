ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS came_clean boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.record_job_time()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _who uuid := COALESCE(NEW.assigned_to, public.current_profile_id());
BEGIN
  IF NEW.status NOT IN ('complete','completed') OR OLD.status IN ('complete','completed') OR _who IS NULL THEN RETURN NEW; END IF;
  IF NEW.type = 'detailing' THEN
    INSERT INTO public.task_time_entries (business_id, profile_id, bike_id, task_type, label, book_minutes, completed_at)
    VALUES (NEW.business_id, _who, NEW.bike_id, 'cleaning',
      CASE WHEN NEW.came_clean THEN 'Came clean — no cleaning needed' END,
      CASE WHEN NEW.came_clean THEN 0 ELSE public.book_minutes_for(NEW.business_id, 'cleaning') END,
      COALESCE(NEW.completed_at, now()))
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.task_time_entries (business_id, profile_id, bike_id, job_id, task_type, label, book_minutes, completed_at)
    VALUES (NEW.business_id, _who, NEW.bike_id, NEW.id, 'repair', NEW.title,
      COALESCE(NEW.book_minutes, public.book_minutes_for(NEW.business_id, 'repair')), COALESCE(NEW.completed_at, now()))
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $function$;