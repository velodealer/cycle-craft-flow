# Accounting price updates

- Public invoice balances cap QuickBooks' unapplied balance at full sale less the saved combined PX allowance and known cash payments; never subtract applied credits twice or write to accounting from public reads.

- Multiple part exchanges are enumerated by bikes.part_exchange_invoice_id; invoices.part_exchange_bike_id is only the first/legacy pointer, and reversal merges both via part-exchange-links.ts so no acquired bike or stock journal is skipped.
- Incoming parts use parts.part_exchange_invoice_id and their own cost_price; purchase posting accepts exactly one bike_id or part_id, preserves recorded part journals on retry, and reversal blocks parts already moved or sold before touching accounting.

- Delivery overrides resolve profiles by Auth user_id, use all active same-dealership staff roles, and record profile IDs as actors; missing reasons or manager roles remain blocked.
- Booking callers read non-2xx response JSON through src/lib/bookingError.ts, so provider and deferred-job reasons survive the SDK's generic error.
- Linked courier retries from either bike resolve the sale invoice to one outbound request; saveCourierMovement reuses unbooked rows and never overwrites delivered/cancelled legs, so both Logistics cards retain their identities.

- Bike sale-price edits reprice only unpaid same-dealership sale invoices in a database trigger; price_pending events use the private scheduler token and existing provider IDs, with paid-provider checks and conditional completion so old requests cannot silently clear newer work.
- Pass the invoice business ID through QuickBooks authentication, settings refresh and invoice reads so automatic updates cannot use another dealership's connection.
- Fault decisions live once in fault-decision.ts, used by staff (inspectabike-decision) and token-scoped consignors (consignor-portal decide), so both create identical workshop work.
- Consignor spec edits are suggestions in service-role-only consignor_spec_submissions; only staff applying them (link_bike_components) changes bike parts, so a consignor can never alter live listings directly.

- Purchase VAT amounts live in purchase-vat.ts: costs/allowances stay gross, explicit standard-VAT purchases reclaim only for registered dealers, and missing treatment never invents reclaim. Journals release net stock cost; Xero swap credit notes settle the full allowance with a separately recorded VAT adjustment that reversal voids too.

- InspectABike refresh tokens are single-use: a failed renewal waits for a token stored by a concurrent request (`_shared/inspectabike-token.ts`) and flags reconnect only for the token that failed; a still-valid token is used even when flagged and clears the flag on success — so simultaneous approvals cannot disconnect a dealer.

- Hand-added inspection issues are `inspection_faults` rows with `external_fault_id` `manual:<uuid>` (rules in `manual-fault.ts`, browser copy `src/lib/manualFault.ts`); every InspectABike call on a fault path checks `isManualFault` first, and writes go only through `inspection-fault-manual`, so manual issues share the approval/job/stage flow without ever reaching InspectABike or loosening fault RLS. Mechanic-only callers have costs forced to zero on add, preserved on edit, and stripped from responses.

- Walkthrough demo records (`is_demo` on bikes, invoices, external_owners; set and frozen only by database guards) must never leave the app: every function that calls an outside service or sends email for a caller-chosen row calls `demoBlock` (`demo.ts`) first (quiet 200 for background accounting syncs, 409 otherwise), `notifyFaultsAwaitingApproval`/`notifyLogistics` return early, approving a demo fault creates no stock part, and only `walkthrough-demo` deletes demo rows and their files.

- Storage photo policies check the uploader's dealership through SECURITY DEFINER `app_private.same_dealership_user`, never a direct `profiles` read: profiles RLS hides colleagues from mechanics, which blocked replacing a colleague's photo.

- Shopify standards use shopify-standards.ts in CSV and live sync, and bike-total-cost.ts supplies the same acquisition/preparation sum as the Bikes list; productSet uses a saved-handle/id identifier so a title edit cannot create a second product.

- `public-bike-search` is the only unauthenticated route to the paid 99spokes API: all rules live in pure `public-bike-search.ts` (origin list, fixed public fields, 3 attempts, fail-closed limiter) with limits/cache in service-role-only `public_bike_search_*` tables; `spokes-lookup` stays staff-only and both share `spokes-api.ts`, so a change to one cannot loosen the other.

- Submission answers are read once, by question ref, in pure `submission-answers.ts` (View sections, card badges, bike prefill, email rows, money refs, link allow-list), used by the app and the three Typeform importers, so display, bike creation and emails cannot disagree. Imports store a compact form definition via `withDefinition`, which never blocks a save; `typeform-poll` retries failed photo copies for 48 hours and HEIC is stored as JPEG.

- eBay price checks (`ebay-price-check`, rules in pure `_shared/ebay-price-check.ts`, also imported by the app) use the platform's application token via `ebayAppToken`, never a dealer's account; the role gate, demo-bike refusal, 24-hour shared cache and per-dealership daily cap all sit on the server with service-role-only `ebay_price_lookups`, because eBay's daily Browse allowance is shared by every dealership.
