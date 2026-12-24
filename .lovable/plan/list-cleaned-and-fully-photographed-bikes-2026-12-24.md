# List cleaned and fully photographed bikes

## Current state

- The Listings page loads only `ready` and `listed` bikes.
- The normal stage dialog and the admin status menu block Photos/Ready/Listed moves when non-deferred workshop jobs are open.
- Guided photos move a bike to Ready only when its current stage is Photos.
- Marketplace auto-promotion and the manual Shopify tick promote only Ready bikes.
- Inspection/fault sync can move a Ready bike back to Awaiting Owner Approval or Repair.
- Inspection completion treats any listing photo as enough for Ready, rather than checking the complete guided set.
- Current data has 20 Inspection bikes with listing photos; the complete-guided-photo check will decide which are eligible.

## Required behaviour

- A bike can be listed from Inspection, Awaiting Owner Approval, Repair, Photos or Awaiting Listing once every current guided photo step is complete.
- Permitted “Not fitted”/other skips count; optional extra photos do not replace a required step.
- Open inspection issues, approvals and workshop jobs do not block listing.
- Intake and Cleaning bikes cannot be listed.
- Deferred-job handover protection for collection/delivery stays unchanged.
- Existing bikes are not bulk-moved between stages.

## Changes

1. Add one small, pure stage-eligibility helper for the post-cleaning listing stages, with Deno tests.
2. **Listings:** load all post-cleaning stages plus Listed, check guided-photo progress for every unlisted candidate, and show only complete sets. Make the Awaiting listing filter include eligible Inspection/Approval/Repair/Photos bikes as well as Ready; update the empty wording.
3. **Awaiting photos:** show every post-cleaning bike with an incomplete guided set, including bikes that already have some listing photos or open workshop jobs. Complete bikes leave this page and become listable.
4. **Guided photos:** “Continue to listing”/“Use as listing photos” saves the ordered listing images and moves any eligible unlisted stage to Awaiting Listing, not only the Photos stage. Intake and Cleaning remain excluded.
5. **Stage controls:** remove the open-workshop-job block from the normal stage dialog and the admin status menu for Photos/Ready/Listed. Keep the collection/delivery override and handover checks. Remove the Jobs warning that says un-deferring a job makes it block listing.
6. **Inspection paths:** when inspection completion chooses Photos versus Awaiting Listing, use complete guided-photo progress rather than `listing_photos.length`. Fault sync must not pull a bike back out of Awaiting Listing or Listed; it can still update Inspection, Awaiting Owner Approval and Repair.
7. **Database:** replace `promote_bike_to_listed` so a successful eBay/Shopify/Squarespace listing can promote any eligible post-cleaning stage and records the real previous stage in bike history. Apply the same stage set to the manual Shopify auto-list trigger. No new columns or tables.

## Tests and checks

- Pure tests: Inspection, Approval, Repair, Photos and Ready are eligible with a complete guided set; Intake/Cleaning are not; incomplete sets are not; permitted skips count and extras do not.
- Database rollback test: promotion works from each eligible stage, refuses Intake/Cleaning/Sold, and logs the actual previous stage.
- Fault-stage test: Ready and Listed are never moved backwards by inspection/fault synchronisation.
- Browser check with isolated data: a fully photographed Inspection bike and a Repair bike with an open job appear in Listings and can be moved to Awaiting Listing; an incomplete bike stays in Awaiting photos; Cleaning does not appear.
- Run the existing guided-photo and listing tests. Do not create or update a real marketplace listing during checks; no live bike stages will be changed for verification.
