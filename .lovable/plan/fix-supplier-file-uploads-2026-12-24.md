# Fix supplier file uploads

## What I found

Your five files are fine. I ran them through the app's own file reader and all three sets read correctly:

| Files | Parts read | Left out |
|---|---|---|
| ZyroEPOS + BR89 price list | 18,123 | 12 (retail price not a number) |
| chickenfeed + ChickenMyPrice | 14,458 | 0 |
| MDIfeed | 1,598 | 0 |

The uploads fail after that, while the parts are being sent to be saved. Your records show four attempts tonight, all ended without saving anything, and no supplier has any parts:

| Time | Supplier chosen | Files | How far it got |
|---|---|---|---|
| 21:01 | Chicken Cycle Kit | ZyroEPOS + BR89 | stopped at about 8,700 of 18,123 |
| 21:05 | MDI | MDIfeed | all 1,598 sent and checked, never confirmed |
| 21:05 | Chicken Cycle Kit | ZyroEPOS + BR89 | stopped partway |
| 21:12 | Chicken Cycle Kit | chickenfeed + ChickenMyPrice | stopped at about 6,000 of 14,458 |

Confirmed causes:

1. Big files are sent in about 34 large groups. Each group has 8 seconds to save; tonight they took up to 7.2 seconds. One slow group abandons the whole upload, with no second try.
2. The only message is a brief pop-up, so it looks as if nothing happened.
3. On the final summary, clicking outside the window or pressing Escape silently cancels the upload.

Not confirmed: why the MDI upload was never saved after reaching the summary. The server logs for tonight were not available to me. It was either closed (cause 3) or the final save failed. The final save has never completed for a real-size file, so step 1 below measures it before anything else.

Two things to know:

- The ZyroFisher files (ZyroEPOS + BR89) were uploaded under Chicken Cycle Kit twice. Nothing was saved, but upload them under ZyroFisher next time.
- About 8,700 ZyroFisher descriptions were left behind under Chicken Cycle Kit by the abandoned upload. They are not visible anywhere; step 4 clears them.

## What will change

1. Measure the final save with 18,000 parts in a self-undoing test, and give the upload steps a longer time allowance on the server so a full list saves in one go.
2. Send parts in smaller groups, and try a group again (up to three times) before giving up.
3. Make the upload window honest:
   - a failure stays on screen with the reason and a "Try again" button, instead of a pop-up that disappears;
   - clicking outside or pressing Escape no longer cancels at the summary; only the Cancel button does;
   - if "Update price list" fails, the summary stays so it can be pressed again.
4. Clear the leftover ZyroFisher descriptions under Chicken Cycle Kit, and clear such leftovers whenever an upload is cancelled.
5. Check with your real files in a separate test dealership: all three sets upload to the end, parts appear in the Supplier parts tab, and a deliberately failed group recovers. Your own dealership is not touched; you then upload the files yourself (ZyroFisher, Chicken Cycle Kit, MDI).

Not changing: prices, the column matching, the stock room, or who may upload.

## Technical details

- Migration: `ALTER FUNCTION ... SET statement_timeout` on `parts_supplier_import_rows`, `_preview`, `_finish`, `_cancel` (PostgREST applies function-level timeouts in place of the role's 8s; confirm the hosted version honours it, otherwise batch `_finish`). `parts_supplier_import_cancel` also deletes `parts_supplier_part_details` rows for that supplier with no `parts_supplier_prices` row; one-off delete of the same orphans.
- `src/services/supplierParts.ts`: lower `CHUNK` / `CHUNK_CHARS` (about 250 rows / 250k chars); retry each `parts_supplier_import_rows` call with backoff (the call is an upsert, so repeating is safe).
- `src/components/parts/SupplierDialogs.tsx`: `failed` step with message and retry; `close()` cancels only from the Cancel button; finish errors shown inline.
- Tests: `supabase/tests/supplier_parts.sql` gains a timed 18,000-row finish and the cancel clean-up; `_shared/supplier-pricing_test.ts` gains chunk-size and retry cases; Playwright check of the three dialog behaviours.
