# Use Cycle Courier bike-type IDs for every booking

## Current state confirmed

Cycle Courier’s documentation says numeric IDs are the reliable way to specify a bike type: use `bikes[].type_id` for each bike and `part_exchange.type_id` for a linked return. These IDs take precedence over string type names.

The app currently does three different things:

- Collections map the saved bike type to a string such as `Non-Electric - Road Bike` and send it as `bikes[].type`.
- Part-exchange returns use that same string mapping in `part_exchange.type`.
- Outgoing deliveries do not select the bike’s type, electric flag or weight, and send no type for the bike being delivered.

No database change is needed.

## Changes

1. Change the existing shared Cycle Courier type mapper to return the documented numeric ID, retaining the current rules for electric-bike weight and VeloDealer bike categories.
2. Send that value as `bikes[].type_id` for both collections and outgoing deliveries. Remove the old string `type` field from these requests so the two methods cannot disagree.
3. Load the outgoing bike’s `bike_type`, `is_electric` and `weight_kg` in the delivery function so its main bike receives the same mapping as collections.
4. Send `part_exchange.type_id` instead of `part_exchange.type`, preserving the existing allowance, brand, model and linked-return behaviour.
5. Keep retries on the existing collection and delivery functions, so they automatically use the corrected payload without a separate change.

## Documented mapping

| ID | Cycle Courier bike type | Current app mapping |
| --- | --- | --- |
| 1 | Non-Electric - Mountain Bike | MTB hardtail and full suspension |
| 2 | Non-Electric - Road Bike | Road, gravel, time trial, touring, cyclocross, track and recumbent |
| 3 | Non-Electric - Hybrid | Hybrid and city |
| 4 | Electric Bike - Under 25kg | Electric bikes below 25kg, including unknown weight |
| 5 | Electric Bike - Over 25kg | Electric bikes at 25kg or more |
| 6 | Cargo Bike | Cargo |
| 9 | Kids Bikes | Children’s |
| 10 | BMX Bikes | BMX |
| 12 | Folding Bikes | Folding |
| 13 | Tandem | Tandem |

IDs 7, 8, 11 and 14–17 have no corresponding app bike category and will not be invented or used. Unrecognised or missing bike types will retain the existing behaviour rather than being guessed.

## Verification

- Update the shared Cycle Courier tests to assert numeric IDs for road, mountain, hybrid, electric weight thresholds, cargo, folding, children’s, BMX and tandem bikes.
- Assert that part exchanges contain `type_id` and no string `type`.
- Add focused request-payload checks for a collection and an outgoing delivery, including an electric bike over 25kg and a linked part exchange.
- Run the relevant tests and confirm the changed functions deploy successfully.
- Do not create a real courier booking merely to test this; live acceptance by Cycle Courier remains unchecked unless an authorised test booking is available.
