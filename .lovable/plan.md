# Give each dealership its own Typeform, QuickBooks and Shopify connection

## What is wrong

Typeform, QuickBooks and Shopify each keep one connection for the whole platform instead of one per dealership. Broximo connected first, so every other dealership's owner sees Broximo's connection in Settings.

Confirmed today:

- Signed in as secondhandbikepart@outlook.com (dealership "Secondhand Bike Parts", created tonight), Settings shows Broximo's Typeform account and Broximo's QuickBooks company.
- That owner could list Broximo's Typeform forms and QuickBooks accounts, change the QuickBooks account and VAT mapping, pull in form entries, or press Disconnect and cut Broximo off.
- Pressing Connect there would replace Broximo's connection with the new account.
- Nothing has been changed so far: Broximo's QuickBooks (connected 27 Oct) and Typeform (connected 14 Sep) are untouched, the account mapping is intact, and no forms were altered tonight. Secondhand Bike Parts has no bikes or invoices, so nothing of theirs was posted to Broximo's books.
- eBay, Xero, Squarespace, InspectABike and Cycle Courier Co are already kept per dealership and are not affected.

Until this is fixed, do not press Connect, Disconnect or save anything under Typeform, QuickBooks or Shopify while signed in as Secondhand Bike Parts.

## What will change

1. Typeform: each dealership sees and manages only its own connection, forms and entries. A dealership with nothing connected sees "Not connected" and a Connect button. Incoming entries and the 15-minute check use the connection of the dealership that owns the form.
2. QuickBooks: the same. Status, account list, VAT codes, account mapping, Connect and Disconnect all act on the signed-in person's dealership only. Splitting a bike for parts posts to that bike's dealership's books.
3. Shopify: the same for its connection and settings. The one existing Shopify row is an old, inactive leftover with no dealership; it will be removed.
4. Connecting: the sign-in round trip to Typeform, QuickBooks and Shopify remembers which dealership started it, so the result is always saved against that dealership.
5. A database rule that makes a connection without a dealership impossible, so this cannot come back.
6. Broximo's existing Typeform and QuickBooks connections stay exactly as they are; no reconnecting needed.

## How it will be checked

- A self-undoing database test: a second dealership cannot see or change the first one's connection, and a connection with no dealership is refused.
- Small tests for the connect round trip: a tampered or expired link is refused, and the dealership cannot be swapped.
- In the app, signed in as an owner of a different dealership: Typeform, QuickBooks and Shopify all show "Not connected"; Broximo's still show connected.
- Not possible to check from here: a real Connect to a second Typeform or QuickBooks account, which needs that account's sign-in.

## Technical details

- `_shared/typeform.ts`, `_shared/shopify.ts`, `_shared/quickbooks.ts`: `loadIntegration`, `saveSettings`, `loadSettings`, `getTypeformAuth`, `getQboAuth`, `qboFetchAuthed`, `refreshCapabilities` take a required `businessId` (the same shape eBay, Xero and Squarespace already use); no optional fallback remains.
- `typeform-oauth`: every action uses the caller's `business_id`; `typeform_forms` reads and writes filter by it (currently `select('*')` and `form_id`-only lookups); a form already owned by another dealership is refused; disconnect only touches that dealership's forms. OAuth state (already HMAC-signed) also carries the business id.
- `typeform-webhook`, `typeform-poll`: token loaded per form's `business_id`; the poll loops per dealership; the webhook's "first business" fallback for unknown forms is removed (unknown forms are ignored).
- `quickbooks-oauth`: caller's `business_id` resolved alongside the role; state becomes an HMAC-signed value carrying business id and expiry instead of a value stored on the shared row. `quickbooks-capabilities`, `quickbooks-break-bike` (unscoped `is_active` read and `getQboAuth`), `quickbooks-sync-purchase` line 206, `quickbooks-invoice-doc` line 43 pass the row's `business_id`.
- `shopify-oauth` and Shopify listing/webhook helpers: pass the caller's or the bike's `business_id`; `shopify_oauth_states` records the business; webhooks keep matching by shop domain.
- Migration: delete the dealership-less inactive `shopify` row, `ALTER TABLE integrations ALTER COLUMN business_id SET NOT NULL`, replace the partial unique index with a plain unique `(name, business_id)`.
- Tests: Deno tests for the signed state helper in `_shared`; rollback-only `supabase/tests/integration_isolation.sql`.
- Update the root AGENTS.md rule on provider credentials and the multi-tenancy memory, which still describes shared connections as a known limit.

## Not included

- A second dealership sharing the same Typeform form as another; a form belongs to one dealership.
- Any change to eBay, Xero, Squarespace, InspectABike or Cycle Courier Co.
