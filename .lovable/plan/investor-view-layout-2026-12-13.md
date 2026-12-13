# Investor view layout

## Changes
1. Move **Your bikes** immediately below the summary numbers and balance, before payouts and legacy investments. Keep all existing bikes and their current order.
2. On phones, replace the sideways-scrolling table with compact bike cards: photo, bike name/year, stage, total cost, asking or sold price and investor share.
3. Put acquisition, collection, delivery, parts/jobs, VAT and net profit in an expandable **Cost breakdown** within each card. Keep a clearly labelled **View bike** link.
4. Retain the existing comparison table on wide screens.

## What stays unchanged
No financial facts are removed. Detailed costs remain available without horizontal scrolling. Balances, ROI, ownership, access permissions and stored records remain unchanged.

## Checks
Check section ordering, readable cards without sideways page scrolling at phone widths, expandable cost details and bike links. Check the wide-screen table and the latest project checks. Use simulated signed-in investor data where a real session is unavailable.

## Technical details
Limit changes to the presentation in InvestorDashboardPage. Reuse existing cards, badges, thumbnails and links. No new dependencies or data changes.
