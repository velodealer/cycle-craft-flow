# Investor reports

- Legacy investor CSVs use `legacyInvestments.ts` for parsing and recorded returns, immutable original batches and duplicate fingerprints; individual removal uses the owner/admin-only SECURITY INVOKER `remove_legacy_investment` RPC and append-only original entry indices. `activeLegacyEntries` keeps indices stable; `legacyTotals` excludes removed returns and drops the batch adjustment only when no entries remain. No live stock or accounting writes occur. `summariseInvestor` is the shared fund rule: opening capital + realised live/legacy returns + explicit rounding adjustments − manual payouts − current unsold acquisition costs.
- Worksheet sale labels may carry parenthesised notes; use only the adjacent recorded money value and reject multiple sale rows, so annotations cannot inflate historic revenue.

- Manual payouts use immutable tenant-scoped investor_payouts rows and an owner/admin-only SECURITY INVOKER RPC with stable request UUIDs for safe retries; they reduce available funds but never opening capital, profits or ROI, and do not send bank payments.

- Allocation edits/removal use manage_investor_bike with expected investor/share checks and bike-row locking; the owner/admin-only database trigger protects direct writes too. Only unsold/unarchived bikes may change, removal returns ownership to the dealership without changing bike values, and both actions write before/after bike history.

- The allocation picker loads fitted parts, jobs, component additions and logistics, then uses investorBikeMetrics for total build cost so its display matches investor reports; acquisition-based fund deductions stay separate unless the owner changes that rule.

- AllocateBikeDialog fits within the dynamic viewport, keeps its header/actions outside a scrollable details region, and preserves the nested bike-list scrolling, so Allocate remains reachable on short screens and phones.

- Investor administrative status is stored separately in investor_status to preserve unset opening balances and all financial history; set_investor_status is tenant-scoped and SECURITY INVOKER. InvestorOverview uses equal-weight valid ROI averages, counts retained legacy purchases/bikes, and reserves potential sales for unsold live asking prices.

- My investments places funded bikes below summary figures and before payouts/legacy history; narrow screens use semantic lists with expandable cost breakdowns and wide screens retain the comparison table, so all financial facts remain available without sideways phone scrolling.

- Holding/annualised metrics use investorDeployment.ts and recorded purchase/sale dates, excluding undated legacy and zero-day annualisation; InvestorPerformance is shared by dealer detail and investor home so formulas and labels agree. CapitalDeployment uses unsold acquisition deductions and preserves negative cash/over-100% utilisation; owner opportunities are informational, never automatic writes.

- External investors use investor_memberships and the private caller-owned portfolio projection, never broader tenant policies or global investor staff roles; this keeps home dealership permissions separate from investments elsewhere.
