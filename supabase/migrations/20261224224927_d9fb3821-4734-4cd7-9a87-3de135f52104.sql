DROP INDEX IF EXISTS public.storage_bays_name_uk;
CREATE UNIQUE INDEX storage_bays_name_uk ON public.storage_bays (business_id, lower(name));