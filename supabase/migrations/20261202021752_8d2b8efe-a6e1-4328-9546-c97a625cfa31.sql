REVOKE ALL ON public.consignment_portals FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.consignment_agreements FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.consignment_portals TO service_role;
GRANT ALL ON public.consignment_agreements TO service_role;