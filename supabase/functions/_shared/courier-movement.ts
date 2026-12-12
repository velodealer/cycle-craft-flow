/** Save courier results onto an existing unbooked leg; never overwrite a closed movement. */
export async function saveCourierMovement(client: any, fields: any) {
  let existing: any = null;
  if (fields.order_id) {
    const result = await client.from('bike_collections').select('*').eq('bike_id', fields.bike_id)
      .eq('business_id', fields.business_id).eq('direction', fields.direction).eq('order_id', fields.order_id).maybeSingle();
    if (result.error) return result;
    existing = result.data;
    if (existing && ['delivered', 'cancelled'].includes(existing.status)) return { data: existing, error: null };
  }
  if (!existing) {
    const result = await client.from('bike_collections').select('*').eq('bike_id', fields.bike_id)
      .eq('business_id', fields.business_id).eq('direction', fields.direction).is('order_id', null)
      .in('status', ['pending', 'failed']).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (result.error) return result;
    existing = result.data;
  }
  const table = client.from('bike_collections');
  const write = existing ? table.update(fields).eq('id', existing.id).in('status', ['pending', 'failed', 'scheduled', 'created', 'driver_to_collection', 'collection_in_progress', 'collected', 'driver_to_delivery', 'in_transit']) : table.insert(fields);
  return await write.select('*').single();
}