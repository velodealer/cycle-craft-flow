CREATE TABLE public.consignor_spec_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  bike_id uuid NOT NULL UNIQUE REFERENCES public.bikes(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.external_owners(id) ON DELETE CASCADE,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.consignor_spec_submissions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.consignor_spec_submissions TO service_role;
ALTER TABLE public.consignor_spec_submissions ENABLE ROW LEVEL SECURITY;
CREATE INDEX consignor_spec_submissions_business_idx ON public.consignor_spec_submissions(business_id);
CREATE INDEX consignor_spec_submissions_owner_idx ON public.consignor_spec_submissions(owner_id);
CREATE TRIGGER updated_at BEFORE UPDATE ON public.consignor_spec_submissions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();