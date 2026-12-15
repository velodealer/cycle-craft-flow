# Sale preparation

- Consigned purchase prices are derived by database triggers from asking price, recorded bike costs and the matching private agreement; price inputs stay read-only and agreement saves refresh the bike so all list/report consumers use the stored result. Agreement deductions are not an extra prep cost.

- Internal list thumbnails use BikeThumbnail with listing_photos and photos; keep thumbnail fallback separate from marketplace publishing, which never uses intake photos.

- SaleDraftActions is shared by Bikes and Listings; list queries load only draft existence, and reopening loads the full bike as the signed-in caller to avoid displaying buyer details in inventory lists.
- RecordSaleDialog stores every incoming bike in sale_drafts.payload.partExchanges and restores legacy partEx drafts so draft upgrades cannot lose an incoming bike.
- Mixed part exchanges use record_stock_sale (wrapping record_bike_sale for bike handling); invoices.part_exchange_value is the summed allowance, while incoming bikes/parts retain individual purchase_price/cost_price and part_exchange_invoice_id links.
- Bike sale drafts retain incomingParts alongside legacy partExchanges; only bikes enter courier booking payloads, so exchanging a part never creates a bike return leg.
- Only the first incoming bike uses Cycle Courier's existing linked swap payload; additional incoming bikes use separate collection orders so a second return never duplicates the outbound delivery.
- Specification section saves persist only that section's component costs through save_bike_component_costs; retain other section drafts so one save cannot discard unsaved prices elsewhere.
- Purchased bikes retain acquisition price; the database derives component_parts_cost for additions. Component-only builds retain purchase_price_from_components with zero extra total; all profit/total-cost consumers use additionalComponentPartsCost once, never for acquisition VAT or stock postings.
- BikeListPrices edits only asking, eligible acquisition and applicable sale prices, checks returned updated rows, and refreshes list totals; total cost/profit remain calculated through bikeListPrices.ts using the bike record as revenue and valid export evidence. Existing invoice repricing triggers remain authoritative.
- Consigned sales may carry a per-item consignor credit distinct from the buyer allowance: record_stock_sale stores the totals on the sold bike (credit and credit-minus-allowance adjustment), incoming items take the credit as cost, and payouts (database trigger and consignment.ts) use sale price plus the adjustment — so invoice, stock cost and payout cannot drift; a BEFORE trigger clears both when the sale is undone.
