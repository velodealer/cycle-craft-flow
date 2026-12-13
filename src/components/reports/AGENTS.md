# Reports

- Top summaries use reportSummary: current is today's unsold inventory, sold is date-filtered bike sales; asking-price profit uses bikeVat, while realised profit retains reportMetrics revenue inputs.

- Build report margins with the shared bike VAT rules and the dealership VAT-registration setting; aggregate each row's VAT-adjusted margin so export reclaim is counted once everywhere.
- Purchase-date averages use purchaseAge.ts calendar days, exclude unknown/invalid dates and keep existing intake-age metrics separate; sold purchase-to-sale averages freeze at the report sale date and follow the sold date range.
