# Sale preparation

- SaleDraftActions is shared by Bikes and Listings; list queries load only draft existence, and reopening loads the full bike as the signed-in caller to avoid displaying buyer details in inventory lists.
- RecordSaleDialog stores every incoming bike in sale_drafts.payload.partExchanges and restores legacy partEx drafts so draft upgrades cannot lose an incoming bike.
- Multiple part exchanges use one record_bike_sale transaction; invoices.part_exchange_value is the summed allowance, while each incoming bike's purchase_price and part_exchange_invoice_id are the authoritative individual cost and link.
- Only the first incoming bike uses Cycle Courier's existing linked swap payload; additional incoming bikes use separate collection orders so a second return never duplicates the outbound delivery.
- Specification section saves persist only that section's component costs through save_bike_component_costs; retain other section drafts so one save cannot discard unsaved prices elsewhere.