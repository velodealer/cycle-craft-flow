import { shopifyPreview, standardMetafields, handleFor, mergeTags, type ShopifyPreview, type StandardsBike } from './shopify-standards.ts';
import { loadShopifyStandards, loadShopifyCosts } from './shopify-data.ts';
import { channelPrice, loadChannelSettings } from './channel-price-loader.ts';
import { applyTitleAffixes } from './channel-pricing.ts';
import { finalEbayTitle } from './ebay-title.ts';
// Builds Shopify products from VeloDealer bikes and keeps the shopify_listings table in step.
import {
  shopifyGraphql,
  requireConnection,
  type Client,
  type ShopifySettings,
} from './shopify.ts';
import { loadFieldMap, renderFieldValue, loadBikeComponents, isPublishBlockingError } from './listing-template.ts';
import { effectiveListingImages } from './listing-images.ts';

export interface BikeRow extends StandardsBike {
  id: string;
  reference?: string | null;
  make: string;
  model: string;
  year?: number | null;
  size?: string | null;
  colour?: string | null;
  bike_type?: string | null;
  frame_material?: string | null;
  asking_price?: number | null;
  listing_description?: string | null;
  description?: string | null;
  condition?: string | null;
  accessories_included?: string | null;
  photos?: string[] | null;
  listing_photos?: string[] | null;
  frame_number?: string | null;
}

const PRODUCT_SET = `
mutation velodealerProductSet($input: ProductSetInput!, $identifier: ProductSetIdentifiers) {
  productSet(synchronous: true, input: $input, identifier: $identifier) {
    product {
      id
      handle
      onlineStoreUrl
      variants(first: 1) { nodes { id sku inventoryItem { id } } }
    }
    userErrors { field message }
  }
}`;

const INVENTORY_SET = `
mutation velodealerInventorySet($input: InventorySetQuantitiesInput!) {
  inventorySetQuantities(input: $input) {
    userErrors { field message }
  }
}`;

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function bikeTitle(bike: BikeRow): string {
  return [bike.make, bike.model, bike.year ? String(bike.year) : '', bike.size ? `(${bike.size})` : '']
    .filter(Boolean)
    .join(' ')
    .trim();
}

export function bikeDescriptionHtml(bike: BikeRow): string {
  const text = bike.listing_description || bike.description || '';
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
  // Shopify body = the bike's listing description only (no spec/condition list).
  return paragraphs;
}

export function bikeTags(bike: BikeRow): string[] {
  return [bike.make, bike.bike_type, bike.size ? `Size ${bike.size}` : '', bike.colour, bike.frame_material]
    .map((t) => String(t ?? '').trim())
    .filter(Boolean)
    .slice(0, 10);
}

export class ListingReadError extends Error {
  constructor(message: string) { super(message); this.name = 'ListingReadError'; }
}

/** Existing Shopify listing for a bike. null = never listed; throws if the read fails (never "not listed"). */
export async function loadShopifyListing(supabase: Client, bikeId: string): Promise<any | null> {
  const { data, error } = await supabase.from('shopify_listings').select('*').eq('bike_id', bikeId).maybeSingle();
  if (error) throw new ListingReadError(`Could not check the existing Shopify listing: ${error.message}`);
  return data ?? null;
}

/** The store used for a bike is always its own dealership's. */
async function bikeBusiness(supabase: Client, bikeId: string): Promise<string> {
  const { data, error } = await supabase.from('bikes').select('business_id').eq('id', bikeId).maybeSingle();
  if (error || !(data as any)?.business_id) throw new Error('Bike not found');
  return (data as any).business_id;
}

async function upsertListing(supabase: Client, bikeId: string, patch: Record<string, unknown>) {
  const { data: bikeRow, error: bikeErr } = await supabase
    .from('bikes')
    .select('business_id')
    .eq('id', bikeId)
    .maybeSingle();
  if (bikeErr) throw new Error(`Could not load bike for Shopify listing record: ${bikeErr.message}`);
  const { error } = await supabase
    .from('shopify_listings')
    .upsert(
      { bike_id: bikeId, business_id: (bikeRow as any)?.business_id ?? null, ...patch, updated_at: new Date().toISOString() },
      { onConflict: 'bike_id' },
    );
  // Losing product/variant ids here would make the next sync create a duplicate — fail loudly.
  if (error) throw new Error(`Shopify accepted the change, but VeloDealer could not save the listing record: ${error.message}`);
}

export async function setInventory(
  settings: ShopifySettings & { shop_domain: string; access_token: string },
  inventoryItemId: string,
  quantity: number,
) {
  if (!settings.location_id) return;
  const locationGid = settings.location_id.startsWith('gid://')
    ? settings.location_id
    : `gid://shopify/Location/${settings.location_id}`;
  const data = await shopifyGraphql(settings, INVENTORY_SET, {
    input: {
      name: 'available',
      reason: 'correction',
      ignoreCompareQuantity: true,
      quantities: [{ inventoryItemId, locationId: locationGid, quantity }],
    },
  });
  const errors = data?.inventorySetQuantities?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((e: any) => e.message).join('; '));
}

const METAFIELD_TYPES = new Set(['single_line_text_field', 'multi_line_text_field', 'number_integer', 'number_decimal', 'boolean']);

const DEFINITION_CREATE = `
mutation velodealerMetafieldDefinition($definition: MetafieldDefinitionInput!) {
  metafieldDefinitionCreate(definition: $definition) {
    createdDefinition { id }
    userErrors { field message code }
  }
}`;

function coerce(type: string, value: string): string | null {
  if (type === 'boolean') {
    const v = value.toLowerCase();
    if (['yes', 'true', '1'].includes(v)) return 'true';
    if (['no', 'false', '0'].includes(v)) return 'false';
    return null;
  }
  if (type === 'number_integer') {
    const n = parseInt(value.replace(/[^0-9-]/g, ''), 10);
    return Number.isFinite(n) ? String(n) : null;
  }
  if (type === 'number_decimal') {
    const n = parseFloat(value.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? String(n) : null;
  }
  if (type === 'single_line_text_field') return value.replace(/\s*\n\s*/g, ' ').slice(0, 255);
  return value;
}

/** Renders the dealer's Shopify metafield mapping for a bike and ensures definitions exist. */
async function buildMetafields(
  supabase: Client,
  settings: ShopifySettings & { shop_domain: string; access_token: string },
  bikeId: string,
  standards?: ShopifyPreview,
): Promise<{ metafields: any[]; warnings: string[] }> {
  const warnings: string[] = [];
  try {
    const { data: full, error: fullErr } = await supabase.from('bikes').select('*').eq('id', bikeId).maybeSingle();
    if (fullErr) throw new ListingReadError(`Could not load bike for Shopify metafields: ${fullErr.message}`);
    if (!full) return { metafields: [], warnings };
    const map = await loadFieldMap(supabase, 'shopify', (full as any).business_id);
    const rows = Array.isArray(map) ? map : [];

    const comps = await loadBikeComponents(supabase, bikeId);
    const metafields: any[] = [];
    for (const r of rows) {
      const [namespace, ...rest] = String(r?.key ?? '').split('.');
      const key = rest.join('.');
      const type = METAFIELD_TYPES.has(r?.type) ? r.type : 'single_line_text_field';
      if (!namespace || !key) continue;
      const standardBike = standards ? { ...full, make: standards.brand, condition: standards.condition, frame_material: standards.material } : full;
      const raw = renderFieldValue(String(r?.value ?? ''), standardBike, comps);
      if (!raw) continue;
      const value = coerce(type, raw);
      if (value == null) { warnings.push(`${r.key}: "${raw}" isn't a valid ${type}`); continue; }
      metafields.push({ namespace, key, type, value });
    }
    if (standards) {
      for (const [field, raw] of Object.entries(standardMetafields(standards, full))) {
        const [namespace, key] = field.split('.');
        const index = metafields.findIndex(m => m.namespace === namespace && m.key === key);
        const type = field === 'custom.brand_new_bike_' ? 'boolean' : 'single_line_text_field';
        const m = { namespace, key, type, value: type === 'boolean' ? raw.toLowerCase() : raw };
        if (index >= 0) metafields[index] = m; else metafields.push(m);
      }
    }
    for (const m of metafields) {
      try {
        const d = await shopifyGraphql(settings, DEFINITION_CREATE, {
          definition: {
            name: m.key.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
            namespace: m.namespace, key: m.key, type: m.type, ownerType: 'PRODUCT',
          },
        });
        const errs = d?.metafieldDefinitionCreate?.userErrors ?? [];
        const real = errs.filter((e: any) => e.code !== 'TAKEN');
        if (real.length) warnings.push(`${m.namespace}.${m.key}: ${real.map((e: any) => e.message).join('; ')}`);
      } catch (e) {
        console.error('Metafield definition failed:', (e as Error).message);
      }
    }
    return { metafields, warnings };
  } catch (e) {
    if (standards || isPublishBlockingError(e) || e instanceof ListingReadError) throw e; // failed data load must stop the publish
    warnings.push(`Metafield mapping failed: ${(e as Error).message}`);
    return { metafields: [], warnings };
  }
}

/** Creates or updates the Shopify product for a bike. quantity 1 = for sale, 0 = sold out. */
export async function pushBikeToShopify(
  supabase: Client,
  bike: BikeRow,
  quantity: number,
): Promise<{ productId: string; url: string | null }> {
  const listing = await loadShopifyListing(supabase, bike.id);
  let existingProductId = (listing as any)?.product_id as string | undefined;

  const images = effectiveListingImages(bike).slice(0, 10);
  const { data: bizRow, error: bizErr } = await supabase.from('bikes').select('*').eq('id', bike.id).maybeSingle();
  if (bizErr || !(bizRow as any)?.business_id) throw new Error('Bike not found');
  const businessId = (bizRow as any).business_id;
  bike = bizRow as BikeRow;
  const settings = await requireConnection(supabase, businessId);
  if ((bizRow as any).is_demo) throw new Error('Demo bikes cannot be sent to Shopify');
  const price = await channelPrice(supabase, businessId, 'shopify', bike.asking_price);
  const titleAffix = (await loadChannelSettings(supabase, businessId)).affixes.shopify;

  // Same smart title as eBay: the dealer's title template, or the bike's custom title.
  const [{ data: fmtRows, error: fmtErr }, { data: ex }] = await Promise.all([
    supabase.from('listing_templates').select('title_format, business_id').eq('platform', 'ebay'),
    supabase.from('ebay_listings').select('title_override').eq('bike_id', bike.id).maybeSingle(),
  ]);
  if (fmtErr) throw new Error(`Could not load the listing title format: ${fmtErr.message}`);
  const fmtRowsList = (fmtRows ?? []) as any[];
  const titleFormat = (fmtRowsList.find((r) => r.business_id === businessId) ?? fmtRowsList.find((r) => !r.business_id))?.title_format ?? null;
  const baseTitle = finalEbayTitle(bike, titleFormat, (ex as any)?.title_override);

  const standards = await loadShopifyStandards(supabase, businessId);
  const [costs, parts] = await Promise.all([
    standards.cost_basis === 'total' ? loadShopifyCosts(supabase, businessId, [bike.id]) : Promise.resolve({} as Record<string, { partsCost: number; jobsCost: number }>),
    standards.enabled ? loadBikeComponents(supabase, bike.id) : Promise.resolve([]),
  ]);
  const productTitle = applyTitleAffixes(baseTitle, titleAffix, 255);
  const preview = shopifyPreview(bike, parts, productTitle, standards, costs[bike.id]);
  const { metafields, warnings } = await buildMetafields(supabase, settings, bike.id, standards.enabled ? preview : undefined);
  warnings.push(...preview.warnings);
  let remote: any = null;
  if (existingProductId) {
    const d = await shopifyGraphql(settings, `query ($id: ID!) { product(id: $id) { id handle tags variants(first: 1) { nodes { id sku } } } }`, { id: existingProductId });
    remote = d.product;
    if (!remote) throw new Error('The existing Shopify product could not be found; check it before syncing.');
  } else if (bike.shopify_handle) {
    const d = await shopifyGraphql(settings, `query ($handle: String!) { productByHandle(handle: $handle) { id handle tags variants(first: 1) { nodes { id sku } } } }`, { handle: bike.shopify_handle });
    remote = d.productByHandle;
    if (remote) existingProductId = remote.id;
  }
  const nextTags = standards.enabled ? preview.tags : bikeTags(bike);
  // shortcut: older listings did not record tag ownership; recognise the prior generated tags from this bike on first sync.
  const previousTags = (listing as any)?.managed_tags ?? bikeTags(bike);
  const tags = remote ? mergeTags(remote.tags ?? [], previousTags, nextTags) : nextTags;
  let handle = bike.shopify_handle || remote?.handle || handleFor(bike, productTitle).slice(0, 255);
  if (!bike.shopify_handle) {
    const { error } = await supabase.from('bikes').update({ shopify_handle: handle }).eq('id', bike.id).eq('business_id', businessId).is('shopify_handle', null);
    if (error) throw new Error(`Could not reserve Shopify handle: ${error.message}`);
    const { data: saved, error: readError } = await supabase.from('bikes').select('shopify_handle').eq('id', bike.id).eq('business_id', businessId).single();
    if (readError || !saved?.shopify_handle) throw new Error('Could not read the reserved Shopify handle');
    handle = saved.shopify_handle;
  }
  let category: string | undefined;
  if (standards.enabled) {
    const d = await shopifyGraphql(settings, `query { taxonomy { categories(first: 100, search: "Bicycles") { nodes { id fullName } } } }`, {});
    const categories = d.taxonomy?.categories?.nodes ?? [];
    category = categories.find((c: any) => c.fullName === preview.category)?.id;
    if (!category) {
      category = categories.find((c: any) => c.fullName === 'Sporting Goods > Outdoor Recreation > Cycling > Bicycles')?.id;
      warnings.push(`Shopify taxonomy does not provide ${preview.category}; using the Bicycles category where available`);
    }
  }

  const input: Record<string, unknown> = {
    title: productTitle,
    handle,
    descriptionHtml: bikeDescriptionHtml(bike),
    productType: standards.enabled ? preview.type : settings.product_type || 'Bicycle',
    vendor: standards.enabled ? preview.brand : settings.vendor || bike.make,
    tags,
    status: 'ACTIVE',
    variants: [
      {
        ...((listing as any)?.variant_id || remote?.variants?.nodes?.[0]?.id ? { id: (listing as any)?.variant_id || remote?.variants?.nodes?.[0]?.id } : {}),
        price: price != null ? String(price) : '0',
        sku: bike.reference || bike.id,
        inventoryItem: { tracked: true, ...(preview.cost ? { cost: preview.cost } : {}) },
        inventoryPolicy: 'DENY',
      },
    ],
  };
  if (category) input.category = category;
  if (metafields.length) input.metafields = metafields;
  const identifier = existingProductId ? { id: existingProductId } : { handle };
  // productSet synchronises this complete ordered list on both create and update.
  input.files = images.map((src) => ({ originalSource: src, contentType: 'IMAGE' }));

  let data = await shopifyGraphql(settings, PRODUCT_SET, { input, identifier });
  let errors = data?.productSet?.userErrors ?? [];
  if (!standards.enabled && errors.length && metafields.length && errors.some((e: any) => JSON.stringify(e.field ?? '').includes('metafields'))) {
    warnings.push(`Metafields skipped: ${errors.map((e: any) => e.message).join('; ')}`);
    delete input.metafields;
    data = await shopifyGraphql(settings, PRODUCT_SET, { input, identifier });
    errors = data?.productSet?.userErrors ?? [];
  }
  if (errors.length) throw new Error(errors.map((e: any) => e.message).join('; '));

  const product = data.productSet.product;
  if (!product?.id) throw new Error('Shopify returned no product ID');
  const variant = product?.variants?.nodes?.[0];
  const inventoryItemId = variant?.inventoryItem?.id as string | undefined;

  if (inventoryItemId) {
    try {
      await setInventory(settings, inventoryItemId, quantity);
    } catch (e) {
      console.error('Shopify inventory update failed:', (e as Error).message);
    }
  }

  const adminUrl = `https://${settings.shop_domain}/admin/products/${String(product.id).split('/').pop()}`;

  await upsertListing(supabase, bike.id, {
    shop_domain: settings.shop_domain,
    product_id: product.id,
    managed_tags: nextTags,
    variant_id: variant?.id ?? null,
    inventory_item_id: inventoryItemId ?? null,
    location_id: settings.location_id ?? null,
    product_url: product.onlineStoreUrl ?? adminUrl,
    status: quantity > 0 ? 'listed' : 'sold_out',
    quantity,
    last_synced_at: new Date().toISOString(),
    last_error: warnings.length ? `Listed, with warnings: ${warnings.join(' | ')}`.slice(0, 500) : null,
  });

  if (product.handle && product.handle !== handle) {
    const { error } = await supabase.from('bikes').update({ shopify_handle: product.handle }).eq('id', bike.id).eq('business_id', businessId).eq('shopify_handle', handle);
    if (error) throw new Error(`Shopify accepted the product but its handle could not be saved: ${error.message}`);
  }
  return { productId: product.id, url: product.onlineStoreUrl ?? adminUrl };
}

/** Leaves the product active but sets its stock to zero (sold elsewhere). */
export async function markBikeSoldOut(supabase: Client, bikeId: string): Promise<boolean> {
  const listing = await loadShopifyListing(supabase, bikeId);
  if (!listing || !(listing as any).inventory_item_id) return false;

  const settings = await requireConnection(supabase, await bikeBusiness(supabase, bikeId));
  await setInventory(settings, (listing as any).inventory_item_id, 0);
  await upsertListing(supabase, bikeId, {
    status: 'sold_out',
    quantity: 0,
    last_synced_at: new Date().toISOString(),
    last_error: null,
  });
  return true;
}

/** Removes the product from Shopify entirely (manual "Remove listing"). */
export async function deleteShopifyProduct(supabase: Client, bikeId: string): Promise<boolean> {
  const listing = await loadShopifyListing(supabase, bikeId);
  const productId = (listing as any)?.product_id as string | undefined;
  if (!productId) return false;

  const settings = await requireConnection(supabase, await bikeBusiness(supabase, bikeId));
  const data = await shopifyGraphql(
    settings,
    `mutation velodealerProductDelete($input: ProductDeleteInput!) {
      productDelete(input: $input) { deletedProductId userErrors { field message } }
    }`,
    { input: { id: productId } },
  );
  const errors = data?.productDelete?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((e: any) => e.message).join('; '));

  const { error: delErr } = await supabase.from('shopify_listings').delete().eq('bike_id', bikeId);
  if (delErr) throw new Error(`Shopify product removed, but the listing record could not be cleared: ${delErr.message}`);
  return true;
}

/** Records a failure against the bike's listing without throwing. */
export async function recordListingError(supabase: Client, bikeId: string, message: string) {
  try {
    await upsertListing(supabase, bikeId, { last_error: message.slice(0, 500) });
  } catch (e) {
    console.error('Could not record Shopify listing error:', (e as Error).message); // deliberate: already on an error path
  }
}
