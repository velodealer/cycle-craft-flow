# Investor reports

- Legacy investor CSVs use `legacyInvestments.ts` for deterministic parsing and recorded returns, with an atomic SECURITY INVOKER import RPC, immutable tenant-scoped batches and server-derived duplicate fingerprints; no live stock or accounting writes occur. `summariseInvestor` is the shared fund rule: opening capital + realised live/legacy returns + explicit rounding adjustments − current unsold acquisition costs.
