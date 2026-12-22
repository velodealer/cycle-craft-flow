# Fix eBay listing failure for bikes with many photos

## What is happening

BPS-BMC-0453 has 23 listing photos. eBay accepts up to 24 photos, but also limits the combined length of all photo web addresses to 3,975 characters. This bike's 23 addresses add up to 4,016 characters, so eBay rejects the listing. Each address is short enough on its own (longest is 180, limit 500); only the combined total is over.

The app currently checks only the photo count (24), never the combined length, so any bike with roughly 23 or more guided photos will hit this.

## What will change

1. Before sending photos to eBay, the app will fit them to eBay's combined limit:
   - First, shorten the "version" tag on the end of each photo address (it only exists so a retaken photo shows fresh). This saves enough to keep all 23 photos on this bike, with no photo removed.
   - If a bike is still over the limit after that, keep photos in their listing order and leave off the last ones that do not fit.
2. The listing check screen will show the real number of photos eBay will receive, with a warning such as "22 of 24 photos will be sent — eBay limits the total photo address length" when any are left off, instead of failing at the last step.
3. The same rule will apply to stock parts listed on eBay, which share the same limit.
4. Shopify and Squarespace are unaffected and keep sending every listing photo.

No bike data is changed. After the fix, listing BPS-BMC-0453 again should go through with all 23 photos.

## Technical details

- New pure, import-free helper `supabase/functions/_shared/ebay-image-budget.ts`: `fitEbayImageUrls(urls)` returns `{ urls, dropped }`, enforcing max 24 URLs, 500 characters each and 3,975 total. When over budget it rewrites `?v=<digits>` to a base-36 value (still unique per retake), then drops from the end.
- `_shared/ebay-listing.ts` (around the "Photos: up to 24" block): replace `photos.slice(0, 24)` with the helper; add a `warn` checklist entry and a `warnings` item when `dropped > 0`. Photo size lookup must keep using the original stored addresses.
- `_shared/part-listing.ts`: use the same helper in place of `.slice(0, 24)`.
- Deno test `_shared/ebay-image-budget_test.ts`: the 23 real-shaped URLs (4,016 characters) fit with none dropped; a 24-photo set over budget drops only trailing photos and keeps order; a URL over 500 characters is excluded; output total never exceeds 3,975.
- Redeploy `ebay-sync-bike` and `sync-part-listing`, then confirm the listing check for BPS-BMC-0453 reports 23 photos with a total under the limit. The final publish to eBay is left for you to press.
