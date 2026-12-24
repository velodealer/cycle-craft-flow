// Stock-room rules for the Parts page and the scan sheet. Import-free so Deno tests run the same code.
// Quantities change only in the database (parts_stock_receive / parts_stock_adjust and the split-on-use trigger).

/** One stock line: a delivery of a product, with its own cost and purchase posting. */
export interface StockLot {
  id: string; brand: string | null; description: string; part_number: string | null; quantity: number;
  barcode?: string | null; image_url?: string | null; supplier_price_id?: string | null;
  storage_bay_id?: string | null; low_stock_level?: number | null; created_at: string;
}
export interface SupplierRef { id: string; product_code: string }

/** A barcode as it is compared: letters and digits only, leading zeros dropped (a 12-digit UPC and its 13-digit EAN are the same packet). Mirrors barcode_key in the database. */
export function barcodeKey(code: string | null | undefined): string | null {
  const key = String(code ?? '').toUpperCase().replace(/[^0-9A-Z]+/g, '').replace(/^0+/, '');
  return key || null;
}

const norm = (s: string | null | undefined) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Lines of the same product share a key: the supplier part, else the barcode, else code + brand + name. */
export function productKey(p: Pick<StockLot, 'supplier_price_id' | 'barcode' | 'part_number' | 'brand' | 'description'>): string {
  if (p.supplier_price_id) return `s:${p.supplier_price_id}`;
  const b = barcodeKey(p.barcode);
  return b ? `b:${b}` : `d:${norm(p.part_number)}|${norm(p.brand)}|${norm(p.description)}`;
}

export interface StockProduct<T extends StockLot = StockLot> { key: string; lots: T[]; total: number }
/** Stock lines grouped by product, newest line first. */
export function groupLots<T extends StockLot>(lots: T[]): StockProduct<T>[] {
  const by = new Map<string, StockProduct<T>>();
  [...lots].sort((a, b) => b.created_at.localeCompare(a.created_at)).forEach((lot) => {
    const key = productKey(lot);
    const g = by.get(key) ?? { key, lots: [], total: 0 };
    g.lots.push(lot); g.total += Number(lot.quantity) || 0;
    by.set(key, g);
  });
  return [...by.values()];
}

export type ScanCandidate<S extends SupplierRef = SupplierRef> = { type: 'stock'; product: StockProduct } | { type: 'supplier'; part: S };
/** What a scan offers: products already on the shelf first, then supplier products not already among them. Several = the person picks; never a guess. */
export function scanCandidates<S extends SupplierRef>(stock: StockLot[], supplier: S[]): ScanCandidate<S>[] {
  const products = groupLots(stock);
  const held = (p: S) => products.some((g) => g.lots.some((l) => l.supplier_price_id === p.id || (!!l.part_number && norm(l.part_number) === norm(p.product_code))));
  return [...products.map((product) => ({ type: 'stock' as const, product })), ...supplier.filter((p) => !held(p)).map((part) => ({ type: 'supplier' as const, part }))];
}

export type ScanMode = 'receive' | 'count';
/** Receive adds a delivery; a stock count replaces the number on one line. Whole numbers only. */
export function scanOutcome(mode: ScanMode, current: number, entered: number): { after: number; error: string | null } {
  if (!Number.isInteger(entered) || entered < 0 || entered > 9999) return { after: current, error: 'Enter a whole number' };
  if (mode === 'receive') return entered > 0 ? { after: current + entered, error: null } : { after: current, error: 'Enter how many arrived' };
  return entered > 0 ? { after: entered, error: null } : { after: current, error: 'If none are left, edit the part and mark it damaged' };
}

/** Products whose total on the shelf is at or below their "warn me at" level. No level set = never low. */
export function lowStockKeys(inStock: StockLot[]): Set<string> {
  const low = new Set<string>();
  groupLots(inStock).forEach((g) => {
    const levels = g.lots.map((l) => l.low_stock_level).filter((v): v is number => v != null);
    if (levels.length && g.total <= Math.max(...levels)) low.add(g.key);
  });
  return low;
}

export const gbp = (v: number | null | undefined) => (v == null ? '—' : `£${Number(v).toFixed(2)}`);
