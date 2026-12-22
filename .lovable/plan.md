# Inspections without InspectABike

## What I found

- Only Broximo Prestige Steeds is connected to InspectABike. VDMS Ltd, Probiketrader, Aal Me Limited and Eveloce are not connected and have no inspections or issues recorded.
- There is no way to add an issue by hand today. Every issue arrives from InspectABike.
- "Start inspection" on the Inspection page always sends the bike to InspectABike, and so does moving a bike into the Inspection stage.
- Approving or declining an issue, and marking its repair job done, always contacts InspectABike first and stops if that fails.
- The inspection card on a bike already works without InspectABike for notes and "Complete inspection".

## What will change

### For a dealership not connected to InspectABike

- The Inspection page's "Start inspection" opens the bike's own inspection card instead of sending it to InspectABike.
- Moving a bike into Inspection no longer tries to send it to InspectABike.
- The inspection card hides the InspectABike box (Send, Refresh, Edit link) and the report link field.
- InspectABike stays optional in Settings, so a dealership can connect later.

### Adding issues by hand

- The inspection card gets an "Add issue" button with: title, part of the bike (optional), description (optional), parts cost and labour cost.
- An issue can be edited or removed until it is approved or declined.
- Adding the first issue ticks "Issues found" for that inspection. Completing the inspection then moves the bike to Awaiting Approval, as now. With no issues it goes to Photos or Ready, as now.
- Hand-added issues appear in Repairs exactly like InspectABike ones. Approving creates the workshop job and the parts cost, declining creates nothing, and undo works the same.
- Marking the repair job done marks the issue repaired, and the bike moves on once every issue is repaired or declined.
- A consignor can still approve or decline these issues from their link.

### For Broximo (connected)

- Nothing changes for issues that come from InspectABike.
- "Add issue" is also available, for anything spotted outside the InspectABike report. Those issues stay in VeloDealer and are never sent to InspectABike.

## Assumptions to confirm

- Mechanics, admins and owners can add issues. Only admins and owners approve or decline, as now.
- The person adding the issue enters the parts and labour costs.

## Technical details

- No table changes. A hand-added issue is an `inspection_faults` row whose `external_fault_id` is `manual:<uuid>`, which keeps the existing unique key and keeps InspectABike sync and webhooks from ever matching it.
- New pure rule module `_shared/manual-fault.ts` (`isManualFault`, input validation) with a Deno test.
- New edge function `inspection-fault-manual` (actions add, update, remove): Zod validation, `requireRole` admin/owner/mechanic, `assertTenantRow` on the bike, creates the inspection row if missing, refuses edits once decided, sets `has_issues`, logs bike activity and calls `syncBikeStatusFromFaults`. Writes stay service-role, so RLS on `inspection_faults` is unchanged.
- `_shared/fault-decision.ts` and `inspectabike-complete-repair` skip the InspectABike call for manual issues and keep every local step (job, part, status, bike stage). Tests cover both paths.
- A dealership counts as connected only when it has its own InspectABike connection. A small signed-in status read returns just that yes/no (no tokens), used by the Inspection page, the inspection card and `ensureInspectionQuietly`.
- The shared-key fallback in `iabFetch` stays for existing linked inspections, but new inspections are not created through it for unconnected dealerships.
- UI: `InspectionTask.tsx`, `InspectionFaults.tsx` (add/edit/remove, "Added by hand" label), `InspectionPage.tsx`, `JobsPage.tsx` wording.
- Checks: Deno tests, a rollback-only database check that a manual issue approves into a job and releases the bike once repaired, and desktop and phone browser checks of adding, editing and approving an issue.
- Update the InspectABike memory and `_shared/AGENTS.md` with the manual-issue rule.

## Optional ideas

- Photos on hand-added issues.
- A saved list of common issues with default prices.
