import { generateMissingListingDescription } from '../../../src/services/listingDescriptions.ts';

function fixture(description: string | null = null, failParts = false, failSave = false, changed = false) {
  const writes: any[] = [];
  const filters: string[] = [];
  const db = { from(table: string) {
    const chain: any = {
      select() {
        if (writes.length) return Promise.resolve({ data: changed ? [] : [{ id: 'bike-1' }], error: failSave ? new Error('Save failed') : null });
        if (table === 'slot_categories') return Promise.resolve({ data: [], error: null });
        return chain;
      },
      eq() {
        if (table === 'bike_components') return Promise.resolve({ data: [{ slot: 'wheelset', brand: 'DT Swiss', model: 'ARC 1600', components: null }], error: failParts ? new Error('Parts unavailable') : null });
        return chain;
      },
      single: () => Promise.resolve({ data: { id: 'bike-1', make: 'Bianchi', model: 'Oltre', listing_description: description }, error: null }),
      update(value: any) { writes.push(value); return chain; },
      or(value: string) { filters.push(value); return chain; },
    };
    return chain;
  } };
  return { db, writes, filters };
}
function assert(value: unknown, message: string) { if (!value) throw new Error(message); }

Deno.test('bulk descriptions use the bike and fitted parts, guarding against overwrites', async () => {
  const f = fixture();
  assert(await generateMissingListingDescription(f.db, 'bike-1'), 'Saved');
  assert(f.writes[0].listing_description.includes('Bianchi Oltre'), 'Bike name included');
  assert(f.writes[0].listing_description.includes('DT Swiss ARC 1600'), 'Fitted wheels included');
  assert(f.filters[0] === 'listing_description.is.null,listing_description.eq.', 'Only blank descriptions updated');
});
Deno.test('existing descriptions are never replaced', async () => {
  for (const text of ['Dealer-written description', ' ']) {
    const f = fixture(text);
    assert(!await generateMissingListingDescription(f.db, 'bike-1'), 'Skipped');
    assert(!f.writes.length, 'No write');
  }
});
Deno.test('parts or save failures and concurrent edits do not report success', async () => {
  for (const f of [fixture(null, true), fixture(null, false, true), fixture(null, false, false, true)]) {
    let failed = false;
    try { await generateMissingListingDescription(f.db, 'bike-1'); } catch { failed = true; }
    assert(failed, 'Failure must be reported');
  }
});