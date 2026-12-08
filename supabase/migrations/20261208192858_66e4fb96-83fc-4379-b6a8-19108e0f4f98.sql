ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES public.external_owners(id) ON DELETE SET NULL;
ALTER TABLE public.external_owners ADD COLUMN IF NOT EXISTS notes text;
CREATE INDEX IF NOT EXISTS quotes_customer_id_idx ON public.quotes(customer_id);