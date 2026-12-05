// Pure parser for build-sheet spreadsheets (e.g. "S/N | ITEM | SPECIFICATION | QUANTITY [| COST]").
export type ParsedQuoteLine = { description: string; category: string; qty: number; unitCost: number };
export type ParsedQuoteSheet = { title: string; lines: ParsedQuoteLine[]; notes: string[] };

const k = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const clean = (v: unknown) => String(v ?? "").trim();
const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[£,\s]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

const CATEGORY_MAP: [RegExp, string][] = [
  [/^bike$/, "Bike"], [/frame(?!size)/, "Frame"], [/fork/, "Fork"], [/wheelset/, "Wheelset"], [/wheel/, "Wheels"],
  [/groupset|groupse/, "Groupset"], [/shifter/, "Shifters"], [/derailleur/, "Derailleurs"],
  [/crank|chainring|powermeter/, "Crankset"], [/cassette/, "Cassette"], [/chain/, "Chain"],
  [/brake|disc|rotor/, "Brakes"], [/handlebar/, "Handlebar"], [/^bars?$/, "Bars"], [/stem/, "Stem"],
  [/seatpost/, "Seatpost"], [/saddle/, "Saddle"], [/tyre|tire/, "Tyres"], [/tube/, "Tubes"],
  [/bartape|tape/, "Bar tape"], [/pedal/, "Pedals"], [/labour|labor|fitting/, "Labour"],
  [/cage|bottle|ospw|bottombracket|accessor/, "Accessories"],
];
export function quoteCategory(item: string): string {
  const key = k(item);
  return CATEGORY_MAP.find(([re]) => re.test(key))?.[1] ?? "Other";
}

export function parseQuoteSheet(rows: unknown[][]): ParsedQuoteSheet | null {
  const h = rows.findIndex((r) => r.some((c) => ["specification", "spec", "description"].includes(k(c))));
  if (h < 0) return null;
  const head = rows[h].map(k);
  const col = (...names: string[]) => head.findIndex((c) => names.includes(c));
  const iItem = col("item", "parttype", "part", "component", "category");
  const iSpec = col("specification", "spec", "description");
  const iQty = col("quantity", "qty");
  const iCost = col("unitcost", "cost", "price", "unitprice");
  const title = rows.slice(0, h).flat().map(clean).find(Boolean) ?? "";
  const lines: ParsedQuoteLine[] = [], notes: string[] = [];
  for (const r of rows.slice(h + 1)) {
    const item = iItem >= 0 ? clean(r[iItem]) : "";
    const spec = clean(r[iSpec]);
    if (!spec || /^[-–—]$/.test(spec)) continue;
    const qtyRaw = iQty >= 0 ? clean(r[iQty]) : "";
    const cost = iCost >= 0 ? num(r[iCost]) : NaN;
    // Rows with no quantity and no cost (e.g. "Frame Size: Large") are build details, not parts.
    if (!qtyRaw && !Number.isFinite(cost)) { notes.push(item ? `${item}: ${spec}` : spec); continue; }
    const q = num(qtyRaw);
    lines.push({
      description: spec, category: quoteCategory(item),
      qty: Number.isFinite(q) && q > 0 ? q : 1,
      unitCost: Number.isFinite(cost) && cost >= 0 ? cost : 0,
    });
  }
  return { title, lines, notes };
}
