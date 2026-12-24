# Supplier parts lists, scanning into stock, and the Parts page

## What you get

**Components page: a new "Supplier parts" tab**
- Add each supplier once (name, account code, whether their trade and retail prices include VAT, and the web address their pictures live at).
- Upload the supplier's price file (CSV or Excel). The columns are guessed and you confirm them the first time; after that it remembers. A preview shows how many parts are new, changed or delisted before anything goes live, and a cut-off upload never replaces the live list.
- A prices-only file (codes and prices, no names) just updates prices; it never removes or renames parts.
- Search every supplier's parts by name, code, barcode, brand or category, with pictures, trade price, retail price, the supplier's stock level, and a details view of everything else in their file.
- On any supplier part: **Add to stock** (goes to the Parts page) or **Add to components** (saves it in your component library so it can be picked on a bike's specification).

**Parts page: becomes your bike parts stock room**
- New buttons: **Scan stock**, **Add from supplier list**, **Add part** (the existing form), and a link to the supplier lists.
- **Scan stock** uses the phone camera on the packet's barcode:
  - barcode matches a part already in stock: enter how many arrived and the quantity goes up;
  - barcode matches a supplier part: name, brand, part code, barcode, picture, cost and selling price are filled in for you and it is added to stock;
  - barcode matches more than one thing: you choose, it never guesses;
  - no match or no barcode: search by name or code, or add it as a new part.
- A **Stock count** mode: scan and type the real number on the shelf to correct it.
- Each part shows its picture, barcode, supplier and a low-stock badge when it falls to a level you set, plus a filter for low stock.
- A history on each part showing every receive and count, who did it and when.
- Everything the Parts page does today (fitting to bikes, selling, online listing, storage bays, accounting) stays as it is.

## Things to know before you approve

1. **The supplier lists themselves can't be copied across.** I can copy how it works, but not the data saved in courier-scheduler-ninja. You'll upload each supplier's price file here once (the same files you used there). If you no longer have them, ask in that project's chat for an export of the supplier parts and upload it here.
2. **Supplier lists are private to each dealership.** Trade prices are yours, so another dealer on VeloDealer never sees your suppliers or prices.
3. **Mechanics never see trade or cost prices.** They can scan and receive stock; the cost is filled in behind the scenes. This follows your existing rule that mechanics see asking prices only.
4. **Selling price.** The other project sets it halfway between trade and retail, rounded to the nearest .99. I'll copy that as the suggested selling price, and you can change it per part. Say if you'd rather it default to the supplier's full retail price.
5. **"Add all supplier parts onto components"** is built as a searchable Supplier parts tab rather than pouring tens of thousands of lines into your component library, which would bury your 1,337 saved components in the bike specification picker. Any supplier part is one press away from becoming a component.

## Left out (say if you want any)

- Van parts and oil barrels (courier-only).
- Reading a supplier invoice photo to add stock lines.
- Low-stock alert emails (the on-screen badge and filter are included).
- Parts analytics.
- Holding stock for a repair before it's fitted (your existing fit-to-bike flow already takes parts off the shelf).

## Build order

1. Confirm how the existing fit, sell and strip actions change a part's quantity, so receiving more of the same part tops up one line without upsetting them.
2. Database: suppliers, supplier prices, extra details, import history, stock history; barcode, picture, supplier link and low-stock level on parts.
3. Supplier lists: add supplier, upload, column mapping, preview, go live, search with filters and pictures.
4. Scanning and receiving into stock, and stock count.
5. Parts page buttons, badges, pictures and history; Components page tab and "Add to components".
6. Tests and checks on a laptop and a phone.

## Technical details

- **Copied from the snapshot, adapted to this app's conventions:** `src/lib/supplierPricing.ts` (+ tests), the scanning/receiving rules from `src/lib/partsInventory.ts` (`barcodeKey`, `scanCandidates`, `stockMatchFor`, `scanOutcome`), `supplierPriceService.ts`, `SupplierDialogs`, `SupplierPartSearch`, `SupplierPartDetails`, `ScanStockSheet`, `BarcodeScanView`, `CameraControls`, `useRearCamera`. Pure rules go in import-free modules with Deno tests in `_shared`, per this project's rule. Add `@zxing/library` (lazy-loaded, iPhone fallback); `xlsx` reading reuses the existing lazy workbook reader.
- **New tables (all with `business_id`, RESTRICTIVE `tenant_scope`, `set_business_id_default` / `guard_business_id_change` triggers, grants to `authenticated` + `service_role`):** `parts_suppliers`, `parts_supplier_prices` (generated `barcode_key`, `code_key`, `search_text`), `parts_supplier_part_details`, `parts_supplier_imports`, `parts_supplier_import_rows` (staging), `part_stock_movements`.
- **`parts` gains:** `barcode`, generated `barcode_key`, `image_url`, `supplier_price_id`, `low_stock_level`. No change to existing columns or the 29 existing rows.
- **Functions (SECURITY INVOKER unless noted, `REVOKE` from `PUBLIC`/`anon`):** `parts_supplier_import_start/rows/preview/finish/cancel` (staged then atomic swap), `parts_supplier_search` + `parts_supplier_filters` (SECURITY DEFINER with one role and dealership check at the top, as in the source, to stay inside the statement time limit; trade price returned as null for mechanic-only callers), `parts_barcode_lookup`, `parts_stock_receive` (a supplier line sends only `supplier_price_id`; the server fills details, ex-VAT cost and selling price), `parts_stock_adjust`. Receive and adjust write `part_stock_movements` in the same transaction.
- **Extension:** `pg_trgm` (not installed here today) for the search index.
- **Roles:** manage suppliers and uploads: owner, admin, accountant. Scan, receive, count: owner, admin, mechanic. View supplier parts: the roles that see Components today; cost columns hidden by the existing `hidesFinancials` rule in the app and stripped in the database functions.
- **Purchase VAT and accounting:** received stock is created as `new_resale` with cost stored the way the existing Add part form stores it; no new accounting postings in this change.
- **Checks:** Deno tests for the price rule, file parsing, barcode matching and scan outcomes; a rollback-only SQL test for import swap, tenant isolation, mechanic price hiding and receive/count; Playwright on desktop and phone widths for upload, search, scan (typed barcode) and stock count.
