-- Run as the database owner. All fixtures and queued HTTP calls roll back.
BEGIN;
DO $$
DECLARE
  _business uuid; _bike uuid := gen_random_uuid(); _unpaid uuid := gen_random_uuid(); _paid uuid := gen_random_uuid(); _cancelled uuid := gen_random_uuid(); _r record;
BEGIN
  SELECT business_id INTO _business FROM public.bikes WHERE reference='BPS-COL-792F';
  IF _business IS NULL THEN RAISE EXCEPTION 'Test dealership missing'; END IF;
  SELECT * INTO _r FROM public.invoice_reprice_totals(13999,0,0,0,true,false,true);
  IF _r.sale_gross<>13999 OR _r.gross<>13999 OR _r.net<>13999 THEN RAISE EXCEPTION 'Export repricing failed'; END IF;
  SELECT * INTO _r FROM public.invoice_reprice_totals(1200,120,300,20,false,false,true);
  IF _r.gross<>1020 OR _r.total<>1020 OR _r.net<>1100 THEN RAISE EXCEPTION 'Standard VAT/delivery/part-ex preservation failed'; END IF;
  SELECT * INTO _r FROM public.invoice_reprice_totals(1200,120,300,0,false,true,true);
  IF _r.gross<>1020 OR _r.net<>1300 THEN RAISE EXCEPTION 'Margin delivery VAT failed'; END IF;
  SELECT * INTO _r FROM public.invoice_reprice_totals(1200,120,0,0,false,true,false);
  IF _r.net<>1320 THEN RAISE EXCEPTION 'Unregistered VAT failed'; END IF;
  INSERT INTO public.bikes(id,make,model,reference,business_id,source,status,finance_scheme,sale_price)
    VALUES(_bike,'Test','Invoice price regression','TEST-'||_bike::text,_business,'owned','repair','vat_qualifying',12999);
  INSERT INTO public.invoices(id,invoice_number,bike_id,business_id,type,status,sale_gross,gross,total,net,vat_rate,is_export)
    VALUES(_unpaid,'TEST-'||_unpaid::text,_bike,_business,'sale','issued',12999,12999,12999,12999,0,true),
    (_paid,'TEST-'||_paid::text,_bike,_business,'sale','paid',12999,12999,12999,12999,0,true),
    (_cancelled,'TEST-'||_cancelled::text,_bike,_business,'sale','cancelled',12999,12999,12999,12999,0,true);
  UPDATE public.bikes SET sale_price=13999 WHERE id=_bike;
  IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=_unpaid AND sale_gross=13999 AND gross=13999 AND net=13999 AND is_export) THEN RAISE EXCEPTION 'Unpaid invoice trigger failed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=_paid AND sale_gross=12999 AND gross=12999 AND status='paid') THEN RAISE EXCEPTION 'Paid invoice was modified'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=_cancelled AND sale_gross=12999 AND gross=12999) THEN RAISE EXCEPTION 'Cancelled invoice was modified'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.bikes WHERE id=_bike AND status='repair') THEN RAISE EXCEPTION 'Price edit changed bike status'; END IF;
  UPDATE public.bikes SET asking_price=15999 WHERE id=_bike;
  IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=_unpaid AND sale_gross=13999) THEN RAISE EXCEPTION 'Asking price affected invoice'; END IF;
  UPDATE public.invoices SET status='issued',paid_at=now() WHERE id=_paid;
  UPDATE public.bikes SET sale_price=14999 WHERE id=_bike;
  IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=_paid AND sale_gross=12999) THEN RAISE EXCEPTION 'Paid timestamp guard failed'; END IF;
END $$;
ROLLBACK;
