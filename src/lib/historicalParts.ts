import { parseCsv } from './supplierPricing.ts';

export interface HistoricalPart {
  source_handle: string; variant_key: string; title: string; brand: string | null;
  category: string | null; sku: string | null; barcode: string | null;
  catalogue_price: number | null; photos: string[];
}

export function parseHistoricalParts(text: string): HistoricalPart[] {
  const [headers, ...cells] = parseCsv(text);
  if (!headers || !['Handle', 'Title', 'Variant Price'].every((h) => headers.includes(h))) {
    throw new Error('Choose a Shopify product export with Handle, Title and Variant Price columns.');
  }
  const products = new Map<string, { details: Record<string, string>; images: { url: string; position: number }[]; variants: Record<string, string>[] }>();
  for (const values of cells) {
    const row = Object.fromEntries(headers.map((h, i) => [h, (values[i] ?? '').trim()]));
    if (!row.Handle) throw new Error('A row is missing its Shopify handle. Nothing was imported.');
    const product = products.get(row.Handle) ?? { details: {}, images: [], variants: [] };
    products.set(row.Handle, product);
    if (row.Title) product.details = row;
    if (row['Image Src']) {
      let url: URL;
      try { url = new URL(row['Image Src']); } catch { throw new Error(`Invalid picture URL for ${row.Handle}`); }
      if (url.protocol !== 'https:') throw new Error(`Pictures must use HTTPS: ${row.Handle}`);
      product.images.push({ url: url.href, position: Number(row['Image Position']) || product.images.length + 1 });
    }
    if (row['Variant Price'] || row['Option1 Value'] || row['Variant SKU']) product.variants.push(row);
  }
  const result: HistoricalPart[] = [];
  for (const [handle, p] of products) {
    if (!p.details.Title) throw new Error(`Missing product title for ${handle}`);
    const photos = [...new Set(p.images.sort((a, b) => a.position - b.position).map((i) => i.url))];
    const keys = new Set<string>();
    for (const v of p.variants.length ? p.variants : [p.details]) {
      const options = ['Option1 Value', 'Option2 Value', 'Option3 Value'].map((k) => v[k] || '').filter(Boolean);
      const key = JSON.stringify(options.length ? options : ['Default Title']);
      if (keys.has(key)) throw new Error(`Duplicate variant in ${handle}. Check the file before importing.`);
      keys.add(key);
      const price = v['Variant Price'] ? Number(v['Variant Price']) : null;
      if (price != null && (!Number.isFinite(price) || price < 0 || price > 9999999999.99)) throw new Error(`Invalid catalogue price for ${handle}`);
      const variant = options.filter((o) => o !== 'Default Title').join(' / ');
      result.push({ source_handle: handle, variant_key: key,
        title: p.details.Title + (variant ? ` — ${variant}` : ''), brand: p.details.Vendor || null,
        category: p.details.Type || p.details['Product Category'] || null,
        sku: v['Variant SKU'] || null, barcode: v['Variant Barcodes'] || v['Variant Barcode'] || null,
        catalogue_price: price, photos });
    }
  }
  if (!result.length || result.length > 5000) throw new Error('Import between 1 and 5,000 variants at a time.');
  return result;
}