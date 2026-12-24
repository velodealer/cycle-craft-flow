import { shopifyPreview, standardMetafields, isNewCondition, costHeaders, inventoryHeaders, type ShopifyPreview } from '../../supabase/functions/_shared/shopify-standards';
import { loadShopifyStandards, loadShopifyCosts, reserveCsvHandle } from '../../supabase/functions/_shared/shopify-data';
import { ebayConditionId } from '../../supabase/functions/_shared/ebay-condition';
import { metafieldOf, isShopifyListField, resolveSource, partText, type ShopifyCsvTemplate } from '@/lib/shopifyTemplate';
import { supabase } from '@/integrations/supabase/client';
import { fetchBikeComponents } from '../../supabase/functions/_shared/bike-components';
import { renderTemplate } from '@/lib/listingTemplate';
import { effectiveListingImages } from '@/lib/listingImages';
import { applyChannelMarkup, applyTitleAffixes, type MarkupRule, type TitleAffix } from '@/lib/channelPricing';
import { finalEbayTitle } from '@/lib/ebayTitle';
import { neutraliseFormula } from '@/lib/csvSafe';
import { isBikeInStock } from '@/lib/bikeStockFilter';

export type CsvChannel = 'ebay' | 'shopify';

/** Quotes a value for CSV (commas, quotes and line breaks are safe). */
export function csvCell(v: unknown): string {
  if (v == null) return '';
  const s = typeof v === 'number' ? String(v) : neutraliseFormula(String(v));
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows: unknown[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const txt = (v: unknown) => (v == null ? '' : String(v).trim());
// Same smart title as the live listings: dealer's title template, or the bike's custom title.
const title = (b: any, fmt: string | null, overrides: Map<string, string>) =>
  finalEbayTitle(b, fmt, overrides.get(b.id) ?? null);
const sv = (b: any, ...keys: string[]) => {
  const v = b?.spec_values && typeof b.spec_values === 'object' ? b.spec_values : {};
  for (const k of keys) { const x = v[k]; const t = typeof x === 'object' && x ? (x.value ?? x.label ?? '') : x; if (txt(t)) return txt(t); }
  return '';
};
const specList = (b: any): [string, unknown][] => Object.entries(b?.spec_values && typeof b.spec_values === 'object' ? b.spec_values : {})
  .map(([k, x]: [string, any]): [string, string] => [k.replace(/_/g, ' '), txt(typeof x === 'object' && x ? (x.value ?? x.label ?? '') : x)])
  .filter(([, v]) => v);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function partsHtml(components: any[]): string {
  const rows = components
    .map((c) => {
      const name = [c.brand ?? c.component?.brand, c.model ?? c.component?.model].map(txt).filter(Boolean).join(' ');
      const slot = txt(c.slot).replace(/_/g, ' ');
      return name ? `<li><strong>${slot}:</strong> ${name}</li>` : '';
    })
    .filter(Boolean);
  return rows.length ? `<h3>Specification</h3><ul>${rows.join('')}</ul>` : '';
}

function fallbackHtml(b: any, components: any[], bikeTitle: string): string {
  const facts: [string, unknown][] = [
    ['Make', b.make], ['Model', b.model], ['Year', b.year], ['Size', b.size], ['Colour', b.colour],
    ['Frame material', b.frame_material], ['Bike type', b.bike_type], ['Weight (kg)', b.weight_kg],
    ['Condition', b.condition], ['Accessories', b.has_accessories ? b.accessories_included : ''], ['Reference', b.reference],
    ...specList(b),
  ];
  const list = facts.filter(([, v]) => txt(v)).map(([k, v]) => `<li><strong>${k}:</strong> ${txt(v)}</li>`).join('');
  const notes = txt(b.condition_notes) ? `<h3>Condition</h3><p>${txt(b.condition_notes)}</p>` : '';
  return `<h2>${bikeTitle}</h2>${txt(b.description) ? `<p>${txt(b.description)}</p>` : ''}<ul>${list}</ul>${partsHtml(components)}${notes}`;
}

const label = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Every spec value and fitted part on a bike, as label -> value. */
function specColumns(b: any, parts: any[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const [k, v] of specList(b)) m.set(label(k), txt(v));
  for (const c of parts) { const v = partText(c); const slot = label(txt(c.slot)); if (v && slot && !m.has(slot)) m.set(slot, v); }
  return m;
}
const METAFIELD_TYPES = new Set(['single_line_text_field', 'multi_line_text_field', 'number_integer', 'number_decimal', 'boolean']);
function coerce(type: string, value: string): string {
  if (type === 'boolean') { const v = value.toLowerCase(); return ['yes', 'true', '1'].includes(v) ? 'TRUE' : ['no', 'false', '0'].includes(v) ? 'FALSE' : ''; }
  if (type === 'number_integer') { const n = parseInt(value.replace(/[^0-9-]/g, ''), 10); return Number.isFinite(n) ? String(n) : ''; }
  if (type === 'number_decimal') { const n = parseFloat(value.replace(/[^0-9.-]/g, '')); return Number.isFinite(n) ? String(n) : ''; }
  if (type === 'single_line_text_field') return value.replace(/\s*\n\s*/g, ' ').slice(0, 255);
  return value;
}
const plain = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').trim();

export interface CsvResult { csv: string; filename: string; warnings: string[]; preview: ShopifyPreview[]; inventory?: { csv: string; filename: string; location: string; quantity: number } }

export async function buildListingCsv(channel: CsvChannel, bikeIds: string[], markup: MarkupRule, affix?: TitleAffix, shopifyTemplate?: ShopifyCsvTemplate | null): Promise<CsvResult> {
  if (!bikeIds.length) throw new Error('Choose at least one bike to export.');
  const [{ data: bikes, error }, { data: tplData }, { data: fmtData }, { data: exData, error: exError }] = await Promise.all([
    supabase.from('bikes').select('*').in('id', bikeIds),
    supabase.from('listing_templates' as any).select('*').eq('platform', channel),
    supabase.from('listing_templates' as any).select('title_format, business_id').eq('platform', 'ebay'),
    supabase.from('ebay_listings' as any).select('bike_id, title_override, condition').in('bike_id', bikeIds),
  ]);
  if (error) throw new Error(`Could not load bikes: ${error.message}`);
  if (exError) throw new Error(`Could not load eBay listing details: ${exError.message}`);
  const tplRows = ((tplData as any[]) ?? []);
  const bizId = (bikes as any[])?.[0]?.business_id;
  const tpl = tplRows.find((r) => r.business_id === bizId) || tplRows.find((r) => !r.business_id) || null;
  const fmtRows = ((fmtData as any[]) ?? []);
  const titleFormat = (fmtRows.find((r) => r.business_id === bizId) ?? fmtRows.find((r) => !r.business_id))?.title_format ?? null;
  const titleOverrides = new Map<string, string>(
    ((exData as any[]) ?? []).filter((r) => r.title_override).map((r) => [r.bike_id, r.title_override]),
  );
  const warnings: string[] = [];
  const list = (bikes as any[]) ?? [];
  if (!list.length || list.some(b => b.business_id !== bizId)) throw new Error('Choose bikes from your own dealership.');
  if (list.some(b => b.is_demo)) throw new Error('Demo bikes cannot be exported.');
  const withParts = await Promise.all(list.map(async (b) => ({ b, parts: await fetchBikeComponents(supabase as any, b.id) })));
  const preview: ShopifyPreview[] = [];

  const describe = (b: any, parts: any[]) => {
    const body = (tpl as any)?.body as string | undefined;
    return body ? renderTemplate(body, b, parts, 'html') : fallbackHtml(b, parts, title(b, titleFormat, titleOverrides));
  };
  // Shopify CSV body: the bike's listing description only (same as the live Shopify listing). Falls back to the template/fallback when no listing description.
  const describeShopify = (b: any, parts: any[]) => {
    const text = txt(b.listing_description);
    if (text) {
      const paras = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
        .map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')}</p>`).join('');
      return paras;
    }
    return describe(b, parts);
  };
  for (const { b } of withParts) {
    const miss = [!b.asking_price && 'price', !effectiveListingImages(b).length && 'photos', !txt(b.bike_type) && 'bike type'].filter(Boolean);
    if (miss.length) warnings.push(`${b.reference || `${b.make} ${b.model}`}: no ${miss.join(', ')}`);
  }

  let ebayAccountCondition: string | null = null;
  if (channel === 'ebay') {
    const { data, error: settingsError } = await supabase.rpc('get_integration_settings', { _name: 'ebay' });
    if (settingsError) throw new Error(`Could not load eBay condition: ${settingsError.message}`);
    ebayAccountCondition = (data as any)?.settings?.condition ?? (data as any)?.condition ?? null;
  }
  const rows: unknown[][] = [];
  let inventory: CsvResult['inventory'];
  if (channel === 'shopify') {
    const settings = await loadShopifyStandards(supabase, bizId);
    const quantity = settings.stock_quantity ?? 1;
    const inventoryRows: unknown[][] = [['Handle', 'Title', 'Option1 Name', 'Option1 Value', 'Option2 Name', 'Option2 Value', 'Option3 Name', 'Option3 Value', 'SKU', settings.inventory_location]];
    const { data: allowed, error: roleError } = await supabase.rpc('has_any_role', { roles: ['admin', 'owner', 'accountant'] });
    if (roleError) throw new Error('Could not check permission to export cost.');
    const showCost = allowed === true;
    const costs = showCost && settings.cost_basis === 'total' ? await loadShopifyCosts(supabase, bizId, bikeIds) : {};
    const defaultHeaders = ['Handle', 'Title', 'Body (HTML)', 'Vendor', 'Product Category', 'Type', 'Tags', 'Published', 'Option1 Name', 'Option1 Value',
      'Variant SKU', 'Variant Grams', 'Variant Inventory Tracker', 'Variant Inventory Qty', 'Variant Inventory Policy', 'Variant Fulfillment Service',
      'Variant Price', 'Variant Compare At Price', 'Variant Requires Shipping', 'Variant Taxable', 'Image Src', 'Image Position', 'Image Alt Text',
      'SEO Title', 'SEO Description', 'Status', 'Google Shopping / Google Product Category', 'Google Shopping / Condition'];
    const uploaded = !!shopifyTemplate?.headers?.length;
    const mapped = (Array.isArray((tpl as any)?.field_map) ? (tpl as any).field_map : [])
      .map((r: any) => { const [ns, ...rest] = String(r?.key ?? '').split('.'); return { ns, key: rest.join('.'), type: METAFIELD_TYPES.has(r?.type) ? r.type : 'single_line_text_field', value: String(r?.value ?? '') }; })
      .filter((r: any) => r.ns && r.key);
    const H = inventoryHeaders(costHeaders(uploaded ? shopifyTemplate!.headers : defaultHeaders, showCost));
    const specs = withParts.map(({ b, parts }) => specColumns(b, parts));
    const specLabels = [...new Set(specs.flatMap(m => [...m.keys()]))];
    if (!uploaded) {
      for (const r of mapped) H.push(`${label(r.key)} (product.metafields.${r.ns}.${r.key})`);
      const used = new Set(mapped.map((r: any) => `${r.ns}.${r.key}`));
      for (const l of specLabels) if (!used.has(`specs.${slug(l).replace(/-/g, '_')}`)) H.push(`${l} (product.metafields.specs.${slug(l).replace(/-/g, '_')})`);
    }
    if (settings.enabled) {
      for (const [k, name] of Object.entries({ 'custom.brand': 'Brand', 'custom.condition': 'Condition', 'custom.material': 'Material', 'custom.brand_new_bike_': 'Brand new bike?' }))
        if (!H.some(h => { const m = metafieldOf(h); return m && `${m.ns}.${m.key}` === k; })) H.push(`${name} (product.metafields.${k})`);
    }
    rows.push(H);
    for (const [i, { b, parts }] of withParts.entries()) {
      const t = applyTitleAffixes(title(b, titleFormat, titleOverrides), affix, 255);
      const p = shopifyPreview(b, parts, t, settings, costs[b.id], showCost);
      const missing = [!b.asking_price && 'Price is blank', !effectiveListingImages(b).length && 'Listing photos are blank'].filter(Boolean) as string[];
      p.warnings.push(...missing);
      preview.push(p);
      warnings.push(...p.warnings.map(w => `${p.reference}: ${w}`));
      const handle = await reserveCsvHandle(supabase, b, t);
      const imgs = effectiveListingImages(b), price = applyChannelMarkup(b.asking_price, markup), html = describeShopify(b, parts);
      const stock = isBikeInStock(b) ? quantity : 0;
      inventoryRows.push([handle, t, 'Size', txt(b.size) || 'Default Title', '', '', '', '', b.reference || b.id, stock]);
      const std: Record<string, unknown> = {
        'handle': handle, 'title': t, 'body (html)': html, 'vendor': p.brand, 'product category': p.category,
        'type': p.type, 'tags': p.tags.join(', '), 'cost per item': p.cost ?? '', 'published': 'TRUE', 'option1 name': 'Size', 'option1 value': txt(b.size) || 'Default Title',
        'variant sku': b.reference || b.id, 'variant grams': b.weight_kg ? Math.round(Number(b.weight_kg) * 1000) : '', 'variant inventory tracker': 'shopify',
        'variant inventory qty': stock, 'variant inventory policy': 'deny', 'variant fulfillment service': 'manual', 'variant price': price ?? '',
        'variant requires shipping': 'TRUE', 'variant taxable': 'TRUE', 'variant weight unit': 'kg', 'image src': imgs[0] ?? '', 'image position': imgs[0] ? 1 : '',
        'image alt text': imgs[0] ? t : '', 'gift card': 'FALSE', 'seo title': t.slice(0, 70), 'seo description': plain(html).replace(/\s+/g, ' ').slice(0, 320),
        'google shopping / google product category': p.category, 'google shopping / gender': txt(b.gender) ? (/women|female|lad/i.test(b.gender) ? 'female' : /men|male/i.test(b.gender) ? 'male' : 'unisex') : 'unisex',
        'google shopping / age group': 'adult', 'google shopping / condition': isNewCondition(b.condition) ? 'new' : 'used', 'google shopping / custom product': 'TRUE',
        'included / united kingdom': 'TRUE', 'price / united kingdom': price ?? '', 'status': price ? 'active' : 'draft',
      };
      const mfValues: Record<string, string> = {};
      if (!uploaded) {
        const standardBike = settings.enabled ? { ...b, make: p.brand, condition: p.condition, frame_material: p.material } : b;
        for (const r of mapped) { const raw = plain(renderTemplate(r.value, standardBike, parts)); mfValues[`${r.ns}.${r.key}`] = raw ? coerce(r.type, raw) : ''; }
        for (const l of specLabels) { const k = `specs.${slug(l).replace(/-/g, '_')}`; if (!(k in mfValues)) mfValues[k] = specs[i].get(l) ?? ''; }
      }
      if (settings.enabled) Object.assign(mfValues, standardMetafields(p, b));
      rows.push(H.map(h => {
        const mf = metafieldOf(h);
        if (mf) {
          if (isShopifyListField(h)) return '';
          const k = `${mf.ns}.${mf.key}`;
          if (k in mfValues) return mfValues[k];
          return plain(resolveSource(shopifyTemplate?.mapping?.[h] ?? '', b, parts, settings.enabled));
        }
        return std[h.trim().toLowerCase()] ?? '';
      }));
      imgs.slice(1).forEach((src, n) => rows.push(H.map(h => {
        const k = h.trim().toLowerCase();
        return k === 'handle' ? handle : k === 'image src' ? src : k === 'image position' ? n + 2 : k === 'image alt text' ? t : '';
      })));
    }
    if (settings.inventory_location) inventory = { csv: toCsv(inventoryRows), filename: `velodealer-shopify-inventory-${new Date().toISOString().slice(0, 10)}.csv`, location: settings.inventory_location, quantity };
  } else {
    rows.push(['*Action(SiteID=UK|Country=GB|Currency=GBP|Version=1193|CC=UTF-8)', 'CustomLabel', '*Category', '*Title', '*ConditionID', 'ConditionDescription',
      '*Description', '*Format', '*Duration', '*StartPrice', '*Quantity', 'PicURL', 'BestOfferEnabled', '*Location',
      'C:Brand', 'C:Model', 'C:Bike Type', 'C:Frame Size', 'C:Colour', 'C:Frame Material', 'C:Wheel Size', 'C:Brake Type', 'C:Gear Change Mechanism',
      'C:Suspension Type', 'C:Number of Gears', 'C:Year', 'C:Department']);
    const taken = new Set(rows[0].map((h) => String(h).replace(/^C:/, '').toLowerCase()));
    const specs = withParts.map(({ b, parts }) => specColumns(b, parts));
    const specLabels = [...new Set(specs.flatMap((m) => [...m.keys()]))].filter((l) => !taken.has(l.toLowerCase()));
    for (const l of specLabels) rows[0].push(`C:${l}`);
    for (const [i, { b, parts }] of withParts.entries()) {
      const price = applyChannelMarkup(b.asking_price, markup);
      rows.push(['Add', b.reference || b.id, 177831, applyTitleAffixes(title(b, titleFormat, titleOverrides), affix, 80), ebayConditionId(((exData as any[]) ?? []).find(r => r.bike_id === b.id)?.condition, ebayAccountCondition), txt(b.condition_notes).slice(0, 1000),
        describe(b, parts), 'FixedPrice', 'GTC', price ?? '', 1, effectiveListingImages(b).slice(0, 24).join('|'), 1, '',
        b.make, b.model, b.bike_type, b.size, b.colour, b.frame_material, sv(b, 'wheel_size', 'wheels_size'), sv(b, 'brake_type', 'brakes'),
        sv(b, 'groupset', 'gear_change_mechanism', 'shifters'), sv(b, 'suspension_type', 'suspension'), sv(b, 'number_of_gears', 'gears', 'speeds'), b.year, b.gender || 'Unisex Adults',
        ...specLabels.map((l) => (specs[i].get(l) ?? '').slice(0, 65))]);
    }
    warnings.push('Before uploading, fill in Location (postcode) and pick your postage, returns and payment policies in eBay Seller Hub.');
  }
  const date = new Date().toISOString().slice(0, 10);
  const single = bikes.length === 1 ? (bikes[0] as any) : null;
  const ref = single ? String(single.reference || single.id).replace(/[^A-Za-z0-9_-]+/g, '-') : '';
  return { preview, csv: toCsv(rows), filename: single ? `${channel}-${ref}.csv` : `velodealer-${channel}-${date}.csv`, warnings, inventory };
}

export function downloadCsv(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
