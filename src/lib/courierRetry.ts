/** Retrying either leg of a linked part exchange must submit the same outbound order. */
export function deliveryRetryBody(collection: any, partExchangeBikeId?: string | null, reason?: string) {
  return {
    bike_id: collection.bike_id,
    receiver_name: collection.receiver_name, receiver_email: collection.receiver_email,
    receiver_phone: collection.receiver_phone, receiver_street: collection.receiver_street,
    receiver_city: collection.receiver_city, receiver_postcode: collection.receiver_postcode,
    receiver_country: collection.receiver_country, delivery_instructions: collection.delivery_instructions,
    override_reason: reason?.trim() || undefined,
    ...(partExchangeBikeId ? { part_exchange_bike_id: partExchangeBikeId } : {}),
  };
}

export async function resolveCourierRetry(client: any, collection: any, reason: string) {
  const outbound = collection.direction === 'outbound';
  const { data: sale, error } = await client.from('invoices').select('bike_id, part_exchange_bike_id')
    .eq(outbound ? 'bike_id' : 'part_exchange_bike_id', collection.bike_id).eq('type', 'sale')
    .neq('status', 'cancelled').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error('Could not check the linked sale. Please try again.');
  if (!outbound && !sale) return {
    functionName: 'create-collection-order', body: {
      bike_id: collection.bike_id, sender_name: collection.sender_name, sender_email: collection.sender_email,
      sender_phone: collection.sender_phone, address_street: collection.address_street,
      address_city: collection.address_city, address_postcode: collection.address_postcode,
      address_country: collection.address_country, delivery_instructions: collection.delivery_instructions,
    },
  };
  let delivery = collection;
  if (!outbound) {
    const { data, error: lookupError } = await client.from('bike_collections').select('*')
      .eq('bike_id', sale.bike_id).eq('direction', 'outbound')
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (lookupError || !data) throw new Error('Book the linked delivery from the sold bike’s Logistics section first.');
    if (['delivered', 'cancelled'].includes(data.status)) throw new Error('The linked delivery is already closed. Do not rebook it; check the existing courier order.');
    delivery = data;
  }
  let override = reason;
  if (!override.trim()) {
    const { data: request, error: requestError } = await client.from('bike_activity').select('detail')
      .eq('bike_id', delivery.bike_id).eq('action', 'delivery_retry_requested')
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (requestError) throw new Error('Could not read the saved booking request. Please enter an override reason and retry.');
    override = typeof request?.detail?.reason === 'string' ? request.detail.reason : '';
  }
  return { functionName: 'create-delivery-order', body: deliveryRetryBody(delivery, sale?.part_exchange_bike_id, override) };
}