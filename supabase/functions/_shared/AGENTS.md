# Accounting price updates

- Bike sale-price edits reprice only unpaid same-dealership sale invoices in a database trigger; price_pending events use the private scheduler token and existing provider IDs, with paid-provider checks and conditional completion so old requests cannot silently clear newer work.
- Pass the invoice business ID through QuickBooks authentication, settings refresh and invoice reads so automatic updates cannot use another dealership's connection.
- Fault decisions live once in fault-decision.ts, used by staff (inspectabike-decision) and token-scoped consignors (consignor-portal decide), so both create identical workshop work.
- Consignor spec edits are suggestions in service-role-only consignor_spec_submissions; only staff applying them (link_bike_components) changes bike parts, so a consignor can never alter live listings directly.
