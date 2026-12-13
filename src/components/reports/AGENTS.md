# Reports

- Top summaries use reportSummary: current is today's unsold inventory, sold is date-filtered bike sales; asking-price profit uses bikeVat, while realised profit retains reportMetrics revenue inputs.

- Build report margins with the shared bike VAT rules and the dealership VAT-registration setting; aggregate each row's VAT-adjusted margin so export reclaim is counted once everywhere.
- Purchase-date averages use purchaseAge.ts calendar days and exclude customer consignments entirely; their independent age uses consigned_on with no inferred dates. Sold durations stop at sale. Missing-date warning popups preserve selected rows while each date-only save updates report data in place, so the popup stays open and stages never change.
