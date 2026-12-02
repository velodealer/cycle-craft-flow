-- Run against the temporary portal verification records. Each assertion rolls back its own changes.
DO $$
DECLARE rejected boolean;
BEGIN
  BEGIN
    rejected:=false;
    BEGIN
      UPDATE public.consignment_agreements SET commission_value=101 WHERE bike_id='10000000-0000-4000-8000-000000000003';
    EXCEPTION WHEN raise_exception THEN rejected:=true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'Percentage above 100 was accepted'; END IF;
    rejected:=false;
    BEGIN
      UPDATE public.consignment_agreements SET paid_at=now(),payout_reference='test' WHERE bike_id='10000000-0000-4000-8000-000000000003';
    EXCEPTION WHEN raise_exception THEN rejected:=true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'Unsold bike payout was accepted'; END IF;
    rejected:=false;
    BEGIN
      UPDATE public.consignment_agreements SET agreed_deductions=-1 WHERE bike_id='10000000-0000-4000-8000-000000000003';
    EXCEPTION WHEN raise_exception THEN rejected:=true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'Negative deductions were accepted'; END IF;
    UPDATE public.bikes SET status='sold',sale_price=2000 WHERE id='10000000-0000-4000-8000-000000000003';
    rejected:=false;
    BEGIN
      UPDATE public.consignment_agreements SET paid_at=now(),payout_reference='' WHERE bike_id='10000000-0000-4000-8000-000000000003';
    EXCEPTION WHEN raise_exception THEN rejected:=true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'Payout without reference was accepted'; END IF;
    UPDATE public.consignment_agreements SET paid_at=now(),payout_reference='test' WHERE bike_id='10000000-0000-4000-8000-000000000003';
    IF (SELECT paid_amount FROM public.consignment_agreements WHERE bike_id='10000000-0000-4000-8000-000000000003') <> 1650 THEN RAISE EXCEPTION 'Incorrect payout amount'; END IF;
    rejected:=false;
    BEGIN
      UPDATE public.consignment_agreements SET commission_value=20 WHERE bike_id='10000000-0000-4000-8000-000000000003';
    EXCEPTION WHEN raise_exception THEN rejected:=true; END;
    IF NOT rejected THEN RAISE EXCEPTION 'Paid terms were editable'; END IF;
    RAISE SQLSTATE 'ZX001' USING MESSAGE='Tests passed; rollback fixture changes';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END $$;