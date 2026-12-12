# Privacy data map

## Linked courier booking recovery

Existing buyer names, contact details and delivery addresses are reused in `bike_collections` for the outbound delivery and linked inbound part exchange. Purpose: fulfil the sale and collection contract; lawful basis: contract. No new personal fields, recipients or tracking are introduced. Dates remain unset until chosen separately. Booking-request reasons remain in dealership-scoped activity; only an authenticated manager can approve an override when submitting to Cycle Courier.

Cycle Courier receives the existing booking contact/address details through the dealership's existing connection. Pending entries are not presented as accepted courier orders. Existing export, erasure and retention rules remain unchanged. The owner must confirm the Cycle Courier data-processing agreement and retention policy as part of the full-app privacy review; this minimal map does not establish either.

## Invoice price synchronisation

Existing customer-linked invoice records are recalculated when the linked bike sale price changes. Purpose: accurate sales and tax records; lawful bases: contract and legal obligation. No new customer fields or recipients are introduced. Existing accounting-record retention and erasure restrictions remain unchanged.

Only invoice identifiers travel in the authenticated database event. QuickBooks and Xero receive the existing invoice information through the dealership's existing connection. Public invoice access continues to use the existing opaque link and customer-safe invoice projection.

This is a minimal feature entry, not a complete application data map. Run a whole-app GDPR audit to inventory existing personal data, retention and processor agreements.