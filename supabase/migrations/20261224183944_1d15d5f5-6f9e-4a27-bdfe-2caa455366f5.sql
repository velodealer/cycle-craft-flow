CREATE OR REPLACE FUNCTION public.promote_bike_to_listed(_bike_id uuid, _channel text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _biz uuid; _from text;
BEGIN
  SELECT status::text, business_id INTO _from, _biz
  FROM public.bikes WHERE id = _bike_id FOR UPDATE;
  IF _from IS NULL OR _from NOT IN ('inspection','pending_approval','repair','photos','ready') THEN
    RETURN;
  END IF;
  UPDATE public.bikes SET status = 'listed' WHERE id = _bike_id;
  INSERT INTO public.bike_activity (bike_id, business_id, kind, action, summary, detail, actor_label)
  VALUES (_bike_id, _biz, 'status_change', 'auto_listed',
          'Stage changed from ' || _from || ' to Listed (listed on ' || _channel || ')',
          jsonb_build_object('from', _from, 'to', 'listed', 'channel', _channel), 'System');
END $$;

CREATE OR REPLACE FUNCTION public.auto_list_from_shopify_manual()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.shopify_manual_listed_at IS NOT NULL AND OLD.shopify_manual_listed_at IS NULL
     AND NEW.status::text IN ('inspection','pending_approval','repair','photos','ready') THEN
    NEW.status := 'listed';
    INSERT INTO public.bike_activity (bike_id, business_id, kind, action, summary, detail, actor_label)
    VALUES (NEW.id, NEW.business_id, 'status_change', 'auto_listed',
            'Stage changed from ' || OLD.status::text || ' to Listed (listed on Shopify)',
            jsonb_build_object('from', OLD.status::text, 'to', 'listed', 'channel', 'Shopify'), 'System');
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.promote_bike_to_listed(uuid, text) FROM PUBLIC, anon, authenticated;