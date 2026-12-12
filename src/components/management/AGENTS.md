# Stock sale preparation

- Investor pickers use loadInvestorDirectory, shared with reports, so additional investor roles and dealership access cannot diverge between forms.

- IncomingExchangeItems keeps each bike's optional frame details and 99spokes attachment with that item, so mixed exchanges cannot transfer specifications between bikes.
- RecordPartSaleDialog saves frame fields through record_stock_sale, then attaches catalogue specifications and components to the returned incoming bike IDs in bike-only order, so intervening parts cannot misalign attachments.