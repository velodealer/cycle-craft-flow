CREATE OR REPLACE FUNCTION public.derive_consignment_cost_price() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public, pg_temp AS $$
DECLARE _type text; _commission numeric; _parts numeric; _components numeric; _labour numeric;
BEGIN
 IF NEW.source<>'customer_consignment' THEN RETURN NEW; END IF;
 SELECT a.commission_type,a.commission_value INTO _type,_commission FROM public.consignment_agreements a WHERE a.bike_id=NEW.id AND a.business_id=NEW.business_id AND a.owner_id=NEW.external_owner_id;
 SELECT coalesce(sum(p.cost_price*coalesce(p.quantity,1)),0) INTO _parts FROM public.parts p WHERE p.bike_id=NEW.id AND p.business_id=NEW.business_id;
 SELECT coalesce(sum(c.cost_price),0) INTO _components FROM public.bike_component_costs c WHERE c.bike_id=NEW.id AND c.business_id=NEW.business_id;
 _parts:=_parts+_components;
 SELECT coalesce(sum(coalesce(j.actual_cost,j.estimated_cost,0)),0) INTO _labour FROM public.jobs j WHERE j.bike_id=NEW.id AND j.business_id=NEW.business_id;
 NEW.purchase_price:=public.consignment_cost_price(NEW.asking_price,_type,_commission,_parts,_labour,NEW.collection_cost,NEW.delivery_cost);
 NEW.purchase_cost:=NEW.purchase_price;
 NEW.purchase_price_from_components:=false;
 NEW.component_parts_cost:=round(_components,2);
 RETURN NEW;
END;
$$;