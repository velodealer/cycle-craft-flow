import { preparationCosts } from './bike-total-cost.ts';
import { standardsKey, standardsSettings, handleFor, type StandardsBike } from './shopify-standards.ts';

export async function loadShopifyStandards(client: any, businessId: string) {
  const { data, error } = await client.from('app_settings').select('value').eq('key', standardsKey(businessId)).eq('business_id', businessId).maybeSingle();
  if (error) throw new Error(`Could not load Shopify standards: ${error.message}`);
  return standardsSettings(data?.value);
}
export async function loadShopifyCosts(client: any, businessId: string, bikeIds: string[]) {
  const all = async (table: string, fields: string) => {
    const rows: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await client.from(table).select(fields).eq('business_id', businessId).in('bike_id', bikeIds).order('id').range(from, from + 999);
      if (error) throw new Error(`Could not load ${table} for Shopify cost: ${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) return rows;
    }
  };
  const [parts, jobs, vat] = await Promise.all([
    all('parts', 'bike_id, cost_price, quantity, purchase_vat_treatment'), all('jobs', 'bike_id, actual_cost, estimated_cost'),
    client.from('app_settings').select('value').eq('key', `vat_registered:${businessId}`).eq('business_id', businessId).maybeSingle(),
  ]);
  if (vat.error) throw new Error(`Could not load VAT status: ${vat.error.message}`);
  return preparationCosts(parts, jobs, !(vat.data?.value === false || vat.data?.value === 'false'));
}
export async function reserveCsvHandle(client: any, bike: StandardsBike, title: string) {
  if (bike.shopify_handle) return bike.shopify_handle;
  const { data: listing, error } = await client.from('shopify_listings').select('product_id').eq('bike_id', bike.id).maybeSingle();
  if (error) throw new Error(`Could not check Shopify listing: ${error.message}`);
  if (listing?.product_id) throw new Error(`${bike.reference || bike.id}: sync this existing Shopify product or upload its Shopify export to save its handle first`);
  const { data, error: saveError } = await client.rpc('reserve_shopify_handle', { _bike_id: bike.id, _handle: handleFor(bike, title).slice(0, 255) });
  if (saveError || !data) throw new Error(`Could not save Shopify handle: ${saveError?.message ?? 'no handle returned'}`);
  return data as string;
}
