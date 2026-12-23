# Resync all InspectABike inspections for unsold bikes

## What I found

- 75 bikes are in stock and not sold. 55 of them have an inspection linked to InspectABike (all Broximo), 18 have an inspection with no InspectABike link, 2 have none.
- The InspectABike connection is live and working.
- The per-bike **Sync** button is safe, but there is no way to run it for every bike. An older bulk tool exists in the code but is not shown anywhere, and it is not safe to run as it is:
  - it covers sold bikes too;
  - it overwrites decisions already made here (an issue approved here could go back to "reported");
  - it does not close a job when InspectABike says the repair is done.
- Resyncing today would also push bikes backwards: 21 approved issues have a **deferred** job on bikes that are Ready or Listed. The stage check ignores "deferred", so a resync would move Ready bikes back to Repair.
- Jobs today on unsold bikes: 27 pending, 17 completed, all linked to an issue. 8 issues are marked repaired with no job at all (repaired inside InspectABike without being approved here). 5 issues still await a decision.

## What I will build

1. **Make the bulk resync safe** (the existing `inspectabike-backfill` function)
   - Only bikes that are not sold, collected, delivered, split for parts or demo.
   - Save issues the same way the per-bike Sync does: decisions made here are kept, "repaired" from InspectABike wins and completes its job.
   - After saving, any issue that is approved or awaiting a part and has no job gets one pending workshop job (same rule as approving in the app; never a duplicate).
   - Inspections with no InspectABike link are still looked up by bike reference, then frame number, as today. Hand-added issues are never touched.
   - No emails are sent during the bulk run.

2. **Fix the stage rule so deferred jobs do not pull bikes back**
   - An approved issue whose job is deferred no longer counts as work in progress when deciding the bike's stage. This fixes the per-bike Sync and the webhook too.
   - Listed bikes are never moved, as now.

3. **Add a "Resync all inspections" button** in Settings, in the InspectABike section, for owners and admins. It runs in small batches with a progress bar and ends with a summary: bikes checked, issues updated, jobs created, jobs completed, bikes not found in InspectABike, and any failures by reference.

4. **Run it once for you** after it is built, and report the summary. If I cannot run it with your session, you press the button once.

## What will change in your records

- Issue details, costs and statuses refresh from InspectABike for up to 73 bikes.
- Pending jobs whose issue InspectABike reports as repaired become completed. Completed jobs credit book time to the assigned mechanic, as usual.
- Bikes in Inspection, Awaiting approval, Repair or Ready may move stage to match their issues (for example Ready to Awaiting approval if InspectABike has a new undecided issue).

## What will not change

- Sold, collected, delivered and split bikes.
- The 8 issues already repaired without a job: no job is created after the fact, so no labour cost is added to those bikes.
- Issues deleted in InspectABike are not deleted here; the summary lists them so you can remove them.
- Invoices, listings and prices.

## Technical details

- `supabase/functions/inspectabike-backfill/index.ts`: filter via `bikes!inner` on `sold_at is null`, status not in sold/collected/delivered/split_for_parts, `is_demo = false`; latest inspection per bike; replace plain upsert with `upsertFaults` and the `${extId}:${i}` fallback key used by `inspectabike-sync`; return `jobs_created`, `jobs_completed`, `missing_remotely`.
- Extract the job-creation block from `_shared/fault-decision.ts` into one shared `ensureFaultJob(supabase, fault)` used by both; no part row is created by resync.
- `syncBikeStatusFromFaults` in `_shared/inspectabike.ts`: select `status, job:jobs!job_id(deferred)` and exclude deferred from `inProgress`. Put the decision in a pure helper with a Deno test (undecided, approved, approved+deferred, all repaired).
- `src/components/settings/InspectABikeBackfill.tsx`: update wording and summary fields, mount it in the InspectABike settings card.
- Deploy `inspectabike-backfill`, `inspectabike-sync`, `inspectabike-webhook`, `inspectabike-decision`, `consignor-portal`. No database changes.

## Optional ideas

- Create completed jobs for the 8 already-repaired issues so their labour (up to £25 each) shows in bike costs.
- Automatically remove undecided issues that InspectABike has deleted.
