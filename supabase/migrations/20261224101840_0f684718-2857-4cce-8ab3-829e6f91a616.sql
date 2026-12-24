ALTER TABLE public.bikes ADD COLUMN IF NOT EXISTS shopify_handle text;
ALTER TABLE public.shopify_listings ADD COLUMN IF NOT EXISTS managed_tags text[];

CREATE OR REPLACE FUNCTION public.validate_app_setting()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE _k text := split_part(NEW.key, ':', 1); _ch text;
BEGIN
  IF _k = 'default_delivery_charge' THEN
    IF jsonb_typeof(NEW.value) <> 'number' OR (NEW.value #>> '{}')::numeric < 0 OR (NEW.value #>> '{}')::numeric > 10000 THEN
      RAISE EXCEPTION 'Delivery charge must be a number between 0 and 10,000';
    END IF;
  ELSIF _k = 'shop_address' THEN
    IF jsonb_typeof(NEW.value) <> 'string' OR length(trim(NEW.value #>> '{}')) NOT BETWEEN 5 AND 500 THEN
      RAISE EXCEPTION 'Shop address must be between 5 and 500 characters';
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
  ELSIF _k = 'shopify_standards' THEN
    IF jsonb_typeof(NEW.value) <> 'object'
       OR jsonb_typeof(NEW.value->'enabled') IS DISTINCT FROM 'boolean'
       OR (NEW.value->>'cost_basis') IS NULL
       OR (NEW.value->>'cost_basis') NOT IN ('total', 'purchase') THEN
      RAISE EXCEPTION 'Shopify standards must be on or off, with cost set to total or purchase';
    END IF;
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

INSERT INTO public.app_settings (key, value, business_id)
VALUES ('shopify_standards:3eb6de56-eb88-4836-b854-6891f01dce67', '{"enabled": true, "cost_basis": "total"}'::jsonb, '3eb6de56-eb88-4836-b854-6891f01dce67')
ON CONFLICT (key) DO NOTHING;