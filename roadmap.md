# Roadmap — production readiness

## External dealer investments
- [x] Add isolated external investor membership and caller-owned portfolio
- [x] Set up Eveloce for Bilal while retaining three Broximo bike allocations
- [x] Add My Investments to dealer navigation and portfolio screens
- [x] Verify manager access and investor privacy with rollback tests; 24 investor regressions and simulated desktop/phone navigation passed
- [ ] Verify Bilal’s real sign-in and complete Eveloce setup (requires his session; browser sign-in was declined)

## Investor-bike intake access
- [x] Fix private investor validation without widening profile visibility or staff allocation permissions
- [x] Run rollback-only checks for Sulayman's intake, ordinary edits, dual-role allocation and invalid values; profile privacy retained and all bike edits rolled back
- [ ] Verify intake completion in a real signed-in browser (requires Sulayman's session)

## Bianchi consignor part exchange
- [x] Correct BPS-BIA-CCF7 to a £1,750 stock cost and BPS-SPE-131N to a £1,750 consignor credit while retaining the buyer’s £2,000 allowance
- [x] Show cash plus part exchange in the consignor link’s payout breakdown
- [x] Prepare the balanced QuickBooks correction: £1,750 stock plus £250 cost of sales and a £2,000 customer allowance; 17 focused tests passed
- [ ] Send the correction to existing QuickBooks journal 1036 through Dashboard Retry (an authorised user session is required; the posting is marked failed and ready to retry)
- [x] Verify the saved figures, £4,036.55 net payout, deployed functions and desktop/phone portal presentation

## Submission part-exchange specifications and invoicing
- [x] Add optional 99 Spokes matching to the submission part-exchange flow, replacing the submitted bike details with the selected full specification
- [x] Save catalogue data and link supplied components to the incoming bike while preserving its frame, photos and allowance
- [x] Verify the outgoing bike's invoice shows its full sale price, allowance and remaining top-up; no invoice is raised by part-exchange creation alone
- [x] Thirty-one conversion/specification and invoice-balance regressions passed; simulated desktop/phone flows retained details and showed £3,000 less £1,000 leaving £2,000
- [ ] Verify a real signed-in conversion and live 99 Spokes result (external Supabase session unavailable; simulations created no real records)

## Page navigation after app updates
- [x] Refresh stale lazy-loaded pages once instead of showing a blank screen
- [x] Add a readable refresh fallback for route failures; four recovery/reload-loop tests passed
- [x] Keep the desktop sidebar open while retaining mobile auto-close; simulated desktop/phone navigation and failed-chunk recovery passed

## eBay inspection-grade removal
- [x] Stop adding InspectABike grades to eBay seller condition details
- [x] Clean every affected existing eBay inventory item and read it back: 20 cleaned, 34 checked, none remaining

## Investor holding and deployment
- [x] Add recorded holding days, sold turnaround and clearly labelled annualised bike ROI
- [x] Show deployed acquisition capital, available funds and owner allocation opportunities
- [x] 24 calculation regressions and simulated desktop/phone investor, owner, detail and status-filter checks passed; no real accounts changed

## Investor mobile view
- [x] Move Your bikes below numbers and above payouts/legacy history
- [x] Add narrow-screen cards with expandable costs and bike links; preserve wide-screen table and all financial facts
- [x] Desktop and 402px/320px simulations passed: ordering, no sideways scrolling, expanded costs, bike links and unchanged balance


## Investor overview and status
- [x] Add portfolio totals, retained legacy purchases/bikes, unsold potential sales and per-investor averages
- [x] Add owner/admin status controls, All/Active/Inactive filters and filter-aware metrics without changing finances or staff access
- [x] Twenty-one calculation regressions, rollback-only status permission/isolation/retry checks and desktop/phone/accountant simulations passed
- [x] Include administrative status in dealership data exports and privacy coverage
- [ ] Verify a real signed-in status save (external Supabase session unavailable; no real investor statuses changed)


## Report date updates and consignments
- [x] Make missing-date report warnings open an editable, searchable popup
- [x] Track Consigned on separately; exclude consignments from purchase-date warnings and averages
- [x] Verify report/date rules and desktop/phone saving, retry and unchanged stage; 24-bike scrolling also passed at 1351x649
- [ ] Verify a real signed-in date save (external Supabase does not provide an agent session)

## Purchase age
- [x] Show purchase age in every Bikes layout and on bike details
- [x] Add current purchase-age and sold purchase-to-sale averages to Reports, excluding missing dates
- [x] Twelve date/summary tests and simulated desktop/tablet/phone checks passed for list/detail labels and both report averages

## Bikes list pricing
- [x] Show asking, full cost, net profit and sold price on desktop/tablet/phone
- [x] Add direct price editing with calculated-price locks and unchanged bike stage
- [x] 24 pricing/component regressions and simulated desktop/tablet/phone edits passed, including save-failure retry, finance visibility and VAT/export profit
- [ ] Verify a real signed-in price save and accounting-provider repricing (external Supabase cannot mint an agent session; no real prices changed)

## Allocation build-cost display
- [x] Show acquisition and full build cost separately, including fitted parts, component additions, labour and logistics
- [x] Confirmed BPS-SPE-DBJS live acquisition £1,750 plus fitted parts £750; twelve regressions and desktop/phone allocation simulations passed
- [x] No balance-policy change requested; retain acquisition-only deduction

## Investor allocation changes
- [x] Add secure profit-split edits and allocation removal with recorded history
- [x] Add desktop/phone controls and refresh investor balances and stock views
- [x] Twenty regression tests, live rollback checks and desktop/phone simulations passed for permissions, preserved bike values, balance release and failed-save retry
- [ ] Verify a real signed-in allocation edit/removal (external Supabase cannot mint an agent session; no real allocation was changed)
- [x] Confirmed unsold-only profit-split edits; completed returns remain fixed

## Manual investor payouts
- [x] Add owner/admin-only, tenant-scoped payout recording and history
- [x] Deduct payouts from balances across owner and investor views without changing ROI
- [x] Twenty-five money/import regressions, live rollback permission/validation/retry checks, and desktop/phone simulations passed
- [ ] Verify a real signed-in payout save (external Supabase cannot mint an agent session; no real payout was recorded)

## Legacy investor CSVs
- [x] Recognise annotated Sale labels in Mansoor's worksheet without adding note amounts; ten regression tests and desktop/phone real-file upload simulations passed
- [x] Add isolated, validated legacy imports with duplicate protection and reversible removal
- [x] Review the supplied spreadsheet and standard CSVs without creating stock bikes
- [x] Keep historic profits in available funds; deduct current unsold acquisition costs only across owner and investor screens
- [x] Test parsing, money rules, permissions, saving, retry and desktop/phone review

- [x] Twenty-nine regression tests, live rollback-only import/privacy tests and simulated 1280px/402px flows passed; the supplied CSV remains unsaved until the owner chooses an investor and confirms
- [ ] Verify a real signed-in browser upload (external Supabase session unavailable; simulated browser saves and live database rollback calls passed)

## Purchased-bike component costs
- [x] Preserve existing purchase prices when saving component costs; retain component-only acquisition pricing
- [x] Include added component costs once in bike, Repairs, Reports, investor and split-for-parts cost/profit views; source changes to consignment also keep the calculated extra total
- [x] Restore the approved £325 wheel cost on BPS-SPE-009R without changing its £708.91 purchase price; live total is £1,033.91
- [x] Fifty-seven cost/VAT/report/investor tests, live save/edit/clear/ownership-change rollback checks and simulated desktop/phone checks passed
- [x] Read quote-build, inventory-summary, purchase-accounting and marketplace paths: quote builds update their own newly created bike; acquisition-only and asking/sale-price paths remain unchanged
- [ ] Verify real signed-in wheel Save buttons (external Supabase cannot mint an agent session; simulated checks exercised all save paths)

## Multi-role investors
- [x] Confirm Sulayman holds mechanic and investor roles; identify primary-only directory, allocation and balance checks
- [x] Use a shared dealership-scoped investor directory for Investors, bike creation/editing and Excel imports; preserve staff access alongside My Investments
- [x] Update investor allocation/balance validation and manager visibility without changing staff roles or financial records
- [x] Live read-only directory regressions passed for single inclusion, tenant/removed-staff isolation and manager-only access; scoped grants, anonymous denial, three role tests and desktop/phone directory, detail and dual-role navigation simulations passed
- [ ] Verify real signed-in directory, balance and allocation calls (external Supabase cannot mint an agent session)


## Bike details in part-sale exchanges
- [x] Add 99spokes lookup and optional frame/year/size/colour/type fields to incoming bikes against part sales
- [x] Preserve entered details and VAT/allowances; attach full catalogue specifications and components to the acquired bike
- [x] Twenty-eight mapping/VAT regressions and simulated desktop/phone checks passed for lookup autofill, manual entry, preserved frame/VAT/allowances, catalogue and component linking
- [ ] Verify a real signed-in exchange and live 99spokes result (external Supabase session unavailable; simulations placed no real sales)


## Purchase VAT treatment
- [x] Record VAT-inclusive purchase and exchange treatments with reclaim/net-cost previews and resale safeguards
- [x] Carry recorded purchase VAT into bike/report/investor profit and stock-in, stock-out, fit, marketplace and reversal paths
- [x] VAT-rule, sale, reporting and investor regression tests passed; live rollback checks verify purchase validation, mixed exchange tax fields and unchanged gross invoice/allowance values
- [x] Desktop/phone simulations passed for part creation/editing, VAT-inclusive previews, mixed exchange choices, failed-save retry, bike drafts, invoice balances and reversal confirmation; deployed purchase functions reject invalid sessions
- [ ] Verify real QuickBooks/Xero VAT postings (requires an authorised accounting session; no real sales are placed during tests)

## Bike list thumbnails
- [x] Load Listing Photos in bike, logistics and workshop lists; use the shared thumbnail fallback in Listings and investor bike lists
- [x] Simulated desktop/phone checks passed on Bikes, Listings, Intake, Cleaning, Inspection, Jobs, Repairs, Logistics, Photos, investor reports, allocation and investor home; global search priority also verified

## Split-for-parts archive
- [x] Exclude split bikes from in-stock lists and Reports; retain explicit archived filter and investment history
- [x] Thirty-two regression tests and simulated desktop/phone stock, archive, All Statuses and report totals passed; existing dashboard stage totals already exclude split bikes

## Consignment cost price
- [x] Calculate customer-consignment cost as asking price minus all bike costs minus agreed commission; exclude repeated agreement deductions and preserve missing prices
- [x] Recalculate existing consignment bikes and keep bike, agreement, parts, labour and fitted-component cost edits synchronised in the database
- [x] Live rollback tests passed for percentage/fixed commission, asking/logistics edits, parts and labour insert/edit/move/delete, missing prices and agreements; existing consignment and reporting tests passed (27)
- [x] Simulated desktop/phone checks passed for consignment totals, missing-price warnings, read-only cost and refreshed prices after asking-price and agreement saves
- [ ] Verify real signed-in price and agreement buttons (external Supabase cannot mint an agent session)

## Stock parts and mixed part exchanges
- [x] Fix blank bike references on creation and editing; running-form simulations verify null relations
- [x] Accept incoming parts and bikes against either sale type, with individual allowances and reduced invoice balances
- [x] Keep acquisitions, accounting retries and sale reversal linked; preserve bike-sale drafts and bike-only courier behaviour
- [x] Thirty-five regression tests and simulated desktop/phone saves, mixed sales, failed-save retry, draft restoration, invoice balances and reversal confirmation passed
- [ ] Verify a real signed-in stock save, exchange transaction and QuickBooks/Xero posting (external Supabase cannot mint an agent session; simulations place no real sales)

## Part-exchange invoice balance
- [x] Confirm BPS-INV-007215 saved £1,000 PX against £3,049, while QuickBooks/public view still asks £3,049
- [x] Apply the saved allowance to customer-facing balance without double deduction, showing PX separately from cash payments
- [x] Five balance tests passed; deployed invoice-view returns £2,049 for the real invoice; simulated desktop/phone invoice and PDF downloads show the £1,000 allowance separately
- [ ] Apply the existing PX journal credits to the QuickBooks invoice (requires authorised accounting session; public reads never write to accounting)

## Report current and sold summaries
- [x] Separate current stock and sold totals, values and per-bike averages with VAT-adjusted projected profit
- [x] Fourteen summary/VAT regression tests and simulated desktop/phone totals, averages, date changes and Margin tab checks passed

## Customer and consignor directories
- [x] Separate the directories using existing relationships, preserving overlap and historical consigned bikes
- [x] Five membership tests and simulated desktop/phone directory, overlap, filter and failed-load retry checks passed

## Sale drafts and multiple part exchanges
- [x] Add draft reopen/delete actions to Bikes and Listings
- [x] Save multiple incoming bikes transactionally with summed allowances, preserving old drafts and single-bike callers
- [x] Process every incoming bike for specifications, stock accounting, invoice display and sale reversal; deploy reversal and confirm invalid sessions are rejected
- [x] Preserve one linked courier swap and book additional bikes as separate collections
- [x] Sixteen regression tests and simulated phone/desktop draft, deletion/retry, multiple-bike sale, accounting requests, courier routing and invoice checks passed
- [ ] Verify live signed-in sales, accounting postings and courier bookings (external Supabase session unavailable here; simulations placed no real orders)

## Complete groupset fitting
- [x] Add a Complete groupset option in Drivetrain that fits one stripped drivetrain/groupset stock item at a single cost
- [x] Block overlapping individual drivetrain/brake parts; keep the groupset description in step
- [x] Fit the SRAM groupset from BPS-GIA-KKED to BPS-SPE-DBJS (£500; parts total now £750)
- [ ] Verify a signed-in groupset fit in the app (external Supabase session unavailable here)

## Fitted wheelset cost display
- [x] Confirm BPS-SPE-DBJS has a positive £250 wheelset cost and no stock-return credit
- [x] Show costs as additions to total cost, with an explanation of the separate profit deduction
- [x] Verify +£250 parts and £250 total costs in simulated desktop/phone checks; 12 regression tests passed

## Component build costs
- [x] Save each specification section’s component costs with its section Save button; preserve other unsaved section costs
- [x] Seven cost-rule tests and simulated desktop/phone checks passed for section saving, clearing, draft preservation and failed-save retry
- [x] Add manager-only fitted-component build costs and transactional saving
- [x] Sync purchase price from component totals and prevent conflicting manual or quote-build edits
- [x] Add specification cost inputs, build total and pricing explanations
- [x] Pass cost-rule, VAT/report/fitted-part tests and simulated phone/desktop save, lock and clear checks
- [ ] Verify a live signed-in component-cost save (external Supabase session unavailable here)

## Investor management
- [x] Add dealership-scoped opening balances and secure bike-allocation functions
- [x] Build the Investors list and per-investor reports with separate realised/projected ROI
- [x] Add opening-balance entry to investor creation and an allocation flow for dealership-owned unsold bikes
- [x] Pass calculation and permission tests and mocked phone/desktop balance/allocation checks; deploy investor creation and verify anonymous access is blocked
- [ ] Verify live signed-in balance and allocation writes (external Supabase session unavailable here)

## Restore linked courier bookings
- [x] Restore both Logistics entries from the saved buyer details without changing the invoice or bike stages
- [x] Save the requested override reason “Will set dates seperately”; leave dates unset
- [x] Keep retries linked, reuse pending rows and show buyer details/unset dates in Logistics; 28 tests and phone/desktop checks passed; functions deployed
- [ ] Submit the real courier booking (requires the user's external Supabase sign-in, unavailable to the agent)

## Delivery booking errors and overrides
- [x] Fix Auth-user/profile lookup and honour all active same-dealership owner/admin roles
- [x] Show the returned booking reason in sale, delivery and retry flows
- [x] Pass 15 override/error regression tests and phone/desktop sale and delivery checks; deploy the updated function

## Part-exchange lookup and delivery addresses
- [x] Add 99spokes full-spec autofill and component saving to newly created part-exchange bikes
- [x] Add buyer-address copying to sale and later delivery booking
- [x] Pass five mapping/address tests and a phone-sized simulated sale, saved-payload, component-link and delivery check
- [ ] Verify a live signed-in sale and courier booking (external Supabase session and courier credentials are unavailable here)
- [x] Add optional part-exchange courier collection, using Cycle Courier's linked return leg with outbound delivery or a standalone inbound collection
- [x] Pass seven mapping/autofill tests and phone-sized linked/standalone browser checks with intercepted courier responses; no real orders placed

## Report margins
- [x] Confirm Dogma export values and align report VAT calculations with bike profit
- [x] Pass 14 VAT/report regression tests and a simulated running-app Dogma report check
- [x] Add margin filters, sorting and no-sideways-scroll phone cards; 11 tests plus desktop/phone controls, CSV and keyboard checks passed with sample bikes

## Mechanic cleaning access
- [x] Share cleaning access rules between navigation and the cleaning task; retain tenant-scoped writes
- [x] Three cleaning permission tests passed; simulated mechanic checklist completion advances to Inspection on phone and desktop
- [ ] Verify live mechanic cleaning completion (external Supabase cannot provide a signed-in testing session)

## Phase 1
- [ ] Enable leaked-password protection (user must toggle in Supabase dashboard)
- [x] Signed-out access removed from all tables except blog posts and job roles
- [ ] Review the remaining warnings: 14 admin database functions signed-in users can run, 5 tables with no access rules
- [x] Dealer-separation test run (0 foreign rows across 39 tables); make it a repeatable automated check
- [x] Failed accounting syncs card with Retry / Retry all on dashboard
- [x] Owner email alert for failed syncs
- [ ] Live-test a brand-new dealership connecting each service (Broximo done)
- [x] Typeform 15-minute backup fetch
- [x] Mobile pass on main pages (code pass; signed-in phone check still needed)

## Phase 2
- [x] Money-rule tests (VAT, profit, mark-ups, handover block); invoice numbering is a database rule, still to check live
- [x] Error tracking log for super admin (app errors + eBay/QuickBooks/Xero background failures)
- [ ] Backup check + practice restore (needs owner in database dashboard)
- [x] Remove Sept 2026 backup tables
- [x] Indexes on dealership + stage
- [x] Paging long bike/parts lists

## Phase 3 (started 22 Oct)
- [ ] Card subscription payments (skipped for now by owner)
- [x] GDPR data export + deletion requests (super admin approves; approval locks dealership, full data purge still manual)
- [x] Status page (/status) and Help section (/help)

## Server-side moves (from client-action audit)
- [x] Block staff changing their own role
- [x] Record sale + invoice + part-ex in one server step
- [x] Break bike / fit part / remove part / strip part in one server step
- [x] Part sale in one server step
- [x] Stage changes (advance, handover, admin override) through one server check
- [x] Settings saves validated server-side
- [ ] Live-test sale, part sale, fit/remove/strip, break bike and handover while signed in (couldn't sign in from here)

## Bike ID regeneration
- [x] Add automatic frame/serial-number regeneration and the quick Regenerate ID button
- [x] Protect live/sold references and preserve existing eBay SKUs
- [x] Pass rolled-back database regeneration tests and existing listing regression tests
- [ ] Verify signed-in edit and button flows (external Supabase sessions are unavailable here)

## Excel bike import
- [x] Add spreadsheet upload and review on Bikes with ownership choices; new bikes start in Intake
- [x] Test all ten supplied workbook sheets and phone/desktop retry handling without duplicate bikes (simulated responses)
- [ ] Verify live signed-in import read-back (external Supabase cannot provide a testing session)

## Consignor usability
- [x] Add quick consignor creation to Excel batch and individual ownership selectors
- [x] Connect the Consignors page to navigation
- [x] Relabel the staff Owner role as Dealership Owner
- [x] Verify creation and selection on phone and desktop (simulated responses; four import tests passed)
- [ ] Verify live consignor creation and import (external Supabase does not provide a signed-in testing session)

## Export VAT and build invoices
- [x] Add a No VAT (Export) setting to bikes and carry it from quotes into builds
- [x] Let staff raise a sale invoice from any unsold bike, with the build customer preselected
- [x] Show linked invoices and payment status on the bike page
- [x] Apply export VAT to BPS-COL-792F and verify its existing build customer link
- [x] Pass 11 VAT tests and a phone-sized simulated invoice flow with export, customer and payment-link assertions
- [ ] Verify a real signed-in invoice save and accounting sync (external Supabase cannot provide a testing session)

## Consignor portal
- [x] Add server-private sharing links and per-bike custom agreements with payout validation
- [x] Build mobile portal with progress, photos, marketplace links, specification and dealer contact
- [x] Add dealer sharing, customer updates and payout controls to bikes and Consignors
- [x] Test payout/privacy rules and real saved portal read-back on phone/desktop, including gallery and recorded payout; remove temporary test records
- [ ] Verify signed-in agreement saving, sharing/revocation and payout buttons (external Supabase cannot provide a testing session)

## Export quote cost distinction
- [x] Clearly separate gross supplier cost, reclaimable VAT, net export cost and zero-rated customer price
- [x] Credit eligible purchase VAT in export bike profit without reducing stored gross purchase cost twice
- [x] Pass 14 VAT tests and phone/desktop simulated quote checks
- [ ] Verify with a real signed-in quote/bike session (external Supabase cannot provide a testing session)

## Automatic unpaid invoice prices
- [x] Recalculate unpaid sale invoices transactionally on all bike sale-price edits; preserve paid invoices, delivery, part exchange and VAT
- [x] Send price changes to connected accounting services with private event authentication and visible retries
- [x] Update BPS-INV-007210 to the saved bike price and verify the customer invoice
- [x] Run invoice-rule tests and browser checks
- [ ] Verify a live Xero invoice price update (requires a connected Xero dealership and invoice)

## Part exchange against consigned bikes
- [x] Record a separate amount credited to the consignor for each incoming bike or part on consigned sales
- [x] Use that amount as the incoming item's stock cost and for the consignor payout; buyer invoice keeps the allowance
- [x] Fix hand-typed incoming bikes failing to save
- [x] Pass pure tests and a rolled-back database test of invoice, stock cost, payout and undo
- [ ] Verify a real signed-in consigned sale and accounting sync (external Supabase cannot provide a testing session)
