import { bikeTotalCost, type CostBike, type PreparationCosts } from './bike-total-cost.ts';

const text = (v: unknown): string => v == null ? '' : String(v).trim();
const key = (v: unknown): string => text(v).toLowerCase().replace(/[\s_()-]+/g, '');
const tagKey = (v: string): string => v.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
export interface ShopifyStandardsSettings { enabled: boolean; cost_basis: 'total' | 'purchase'; stock_quantity?: number; inventory_location?: string }
export const standardsKey = (businessId: string) => `shopify_standards:${businessId}`;
export const standardsSettings = (raw: any): ShopifyStandardsSettings => ({ enabled: raw?.enabled === true, cost_basis: raw?.cost_basis === 'purchase' ? 'purchase' : 'total', stock_quantity: Number.isInteger(raw?.stock_quantity) && raw.stock_quantity >= 0 && raw.stock_quantity <= 999 ? raw.stock_quantity : 1, inventory_location: text(raw?.inventory_location) });
export function inventoryHeaders(headers: string[]): string[] {
  const out = [...headers];
  for (const name of ['Variant Inventory Tracker', 'Variant Inventory Qty', 'Variant Inventory Policy', 'Variant Fulfillment Service'])
    if (!out.some(h => h.trim().toLowerCase() === name.toLowerCase())) out.push(name);
  return out;
}
export const canExportCost = (roles: readonly string[]) => roles.some(r => ['admin', 'owner', 'accountant'].includes(r));
export const isNewCondition = (value: unknown): boolean => text(value).toLowerCase().replace(/\s/g, '') === 'new';
const CONDITIONS: Record<string, string> = { new: 'New', asnew: 'As new', likenew: 'As new', newother: 'As new', exdemo: 'Ex-demo', excellent: 'Used - Excellent', good: 'Used - Good', fair: 'Used - Fair', used: 'Used' };
export const conditionText = (value: unknown): string => CONDITIONS[key(value)] ?? text(value);
const TYPES: Record<string, string> = {
  road: 'Road Bike', touring: 'Road Bike', gravel: 'Gravel Bike', cyclocross: 'Cyclocross bike',
  mtbhardtail: 'Mountain Bike', mtbfullsus: 'Mountain Bike', electric: 'Electric Road Bike', tt: 'Time Trial Bike', track: 'Track Bike',
  hybrid: 'Hybrid Bike', city: 'Hybrid Bike', kids: 'Kids Bike', bmx: 'BMX Bike', folding: 'Folding Bike', cargo: 'Cargo Bike', tandem: 'Tandem Bike', recumbent: 'Recumbent Bike',
};
export interface StandardsBike extends CostBike {
  id: string; reference?: string | null; make?: string | null; model?: string | null; year?: number | null;
  size?: string | null; condition?: string | null; condition_notes?: string | null; bike_type?: string | null;
  is_electric?: boolean | null; frame_material?: string | null; spec_values?: any; shopify_handle?: string | null;
}
export function shopifyType(bike: Pick<StandardsBike, 'bike_type' | 'is_electric'>): string {
  const type = key(bike.bike_type);
  if (type === 'electric' || bike.is_electric && ['road', 'gravel', 'touring'].includes(type)) return 'Electric Road Bike';
  if (bike.is_electric) return 'Electric Bike';
  return TYPES[type] ?? '';
}
export const BASE_CATEGORY = 'Sporting Goods > Outdoor Recreation > Cycling > Bicycles';
export function productCategory(type: string): string {
  const sub: Record<string, string> = { 'Road Bike': 'Road Bikes', 'Gravel Bike': 'Gravel Bikes', 'Mountain Bike': 'Mountain Bikes', 'Electric Road Bike': 'Electric Bikes', 'Electric Bike': 'Electric Bikes', 'Hybrid Bike': 'Hybrid Bikes' };
  return BASE_CATEGORY + (sub[type] ? ` > ${sub[type]}` : '');
}
const BRANDS = ['Trek', 'Giant', 'Liv', 'Specialized', 'Cannondale', 'Canyon', 'Cervelo', 'Pinarello', 'BMC', 'ENVE', 'ORRO', '3T', 'Bianchi', 'Scott', 'Cinelli', 'Colnago', 'Merida', 'Ribble', 'Wilier', 'Look', 'Time', 'Focus', 'Cube', 'Orbea', 'Lapierre', 'Factor', 'Di Luca'];
export function brandName(value: unknown): string {
  const brand = text(value).replace(/\s+/g, ' ');
  if (key(brand) === 'sworks') return 'Specialized';
  return BRANDS.find(b => key(b) === key(brand)) ?? brand.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
}
export const materialText = (v: unknown): string => key(v) === 'carbonfibre' || key(v) === 'carbonfiber' ? 'Carbon' : text(v);
function specValue(bike: StandardsBike, field: string): string {
  const spec = bike.spec_values ?? {};
  const unwrap = (v: any) => text(v && typeof v === 'object' ? v.value ?? v.label ?? '' : v);
  const [section, sub] = field.split('.');
  return unwrap(spec[field]) || (sub ? unwrap(spec[section]?.[sub]) : Object.values(spec).map((s: any) => unwrap(s?.[field])).find(Boolean) ?? '');
}
export function groupsetText(bike: StandardsBike, parts: any[]): string {
  const fitted = parts.filter(p => text(p.slot) === 'groupset').map(p => [p.brand ?? p.component?.brand, p.model ?? p.component?.model, p.mpn ?? p.component?.mpn].map(text).filter(Boolean).join(' ')).filter(Boolean);
  return fitted.join(', ') || specValue(bike, 'drivetrain.groupset') || specValue(bike, 'groupset');
}
const groupBrands = (value: string) => ['shimano', 'sram', 'campagnolo'].filter(b => new RegExp(`\\b${b}\\b`, 'i').test(value));
export function standardTags(bike: StandardsBike, groupset: string): string[] {
  const brand = brandName(bike.make), type = shopifyType(bike), material = materialText(bike.frame_material);
  const tags: string[] = [];
  if (brand) tags.push(`brand_${tagKey(brand)}`);
  const collectionTypes = ['Road Bike', 'Gravel Bike', 'Cyclocross bike', 'Mountain Bike', 'Electric Road Bike', 'Electric Bike', 'Time Trial Bike', 'Track Bike', 'Hybrid Bike', 'Kids Bike'];
  if (collectionTypes.includes(type)) tags.push(`type_${type.startsWith('Electric') ? 'electric_bike' : tagKey(type)}`);
  const mat: Record<string, string> = { carbon: 'carbon', aluminium: 'aluminium', aluminum: 'aluminium', steel: 'steel', titanium: 'titanium' };
  if (mat[key(material)]) tags.push(`material_${mat[key(material)]}`);
  tags.push(...groupBrands(groupset).map(b => `groupset_${b}`));
  if (/\b(?:Di2|AXS|eTap|EPS)\b/i.test(`${groupset} ${text(bike.model)}`)) tags.push('shifting_electronic');
  const condition = conditionText(bike.condition);
  if (['New', 'As new', 'Ex-demo'].includes(condition)) tags.push(`condition_${tagKey(condition)}`);
  else if (['Used', 'Used - Excellent', 'Used - Good', 'Used - Fair'].includes(condition)) tags.push('condition_used');
  if (text(bike.size)) tags.push(`Size ${text(bike.size)}`);
  if (bike.year) tags.push(String(bike.year));
  return [...new Set(tags)];
}
export function costPerItem(bike: CostBike, costs: PreparationCosts | undefined, basis: 'total' | 'purchase'): string {
  const cost = basis === 'purchase' ? bike.purchase_price ?? bike.purchase_cost : bikeTotalCost(bike, costs);
  return cost != null && Number.isFinite(Number(cost)) ? Number(cost).toFixed(2) : '';
}
export function handleFor(bike: StandardsBike, title: string): string {
  return text(bike.shopify_handle) || `${title}-${bike.reference || bike.id}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
export function mergeTags(current: string[], previousManaged: string[], next: string[]): string[] {
  return [...new Set([...current.filter(t => !previousManaged.includes(t)), ...next])];
}
export interface ShopifyPreview { id: string; reference: string; type: string; brand: string; condition: string; tags: string[]; category: string; material: string; cost?: string; warnings: string[] }
export function shopifyPreview(bike: StandardsBike, parts: any[], title: string, settings: ShopifyStandardsSettings, costs?: PreparationCosts, showCost = true): ShopifyPreview {
  const groupset = groupsetText(bike, parts), type = settings.enabled ? shopifyType(bike) : text(bike.bike_type) || 'Bicycle';
  const cost = showCost ? costPerItem(bike, costs, settings.cost_basis) : undefined;
  const warnings: string[] = [];
  if (!text(bike.condition)) warnings.push('Condition is blank');
  if (isNewCondition(bike.condition) && /\bused\b/i.test(text(bike.condition_notes))) warnings.push('Condition is New but the condition notes say used');
  if (!text(bike.bike_type)) warnings.push('Bike type is blank');
  if (!text(bike.make)) warnings.push('Make is blank');
  if (showCost && cost === '') warnings.push('Cost is unknown; left blank');
  if (settings.enabled) {
    if (text(bike.bike_type) && !type) warnings.push(`Unrecognised bike type: ${text(bike.bike_type)}`);
    if (['bmx', 'folding', 'cargo', 'tandem', 'recumbent'].includes(key(bike.bike_type))) warnings.push(`The store has no collection for ${TYPES[key(bike.bike_type)]}`);
    if (text(bike.condition) && !CONDITIONS[key(bike.condition)]) warnings.push('Unrecognised condition');
    const specBrands = groupBrands(groupset), titleBrands = groupBrands(title);
    if (specBrands.length && titleBrands.some(b => !specBrands.includes(b))) warnings.push('Groupset brand in the title disagrees with the groupset specification');
  }
  return { id: bike.id, reference: text(bike.reference) || bike.id, type, brand: settings.enabled ? brandName(bike.make) : text(bike.make),
    condition: settings.enabled ? conditionText(bike.condition) : text(bike.condition), tags: settings.enabled ? standardTags(bike, groupset) : [bike.bike_type, bike.make, bike.frame_material, bike.size && `Size ${bike.size}`, bike.year].map(text).filter(Boolean),
    material: settings.enabled ? materialText(bike.frame_material) : text(bike.frame_material), category: settings.enabled ? productCategory(type) : BASE_CATEGORY, cost, warnings };
}
export const standardMetafields = (p: ShopifyPreview, bike: StandardsBike): Record<string, string> => ({ 'custom.brand': p.brand, 'custom.condition': p.condition, 'custom.material': p.material, 'custom.brand_new_bike_': isNewCondition(bike.condition) ? 'TRUE' : 'FALSE' });
export function costHeaders(headers: string[], allowed: boolean): string[] {
  const out = headers.filter(h => h.trim().toLowerCase() !== 'cost per item');
  if (allowed) { const i = out.findIndex(h => h.trim().toLowerCase() === 'variant price'); out.splice(i < 0 ? out.length : i + 1, 0, 'Cost per item'); }
  return out;
}
/** Shopify CSV may have quoted line breaks and blank continuation SKUs for extra images. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], value = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) { if (ch === '"' && s[i + 1] === '"') { value += '"'; i++; } else if (ch === '"') quoted = false; else value += ch; }
    else if (ch === '"' && value === '') quoted = true;
    else if (ch === ',') { row.push(value); value = ''; }
    else if (ch === '\r' || ch === '\n') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(value); rows.push(row); row = []; value = ''; }
    else value += ch;
  }
  if (quoted) throw new Error('The CSV has an unclosed quote');
  if (row.length || value) { row.push(value); rows.push(row); }
  return rows;
}
export function parseHandleExport(text: string): { handles: { sku: string; handle: string }[]; warnings: string[] } {
  const [headers = [], ...rows] = parseCsv(text);
  const hi = headers.findIndex(h => h.trim().toLowerCase() === 'handle'), si = headers.findIndex(h => h.trim().toLowerCase() === 'variant sku');
  if (hi < 0 || si < 0) throw new Error('Upload a Shopify product export with Handle and Variant SKU columns');
  const found = new Map<string, string[]>();
  for (const row of rows) { const sku = textValue(row[si]), handle = textValue(row[hi]); if (!sku) continue; found.set(sku, [...(found.get(sku) ?? []), handle]); }
  const warnings: string[] = [], handles: { sku: string; handle: string }[] = [];
  for (const [sku, values] of found) {
    if (values.length > 1) { warnings.push(`SKU ${sku} appears twice or more; skipped`); continue; }
    if (!values[0] || !/^[a-z0-9][a-z0-9_-]*$/i.test(values[0])) { warnings.push(`SKU ${sku} has a missing or invalid handle; skipped`); continue; }
    handles.push({ sku, handle: values[0] });
  }
  return { handles, warnings };
}
const textValue = (v: unknown) => text(v);
