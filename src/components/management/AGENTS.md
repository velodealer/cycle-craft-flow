# Stock sale preparation

- Investor pickers use loadInvestorDirectory, shared with reports, so additional investor roles and dealership access cannot diverge between forms.

- IncomingExchangeItems keeps each bike's optional frame details and 99spokes attachment with that item, so mixed exchanges cannot transfer specifications between bikes.
- RecordPartSaleDialog saves frame fields through record_stock_sale, then attaches catalogue specifications and components to the returned incoming bike IDs in bike-only order, so intervening parts cannot misalign attachments.
- Bikes uses BikeListPrices on every layout; its pure helper totals preparation costs and applies existing bike VAT rules, and inline saves send changed price fields only, never stage/ownership fields. Calculated purchase costs remain locked and cost/profit visibility follows authorised finance roles.

- Bike purchase-age labels use purchaseAge.ts on every list layout, without fallback to intake/creation dates, to match Reports purchase-date averages.
