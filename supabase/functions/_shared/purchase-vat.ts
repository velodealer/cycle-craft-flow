/** Entered acquisition amounts always remain VAT-inclusive. No evidence means no inferred reclaim. */
export type PurchaseVatTreatment = 'standard_20' | 'margin_scheme' | 'no_vat';
export const purchaseVatLabels = { standard_20: 'Standard 20% VAT', margin_scheme: 'Margin scheme (secondhand)', no_vat: 'No VAT on purchase' };
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export function purchaseVat(gross: number, treatment: string | null | undefined, registered: boolean) {
  const inputVat = registered && treatment === 'standard_20' ? round(gross / 6) : 0;
  return { gross: round(gross), inputVat, netCost: round(gross - inputVat) };
}
export function partVat(part: { cost_price?: number | null; purchase_vat_treatment?: string | null; finance_scheme?: string | null; type?: string }, revenue: number, registered: boolean, isExport = false, scheme?: string) {
  const saleScheme = scheme ?? part.finance_scheme ?? (part.type?.startsWith('secondhand') ? 'margin_scheme' : 'vat_qualifying');
  if (part.purchase_vat_treatment === 'standard_20' && saleScheme === 'margin_scheme') throw new Error('A standard-VAT purchase cannot use margin-scheme resale');
  const cost = Number(part.cost_price ?? 0);
  const inputVat = purchaseVat(cost, part.purchase_vat_treatment, registered).inputVat;
  const outputVat = !registered || (isExport && saleScheme !== 'margin_scheme') ? 0 : saleScheme === 'margin_scheme' ? round(Math.max(0, revenue - cost) / 6) : round(revenue / 6);
  return { saleScheme, inputVat, outputVat, netProfit: round(revenue - cost - outputVat + inputVat) };
}
export function purchasePosting(gross: number, treatment: string | null | undefined, registered: boolean, stock: string | undefined, vat: string | undefined) {
  if (!stock) throw new Error('Choose a stock account before posting the purchase');
  const amounts = purchaseVat(gross, treatment, registered);
  if (amounts.inputVat > 0 && !vat) throw new Error('Choose a VAT control account before posting a standard-VAT purchase');
  return [{ account: stock, amount: amounts.netCost }, ...(amounts.inputVat > 0 ? [{ account: vat!, amount: amounts.inputVat }] : [])];
}
export function purchaseVatAdjustment(gross: number, treatment: string | null | undefined, registered: boolean, stock: string | undefined, vat: string | undefined) {
  const debits = purchasePosting(gross, treatment, registered, stock, vat);
  const inputVat = purchaseVat(gross, treatment, registered).inputVat;
  return inputVat > 0 ? [{ LineAmount: inputVat, AccountCode: debits[1].account, Description: 'Purchase VAT reclaimed', TaxType: 'NONE' }, { LineAmount: -inputVat, AccountCode: debits[0].account, Description: 'VAT removed from gross stock cost', TaxType: 'NONE' }] : [];
}
