DELETE FROM public.integrations WHERE business_id IS NULL AND name = 'shopify' AND is_active = false;

ALTER TABLE public.integrations ALTER COLUMN business_id SET NOT NULL;

DROP INDEX IF EXISTS public.integrations_name_business_unique;
CREATE UNIQUE INDEX integrations_name_business_unique ON public.integrations (name, business_id);

-- Holds a just-approved Shopify store until the dealership that connected it claims it.
ALTER TABLE public.shopify_oauth_states ADD COLUMN IF NOT EXISTS pending jsonb;