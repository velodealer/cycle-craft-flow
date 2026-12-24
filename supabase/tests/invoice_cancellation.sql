-- Every fixture and change rolls back at the end; no real invoice is cancelled.
DO $$
DECLARE biz uuid; actor uuid; other_actor uuid; mechanic uuid; bike uuid; inv uuid; px uuid; p uuid; paid uuid; result jsonb; blocked boolean;
BEGIN
 SELECT p.business_id,p.id INTO STRICT biz,actor FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id WHERE p.role='admin' AND p.deleted_at IS NULL AND b.status='active' LIMIT 1;
 SELECT id INTO STRICT other_actor FROM public.profiles WHERE business_id<>biz AND role='admin' AND deleted_at IS NULL LIMIT 1;
 SELECT p.id INTO STRICT mechanic FROM public.profiles p WHERE p.role='mechanic' AND p.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.staff_roles s WHERE s.profile_id=p.id AND s.role IN ('owner','admin')) LIMIT 1;
 BEGIN
   INSERT INTO public.bikes(make,model,status,business_id,sale_price,sold_at) VALUES('Cancellation test','Fixture','sold',biz,1500,now()) RETURNING id INTO bike;
   INSERT INTO public.invoices(invoice_number,bike_id,type,total,net,gross,status,business_id,deposit_received_at,deposit_amount) VALUES('CANCEL-ROLLBACK',bike,'sale',1500,1500,1500,'issued',biz,now(),200) RETURNING id INTO inv;
   blocked:=false;
   BEGIN PERFORM public.cancel_invoice_state(inv,other_actor,false); EXCEPTION WHEN raise_exception THEN blocked:=true; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Another dealership could cancel'; END IF;
   blocked:=false;
   BEGIN PERFORM public.cancel_invoice_state(inv,mechanic,false); EXCEPTION WHEN raise_exception THEN blocked:=true; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Mechanic could cancel'; END IF;
   result:=public.cancel_invoice_state(inv,actor,false);
   IF result->>'pending'<>'true' THEN RAISE EXCEPTION 'Pending state missing'; END IF;
   PERFORM set_config('app.invoice_cancellation','off',true);
   blocked:=false;
   BEGIN UPDATE public.invoices SET status='paid' WHERE id=inv; EXCEPTION WHEN raise_exception THEN blocked:=true; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Payment changed pending invoice'; END IF;
   blocked:=false;
   BEGIN UPDATE public.bikes SET status='delivered' WHERE id=bike; EXCEPTION WHEN raise_exception THEN blocked:=true; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Pending bike moved'; END IF;
   result:=public.cancel_invoice_state(inv,actor,true);
   PERFORM set_config('app.invoice_cancellation','off',true);
   IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=inv AND status='cancelled' AND deposit_amount=200) THEN RAISE EXCEPTION 'Invoice or deposit lost'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.bikes WHERE id=bike AND status='ready' AND sale_price IS NULL AND sold_at IS NULL) THEN RAISE EXCEPTION 'Stock not restored'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.bike_activity WHERE bike_id=bike AND action='invoice_cancelled' AND actor_id=actor) THEN RAISE EXCEPTION 'History missing'; END IF;
   result:=public.cancel_invoice_state(inv,actor,true);
   IF result->>'already_cancelled'<>'true' THEN RAISE EXCEPTION 'Retry not idempotent'; END IF;
   INSERT INTO public.invoices(invoice_number,type,total,net,gross,status,business_id,paid_at) VALUES('CANCEL-PAID','service',100,100,100,'paid',biz,now()) RETURNING id INTO paid;
   blocked:=false;
   BEGIN PERFORM public.cancel_invoice_state(paid,actor,false); EXCEPTION WHEN raise_exception THEN blocked:=true; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Paid invoice cancelled'; END IF;
   INSERT INTO public.invoices(invoice_number,bike_id,type,total,net,gross,status,business_id) VALUES('CANCEL-PX',bike,'sale',1500,1500,1500,'issued',biz) RETURNING id INTO inv;
   INSERT INTO public.bikes(make,model,status,business_id,part_exchange_invoice_id,acquired_via,purchase_price) VALUES('Cancellation incoming','Fixture','pending_intake',biz,inv,'part_exchange',500) RETURNING id INTO px;
   INSERT INTO public.parts(type,description,business_id,part_exchange_invoice_id,cost_price) VALUES('secondhand_bought','Cancellation incoming part',biz,inv,50) RETURNING id INTO p;
   UPDATE public.parts SET stock_status='sold' WHERE id=p;
   blocked:=false;
   BEGIN PERFORM public.cancel_invoice_state(inv,actor,false); EXCEPTION WHEN raise_exception THEN blocked:=true; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Sold incoming part accepted'; END IF;
   UPDATE public.parts SET stock_status='in_stock' WHERE id=p;
   INSERT INTO public.bike_collections(bike_id,business_id,direction,order_id,status,sender_name,sender_email,sender_phone,address_street,address_city,address_postcode) VALUES(bike,biz,'outbound','cancel-test-order','booked','Test sender','test@example.test','000000','Test street','Test city','TEST');
   blocked:=false;
   BEGIN PERFORM public.cancel_invoice_state(inv,actor,false); EXCEPTION WHEN raise_exception THEN blocked:=true; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Active courier accepted'; END IF;
   UPDATE public.bike_collections SET status='cancelled' WHERE bike_id=bike;
   PERFORM public.cancel_invoice_state(inv,actor,false);
   PERFORM set_config('app.invoice_cancellation','off',true);
   blocked:=false;
   BEGIN UPDATE public.bikes SET part_exchange_invoice_id=NULL WHERE id=px; EXCEPTION WHEN raise_exception THEN blocked:=true; END;
   IF NOT blocked THEN RAISE EXCEPTION 'Incoming bike unlinked during cancellation'; END IF;
   result:=public.cancel_invoice_state(inv,actor,true);
   IF result->>'returned_bikes'<>'1' OR result->>'returned_parts'<>'1' OR EXISTS(SELECT 1 FROM public.bikes WHERE id=px) OR EXISTS(SELECT 1 FROM public.parts WHERE id=p) THEN RAISE EXCEPTION 'Exchange stock not returned: %',result; END IF;
   RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback successful';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Invoice cancellation checks passed; all fixtures rolled back'; END;
END $$;

-- The same check for a part-sale invoice; also rolls back every write.
DO $$ DECLARE actor uuid; biz uuid; part uuid; inv uuid; r jsonb; BEGIN
 SELECT p.id,p.business_id INTO STRICT actor,biz FROM public.profiles p JOIN public.businesses b ON b.id=p.business_id WHERE p.role='admin' AND p.deleted_at IS NULL AND b.status='active' LIMIT 1;
 BEGIN
 INSERT INTO public.parts(type,description,business_id,stock_status,sale_price) VALUES('secondhand_bought','Cancellation outgoing part test',biz,'sold',150) RETURNING id INTO part;
 INSERT INTO public.invoices(invoice_number,part_id,type,total,net,gross,status,business_id) VALUES('CANCEL-PART',part,'part_sale',150,150,150,'issued',biz) RETURNING id INTO inv;
 PERFORM public.cancel_invoice_state(inv,actor,false); PERFORM public.cancel_invoice_state(inv,actor,true);
 IF NOT EXISTS(SELECT 1 FROM public.parts WHERE id=part AND stock_status='in_stock' AND sale_price IS NULL) OR NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=inv AND status='cancelled') THEN RAISE EXCEPTION 'Part-sale cancellation failed'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Part-sale cancellation passed; all test records rolled back'; END;
END $$;
