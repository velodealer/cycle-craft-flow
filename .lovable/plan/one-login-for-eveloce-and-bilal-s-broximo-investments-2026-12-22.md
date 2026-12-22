# One login for Eveloce and Bilal’s Broximo investments

## Outcome

Bilal Rahim will sign in once with **eveloce@outlook.com** and get:

- An **Eveloce** dealership account where he is the owner.
- His normal Eveloce dashboard, stock, customers and dealership tools.
- **Investor Portal → My Investments** in the same menu, opening a read-only view of his Broximo bikes and returns.
- No second login, dealership switcher, or access to Broximo’s general dealer tools.

His three existing Broximo investments—**BPS-SCO-056M**, **BPS-TRE-329T** and **BPS-SCO-137M**—will retain their investor, prices, costs, profit shares, statuses and history. Broximo owners and admins will still find Bilal in their Investors area and be able to manage his allocations, balances and payouts.

## Current state confirmed

- Bilal’s existing login is currently an investor profile belonging to **Broximo Prestige Steeds**, with three allocated bikes and no recorded opening-balance, payout or legacy-import rows.
- No Eveloce dealership is currently registered.
- The sidebar already has a **My Investments** item for accounts with the investor role, but the investor pages use a separate standalone layout and direct dealership-scoped table reads.
- A profile currently belongs to one dealership, and the investor directory, allocation and financial validation rules expect the investor’s profile to belong to that same dealership. Moving Bilal’s profile to Eveloce without a separate investor link would therefore hide or invalidate his Broximo investments.

## Build steps

### 1. Add a separate external investor relationship

Create a small investor-membership table linking an existing auth user to the dealership where they invest, separately from their main profile dealership and staff roles.

- Use a unique user/dealership pair, a foreign key and index for each lookup direction, and created-at/audit fields.
- Enable row-level security and grant only the access required by the server-side membership checks; do not expose other dealerships’ membership lists to investors.
- Add Bilal’s link to Broximo without changing the `investor_id` on any bike.
- Keep existing same-dealership investor roles working exactly as they do now; this table is the additional route for an external dealer who invests elsewhere.

### 2. Make every investor-management check recognise the external link

Use one central membership helper for both existing same-dealership investors and externally linked dealers. Update the investor directory, bike allocation/allocation-removal, investor-bike validation, opening balances, payouts, status and legacy-import checks to use that same rule.

This keeps Broximo’s management features working while ensuring an external link does not make Bilal Broximo staff or grant him management permissions.

### 3. Provide a read-only investor portfolio without widening dealership access

Add an authenticated, server-side portfolio function that returns only the fields the investor screens use:

- Investing dealership name and its VAT-registration setting.
- Bilal’s own allocated bikes, their permitted cost/profit fields, photos and progress.
- Related job, parts, collection and fulfilment values needed for the existing calculations and timeline.
- His opening balance, payouts, administrative status and legacy investment history.

The function must require both `investor_id = auth.uid()` and a valid same-dealership or external investor membership. Return an explicit safe projection rather than whole rows, use a fixed search path, and deny anonymous execution. Keep the existing restrictive dealership table policies unchanged, so this does not open Broximo’s stock, customers, staff, settings or integrations to Bilal.

### 4. Put My Investments inside Bilal’s normal menu

- Load whether the signed-in user has an external investor portfolio and include **My Investments** in the sidebar when they do.
- For dealer/staff users, render `/investor` and `/investor/bikes/:id` inside the normal sidebar layout so they can move back to Eveloce without signing out or switching accounts.
- Preserve the existing slim, read-only shell for investor-only accounts.
- Label the portfolio **Broximo Prestige Steeds** instead of the currently hard-coded footer dealership.
- Use the portfolio’s own VAT setting and financial rows, not Eveloce’s settings, and retain the existing summaries, bike cards/table, detail breakdown, payouts and legacy history.

### 5. Set up Eveloce and preserve Bilal’s investments

In one guarded data transaction after the access changes are ready:

1. Create **Eveloce** as an active dealership.
2. Confirm Bilal’s Broximo external investor link exists.
3. Move his existing profile to Eveloce and make its primary role `owner`.
4. Remove only the obsolete same-dealership Broximo investor role after the external link is in place; do not remove his auth account or investments.
5. Read back his profile, membership and all three bikes to confirm that no financial or workflow values changed.

Eveloce will start with its own separate settings, stock, customers and accounting connections. Nothing from Broximo will be copied into it.

## Verification

- Add rollback-only database regressions proving Bilal can read only his own Broximo investment portfolio, cannot read another investor’s rows or unrelated Broximo bikes, and cannot insert, update or delete Broximo dealership records through his Eveloce owner role.
- Prove Broximo managers still see Bilal in the investor directory and can allocate an unsold bike, record balances/payouts and validate his existing investor bikes; invalid dealerships, unknown users and anonymous calls remain rejected.
- Recheck existing same-dealership and dual-role investor tests so Sulayman and current investor-only users keep their access.
- Verify the three bike references, statuses, acquisition values and profit shares before and after setup, and confirm portfolio totals use Broximo’s VAT setting.
- Check the running app at desktop and phone widths: Eveloce dashboard and dealer navigation, My Investments in the menu, the Broximo label, all three bikes, a bike-detail page and navigation back to Eveloce.
- Leave one final manual check for Bilal’s real sign-in if an authorised browser session is unavailable; do not claim that login was exercised unless it was.

## Technical notes

The important boundary is **dealership membership versus investor membership**. Bilal’s profile will belong to Eveloce, while a separate Broximo investor relationship authorises only his read-only investment portfolio. No general cross-dealership table access or role-based write exception will be added.
