// Demo bikes (first-login walkthrough) must never reach an outside service or send an email.
// Every function that calls eBay, Shopify, Squarespace, QuickBooks, Xero, InspectABike,
// Cycle Courier Co or the email service for a caller-chosen row calls demoBlock first.
// deno-lint-ignore-file no-explicit-any

export const DEMO_MESSAGE = 'This is the demo bike, so nothing is sent to connected services or by email.';

export type DemoTable = 'bikes' | 'invoices' | 'parts' | 'inspection_faults';

/** Pure: is this row (already loaded with the columns below) part of the demo? */
export function rowIsDemo(table: DemoTable, row: any): boolean {
  if (!row) return false;
  if (table === 'bikes' || table === 'invoices') return row.is_demo === true;
  const linked = [row.bike, row.stripped, row.exchange].flat().filter(Boolean);
  return linked.some((b: any) => b.is_demo === true);
}

const SELECTS: Record<DemoTable, string> = {
  bikes: 'is_demo',
  invoices: 'is_demo',
  parts: 'bike:bike_id(is_demo), stripped:stripped_from_bike_id(is_demo)',
  inspection_faults: 'bike:bike_id(is_demo)',
};

export async function isDemo(supabase: any, table: DemoTable, id: string | null | undefined): Promise<boolean> {
  if (!id) return false;
  const { data, error } = await supabase.from(table).select(SELECTS[table]).eq('id', id).maybeSingle();
  // Fail closed: if the demo check itself cannot be read, do not contact anyone.
  if (error) throw new Error(`Could not check whether this is a demo record: ${error.message}`);
  return rowIsDemo(table, data);
}

/**
 * Returns a ready response when the row is a demo record, otherwise null.
 * `quiet` answers 200 so automatic background syncs do not show as failures.
 */
export async function demoBlock(
  supabase: any,
  table: DemoTable,
  id: string | null | undefined,
  headers: Record<string, string>,
  quiet = false,
): Promise<Response | null> {
  if (!(await isDemo(supabase, table, id))) return null;
  const body = quiet
    ? { ok: true, success: true, skipped: true, demo: true, message: DEMO_MESSAGE }
    : { ok: false, success: false, demo: true, code: 'DEMO_BIKE', error: DEMO_MESSAGE };
  return new Response(JSON.stringify(body), {
    status: quiet ? 200 : 409,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}
