export type ImportSource = 'owned' | 'customer_consignment' | 'investor';
export interface ExcelPart {
  slot: string;
  categorySlug: string;
  brand: string;
  model: string;
  description: string;
  position?: 'front' | 'rear';
  attributes?: Record<string, string>;
}
export interface ExcelBike {
  sheet: string;
  make: string;
  model: string;
  size: string;
  colour: string;
  frame_material: string;
  year?: number;
  frame_number: string;
  source: ImportSource;
  ownerId: string;
  profitShare: string;
  purchasePrice: string;
  askingPrice: string;
  financeScheme: 'margin_scheme' | 'vat_qualifying' | 'commercial_vat';
  specs: Record<string, string>;
  parts: ExcelPart[];
  selected: boolean;
  id?: string;
  reference?: string;
  result?: string;
  complete?: boolean;
}
const clean = (v: unknown) => String(v ?? '').trim();
const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
const brands = ['Selle Italia', 'LightCarbon', 'Continental', 'Bontrager', 'Shimano', 'SRAM', 'LTWOO', 'ZRACE', 'SENICX', 'Vittoria', 'Tavelo', 'MVMT', 'UDING', 'SUGEK', 'Chaoyang', 'Rockbros', 'Pertual', 'ProX', 'WTB', 'PRO', 'Trek', 'UUR'];
function part(slot: string, categorySlug: string, text: string, position?: 'front' | 'rear'): ExcelPart {
  const brand = brands.find(b => text.toLowerCase().startsWith(b.toLowerCase())) || 'Unspecified';
  return { slot, categorySlug, brand, model: text.slice(0, 200), description: text, ...(position ? { position } : {}) };
}
export function parseBikeSheet(sheet: string, rows: unknown[][]): ExcelBike | null {
  const header = rows.findIndex(r => key(clean(r[0])) === 'parttype' && key(clean(r[1])) === 'specification');
  if (header < 0) return null;
  const specs: Record<string, string> = {};
  for (const row of rows.slice(header + 1)) {
    const label = clean(row[0]), value = clean(row[1]);
    if (label && value && !/^[-–—]$/.test(value)) specs[label] = value;
  }
  const get = (...labels: string[]) => Object.entries(specs).find(([label]) => labels.some(l => key(label) === key(l)))?.[1] || '';
  const title = rows.slice(0, header).map(r => clean(r[0])).find(Boolean) || sheet;
  const frame = get('frame');
  const make = brands.find(b => title.toLowerCase().startsWith(b.toLowerCase())) || (frame.startsWith('LightCarbon ') ? 'LightCarbon' : '');
  const year = title.match(/\b(19\d{2}|20\d{2})\b/);
  const model = title.replace(new RegExp(`^${make}\\s*`, 'i'), '').replace(/,?\s*\b(19\d{2}|20\d{2})\b/, '').trim();
  const parts: ExcelPart[] = [];
  const mappings = [
    ['frame', 'frame', 'frame'], ['fork', 'fork', 'fork'], ['shifters', 'shifters', 'shifters'],
    ['frontderailleur', 'front_derailleur', 'front_derailleur'], ['rearderailleur', 'rear_derailleur', 'rear_derailleur'],
    ['crank', 'crank', 'crank'], ['cassette', 'cassette', 'cassette'], ['bottombracket', 'bottom_bracket', 'bottom_bracket'],
    ['brakes', 'brakes', 'brakes'], ['rotors', 'disc_rotors', 'rotors'], ['handlebars', 'handlebars', 'handlebars'],
    ['stem', 'stem', 'stem'], ['seatpost', 'seatpost', 'seatpost'], ['saddle', 'saddle', 'saddle'], ['chain', 'chain', 'chain'],
  ];
  for (const [label, slot, category] of mappings) {
    const value = get(label);
    if (value) parts.push(part(slot, category, value));
  }
  const chainring = get('chainring');
  const crank = parts.find(p => p.slot === 'crank');
  if (chainring && crank) { crank.attributes = { chainring }; crank.description += `\nChainring: ${chainring}`; }
  else if (chainring) parts.push(part('chainring', 'crank', chainring));
  const wheels = [get('frontwheel') && `Front: ${get('frontwheel')}`, get('rearwheel') && `Rear: ${get('rearwheel')}`].filter(Boolean).join('\n');
  if (wheels) parts.push({ ...part('wheelset', 'wheels', get('frontwheel') || get('rearwheel')), description: wheels, attributes: { front: get('frontwheel'), rear: get('rearwheel') } });
  const tyres = get('tires', 'tyres');
  if (tyres) { parts.push(part('front_tyre', 'tyres', tyres, 'front')); parts.push(part('rear_tyre', 'tyres', tyres, 'rear')); }
  return {
    sheet, make, model, year: year ? Number(year[0]) : undefined,
    size: frame.match(/\bsizes?\s+([\w.]+)/i)?.[1] || '',
    colour: frame.split(',').map(s => s.trim()).find(s => /^(?:(?:gloss|matte)\s+)?(?:black|white|silver|grey|blue|red|green|cream|dazzling|pearl|starry)/i.test(s)) || '',
    frame_material: /carbon/i.test(frame) ? 'Carbon' : /alumin[iu]um/i.test(frame) ? 'Aluminium' : '',
    frame_number: '', source: 'owned', ownerId: '', profitShare: '', purchasePrice: '', askingPrice: '', financeScheme: 'margin_scheme', specs, parts, selected: true,
  };
}
export function importProblem(bike: ExcelBike): string | null {
  if (!bike.make.trim() || !bike.model.trim()) return 'Make and model are required.';
  if (bike.source !== 'owned' && !bike.ownerId) return bike.source === 'investor' ? 'Select an investor.' : 'Select a consignment owner.';
  if (bike.source === 'investor' && (bike.profitShare === '' || !Number.isFinite(Number(bike.profitShare)) || Number(bike.profitShare) < 0 || Number(bike.profitShare) > 100)) return 'Investor profit share must be 0–100%.';
  for (const value of [bike.purchasePrice, bike.askingPrice]) if (value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0)) return 'Prices must be valid non-negative numbers.';
  return null;
}
export function importBikeValues(bike: ExcelBike, businessId: string) {
  return {
    business_id: businessId, make: bike.make.trim(), model: bike.model.trim(), year: bike.year ?? null,
    size: bike.size || null, colour: bike.colour || null, frame_material: bike.frame_material || null,
    frame_number: bike.frame_number || null, source: bike.source,
    external_owner_id: bike.source === 'customer_consignment' ? bike.ownerId : null,
    investor_id: bike.source === 'investor' ? bike.ownerId : null,
    profit_share_pct: bike.source === 'investor' ? Number(bike.profitShare) : null,
    purchase_price: bike.purchasePrice === '' ? null : Number(bike.purchasePrice),
    asking_price: bike.askingPrice === '' ? null : Number(bike.askingPrice),
    finance_scheme: bike.financeScheme, status: 'intake' as const,
    description: Object.entries(bike.specs).map(([label, value]) => `${label}: ${value}`).join('\n'),
    spec_values: { excel_import: { sheet: bike.sheet, specifications: bike.specs } },
  };
}