// Books an OUTBOUND delivery with Cycle Courier Co: the shop (BPS) is the
// sender, the buying customer is the receiver.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { notifyLogistics } from '../_shared/email.ts';
import { cycleCourierFetch, extractCourierStatus, extractTrackingNumber, extractParty, friendlyCourierError } from '../_shared/cycle-courier.ts';
import { cycleCourierBikeType, cycleCourierPartExchange, extractPartExchangeReturn } from '../_shared/cycle-courier-part-exchange.ts';
import { logBikeActivity } from '../_shared/activity.ts';
import { assertTenantRow } from '../_shared/tenant.ts';
import { handoverAllowed } from '../_shared/handover.ts';
import { deliveryOverrideProfile } from '../_shared/delivery-override.ts';
import { saveCourierMovement } from '../_shared/courier-movement.ts';
import { demoBlock } from '../_shared/demo.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );

  try {
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Missing Authorization header' }, 401);
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData.user) return json({ error: 'Invalid or expired session' }, 401);

    const body = await req.json().catch(() => ({}));
    const bikeId = typeof body.bike_id === 'string' ? body.bike_id.trim() : '';
    try { await assertTenantRow(supabase, req, 'bikes', bikeId); } catch (e) { return new Response(JSON.stringify({ error: (e as Error).message }), { status: (e as { status?: number }).status ?? 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }); }
    { const demo = await demoBlock(supabase, 'bikes', bikeId, corsHeaders); if (demo) return demo; }
    if (!UUID_RE.test(bikeId)) return json({ error: 'A valid bike_id is required' }, 400);
    const partExchangeBikeId = typeof body.part_exchange_bike_id === 'string' ? body.part_exchange_bike_id.trim() : '';
    const partExchangeType = typeof body.part_exchange_type === 'string' ? body.part_exchange_type.trim() : '';
    if (partExchangeBikeId && !UUID_RE.test(partExchangeBikeId)) return json({ error: 'A valid part_exchange_bike_id is required' }, 400);
    if (partExchangeType.length > 50) return json({ error: 'The part-exchange bike type is invalid' }, 400);
    if (partExchangeBikeId) {
      try { await assertTenantRow(supabase, req, 'bikes', partExchangeBikeId); } catch (e) { return json({ error: (e as Error).message }, (e as { status?: number }).status ?? 403); }
    }

    const receiver = {
      name: String(body.receiver_name ?? '').trim(),
      email: String(body.receiver_email ?? '').trim(),
      phone: String(body.receiver_phone ?? '').trim(),
      street: String(body.receiver_street ?? '').trim(),
      city: String(body.receiver_city ?? '').trim(),
      postcode: String(body.receiver_postcode ?? '').trim(),
      country: String(body.receiver_country ?? 'UK').trim() || 'UK',
    };
    const instructions = String(body.delivery_instructions ?? '').trim();

    if (!receiver.name || !receiver.street || !receiver.city || !receiver.postcode) {
      return json({ error: 'Delivery name, street, city and postcode are required' }, 400);
    }

    const { data: bike, error: bikeError } = await supabase
      .from('bikes')
      .select('id, reference, make, model, frame_number, year, sale_price, asking_price, business_id, bike_type, is_electric, weight_kg')
      .eq('id', bikeId)
      .maybeSingle();
    if (bikeError) throw new Error(bikeError.message);
    if (!bike) return json({ error: 'Bike not found' }, 404);

    let partExchange: ReturnType<typeof cycleCourierPartExchange> = null;
    let partExchangeBike: any = null;
    if (partExchangeBikeId) {
      const [{ data: incoming, error: incomingError }, { data: saleLink, error: saleLinkError }] = await Promise.all([
        supabase.from('bikes')
          .select('id, business_id, make, model, bike_type, is_electric, weight_kg, purchase_price, acquired_via')
          .eq('id', partExchangeBikeId).maybeSingle(),
        supabase.from('invoices').select('id')
          .eq('bike_id', bikeId).eq('part_exchange_bike_id', partExchangeBikeId)
          .neq('status', 'cancelled').limit(1).maybeSingle(),
      ]);
      if (incomingError) throw new Error(incomingError.message);
      if (saleLinkError) throw new Error(saleLinkError.message);
      if (!incoming || incoming.business_id !== bike.business_id || !saleLink) {
        return json({ error: 'The part-exchange bike is not linked to this sale' }, 400);
      }
      partExchangeBike = incoming;
      partExchange = cycleCourierPartExchange(incoming, partExchangeType);
      if (!partExchange) {
        return json({ error: 'Choose a valid bike type for the part-exchange bike before booking its collection' }, 400);
      }
    }

    // Deferred workshop jobs must be done before handover, unless an owner/admin overrides with a reason.
    const { data: deferredJobs, error: jobsErr } = await supabase
      .from('jobs').select('id, title').eq('bike_id', bikeId).eq('type', 'workshop').eq('deferred', true)
      .not('status', 'in', '(complete,completed,cancelled)');
    if (jobsErr) throw new Error(`Could not check deferred jobs: ${jobsErr.message}`);
    if (deferredJobs?.length) {
      const overrideReason = String(body.override_reason ?? '').trim();
      const prof = await deliveryOverrideProfile(supabase, userData.user.id, bike.business_id);
      if (!handoverAllowed(deferredJobs.length, prof?.roles, overrideReason)) {
        const canOverride = prof?.roles.some((role: string) => role === 'admin' || role === 'owner');
        console.warn('Delivery blocked by deferred jobs', { bike_id: bikeId, jobs: deferredJobs.length, reason_supplied: !!overrideReason, manager: !!canOverride });
        return json({
          error: `Delivery blocked by ${deferredJobs.length} unfinished deferred job(s): ${deferredJobs.map((j: any) => j.title).join(', ')}. ${canOverride ? 'Enter an override reason to book anyway, or finish the jobs first.' : 'Only a Dealership Owner or Administrator can override this with a reason; ask one to book, or finish the jobs first.'}`,
          code: 'DEFERRED_JOBS_BLOCK_DELIVERY',
          deferred_jobs: deferredJobs,
        }, 409);
      }
      const { error: activityError } = await supabase.from('bike_activity').insert({
        bike_id: bikeId, business_id: (bike as any).business_id, kind: 'job', action: 'deferred_override',
        summary: `Delivery booked with ${deferredJobs.length} deferred job(s) outstanding`,
        detail: { reason: overrideReason, jobs: deferredJobs.map((j: any) => j.title) }, actor_id: prof!.id,
      });
      if (activityError) throw new Error('Could not record the delivery override. Please try again.');
    }

    // Record the delivery locally regardless — the courier call may fail.
    // The collection side is the dealer's own shop: Cycle Courier fills it in
    // from the address saved on their account, so we send no shop address.
    const { data: delivery, error: createError } = await saveCourierMovement(supabase, {
        bike_id: bikeId,
        direction: 'outbound',
        status: 'pending',
        business_id: (bike as any).business_id,
        // Shop side is filled in by Cycle Courier from the connected account.
        sender_name: '',
        sender_email: '',
        sender_phone: '',
        address_street: '',
        address_city: '',
        address_postcode: '',
        address_country: 'UK',

        receiver_name: receiver.name,
        receiver_email: receiver.email || null,
        receiver_phone: receiver.phone || null,
        receiver_street: receiver.street,
        receiver_city: receiver.city,
        receiver_postcode: receiver.postcode,
        receiver_country: receiver.country,
        delivery_instructions: instructions || null,
      });
    if (createError) throw new Error(createError.message);


    const courierBikeType = cycleCourierBikeType(bike);
    const orderPayload = {
      customerOrderNumber: bike.reference || bike.id,
      customer_side: 'sender',
      bikeQuantity: 1,
      receiver: {
        name: receiver.name,
        email: receiver.email,
        phone: receiver.phone,
        address: { street: receiver.street, city: receiver.city, zipCode: receiver.postcode, country: receiver.country },
      },
      bikes: [
        {
          brand: bike.make,
          model: bike.model,
          frameNumber: bike.frame_number || 'N/A',
          year: bike.year || new Date().getFullYear(),
          value: bike.sale_price || bike.asking_price || 1000,
          ...(courierBikeType ? { type_id: courierBikeType } : {}),
        },
      ],
      deliveryInstructions: instructions,
      requiresSignature: true,
      ...(partExchange ? { part_exchange: partExchange, isBikeSwap: true } : { isBikeSwap: false }),
    };


    let response: Response;
    try {
      response = await cycleCourierFetch(
        supabase as any,
        (bike as any).business_id,
        '/orders',
        { method: 'POST', body: JSON.stringify(orderPayload) },
      );
    } catch (e) {
      const message = (e as Error).message;
      await supabase
        .from('bike_collections')
        .update({ status: 'failed', error_message: message })
        .eq('id', delivery.id);
      return json({ error: message, delivery_id: delivery.id }, 400);
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Cycle Courier delivery request failed [${response.status}]: ${errorText}`);
      const message = friendlyCourierError(response.status, errorText);
      await supabase
        .from('bike_collections')
        .update({
          status: 'failed',
          error_message: message,
          retry_count: (delivery.retry_count ?? 0) + 1,
        })
        .eq('id', delivery.id);
      return json({ error: message, status: response.status, details: errorText }, response.status);
    }

    const responsePayload = await response.json();
    const responseData = responsePayload?.order ?? responsePayload?.data ?? responsePayload;
    const orderId = responseData?.id ?? responseData?.orderId ?? responseData?.order_id;
    const trackingNumber = extractTrackingNumber(responseData);
    const shopSide = extractParty(responseData, 'sender');
    const { error: deliverySaveError } = await supabase
      .from('bike_collections')
      .update({
        order_id: orderId,
        tracking_number: trackingNumber,
        status: responseData.status || 'scheduled',
        error_message: null,
        sender_name: shopSide.name ?? '',
        sender_email: shopSide.email ?? '',
        sender_phone: shopSide.phone ?? '',
        address_street: shopSide.street ?? '',
        address_city: shopSide.city ?? '',
        address_postcode: shopSide.postcode ?? '',
        address_country: shopSide.country ?? 'UK',
        scheduled_date: responseData.scheduledDate ?? responseData.scheduled_date ?? null,

      })
      .eq('id', delivery.id);
    if (deliverySaveError) throw new Error('The courier accepted the delivery, but its tracking could not be saved. Check the existing courier order before retrying.');


    await logBikeActivity(bikeId, {
      kind: 'logistics',
      action: 'booked',
      summary: `Delivery booked with Cycle Courier (${responseData.status || 'scheduled'})`,
      detail: { order_id: orderId ?? null, tracking_number: trackingNumber ?? null },
      actorLabel: 'Cycle Courier',
    });

    await notifyLogistics(supabase as any, bikeId, {
      direction: 'outbound',
      status: `booked (${responseData.status || 'scheduled'})`,
      trackingNumber,
      orderId,
    });

    let partExchangeCollectionId: string | null = null;
    let partExchangeOrderId: string | null = null;
    let partExchangeTrackingNumber: string | null = null;
    let partExchangeError: string | null = null;
    if (partExchangeBike) {
      const returnOrder = extractPartExchangeReturn(responsePayload);
      const returnOrderId = returnOrder?.id ?? returnOrder?.orderId ?? returnOrder?.order_id;
      if (!returnOrder || !returnOrderId) {
        partExchangeError = 'Delivery booked, but Cycle Courier did not return the linked part-exchange collection. Check its dashboard before retrying.';
        console.error('Cycle Courier part-exchange return missing', { orderId, partExchangeBikeId });
      } else {
        partExchangeOrderId = String(returnOrderId);
        partExchangeTrackingNumber = extractTrackingNumber(returnOrder);
        const returnSender = extractParty(returnOrder, 'sender');
        const returnReceiver = extractParty(returnOrder, 'receiver');
        const { data: returnCollection, error: returnError } = await saveCourierMovement(supabase, {
          bike_id: partExchangeBikeId,
          direction: 'inbound',
          status: extractCourierStatus(returnOrder) || 'scheduled',
          business_id: bike.business_id,
          order_id: partExchangeOrderId,
          tracking_number: partExchangeTrackingNumber,
          sender_name: returnSender.name ?? receiver.name,
          sender_email: returnSender.email ?? receiver.email ?? '',
          sender_phone: returnSender.phone ?? receiver.phone ?? '',
          address_street: returnSender.street ?? receiver.street,
          address_city: returnSender.city ?? receiver.city,
          address_postcode: returnSender.postcode ?? receiver.postcode,
          address_country: returnSender.country ?? receiver.country,
          receiver_name: returnReceiver.name ?? shopSide.name,
          receiver_email: returnReceiver.email ?? shopSide.email,
          receiver_phone: returnReceiver.phone ?? shopSide.phone,
          receiver_street: returnReceiver.street ?? shopSide.street,
          receiver_city: returnReceiver.city ?? shopSide.city,
          receiver_postcode: returnReceiver.postcode ?? shopSide.postcode,
          receiver_country: returnReceiver.country ?? shopSide.country,
          delivery_instructions: returnOrder.delivery_instructions ?? returnOrder.deliveryInstructions ?? null,
          scheduled_date: returnOrder.scheduledDate ?? returnOrder.scheduled_date ?? null,
          error_message: null,
        });
        if (returnError || !returnCollection) {
          partExchangeError = 'The courier booked both movements, but the return tracking could not be saved. Refresh logistics or contact support.';
          console.error('Failed to save part-exchange return:', returnError?.message);
        } else {
          partExchangeCollectionId = returnCollection.id;
          if (!['delivered', 'cancelled'].includes(returnCollection.status)) {
            await supabase.from('bikes').update({ status: 'awaiting_collection' }).eq('id', partExchangeBikeId).not('status', 'in', '(sold,collected,delivered)');
          }
          await logBikeActivity(partExchangeBikeId, {
            kind: 'logistics',
            action: 'part_exchange_collection_booked',
            summary: `Part-exchange collection booked with Cycle Courier (${extractCourierStatus(returnOrder) || 'scheduled'})`,
            detail: { order_id: partExchangeOrderId, tracking_number: partExchangeTrackingNumber, outbound_order_id: orderId ?? null },
            actorLabel: 'Cycle Courier',
          });
          await notifyLogistics(supabase as any, partExchangeBikeId, {
            direction: 'inbound',
            status: `part-exchange return booked (${extractCourierStatus(returnOrder) || 'scheduled'})`,
            trackingNumber: partExchangeTrackingNumber,
            orderId: partExchangeOrderId,
          });
        }
      }
    }

    return json({
      ok: true,
      delivery_id: delivery.id,
      order_id: orderId,
      tracking_number: trackingNumber,
      part_exchange_collection_id: partExchangeCollectionId,
      part_exchange_order_id: partExchangeOrderId,
      part_exchange_tracking_number: partExchangeTrackingNumber,
      part_exchange_error: partExchangeError,
    });
  } catch (e) {
    const message = (e as Error).message;
    console.error('create-delivery-order error', message);
    return json({ error: message }, 500);
  }
});
