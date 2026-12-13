/** Historic figures are imported as recorded, never re-priced or sent to accounting. */
export interface LegacyInvestment { bike: string; purchase: number; sale: number; investor_return: number; net_profit: number | null }
export interface LegacyImport { id: string; investor_id: string; source_name: string; entries: LegacyInvestment[]; removed_indices?: number[]; balance_adjustment: number; created_at: string }
export function activeLegacyEntries(batch: Pick<LegacyImport, 'entries' | 'removed_indices'>) {
  const removed = new Set(batch.removed_indices ?? []);
  return batch.entries.flatMap((entry, index) => removed.has(index) ? [] : [{ entry, index }]);
}
export const roundLegacyMoney = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export function legacyTotals(imports: Pick<LegacyImport, 'entries' | 'balance_adjustment' | 'removed_indices'>[]) {
  const entries = imports.flatMap(i => activeLegacyEntries(i).map(row => row.entry));
  const sum = (field: 'purchase' | 'sale' | 'investor_return') => roundLegacyMoney(entries.reduce((s, e) => s + e[field], 0));
  return { count: entries.length, purchase: sum('purchase'), sale: sum('sale'), investorReturn: sum('investor_return'), adjustment: roundLegacyMoney(imports.reduce((s, i) => s + (activeLegacyEntries(i).length ? Number(i.balance_adjustment) : 0), 0)) };
}
function csvRows(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i+1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (c === ',' && !quoted) { row.push(cell.trim()); cell = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) { if (c === '\r' && text[i+1] === '\n') i++; row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (quoted) throw new Error('This CSV has an unclosed quote. Export it again as CSV.');
  if (row.length || cell) { row.push(cell.trim()); rows.push(row); }
  return rows;
}
const label = (s = '') => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function amount(s: string | undefined, field: string, required = true): number | null {
  if (!s?.trim()) { if (required) throw new Error(`Missing ${field}. Every historic bike needs purchase, sale and investor return amounts.`); return null; }
  const clean = s.replace(/[£\uFFFD$,\s]/g, '').replace(/^\((.*)\)$/, '-$1');
  if (!/^[+-]?\d+(\.\d+)?$/.test(clean)) throw new Error(`Invalid ${field}. Use a money amount, not a formula or percentage.`);
  const value = Number(clean);
  if (!Number.isFinite(value) || Math.abs(value) > 999999999) throw new Error(`${field} is outside the supported range.`);
  return roundLegacyMoney(value);
}
export function parseLegacyInvestments(text: string) {
  const rows = csvRows(text); const entries: LegacyInvestment[] = [];
  let openingBalance: number | null = null, closingBalance: number | null = null;
  const headerIndex = rows.findIndex(r => r.some(c => ['bike','bikename'].includes(label(c))) && r.some(c => ['investorreturn','investorshare'].includes(label(c))));
  if (headerIndex >= 0) {
    const header = rows[headerIndex].map(label);
    const col = (names: string[]) => header.findIndex(c => names.includes(c));
    const nameCol = col(['bike','bikename']), purchaseCol = col(['purchase','purchaseprice','purchasecost']), saleCol = col(['sale','saleprice']), shareCol = col(['investorreturn','investorshare']), profitCol = col(['netprofit','totalprofit']);
    for (const r of rows.slice(headerIndex + 1).filter(r => r.some(Boolean))) {
      if (!r[nameCol]) throw new Error('A historic bike name is missing.');
      entries.push({ bike: r[nameCol], purchase: amount(r[purchaseCol], 'purchase')!, sale: amount(r[saleCol], 'sale')!, investor_return: amount(r[shareCol], 'investor return')!, net_profit: amount(r[profitCol], 'net profit', false) });
    }
  } else {
    // Older investment worksheets contain side-by-side bike blocks, not one row per bike.
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r].length; c++) {
        const key = label(rows[r][c]);
        if (key === 'loanamount' || key === 'openingbalance') openingBalance = amount(rows[r][c+1], 'opening balance');
        if (key === 'balance') closingBalance = amount(rows[r][c+1], 'closing balance');
        if (label(rows[r+1]?.[c]) !== 'purchase' || !rows[r][c] || ['title','amount'].includes(key)) continue;
        const values: Record<string,string> = {};
        for (let end = r + 1; end < rows.length; end++) {
          if (end > r + 1 && label(rows[end+1]?.[c]) === 'purchase') break;
          // Notes describe the recorded sale; numbers inside them are not extra revenue.
          const rawLabel = rows[end][c] ?? '';
          const valueKey = /^sale\s*\([^)]*\)$/i.test(rawLabel.trim()) ? 'sale' : label(rawLabel);
          if (valueKey === 'sale' && Object.prototype.hasOwnProperty.call(values, 'sale')) throw new Error('A historic bike has multiple sale rows. Keep one recorded sale amount per bike.');
          values[valueKey] = rows[end][c+1];
        }
        const shareKey = Object.keys(values).find(k => /^(\d+profit(split|share)|investorreturn|investorshare)$/.test(k));
        entries.push({ bike: rows[r][c], purchase: Math.abs(amount(values.purchase, 'purchase')!), sale: amount(values.sale, 'sale')!, investor_return: amount(shareKey ? values[shareKey] : undefined, 'investor return')!, net_profit: amount(values.totalprofit, 'net profit', false) });
      }
    }
  }
  if (!entries.length) throw new Error('No historic bikes found. Use the old investment worksheet layout, or headers: Bike, Purchase, Sale, Investor Return, Net Profit.');
  if (entries.length > 500) throw new Error('Import up to 500 historic bikes at a time.');
  if (entries.some(e => e.bike.length > 200 || e.purchase < 0 || e.sale < 0)) throw new Error('Bike names must be at most 200 characters; purchases and sales cannot be negative.');
  if (new Set(entries.map(e => JSON.stringify(e))).size !== entries.length) throw new Error('This CSV contains duplicate historic bikes. Remove duplicate rows before importing.');
  const total = legacyTotals([{ entries, balance_adjustment: 0 }]);
  const difference = openingBalance != null && closingBalance != null ? roundLegacyMoney(closingBalance - openingBalance - total.investorReturn) : null;
  const roundingAdjustment = difference != null && Math.abs(difference) <= 0.05 ? difference : 0;
  const warnings: string[] = [];
  if (difference != null && Math.abs(difference) > 0.05) warnings.push('The closing balance differs from starting funds plus recorded returns. Check for withdrawals, deposits or missing investments; no unexplained adjustment has been added.');
  if (roundingAdjustment !== 0) warnings.push(`A £${roundingAdjustment.toFixed(2)} rounding adjustment reconciles the recorded closing balance.`);
  return { entries, openingBalance, closingBalance, roundingAdjustment, warnings, total };
}
export async function readLegacyCsv(file: File) {
  if (!/\.csv$/i.test(file.name)) throw new Error('Choose a CSV file.');
  if (file.size > 2 * 1024 * 1024) throw new Error('Choose a CSV smaller than 2 MB.');
  const bytes = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(bytes);
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(bytes);
  return parseLegacyInvestments(text);
}
