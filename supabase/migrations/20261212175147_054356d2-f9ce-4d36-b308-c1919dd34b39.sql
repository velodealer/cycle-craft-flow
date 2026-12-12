REVOKE ALL ON public.investor_accounts FROM PUBLIC, anon;
CREATE INDEX investor_accounts_updated_by_idx ON public.investor_accounts(updated_by);