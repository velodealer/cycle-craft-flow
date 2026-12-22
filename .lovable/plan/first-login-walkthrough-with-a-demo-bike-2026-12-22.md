# First-login walkthrough with a demo bike

The existing setup screens at /onboarding are extended into the walkthrough; no second wizard is built.

## Where your document and the app disagree

Please confirm these; each line says what I will do unless you tell me otherwise.

1. Photo outlines: the document says 18; the app has 19 since the front derailleur step was added. The walkthrough will say 19.
2. Recording a fault: the document says to type faults in Notes and tick "Issues found — needs approval". The app also has **Add issue**, which is the only route that gives a fault its own costs and an Approve button in Repairs. Step 7 will use **Add issue**.
3. VAT: the app has one on/off switch, "This business is VAT registered", which always shows a position. For "nothing pre-selected", the setup screen will show Yes and No buttons with neither chosen; Settings keeps the switch.
4. Bays: the app's button is **Generate bays** with a range you type (the document's example is A1 to A20). I will add a one-click **Generate A1 to A10** beside it on the setup screen.
5. Skipping: the document says setup can be skipped with **Continue (skip any for now)**. Under your brief, steps 1 to 3 become mandatory and that button stays only on Integrations, which moves to the optional list.
6. The document says to use "one real bike in front of you"; the walkthrough uses the demo bike, so the wording is adapted.
7. Labels: the button reads **Labels (1)** once a bike is ticked, and Intake also has **Generate Bike Label**. Step 6 uses the Cleaning page route from the document.
8. Listing preview: the app's eBay preview asks eBay. For the demo bike the preview will be built inside VeloDealer (**Copy listing**), so nothing is sent.

9. Part exchange: the app shows **Taken in part exchange** as a badge on the bike's own page. I have not found it on the Intake list, so the walkthrough will show the bike in Intake and then open its page for the badge and cost. Say if you want the badge added to the Intake list too.

Your updated guide adds the Submissions paragraph, "Send the invoice" and "Take a part exchange"; its wording matches the app (Sale / Part exchange, Create bike, Part ex, Reject, Reviewed / Converted / Rejected, Copy customer link, Refresh from QuickBooks). Everything else I checked also matches: Add Bike, Fill in bike details, Create Bike, Process intake, Complete Intake, Assign, View & Clean, This bike came clean, Complete inspection, Approve, Decline, View costing, Take photos, Continue to listing, Move to Sold, Record sale, and the Settings tab names.

## Two things only you can decide

- **Eveloce and Aal Me Limited** have never finished setup (VDMS Ltd, Broximo and Probiketrader have). I will treat those two as new, so their owner gets the walkthrough. Say if either should be marked as existing instead.
- **Replay on a live dealership** adds a demo bike next to real stock. It stays labelled Demo, is excluded from everything listed below, and Replay can be closed at any time.

## How it works for the dealer

```text
Welcome  ->  Steps 1-3 on the setup screens  ->  Steps 4-8 in the real app
             (address+prefix, VAT, bays)         (demo bike, floating panel)
                                             ->  Optional list  ->  Remove demo bike
```

- Welcome screen: one sentence, then **Start**.
- Steps 1 to 3 run on the existing setup screens, with no skip button.
- Steps 4 to 8 run in the real app. Each opens the right page, dims the rest, highlights the button and explains it in one or two sentences taken from your document.
- A small panel shows "Step 4 of 8" and the current instruction. It positions itself away from the highlighted button, and docks to the bottom on a phone.
- A step completes only when the real record changes (for example the bike's stage moves on). There is no Next button on mandatory steps.
- The panel can be minimised so the dealer can use the app, but not closed. A **Continue setup** banner stays on every page until step 8 is done.
- Progress is read from the dealership's real records, so logging out and back in returns to the same step on any device.
- Sample material: a sample frame number and a set of sample bike photos, offered through a **Use sample photo** button on the demo bike only.
- After step 8: the optional list, each with **Show me** and **Skip for now**, also kept as **Learn more** in Help. Then **Remove demo bike**.
- Help gains **Replay walkthrough** for owners and admins.
- Only the owner of a new dealership gets it automatically. Staff added later never do.

## The eight steps and what completes them

1. Shop address and bike reference prefix: both saved.
2. VAT registered: Yes or No chosen.
3. Bays: at least one bay exists.
4. Demo bike: created through **Add Bike** with a spec filled by the bike lookup.
5. Intake: frame number, accessories and photos saved; **Complete Intake** pressed.
6. Label and bay: **Labels** pressed for the demo bike and a bay assigned.
7. Cleaning, Inspection, Photos: cleaning saved, one issue added and approved in Repairs, its job done, required photos captured.
8. Listing and sale: listing details opened and previewed, then a practice sale saved with **Record sale**, including a part exchange.

### The practice sale with a part exchange (step 8)

- The sale window opens with a demo customer and, under **Part exchange**, a second demo bike already filled in with a £500 allowance. The dealer checks it and presses **Record sale**.
- The walkthrough points at the "Part exchange allowance" line so they see £500 coming off the amount due.
- It then opens **Intake** and highlights the second bike, then its page, showing the **Taken in part exchange** badge and £500 as its purchase cost.
- The second bike is a demo bike in every respect: Demo label, blocked from all connected services and emails, left out of totals, numbering and staff time, and deleted by **Remove demo bike**.

### Submissions, shown but not done

After the sale, a short look-only tour of **Submissions**: where enquiries arrive, the **Sale** / **Part exchange** mark on each, and what **Create bike** (you are buying it outright), **Part ex** (it goes towards one of yours) and **Reject** (with a reason that stays on the enquiry) do. If the dealership has no enquiries yet, an example enquiry is drawn on screen only; nothing is saved and the buttons do nothing during the tour. This part has a Next button because there is nothing for the dealer to do.

## Database changes (for your approval)

- `bikes.is_demo`, `invoices.is_demo`, `external_owners.is_demo`: yes/no, default no. Every existing row stays "no".
- The demo mark is set only when the walkthrough creates the first bike, or when a bike is taken in part exchange against a demo bike's sale. It can never be switched on or off afterwards. A real bike can never be part exchanged against a demo sale, and a demo bike never against a real sale.
- Walkthrough progress is stored in the existing dealership setup record (the same `onboarding:<dealership>` setting). No new table. Only the few things real records cannot show are stored: started, label printed, preview seen, optional items skipped, finished.
- Server-side blocks for demo bikes: no marketplace listing rows, no courier bookings, no accounting sync, no invoice price sync.
- Demo invoices are numbered `DEMO-…` and never take a number from the dealership's invoice sequence.
- Staff time is not recorded for demo bikes or their jobs.
- A server action that removes both demo bikes, their photos, issues, jobs, parts, activity, practice customer, sale and invoice in one go.
- Row-level security and tenant isolation are unchanged; the new columns inherit the existing policies.
- Existing dealerships with finished setup are marked as having finished the walkthrough, so nothing appears for them.

## Demo bike rules

- A **Demo** badge wherever it appears: lists, bike page, labels, Repairs, Jobs, Photos, Listings, the sale window and the invoice.
- eBay, Shopify, Squarespace, QuickBooks, Xero, InspectABike, Cycle Courier Co and all emails refuse a demo bike on the server, including when automatic eBay listing is on. On screen those buttons explain why they are off.
- Left out of dashboard counts, stock totals, reports, investor figures, invoice lists and totals, CSV exports, staff hours and the platform console figures.

## Not changed

Existing bikes, live listings, integrations, VAT calculations and roles. Current design, colours and phone layout are kept.

## Checks I will run and report on

1. A new owner cannot dismiss the walkthrough before step 8.
2. Logging out halfway and back in returns to the same step.
3. The demo bike reaches no connected service, including with automatic eBay listing on.
4. The demo bike and sale change no total, report or invoice number.
5. Removing the demo bike leaves nothing behind, including the part-exchanged second bike.
6. An existing dealership sees no change.
7. The practice sale shows £500 off the amount due, and the second bike arrives in Intake as a demo bike costing £500.

I will say plainly which of these were proven by automated tests, which in a simulated browser on desktop and phone, and which need a real new-owner sign-in.

## Technical details

- Migration: the three `is_demo` columns; guard trigger freezing `is_demo`; `record_bike_sale` marks incoming part-exchange bikes `is_demo` when the sold bike is demo and rejects mixing demo and real bikes; triggers rejecting `ebay_listings`, `shopify_listings`, `squarespace_listings`, `bike_collections` rows and `shopify_manual_*` changes for demo bikes; `record_stage_time`, `record_photo_time`, `record_job_time` return early for demo bikes; `record_bike_sale` uses a `DEMO-` number instead of `next_invoice_number()` and sets `invoices.is_demo`; `enqueue_invoice_price_sync` skips demo invoices; `admin_dealership_stats` and `admin_platform_overview` exclude demo rows.
- New SECURITY INVOKER wrappers over private implementations: `walkthrough_state()` (derives steps 1 to 8 from settings, bays, the demo bike, its fault, job, photos and invoice), `walkthrough_set_flag(flag)` (owner/admin of own dealership only, allow-listed flags), `walkthrough_create_demo_bike(payload)` and `walkthrough_remove_demo()`; EXECUTE granted to `authenticated` only.
- `_shared/demo.ts` with `assertNotDemoBike` / `assertNotDemoInvoice`, called in: `ebay-sync-bike`, `shopify-sync-bike`, `squarespace-sync-bike`, `quickbooks-sync-purchase`, `quickbooks-sync-invoice`, `quickbooks-fit-part`, `quickbooks-break-bike`, the four `xero-*` equivalents, `inspectabike-create`, `inspectabike-decision`, `inspectabike-complete-repair`, `inspectabike-sync`, `create-collection-order`, `create-delivery-order`, `cycle-courier-link-order`, `send-invoice-email`, `reverse-sale`, and the manager notification in `inspection-fault-manual`. Deno tests with a fetch spy prove no outbound call.
- Demo photos are stored under the existing `bike-photos/{business_id}/{bike_id}/` path so removal clears them; sample images are generated.
- Front end: `OnboardingPage.tsx` gains the welcome screen, Yes/No VAT, one-click bays and hands over to a `WalkthroughProvider` mounted in `Layout.tsx` (spotlight overlay, panel with collision avoidance, banner). Steps are data in `src/lib/walkthrough.ts` with wording from the document; `data-tour` anchors added to the real buttons. `Layout` stops forcing the redirect to /onboarding once steps 1 to 3 are done.
- One shared `excludeDemo` filter applied in `BikeList`, `useDashboardCounts`, `useBpsDashboardData`, `useReportsData`, `useInvestorReports`, `InvoicesPage`, `StaffActivityPage`, `listingCsv`, `ListingsPage` bulk actions and the stock filter helpers.
- Tests: pure step-derivation rules with a Deno test; rollback-only SQL test covering checks 3 to 6 (counter unchanged, no time entries, listing rows rejected, removal leaves zero rows, existing dealership state untouched); Playwright at 1280 and 402 for checks 1 and 2 and the panel never overlapping the highlighted button.
- AGENTS.md rule: demo records are excluded by the shared filter and refused by `assertNotDemoBike` in any function that calls an outside service or sends email.
