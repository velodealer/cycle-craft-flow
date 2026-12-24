# Shopify store standards, cost and duplicate-listing fixes

## What I found in the current code and data

- "as_new" counts as brand new in three places: the "Brand new bike?" answer, the Google Shopping condition, and the eBay CSV (exported as 1000). All three test for the word "new" anywhere in the condition.
- Type is exported as the raw value ("road") or "Bicycle" when blank. Tags are the raw type, make, material, size and year. Product category is always the base category.
- Your uploaded template already has a "Cost per item" column, but nothing fills it. The live sync never sends a cost.
- The handle is rebuilt from the title on every export, and no handle is saved anywhere.
- The live sync uses the vendor and product type saved on the Shopify connection ahead of the bike's make, and replaces all tags on every sync, so tags added in Shopify are lost.
- The live eBay listing does not use the bike's condition at all: it uses the eBay condition chosen for that bike, then the account default, then "Used".
- Your data today: 39 bikes have no condition, 33 have no type, 31 have no frame material, and one bike has the type typed as "Gravel". Expect warnings for these on the check screen.

## What changes for every dealer (bug fixes)

1. Condition: only the exact value "new" (any case, spaces ignored) is brand new. Fixed in "Brand new bike?", Google Shopping condition and the eBay CSV. The eBay CSV uses the same condition as the live eBay listing: the one chosen for the bike, else the account default, else Used.
2. Cost: "Cost per item" is filled on the main product row only, as a plain number with 2 decimals. If the template has no such column it is added after Variant Price; the default layout gets it in the same place. Unknown cost is left blank with a warning, never 0. A new setting chooses "Total cost" (default) or "Purchase price only". The live sync sends the same figure as the product's cost.
3. Who sees cost: only admin, owner and accountant. For anyone else the whole column is left out of the file, and cost is hidden on the check screen.
4. Duplicates: the handle is saved the first time a bike is exported or synced, and reused from then on, whatever happens to the title. A new upload in Settings reads a Shopify product export, matches each row to a bike by Variant SKU and saves its existing handle. A SKU that appears twice is reported and skipped.
5. Check screen: before any Shopify download, a preview lists each bike with type, brand, condition, tags, cost and warnings. Download is allowed with warnings after you confirm.

## What changes only with "Use store standards" on

A new switch in Settings > Listing Formats > Shopify, saved per dealership. It is turned on for your dealership and off for all others. No business name appears on screen.

- Condition text: New, As new, Ex-demo, Used - Excellent, Used - Good, Used - Fair, Used, exactly as you listed. Warnings for a blank condition and for New with "used" in the notes.
- Type: your exact list, including "Cyclocross bike" and the two electric rules. bmx, folding, cargo, tandem and recumbent get a readable label plus a "no collection" warning. A blank type is left blank with a warning; never a raw value, never "Bicycle".
- Product category: the base, plus Road Bikes, Gravel Bikes, Mountain Bikes, Electric Bikes or Hybrid Bikes when the type matches. The Google product category follows it.
- Brand: Vendor and the brand metafield are the bike's make, trimmed, in one fixed spelling. "S-Works" becomes Specialized. A make not on the fixed list keeps its spelling unless it was typed all in capitals or all in lower case, which is tidied to capitalised words. Blank make gives a warning. The dealership name and the vendor saved on the Shopify connection are never used.
- Tags: brand_, type_, material_, groupset_, shifting_electronic and condition_ tags as you listed, plus "Size X" and the year. Unknown values are left out. Both electric types use type_electric_bike; types without a collection get no type tag.
- Material: trimmed, and "Carbon Fibre" becomes "Carbon".
- Warning when a Shimano, SRAM or Campagnolo name in the title disagrees with the groupset.
- Live sync: tags added in Shopify are kept. Only tags VeloDealer created are replaced.

## Decisions I made that you may want to change

- The check screen appears for every dealer, because cost and missing-detail warnings apply to everyone. Standards rows only show when the switch is on.
- The live sync always sends cost, whoever presses the button, because the figure is never shown to them.
- If a handle cannot be saved, the export stops with a message rather than risk a second product.
- The eBay CSV cannot ask eBay which conditions a category allows (the live listing does), so it uses eBay's number for the chosen condition directly.

## Technical details

- One pure module, `supabase/functions/_shared/shopify-standards.ts`, imported by the browser and the edge functions (same pattern as `part-tokens`): `isNewCondition`, `conditionText`, `shopifyType`, `productCategory`, `brandName`, `standardTags`, `materialText`, `costPerItem`, `handleFor`, `mergeTags`, `parseHandleExport`, and `standardsWarnings`. Tests in `shopify-standards_test.ts`.
- eBay condition ids move to a pure `_shared/ebay-condition.ts`, used by `ebay-listing.ts` and the CSV's `ebayCondition()`.
- Cost: the total-cost sum moves out of `bikeListPriceSummary` into a pure `_shared/bike-total-cost.ts` (with `preparationCosts`), re-exported from `src/lib/bikeListPrices.ts`, so the Bikes list, CSV and live sync share one sum. Existing `bike-list-prices_test.ts` must still pass.
- `src/lib/listingCsv.ts`: both Shopify paths (template and default) build their standard columns from one function fed by the shared module; loads parts, jobs and VAT status for cost only when the caller may see cost; returns a per-bike preview alongside the CSV.
- `src/lib/shopifyTemplate.ts`: `resolveSource` uses `isNewCondition`; with standards on, `field:condition`, `field:make` and `field:frame_material` return the standard text.
- `_shared/shopify-listing.ts`: with standards on, sets productType, vendor, category-independent tags and the condition, brand and material metafields from the shared module; sends `inventoryItem.cost`; passes the saved handle on create and stores the returned handle; reads current tags and merges with the last set VeloDealer wrote. First build step: confirm against Shopify's API reference that `productSet` accepts a variant cost and a handle; if not, set them with the matching follow-up call.
- Database (one migration): `bikes.shopify_handle text`; `shopify_listings.managed_tags text[]`; a `shopify_standards` branch in `validate_app_setting` (enabled true/false, cost basis total/purchase); one settings row `shopify_standards:<your dealership id>` with enabled true. The handle column is not in the list that marks a manual listing as changed. I will check who may write settings rows before adding the switch, and keep it to admin and owner.
- UI: switch, cost setting and handle upload in `ShopifyTemplateSettings.tsx`; a check dialog in `ListingsPage.tsx` used by both export buttons; CSV reading reuses the project's quoted-CSV parsing.
- Cost stays out of title, description, tags, metafields, image rows and the eBay CSV; a test asserts the eBay CSV and image rows contain no cost.

## Tests

- as_new road bike: "As new", brand new FALSE, Google condition used, Road Bike, eBay not 1000.
- "TREK", gravel, SRAM Force AXS, carbon: vendor Trek, Gravel Bike, brand_trek, type_gravel_bike, material_carbon, groupset_sram, shifting_electronic.
- Electric gravel bike: Electric Road Bike. Electric hybrid: Electric Bike.
- Purchase 1000 + parts 100 + labour 50, not VAT registered: 1150.00. Purchase-only setting: 1000.00.
- Unknown cost: blank with a warning.
- Customer service user: no cost column in either layout.
- Title changed after first export: same handle.
- Template without the cost column: added after Variant Price.
- Duplicate SKU in the handle upload: warned and skipped.
- Live sync tag merge: a Shopify-added tag survives.
- Switch off: type, vendor and tags unchanged from today.

## Checks before I report back

Run all tests, open the check screen in the browser with a mixed set of bikes, and compare a downloaded file for both layouts. I will not import a file into Shopify or push a live product; that first real import and sync are yours to confirm.
