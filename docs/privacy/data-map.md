# Privacy data map

## Stock part details and deletion

The details window reuses existing product fields and the dealership-protected supplier detail operation; no customer data is added or sent to a new service. Owners/admins may delete an unused stock line and its movement history only when it has no linked sale, inspection, part exchange, accounting postings or live listings. Existing invoice cancellation and reversal paths are unchanged. Product photos remain at their existing URLs; no files are made newly public. Purpose: legitimate interests in stock administration. No new personal fields or retention periods are introduced.

## Historical sold-parts catalogue

`historical_parts` retains product names, brand/category, SKU/barcode, public product photo URLs and catalogue prices solely as a dealership's previous-parts archive. No buyer identities, contact details, sale dates, costs, staff identities or free-text product descriptions are imported. Purpose: legitimate interests in catalogue continuity; the fields are non-personal product information. Read/import operations check the caller's dealership and staff role; table access is service-only. No new processor receives customer data. Entries remain until dealership deletion; archive data never enters accounting or stock totals. Existing product picture URLs remain with Shopify; images are not copied or made newly public.

## Mixed stock exchanges

Incoming bikes against part sales reuse the optional year, frame number, size, colour and bike type fields already collected for bike sales. Purpose: identify and describe acquired stock; lawful bases: contract and legitimate interests in stock traceability. Frame numbers remain dealership-scoped bike records under existing export/erasure and accounting retention rules. The existing 99spokes lookup receives only the user-entered model search, never the frame number or buyer contact details; no new processor or public exposure is added.

Incoming parts now link to the existing sale invoice through `parts.part_exchange_invoice_id`; bikes reuse their existing sale link. Individual item allowances become acquisition costs and the combined allowance reduces cash due, not the VAT sale value. Purpose: fulfil the exchange contract and maintain stock/tax records; lawful bases: contract and legal obligation. Existing dealership access and accounting retention apply. No new customer contact fields or processors are introduced; QuickBooks and Xero receive item descriptions and allowances through existing connections. Customer-facing invoices expose only the combined allowance, not internal acquisition links or stock details. Existing export/erasure rules retain financial records where legally required.

## Part-exchange invoice balance display

The existing invoice's combined part-exchange allowance is included in its token-protected customer-safe response to calculate and explain the balance due. Purpose and lawful basis: fulfil the sale contract. No incoming-bike identifiers, costs or additional buyer details are exposed; no public request writes to QuickBooks. Existing permissions and accounting retention remain unchanged.

## Customer and consignor directories

Existing contact IDs are matched to consigned bikes, non-cancelled invoices and build quotes to separate the two staff directories. A contact with both relationships appears in both; unlinked contacts remain in Customers until linked. Purpose: accurate contact management; lawful basis: legitimate interests in dealership operations. No new personal fields, recipients, permissions or retention changes are introduced. Existing dealership-scoped reads and export/erasure rules remain unchanged; classification does not delete contacts or their history.

## Potential sale drafts and multiple part exchanges

`sale_drafts.payload` retains the existing buyer contact/address details and sale terms, now including all proposed incoming bikes and their individual allowances. Purpose: prepare a potential sale; lawful basis: steps prior to contract at the buyer's request. List previews retrieve draft existence only, not buyer details. Authorised staff in the same dealership can reopen or delete the draft; failed draft loads cannot overwrite it. Recording the sale removes the draft in the same transaction. Abandoned drafts remain until staff delete them or the dealership is erased; no new automatic retention period is assumed.

Each incoming bike reuses `bikes.part_exchange_invoice_id` and its own `purchase_price`; invoices retain the combined allowance. Purpose: sale, stock acquisition and tax records; lawful bases: contract and legal obligation. Existing invoice/stock retention rules apply. QuickBooks/Xero receive each bike's individual acquisition amount via existing connections. One incoming bike can use the linked Cycle Courier swap; additional bikes are separate collections from the buyer address, only when booking is explicitly requested. No new processor or personal-data field is introduced.

## Investor balances and reports

The investor directory includes active staff holding investor as any of their roles, not just their primary role. A signed-in owner, admin or accountant sees only their dealership's investor names, emails and account IDs; the public directory operation uses caller permissions and the role-membership helper is kept outside the exposed API. Purpose and lawful basis remain investor relationship administration (contract and legitimate interests). No new personal fields, external services or retention changes are introduced.

`investor_accounts` stores an investor's opening cash balance, an optional balance note, the dealership and the staff member who last updated it. It links to the investor through `profiles.user_id`. Purpose: manage the investment relationship and calculate realised/projected returns; lawful bases: contract and legitimate interests. No new external recipient is introduced.

Only the investor and authorised owner/admin/accountant roles in the same dealership can read balances; only owners/admins can change them. Investor bikes, parts and jobs are used to calculate returns. Balances are included in dealership data exports and cascade on investor-profile or dealership deletion, subject to any applicable financial-record retention obligations.

## Linked courier booking recovery

Courier bookings use Cycle Courier's numeric bike-type IDs for collections, deliveries and linked part exchanges. Purpose and lawful basis remain fulfilment of the booking contract. Existing contact/address fields, recipients, permissions and retention are unchanged; no new personal-data fields are collected.

Existing buyer names, contact details and delivery addresses are reused in `bike_collections` for the outbound delivery and linked inbound part exchange. Purpose: fulfil the sale and collection contract; lawful basis: contract. No new personal fields, recipients or tracking are introduced. Dates remain unset until chosen separately. Booking-request reasons remain in dealership-scoped activity; only an authenticated manager can approve an override when submitting to Cycle Courier.

Cycle Courier receives the existing booking contact/address details through the dealership's existing connection. Pending entries are not presented as accepted courier orders. Existing export, erasure and retention rules remain unchanged. The owner must confirm the Cycle Courier data-processing agreement and retention policy as part of the full-app privacy review; this minimal map does not establish either.

## Invoice price synchronisation

Existing customer-linked invoice records are recalculated when the linked bike sale price changes. Purpose: accurate sales and tax records; lawful bases: contract and legal obligation. No new customer fields or recipients are introduced. Existing accounting-record retention and erasure restrictions remain unchanged.

Only invoice identifiers travel in the authenticated database event. QuickBooks and Xero receive the existing invoice information through the dealership's existing connection. Public invoice access continues to use the existing opaque link and customer-safe invoice projection.

This is a minimal feature entry, not a complete application data map. Run a whole-app GDPR audit to inventory existing personal data, retention and processor agreements.
## Purchase VAT treatment
Parts and bikes retain purchase VAT treatment alongside their existing customer-linked exchange and stock records. Purpose: accurate acquisition costs, VAT reclaim and tax reporting; lawful basis: legal obligation and contract. No new identity/contact data, processor or retention period is introduced. QuickBooks/Xero receive the recorded tax amounts through existing connections. Existing dealership access, export, erasure and accounting-record retention rules apply.

## Purchased-bike component cost separation
The combined drivetrain amount is stored in `bike_component_costs` with `cost_scope = drivetrain`, linked to the bike rather than a single fitted component. Purpose: accurate build and financial records (legal obligation and legitimate interests). Existing dealership and financial-role access, retention and bike-deletion cascades apply. No new personal details or external recipients are added.
The calculated `bikes.component_parts_cost` separates fitted-component additions from original acquisition prices, using existing dealership-scoped component-cost records. Purpose: accurate stock cost and profitability records; lawful basis: legal obligation and legitimate interests. No new personal details, recipients, access permissions or retention changes are introduced. Existing bike export and financial-retention rules continue to apply; the derived total is not an extra customer or staff record.

## Legacy investor investment imports
Individual bike removal records append-only indices on the original import; it excludes those financial contributions from all investor views without destroying original audit records. Only same-dealership owners/admins can remove entries. Existing exports include the removal indices; financial retention and authorised erasure rules are unchanged. No new processor or identity fields are introduced.
Worksheet sale annotations are recognised locally to locate the existing recorded sale amount; note text is not added to the saved investment fields or sent to any new recipient. Existing access and retention rules remain unchanged.
`investor_legacy_imports` stores the investor link, historical bike names and recorded purchase/sale/profit-share amounts, an explicit rounding adjustment, file name and import audit timestamps. Purpose: administer the investment contract and maintain accurate financial records; lawful bases: contract and legal obligation. The raw CSV is read locally and is not retained. Only same-dealership owners/admins import or remove history, accountants can read it, and investors can read their own history. No data is sent to accounting or another processor. Records are included in dealership exports and cascade on authorised profile/dealership erasure; retain financial records for six years after the relevant financial year where legally required, with deletion otherwise available to managers. Existing erasure approval must consider this legal retention obligation. Privacy notice addition: “We keep investor contribution and historic investment records to administer your investment and meet financial record-keeping obligations, normally for six years after the relevant financial year. Access is limited to you and authorised dealership staff.”

## Manual investor payouts

`investor_payouts` records investor identity, amount, payment date, optional 500-character note and recording staff identity/timestamps. Purpose: administer the investment contract and maintain accurate payout records; lawful bases: contract and legal obligation. Only same-dealership owners/admins record payouts; the investor and authorised owner/admin/accountant roles can read them. Records are immutable in the app to preserve the financial audit trail, included in dealership exports, and retained for six years after the relevant financial year where required. Existing approved dealership/profile erasure cascades remain subject to this retention review. No bank details are collected, no payment is sent, and no external processor is added. GraphQL schema discoverability is intentional for this authenticated data table; restrictive tenant and investor/manager read policies protect the actual records.

## Investor allocation changes

Owners/admins may edit unsold investor bike profit splits or return those bikes to dealership ownership. Existing bike_activity records store previous/new investor links, ownership and split percentages with the staff actor, for investment administration and financial audit (contract/legal obligation). Completed investments stay locked. No personal fields or processors are added; existing dealership isolation, data export and financial retention apply.

## Bike tracking dates
`bikes.consigned_on` records when a customer consignment arrived, separately from purchase_date, to administer the consignment relationship and measure holding time (contract/legitimate interests). No date is inferred or backfilled. Reports allow authorised owners/admins/accountants to edit dates under existing dealership-scoped bike policies; updates are recorded in existing bike activity. No new processor or public exposure is added. Existing bike export, approved erasure and financial-record retention apply; retain where required for six-year financial obligations, otherwise only while the relationship/operational purpose remains relevant.

## Investor administrative status
`investor_status` stores investor identity, dealership, active/inactive label and last updating staff identity/timestamps. Purpose: administer investor relationships (contract and legitimate interests). Only same-dealership owners/admins change status; accountants and investors read permitted rows. Status does not affect financial records or staff access. Included in dealership exports; cascade on authorised profile/dealership erasure, with the same financial-record retention review as investor accounts (six years where required). No external processor or contact details are added. Authenticated GraphQL schema discoverability is intentional; tenant/role policies protect all rows.

## External dealer investor memberships
`investor_memberships` stores only an existing investor user ID and investing dealership ID, plus audit timestamps. Purpose: allow a dealer to view their own investments elsewhere with one login; lawful bases: contract and legitimate interests. A protected caller-owned portfolio returns only investment financial/specification/progress facts, never buyer contacts, courier addresses, staff identities or provider credentials. General dealership table permissions remain unchanged. Links are included in dealership exports and cascade on approved profile/dealership erasure. Retain while the investment relationship/history needs authorised access; financial records retain existing six-year legal-obligation rules. No new processor is introduced. Privacy notice wording: “If you also run a dealership, your account may be linked separately to investments with another dealership. You can see only your own investment records there; your dealership’s stock and customer records remain separate.”

`app_settings` key `shop_address:<dealership>` stores the dealership's own shop address as free text, asked for in setup step 1 and editable in Settings → System. Purpose: identify the shop during setup and on future dealership documents; lawful basis: contract with the dealer. It is dealership data, but for a sole trader it may be their own address. It is readable by that dealership's signed-in staff and changed only by its admins; it is not sent to any third party. Retention and its place in the dealership export and deletion flow are not yet recorded and should be confirmed at the next privacy audit.

`bikes.is_demo`, `invoices.is_demo` and `external_owners.is_demo` mark first-login walkthrough practice records only. The demo customer is a made-up contact named "Demo customer" holding no real person's details. Demo records are never sent to eBay, Shopify, Squarespace, QuickBooks, Xero, InspectABike, Cycle Courier Co or the email service, and "Remove demo bike" deletes them with their photos, practice sale and invoice.

## Shopify store standards and handles
`bikes.shopify_handle` and `shopify_listings.managed_tags` retain product identity and the app's generated tags; purpose: prevent duplicate products and preserve store edits (contract/legitimate interests). They contain product details, not customer identity; existing bike/listing export, erasure and retention rules apply. Shopify cost uses existing stock, transport and workshop costs and contains no customer data. CSV handle imports read only Handle and Variant SKU, do not upload the input file to an external service, and save matching handles in the caller's dealership. Cost is sent only as Shopify inventoryItem.cost or an authorised CSV column, never product text or public metafields. No new processor or personal-data collection is introduced.

Supplier parts lists and stock history (parts_suppliers, parts_supplier_prices, parts_supplier_part_details, parts_supplier_imports, part_stock_movements) hold commercial data: supplier names, the dealer's account code with each supplier, part details and trade prices. The only personal data is the staff member's name saved on each upload and stock movement (created_by_name), kept for stock audit (legitimate interests). Pictures are loaded from the supplier's own website with no referrer; no new processor receives personal data. Existing dealership isolation applies, and supplier prices are never returned to mechanic-only accounts.

## Invoice cancellation

`invoices.cancellation_requested_at` records when an authenticated owner/admin starts cancellation. Cancelled invoices and recorded deposits are retained for existing sales/tax obligations (contract and legal obligation), with a dealership-scoped bike activity record of the actor and reason. Only unused incoming exchange stock may be returned; worked-on stock and active courier orders block cancellation. Existing QuickBooks/Xero connections receive invoice/journal identifiers only; no new processor or customer fields are introduced. Refunds remain separate. Existing accounting retention and export/erasure rules apply.

## Public website bike search

- `public-bike-search` receives a website visitor's search text and IP address. The IP is never stored: only a keyed SHA-256 hash is kept in `public_bike_search_usage` as a rate-limit counter, deleted after 2 days. Search text and results are cached for 24 hours in `public_bike_search_cache` with no visitor link. Both tables are service-role only. Search text is sent to 99spokes (existing processor); no customer contact details are involved.

## Form enquiries (Typeform submissions)

- `typeform_submissions` holds enquirers' name, email, phone, postcode, bike details, ownership statement and photos. Purpose: assess and make an offer the person asked for; lawful basis: steps before a contract. No new columns were added in December 2026: the sectioned view, card badges and bike prefill read answers already stored in `raw_payload`.
- Imports now also store the form's question titles (no personal data) inside `raw_payload`.
- Customer photos are copied to the public `bike-photos` bucket under `typeform/<response id>/`; HEIC photos are stored as JPEG and the HEIC copy removed. Failed copies are retried for 48 hours.
- The notification email to dealership staff now also carries size, condition, faults, ownership, postcode, preferred contact method and the bike wanted. It goes only to the dealership's own notification recipients via the existing email processor.
- When staff create a bike, the customer's description is copied to the bike as unverified claims; the customer is still an `external_owners` row under existing export and erasure rules.

## Dealership provider connection isolation

Typeform, QuickBooks and Shopify reads, token refreshes, writes, listings and imports use the record owner's dealership only. Signed Typeform/QuickBooks connection state carries the initiating dealership; Shopify holds a newly approved store in service-role-only `shopify_oauth_states.pending` until a signed-in manager claims its one-time code. Purpose: attach the store requested by that manager (contract/legitimate interests); no new customer fields or processor. The claim expires in seven days, is removed when used, and stale holds are purged on the next Shopify callback. Existing form/invoice retention is unchanged. No access tokens travel to the browser.
