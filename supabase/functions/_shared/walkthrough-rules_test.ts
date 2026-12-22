import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { finishesBeforeDemoRemoval, needsWelcome, practiceBalance, walkthroughState, withoutDemo, type WalkthroughFacts } from '../../../src/lib/walkthroughRules.ts';

const base: WalkthroughFacts = {
  setting: { completed: true, walkthrough: { mode: 'first', started_by: 'u1', finished: false, flags: {} } },
  userId: 'u1', isFounder: true, address: true, prefix: true, vatChosen: true, bays: 10,
  demoBike: null, partExchangeBikeId: null, faults: [], saleRecorded: false,
};
const bike = (status: string, bay: string | null = 'bay1') => ({ id: 'b1', status, storage_bay_id: bay, has_spec: true });
const flags = (f: Record<string, boolean>) => ({ completed: true, walkthrough: { mode: 'first' as const, started_by: 'u1', finished: false, flags: f } });

Deno.test('an existing dealership never sees the walkthrough', () => {
  const s = walkthroughState({ ...base, setting: { completed: true } });
  assertEquals(s.active, false);
  assertEquals(needsWelcome({ setting: { completed: true }, isFounder: true }), false);
});

Deno.test('only the person who created a new dealership gets the welcome screen', () => {
  assertEquals(needsWelcome({ setting: null, isFounder: true }), true);
  assertEquals(needsWelcome({ setting: null, isFounder: false }), false);
});

Deno.test('staff added later do not see the creator’s walkthrough', () => {
  assertEquals(walkthroughState({ ...base, userId: 'staff2' }).active, false);
});

Deno.test('the first walkthrough cannot be dismissed before step 8 is done', () => {
  for (const f of [
    { ...base, address: false },
    { ...base, demoBike: bike('intake') },
    { ...base, setting: flags({ label_printed: true, preview_seen: true }), demoBike: bike('ready'), faults: ['repaired'] },
  ]) {
    const s = walkthroughState(f);
    assertEquals(s.active, true);
    assertEquals(s.canDismiss, false);
  }
  const done = walkthroughState({ ...base, demoBike: bike('ready'), faults: ['repaired'], saleRecorded: true });
  assertEquals(done.mandatoryDone, true);
  assertEquals(done.canDismiss, true);
});

Deno.test('a replay can always be closed and skips the setup screens', () => {
  const s = walkthroughState({ ...base, address: false, setting: { completed: true, walkthrough: { mode: 'replay', started_by: 'u1', finished: false } } });
  assertEquals(s.stage, 'add_bike');
  assertEquals(s.canDismiss, true);
});

Deno.test('only a completed first run finishes before demo removal', () => {
  const firstDone = walkthroughState({ ...base, demoBike: bike('ready'), faults: ['repaired'], saleRecorded: true });
  const firstIncomplete = walkthroughState({ ...base, demoBike: bike('ready'), faults: ['repaired'] });
  const replayDone = walkthroughState({
    ...base,
    setting: { completed: true, walkthrough: { mode: 'replay', started_by: 'u1', finished: false } },
    demoBike: bike('ready'), faults: ['repaired'], saleRecorded: true,
  });
  assertEquals(finishesBeforeDemoRemoval(firstDone), true);
  assertEquals(finishesBeforeDemoRemoval(firstIncomplete), false);
  assertEquals(finishesBeforeDemoRemoval(replayDone), false);
  assertEquals(finishesBeforeDemoRemoval(walkthroughState({ ...base, setting: { completed: true } })), false);
});

Deno.test('the steps follow the real records in order', () => {
  const at = (f: Partial<WalkthroughFacts>) => walkthroughState({ ...base, ...f });
  assertEquals(at({ address: false }).step, 1);
  assertEquals(at({ prefix: false }).stage, 'address');
  assertEquals(at({ vatChosen: false }).step, 2);
  assertEquals(at({ bays: 0 }).step, 3);
  assertEquals(at({}).stage, 'add_bike');
  assertEquals(at({ demoBike: bike('pending_intake') }).stage, 'intake');
  assertEquals(at({ demoBike: bike('cleaning', null) }).stage, 'label');
  const labelled = flags({ label_printed: true });
  assertEquals(at({ setting: labelled, demoBike: bike('cleaning', null) }).stage, 'bay');
  assertEquals(at({ setting: labelled, demoBike: bike('cleaning') }).stage, 'cleaning');
  assertEquals(at({ setting: labelled, demoBike: bike('inspection') }).stage, 'add_issue');
  assertEquals(at({ setting: labelled, demoBike: bike('inspection'), faults: ['reported'] }).stage, 'complete_inspection');
  assertEquals(at({ setting: labelled, demoBike: bike('pending_approval'), faults: ['reported'] }).stage, 'approve');
  assertEquals(at({ setting: labelled, demoBike: bike('repair'), faults: ['approved'] }).stage, 'repair');
  assertEquals(at({ setting: labelled, demoBike: bike('photos'), faults: ['repaired'] }).stage, 'photos');
  assertEquals(at({ setting: labelled, demoBike: bike('ready'), faults: ['repaired'] }).stage, 'listing');
  assertEquals(at({ setting: flags({ label_printed: true, preview_seen: true }), demoBike: bike('ready'), faults: ['repaired'] }).stage, 'sale');
});

Deno.test('a bike that skipped the sample fault is sent back to add one', () => {
  const s = walkthroughState({ ...base, setting: flags({ label_printed: true }), demoBike: bike('ready'), faults: [] });
  assertEquals(s.stage, 'add_issue');
  const declined = walkthroughState({ ...base, setting: flags({ label_printed: true }), demoBike: bike('ready'), faults: ['declined'] });
  assertEquals(declined.stage, 'add_issue');
});

Deno.test('after the sale come the part exchange and Submissions tours, then the wrap-up', () => {
  const sold = { ...base, demoBike: bike('ready'), faults: ['repaired'], saleRecorded: true };
  assertEquals(walkthroughState(sold).stage, 'part_exchange_tour');
  assertEquals(walkthroughState({ ...sold, setting: flags({ part_exchange_seen: true }) }).stage, 'submissions_tour');
  assertEquals(walkthroughState({ ...sold, setting: flags({ part_exchange_seen: true, submissions_seen: true }) }).stage, 'wrap_up');
});

Deno.test('logging back in returns to the same step', () => {
  const facts = { ...base, setting: flags({ label_printed: true }), demoBike: bike('inspection'), faults: ['reported'] };
  assertEquals(walkthroughState(JSON.parse(JSON.stringify(facts))), walkthroughState(facts));
});

Deno.test('the £500 allowance comes off the amount due', () => {
  assertEquals(practiceBalance(1800), 1300);
  assertEquals(practiceBalance(400), 0);
});

Deno.test('demo records are left out of totals', () => {
  const rows = [{ id: 1, is_demo: false, v: 100 }, { id: 2, is_demo: true, v: 999 }, { id: 3, v: 50 }];
  assertEquals(withoutDemo(rows).reduce((s, r) => s + r.v, 0), 150);
});

import { panelPosition } from '../../../src/lib/walkthroughPlacement.ts';

Deno.test('the step panel never covers the highlighted button', () => {
  const hit = (a: { left: number; top: number; width: number; height: number }, b: typeof a) =>
    a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
  for (const viewport of [{ width: 1280, height: 900 }, { width: 402, height: 800 }]) {
    const panel = { width: 340, height: 190 };
    for (let x = 0; x <= viewport.width - 120; x += 40) {
      for (let y = 64; y <= viewport.height - 40; y += 40) {
        const target = { left: x, top: y, width: 120, height: 40 };
        const p = panelPosition(viewport, panel, target);
        assertEquals(hit({ left: p.left, top: p.top, width: p.width, height: panel.height }, target), false, `${viewport.width} @ ${x},${y}`);
      }
    }
  }
});
