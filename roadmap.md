# Roadmap

Automatic supplier components
- [ ] Add current supplier parts to the signed-in dealership component library and update them after completed catalogue uploads
- [ ] Preserve manual components, prices privacy and dealership isolation; handle unknown categories without inventing specs
- [ ] Paginate component library and verify sync/retry/tenant rules and desktop/phone views

Stock part details and deletion
- [x] Click stock names for saved information, pictures and linked supplier specifications
- [x] Owners/admins delete unused stock lines with confirmation and server-side sale/listing/accounting protections; database rule checks passed
- [x] Isolated desktop/phone checks: clickable details, linked supplier specification, mechanic price privacy, cancelled/refused deletion and successful retry; rollback-only database role/tenant/accounting checks passed
- [ ] Fresh-database replay: the applied regression-test migration 20261225012342 assumes existing test subjects. Its missing-fixture exception must become an early return; generated migration history cannot be edited through the available tools. Current database passed the checks.

Historical sold-parts archive
- [x] Separate archive table and role/dealership-checked read and atomic import operations
- [x] Parts archive tab, Shopify CSV preview and duplicate-safe import; two parser tests and five isolated browser checks with the actual file passed; independent review clean
- [ ] Secondhand Bike Parts imports the supplied 235-product / 236-variant CSV from its signed-in account; no staff credentials are available here

Submissions for the 2026 sell and part exchange forms
- [x] Bike search database change applied; five functions deployed
- [x] Answers read by ref: tick-all, Other text, grouped titles, stored question titles on import, AVIF/HEIC photos
- [x] Sectioned View, card details and badges, bike prefill, Part ex preselect and 99 Spokes suggestion, email, automatic mapping display
- [x] 18 Deno tests and six browser checks; review finding fixed

Shopify CSV stock defaults
- [x] Save default quantity (1) and Shopify location per dealership; verified Broximo has Birmingham and quantity 1
- [x] Include stock in both product CSV layouts and add Inventory CSV to every export confirmation
- [x] 18 Deno tests and isolated browser checks passed: settings save/reload, both CSV layouts, inventory downloads, warning acknowledgement and phone; independent review clean

Listing after cleaning
- [x] Show fully photographed post-cleaning bikes in Listings, including Inspection, Approval, Repair and Photos
- [x] Remove workshop-job listing blocks while preserving handover protection
- [x] Update guided-photo, inspection and marketplace promotion paths; 20 Deno tests, rollback-only database checks and seven isolated browser checks passed


Guided-photo listing readiness
- [x] Require every current guided step for awaiting-listing counts and the ready list; permitted skips count, optional extras do not
- [x] Show incomplete sets in Awaiting photos and require completion before the Jobs bulk handoff skips Photos
- [x] 13 photo-rule tests and isolated desktop/phone checks of Listings, Awaiting photos, Dashboard and Jobs handoff; live sign-in unavailable

Bike-specific part sizes
- [x] Show editable crank, chain and cassette sizes beside the selected part, without changing shared catalogue records
- [x] Browser checks with stubbed data: save, reload, clearing, retry, replacement parts, phone and mechanic views; four size-rule tests passed

Combined drivetrain cost
- [x] Store one drivetrain cost without replacing individual fitted parts or double-counting costs
- [x] Show the box on the specification page and support both Save drivetrain and Save build costs
- [x] Desktop/phone save, reload and clear checks; 11 cost tests; rollback-only permissions and acquisition tests; review finding fixed

Cycle Courier numeric bike-type IDs
- [x] Use documented IDs in collections, deliveries and linked part exchanges
- [x] Mapping/payload/retry tests: 12 passed; both booking functions deployed; independent review requested

First-login walkthrough with a demo bike (plan: .lovable/plan/first-login-walkthrough-with-a-demo-bike-2026-12-22.md)

- [x] Database: is_demo columns, guards, DEMO- invoice numbers, no staff time, walkthrough functions, remove-demo action
- [x] Server: refuse demo bikes in every function that calls an outside service or sends email
- [x] Exclude demo records from totals, reports, invoices, exports, staff hours
- [x] Setup screens: welcome, address + prefix, VAT yes/no, one-click bays A1 to A10
- [x] Walkthrough engine: highlight, step panel, Continue setup banner, saved progress
- [x] Steps 4 to 8 with sample photos and frame number, practice sale with £500 part exchange
- [x] Look-only Submissions tour
- [x] Optional list, Learn more and Replay walkthrough in Help, Remove demo bike
- [x] Demo badge everywhere the bike appears
- [x] Run and report the seven checks

Shopify standards and export fixes
- [x] Shared standards, total-cost helper and Deno tests
- [x] Both CSV layouts, stable handles and preview confirmation on every export button
- [x] Per-dealership settings and Shopify handle import
- [x] Live Shopify cost, standards and preservation of store-added tags
- [x] 31 targeted Deno tests, rollback-only permissions tests, both-layout browser downloads and owner settings checks; independent review clean
- [x] Shopify sync/webhook and eBay sync functions deployed; no real Shopify product imported or synced

Supplier parts lists and stock room
- [x] Database: suppliers, prices, details, uploads, stock history; barcode, picture, supplier link and low-stock level on parts; split-on-use trigger
- [x] Components → Supplier parts: add supplier, upload, column mapping, preview, search, add to stock / components
- [x] Parts page: Scan stock, Add from supplier list, stock count, low-stock badge and filter, stock history
- [x] 14 Deno tests, rollback-only database check, six isolated browser checks (desktop and phone)
- [ ] Dealer uploads each supplier's real price file (data cannot be copied from courier-scheduler-ninja)

Invoice cancellation
- [x] Retain cancelled invoices, restore eligible stock atomically and protect in-progress cancellation
- [x] Add confirmation to invoice details and list; hide cancelled invoice actions and totals
- [x] Seven Deno checks, rollback-only stock/permissions tests, five isolated browser checks; independent review clean. Live accounting cancellation and own sign-in remain unchecked

Dealership connection isolation
- [x] Typeform, QuickBooks and Shopify helpers and every caller scoped to their dealership; existing connections preserved
- [x] Signed connection states, one-time Shopify handover and required integration business ID
- [x] Deployed 22 affected functions; live new-account endpoint checks, rollback permission checks, ten Deno tests and three isolated Settings checks; independent review clean
- [ ] Real second-account provider approval requires that provider's sign-in; current-user browser sign-in unavailable for external Supabase

- [ ] Remove the two temporary "Price Check Test" dealerships and profiles (emails `price-check-test-…` and `price-check-ui-…@velodealer.example`; business `bf5b3c75-abd7-49e9-a1b3-817245ee1593` was set to approved for a check). Waits on the database answering again (unreachable from 00:46 UTC 25 Dec).
- [ ] Click through "Check eBay prices" on a bike page, a submission and the part form in the running app (server lookup already confirmed live).

## Components clean-up, supplier parts, duplicate prevention (plan: .lovable/plan/components-clean-up-duplicates-add-supplier-parts-stop-dupli-2026-12-25.md)
- [x] 1. Per-bike wording fields (`bike_components.description`, `weight_g`, `spec_frozen`) and reader; swap clears held wording
- [x] 2. Backup in `app_private.component_merge_*`, wording saved on fitted parts (checks passed)
- [x] 2b. Merge list corrected to 125→73 (original kept as `component_merge_map_v1`); wording released on 22 fitted parts no longer in a group, 241 held; checks passed
- [x] 3. Merge run 25 Dec: 125 into 73, 117 fitted parts on 49 bikes moved, 1,292 components left; all checks passed, all triggers on. Rollback script (not run): `.lovable/plan/component-merge-rollback.sql`; backups stay until the owner says remove
- [ ] 4. Owner checks Rear Derailleur and a few bikes (BPS-CAN-023N, BPS-CAN-9977, BPS-TRE-244R). Nothing further starts until they say so
- [ ] 5. Stage C: brand + part-number matching in `link_bike_components` and hand-added components
- [ ] 6. Stage B set-up: supplier links, matcher (left/right, front/rear, size and colour are different products; differing barcodes never join), category rule, server search and paging
- [ ] 7. Show category counts and samples; wait for go-ahead
- [ ] 8. First supplier fill for Broximo: bike-spec parts only (about 8,500 plus about 3,900 Sapim spokes), nothing delisted; then after each upload
- [ ] Applied data migrations 20261225020614, 20261225020953 and the merge migration name live IDs and fails on a fresh database (same class as 20261225012342)
