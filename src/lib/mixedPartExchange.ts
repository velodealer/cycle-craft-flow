import { partExchangeCatalogFields } from './partExchangeSpokes.ts';
import { consignorValuePayload } from './salePartExchanges.ts';
import type { MappedBike } from './spokes';

export interface IncomingExchangeItem {
  kind: 'part' | 'bike';
  brand: string;
  description: string;
  part_number: string;
  make: string;
  model: string;
  year?: string;
  frame_number?: string;
  size?: string;
  colour?: string;
  bike_type?: string;
  spokesFill?: { raw: { id?: string | null }; mapped: MappedBike; size: string | null } | null;
  value: string;
  /** Amount credited to the consignor when sold against a consigned bike; blank means the allowance. */
  consignorValue?: string;
  purchase_vat_treatment?: 'standard_20' | 'margin_scheme' | 'no_vat';
}
export const emptyExchangeItem = (kind: IncomingExchangeItem['kind']): IncomingExchangeItem => ({ kind, brand: '', description: '', part_number: '', make: '', model: '', value: '', purchase_vat_treatment: 'margin_scheme' });
export function exchangeItemError(items: readonly IncomingExchangeItem[], otherAllowances: readonly string[], salePrice: number): string | null {
  if (items.some((item) => item.kind === 'part' ? !item.description.trim() : !item.make.trim() || !item.model.trim())) return 'Enter a description for each incoming part and a make and model for each incoming bike';
  const values = [...items.map((item) => item.value), ...otherAllowances];
  if (values.some((value) => !Number.isFinite(Number(value)) || Math.round(Number(value) * 100) <= 0)) return 'Enter an allowance greater than zero for every incoming item';
  if (exchangeAllowance(items) + otherAllowances.reduce((sum, value) => sum + Math.round(Number(value) * 100), 0) / 100 > Math.round(salePrice * 100) / 100) return 'The total part exchange allowance cannot exceed the sale price';
  return null;
}
export const exchangeAllowance = (items: readonly IncomingExchangeItem[]) => items.reduce((sum, item) => sum + Math.round((Number(item.value) || 0) * 100), 0) / 100;
export function exchangePayload(items: readonly IncomingExchangeItem[], consigned = false) {
  return {
    parts: items.filter((item) => item.kind === 'part').map((item) => ({ description: item.description.trim(), brand: item.brand.trim(), part_number: item.part_number.trim(), value: Number(Number(item.value).toFixed(2)), ...consignorValuePayload(item, consigned), purchase_vat_treatment: item.purchase_vat_treatment ?? 'margin_scheme' })),
    bikes: items.filter((item) => item.kind === 'bike').map((item) => ({ value: Number(Number(item.value).toFixed(2)), bike: { make: item.make.trim(), model: item.model.trim(), year: item.year ?? '', frame_number: (item.frame_number ?? '').trim(), size: (item.size ?? '').trim(), colour: (item.colour ?? '').trim(), bike_type: item.bike_type ?? '', ...(item.spokesFill ? partExchangeCatalogFields(item.spokesFill.raw, item.spokesFill.mapped, item.spokesFill.size) : {}), finance_scheme: item.purchase_vat_treatment === 'margin_scheme' || !item.purchase_vat_treatment ? 'margin_scheme' : 'vat_qualifying', purchase_vat_treatment: item.purchase_vat_treatment ?? 'margin_scheme' } })),
  };
}