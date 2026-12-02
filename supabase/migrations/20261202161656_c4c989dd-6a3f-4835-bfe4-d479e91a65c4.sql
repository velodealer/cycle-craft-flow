CREATE OR REPLACE FUNCTION public.record_photo_time()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _who uuid;
BEGIN
  IF NEW.storage_path IS NULL THEN RETURN NEW; END IF;
  SELECT id INTO _who FROM public.profiles WHERE user_id = NEW.created_by LIMIT 1;
  IF _who IS NULL THEN _who := public.current_profile_id(); END IF;
  IF _who IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.task_time_entries (business_id, profile_id, bike_id, task_type, book_minutes, completed_at)
  VALUES (NEW.business_id, _who, NEW.bike_id, 'photos', public.book_minutes_for(NEW.business_id, 'photos'), NEW.created_at)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.record_photo_time() FROM public, anon, authenticated;
CREATE TRIGGER bike_photos_record_time AFTER INSERT OR UPDATE OF storage_path ON public.bike_photos
  FOR EACH ROW EXECUTE FUNCTION public.record_photo_time();