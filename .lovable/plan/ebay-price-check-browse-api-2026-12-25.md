# eBay price check (Browse API)

## What you get

A **Check eBay prices** button in three places, all opening the same window:

- **Bike page**, next to the asking price
- **Submissions**, in the View window for a part-exchange or purchase enquiry
- **Parts**, in the part's edit window next to the selling price

The window shows:

- A search box, already filled in (bikes and submissions: year, brand, model; parts: brand, model and part number or barcode). You can edit it and search again.
- A used / new / any condition switch (used by default for bikes and submissions).
- Lowest, middle and highest asking price across the results, and how many listings were found.
- Up to 25 live listings: photo, title, price, condition, seller location, and a link that opens the listing on eBay.

It only looks. It never changes a price, a listing or anything on eBay.

## Limits you should know

- eBay's Browse API returns **live listings only**. These are asking prices, not sold prices, and the window will say so.
- eBay allows 5,000 lookups a day for the whole platform, shared by every dealership. To stay inside it, the same search is remembered for 24 hours, and each dealership gets 300 fresh lookups a day. The window says when a result is remembered and offers nothing to bypass the cap.
- Searches use the dealership's eBay site (eBay UK unless they chose another in eBay settings). A dealership does not need its own eBay account connected to use it.

## Who can use it

Everyone who can see prices. Mechanic-only and detailer-only sign-ins do not get the button, and the server refuses them, in line with the mechanic price privacy rule.

The walkthrough demo bike does not get the button, and the server refuses a lookup for it, so the demo still never reaches eBay.

## Steps

1. Confirm the platform's existing live eBay keys are allowed to use the Browse API, with one test search. If eBay refuses, I stop and tell you what to switch on in the eBay developer account; nothing else is built on a guess.
2. Add the lookup on the server, with the 24-hour memory and the daily cap.
3. Add the shared price-check window and the three buttons.
4. Test the rules (search text, price summary, cap, role and demo refusal), then check the three screens in the running app with a real search.

## Not included

- Sold or historical prices (eBay does not offer them through this API).
- Automatic repricing or price suggestions.
- Saving a price check against a bike, part or submission.
- Scraping eBay pages or using the paid scraper service from the article; eBay's terms forbid scraping.

## Technical details

- No new secret: reuse `EBAY_PROD_CLIENT_ID` / `EBAY_PROD_CLIENT_SECRET` with a client-credentials app token (scope `https://api.ebay.com/oauth/api_scope`), the same grant `ebay-notifications` already uses. Move that `appToken` helper into `_shared/ebay.ts` (live only) and cache the token in memory until expiry.
- New edge function `ebay-price-check`: verifies the JWT, loads the caller's profile and roles, refuses callers with no `business_id` and callers whose only roles are mechanic/detailer (403). Zod body: `q` (2–120 chars), `condition` (`used|new|any`), optional `bike_id` (goes through `assertTenantRow` and `demoBlock`). Calls `GET /buy/browse/v1/item_summary/search` with `X-EBAY-C-MARKETPLACE-ID` from the dealership's saved `marketplace_id` (default `EBAY_GB`), `limit=25`, `filter=buyingOptions:{FIXED_PRICE},conditions:{...}`. Returns a fixed projection only: title, price, currency, condition, image, itemWebUrl, location country.
- Pure `_shared/ebay-price-check.ts` with Deno test: query normalisation (cache key), filter building, result projection, low/median/high summary, cap decision. Browser builds the default search text with a small pure helper in `src/lib`.
- New table `ebay_price_lookups` (business_id, marketplace_id, query_key, payload jsonb, created_at): service-role only (RLS on, no policies, grant to `service_role`), with the standard `tenant_scope` policy and business triggers. One row per fresh lookup; it is both the 24-hour cache (lookup by marketplace + query_key, any dealership, since results are public eBay data) and the per-dealership daily counter. Rows older than 7 days are deleted on write.
- eBay 429 or a reached cap returns 429 with a plain message; client reads it through the existing `functionErrorMessage`.
- UI: one `EbayPriceCheckDialog` component used from `BikeDetailView`, the Submissions View dialog and `PartForm`; buttons gated with the existing `useAuth().hasRole` checks used for price visibility.
- AGENTS.md: one rule for the shared app-token lookup, cap and role gate.
