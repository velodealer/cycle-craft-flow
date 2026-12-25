# Components: clean up duplicates, add supplier parts, stop duplicates returning

Everything below was read from your live data without changing anything. "My dealership" means Broximo Prestige Steeds throughout. Nothing runs until you approve.

## Corrections of 25 Dec (these override anything below that disagrees)

### Merge list, corrected before the merge
The saved list is now 125 entries merging into 73 kept entries (was 137 into 77). 117 fitted parts on 49 bikes will move; none carries a per-part cost. Components afterwards: 1,292 (1,417 now). The original list is kept as `app_private.component_merge_map_v1`; the backups are untouched. 241 fitted parts hold saved wording (was 263); the 22 released ones read from the library again and show exactly what they did.

Rule applied to the whole list: where the size or version is not stated and the part was sold in more than one, the entry stays out. No merge was added.

Taken out and left alone as uncertain:
- Crank, 105 FC-R7000: the entry with no part number and no wording (chainring size not stated).
- Rear derailleur, Ultegra Di2 R8050: "Shimano Ultegra R8050, Di2" and the entry with no part number and no wording (cage length not stated). The SS entry still merges.
- Cassette, 105 R7100 11-34: whole pair (order code KCSR710112134 looks like CS-R7101).
- Crank, GRX RX810: whole pair. One says 48/31T, the other only "Number of chainrings: 2"; RX810 was also sold as 1x and the entries do not agree in writing.
- Rotors, RT800: the kept entry stated no size, so it is out. The three 160 mm entries still merge, into "Shimano RT800, CenterLock, 160 mm".
- Bottom bracket, BB86/BB92: "86mm, press-fit" against an entry with no width (BB92 is 92 mm).
- Bottom bracket, Tiagra: BB-RS500 (threaded) against SM-RS500-PB (press-fit) are different parts.
- Chain, CN-M8100: the "126 Links" entry; the others state no length.
- Chain, CN-HG701: the kept entry stated 138 links, so it is out; the eight others merge into "Shimano CN-HG701-11".
- Front derailleur, Ultegra R8000: the "braze-on" entry; the others state no mount.
- Front derailleur, 105 R7000: FD-R7000-L against "clamp-on"; mount letters not confirmed.
- Shifters, Ultegra Di2 ST-R8170: the left-hand-only entry against the pair.

### Step 3, the merge (only after the owner confirms the app is published)
Switch off three triggers on fitted parts for the merge: the cost-clearing one, the Shopify marker one and the new one that clears saved wording on a swap. Switch all three back on inside the same transaction and check every trigger is on. Then stop so the owner can check a few bikes.

### Supplier stage (still waits for the owner's go-ahead on the category counts)
- Only parts that belong on a bike spec become components: the roughly 8,500 in component types plus the roughly 3,900 Sapim spokes. Clothing, tools, spares, workshop items, complete bikes and unrecognised lines are not added; they stay searchable under Supplier parts and can still be added one at a time.
- Parts the supplier no longer lists (delisted_at set) are not added.
- Part-number matching treats left and right, front and rear, and different sizes, lengths, widths, ranges or colours as different products. Where both sides have a barcode and the barcodes differ, they are never joined on part number alone.
- Checked: MDI lists the ST-R8170 levers as one pair line (SHISTR8170DPA) carrying two barcodes, left 4550170889548 and right 4550170889555. A line with more than one barcode is treated as a set and matched by neither barcode alone. The BR-R8170 front and rear calipers have different barcodes and stay separate.
- Components stay updated automatically after future supplier uploads, as planned.

## What is there now

- 1,417 components in your library; 1,560 fitted-part rows across 90 bikes point at them.
- 13 cost rows worth £6,914.42 on 6 bikes (11 per-part costs, 2 combined drivetrain costs).
- Only two tables refer to a component: fitted parts (`bike_components.component_id`) and, through the fitted part, its cost (`bike_component_costs.bike_component_id`). Stock parts, supplier parts, listings and invoices do not refer to components.
- 35,237 supplier parts: Chicken Cycle Kit 14,458, MDI 1,598, ZyroFisher 19,181.
- 66 of your bikes are live on eBay and 67 are ticked as listed on Shopify by CSV.

## Stage A: clean up existing duplicates

### The rule used
- Same category, same brand and same part number once the prefix and punctuation are ignored (R7150 = RD-R7150 = "7150") is one product.
- A size stated differently keeps entries apart: cage length, speed, cassette range, chainring sizes, crank length, rotor size, braze-on or clamp, thread or press-fit, rim or disc.
- An entry with no part number is merged only when its wording is identical to another entry, or its model has only ever existed in one version (105 Di2 derailleurs). Otherwise it is left alone and listed as uncertain.
- Outside drivetrain and brakes a shared part number is not enough (one rim number covers many wheel builds), so only identical wording merges.

### Result
| | Now | After |
|---|---|---|
| Components | 1,417 | 1,280 |
| Merge groups | | 77 |
| Entries merged away | | 137 |
| Left alone as uncertain | | 112 |

The six Shimano 105 Di2 R7150 rear derailleur entries become one: "Shimano 105 Di2", MPN RD-R7150, 12-speed, 36T max cog.

This is a cautious pass. It removes the clear duplicates but does not get every product down to one entry, because 112 entries do not say enough to be sure. You can tell me which of those to merge and I will add them to the list before it runs.

| Category | Now | After | Groups | Uncertain |
|---|---|---|---|---|
| Frame | 81 | 80 | 1 | 0 |
| Fork | 77 | 75 | 2 | 0 |
| Headset | 31 | 28 | 3 | 0 |
| Rear shock | 1 | 1 | 0 | 0 |
| Wheels | 106 | 104 | 2 | 5 |
| Hubs | 32 | 32 | 0 | 2 |
| Spokes | 11 | 11 | 0 | 0 |
| Tyres | 101 | 101 | 0 | 0 |
| Crank | 85 | 76 | 5 | 23 |
| Power meter | 12 | 12 | 0 | 0 |
| Groupsets | 2 | 2 | 0 | 0 |
| Cassette | 72 | 60 | 9 | 19 |
| Chain | 55 | 37 | 7 | 5 |
| Front derailleur | 54 | 37 | 8 | 9 |
| Rear derailleur | 73 | 52 | 11 | 10 |
| Shifters | 71 | 51 | 8 | 10 |
| Bottom bracket | 50 | 44 | 4 | 6 |
| Brakes | 75 | 63 | 6 | 14 |
| Rotors | 34 | 31 | 1 | 3 |
| Brake levers | 27 | 23 | 3 | 6 |
| Handlebars | 89 | 88 | 1 | 0 |
| Stem | 63 | 63 | 0 | 0 |
| Grips | 12 | 11 | 1 | 0 |
| Saddle | 79 | 77 | 2 | 0 |
| Seatpost | 76 | 74 | 2 | 0 |
| Pedals | 7 | 6 | 1 | 0 |
| E-bike system, battery, display, charger | 30 | 30 | 0 | 0 |
| Accessories | 11 | 11 | 0 | 0 |

Tyres, stems and most finishing kit have no merges because their entries are long manufacturer descriptions that differ in real details.

### What it touches
- 132 fitted-part rows on 53 bikes move to a kept entry. 42 of those bikes are live on eBay and 42 are ticked as listed on Shopify.
- No cost row sits on a fitted part that moves. All 13 cost rows are protected anyway.
- No other dealership's rows are in the list; the run refuses to continue if one appears.

### Protecting costs
The cost-clearing trigger fires whenever a fitted part changes component. Inside the merge transaction it is switched off, the parts are repointed, and it is switched back on before the transaction ends. If anything fails, the whole transaction is undone and the trigger is back as it was. The function itself is not edited, so afterwards it behaves exactly as today.

The other triggers on fitted parts:
- Complete-groupset guard: still runs. No bike has a groupset alongside individual drivetrain parts, and no groupset entry is in the list, so it passes.
- Groupset description sync: only acts on the groupset slot, which is not touched.
- Invoice-cancellation guard: still runs. No cancellation is in progress.
- Shopify "changed since export" flag: this would mark the 42 CSV-listed bikes as changed. It is switched off and on with the cost trigger, so no bike is flagged.

### Keeping what each bike shows
Today a bike takes description and weight only from the library, and falls back to the library for brand, model, part number and specs. So before anything moves, each of the 263 fitted parts that uses an entry in a merge group (132 that move, 131 already on a kept entry) gets its current wording saved on the bike: brand, model, part number, description, weight and specs, exactly as shown now, including blanks. Those rows are marked as holding their own wording, so the bike no longer looks at the library for them. The kept entry can then be tidied without changing any bike.

Listing titles, descriptions and item specifics are built from those same values, so they come out identical. Nothing is sent to eBay, Shopify or Squarespace, and nothing in the app starts a sync from a component change.

One thing you must do: publish the app after the first step and before the merge. The bike page and CSV exports read parts in the browser, so the published app needs the new reader first.

### Backup and rollback
- Before the merge, full copies of your dealership's components, fitted parts and cost rows, plus the old-to-kept list, are saved in a private area of the database that the app and signed-in users cannot reach. Only database admin access can read it.
- The merge is one transaction. It checks itself at the end and undoes everything if any check fails.
- Rollback afterwards is one script, also one transaction: switch the two triggers off, put the 137 removed entries back with their original IDs, restore the 77 kept entries, point every fitted part back to its original entry with its original wording, switch the triggers on, run the same checks against the backup. Parts fitted after the merge keep their newer state.
- The backup stays until you tell me to remove it.

### Checks, inside the transaction and again afterwards
- Cost rows: same 13 rows, same IDs, same fitted part, same amounts, total £6,914.42.
- Fitted parts: still 1,560, and the wording each one resolves to is identical for all of them (compared by fingerprint before and after).
- Bikes: purchase price, component cost total, specification and the Shopify "changed" flag are unchanged on all 90.
- Components: 1,280 in your dealership; every other dealership's components and fitted parts are byte-for-byte unchanged.
- Both triggers are on.
- Then you look at Components > Rear Derailleur and two or three bikes before anything else starts.

## Merge list
The number in brackets is how many bikes use the entry. The first entry on each line is kept.

**Crank** — 5 groups, 9 entries merged away
- Keep Shimano 105 · FC-R7000 "Shimano 105 FC-R7000; Hollowtech II 50x34 T" (2) ← FC-R7000 "Shimano 105 FC-R7000 50x34T, Hollowtech II, cr…" (1); no MPN (no wording) (2)
- Keep Shimano GRX 800 · RX810 "Shimano RX810, Gravel-specific crankset with g…" (1) ← RX810 "Shimano RX810, Number of chainrings: 2" (1)
- Keep Shimano Ultegra · R8000 "Shimano Ultegra R8000, HollowTech 2, 11-speed,…" (2) ← R8000 "Size: 47, Shimano Ultegra R8000, 50/34 (compac…" (1); no MPN "Shimano Ultegra 8000, 50/34" (1)
- Keep Shimano Ultegra · R8000 "Size: 47, Shimano Ultegra R8000, 52/36, 165mm …" (1) ← R8000 "Shimano Ultegra R8000, Gearing ratio: 52/36, w…" (0); R8000 "Shimano Ultegra R8000, 52/36T" (0)
- Keep Shimano Ultegra · FC-R8100 "SHIMANO Ultegra FC-R8100 12spd 52-36T" (1) ← R8100 "Size: 50, 52, Shimano Ultegra R8100, 52/36, 17…" (1); R8100 "Shimano Ultegra Di2 R8100, 52/36" (0)

**Cassette** — 9 groups, 12 entries merged away
- Keep Shimano Shimano 105 CS-R7100 (KCSR710112134), 12 · CS-R7100 "Shimano 105 CS-R7100 (KCSR710112134), 12-speed…" (1) ← R7100 "Shimano 105 R7100, 11-34, 12-speed" (3)
- Keep Shimano 105 · CS-R7000 "Shimano CS-R7000; 11-32 T" (2) ← CS-R7000 "Shimano CS-R7000; 11 Speed 11-32 T" (1)
- Keep Shimano Ultegra · R8000 "Shimano Ultegra R8000, 11-speed, 11-28T, Advan…" (0) ← no MPN "Shimano Ultegra 8000, 11-28" (1)
- Keep Shimano Ultegra · CS-R8000 "Shimano CS-R8000, 11-30 T" (1) ← R8000 "Shimano Ultegra R8000 11-30 11s, Number of spr…" (3); R8000 "Shimano Ultegra R8000, 11-30, 11 speed" (1)
- Keep Shimano Ultegra · HG800 "Shimano Ultegra HG800, 11-34, 11 speed" (1) ← HG800 "Shimano Ultegra HG800 11-34 11s, Number of spr…" (1); HG800 "Shimano Ultegra HG800 11-34 11s, Gear range: 1…" (1)
- Keep Shimano Ultegra · CS-R8100 "SHIMANO Ultegra CS-R8100 12spd 11-30T" (1) ← R8100 "Shimano Ultegra R8100, 11-30, 12 speed" (2); R8100 "Shimano Ultegra R8100, 11-30, 12- speed" (1)
- Keep SRAM Force · XG-1270 "SRAM Force XG-1270, 10-28" (1) ← XG-1270 "SRAM FORCE XG-1270, 10-28T" (1)
- Keep SRAM Rival · XG-1250 "SRAM RIVAL XG-1250 10-36T" (4) ← XG-1250 "SRAM XG-1250, 10-36 teeth, 12 speed" (1)
- Keep SRAM X01 Eagle · XG-1295 "SRAM XG-1295 Eagle, 10-50, 12 speed" (1) ← XG-1295 "SRAM XG-1295 Eagle, 12-speed, 10-50t" (1)

**Chain** — 7 groups, 18 entries merged away
- Keep Shimano SLX · CN-M7100 "Shimano 12sp, CN-M7100" (0) ← M7100 "Shimano SLX M7100, 12 speed" (2); no MPN "Shimano 105 7100, 12-speed" (2); no MPN "Shimano SLX M7100, 12 speed" (0)
- Keep Shimano 105 · CN-HG601-11 "Shimano 105 CN-HG601-11" (2) ← HG601 "Shimano HG601, 11-speed" (2); HG601 "Shimano HG601, 11spd" (1)
- Keep Shimano Deore · CN-M6100-12 "Shimano CN-M6100-12" (1) ← CN-M6100 "SHIMANO CN-M6100" (1)
- Keep Shimano Dura-Ace · CN-M9100-12 "Shimano Dura-Ace CN-M9100-12" (1) ← M9100 "Shimano XTR M9100, 12-speed w/ quick link" (0)
- Keep Shimano Ultegra · CN-M8100 "SHIMANO Ultegra CN-M8100 12spd" (1) ← CN-M8100 "CN-M8100 XT Chain 126 Links" (1); M8100 "Shimano Ultegra/XT M8100, 12 speed" (1)
- Keep Shimano Ultegra · CN-HG701 "Shimano CN-HG701 11s / Shimano 11-speed Quick-…" (1) ← CN-HG701 "Shimano CN-HG701 11s, High-grade chain with pr…" (1); CN-HG701 "Shimano CN-HG701 11s" (1); CN-HG701-11 "Shimano CN-HG701-11" (1); CN-HG701 "Shimano CN-HG701" (1); HG701 "Shimano Ultegra HG701, 11 speed" (2); HG701 "Shimano Ultegra HG701, 11-speed" (1); HG701 "Shimano HG701" (1); HG701 "Shimano HG701 11-speed, High-grade chain with …" (0)
- Keep SRAM Force · no MPN "SRAM Force, 12 spd" (1) ← no MPN "SRAM Force 12 spd" (1)

**Front Derailleur** — 8 groups, 17 entries merged away
- Keep Shimano 105 · FD-R7000 "Shimano 105 FD-R7000" (3) ← FD-R7000 "Shimano 105 FD-R7000 Black" (1)
- Keep Shimano 105 · FD-R7000-L "Shimano 105 FD-R7000-L" (0) ← R7000 "Shimano R7000, clamp-on" (1)
- Keep Shimano 105 Di2 · FD-R7150 "Shimano 105 Di2, FD-R7150 12-speed" (4) ← R7150 "Shimano 105 R7150 Di2, braze-on, down swing" (3); no MPN "Shimano 105 Di2 7150, braze-on" (1); no MPN "Shimano 105 Di2" (1); no MPN "Shimano 105 R7150 Di2, braze-on, down swing" (0)
- Keep Shimano Dura-Ace Di2 · R9150 "Shimano Dura-Ace Di2 R9150, braze-on" (0) ← no MPN (no wording) (0)
- Keep Shimano Dura-Ace Di2 · FD-R9250 "Shimano Dura-Ace Di2 FD-R9250 Electronic Shift…" (1) ← R9250 "Shimano Dura-Ace R9250, braze-on" (0)
- Keep Shimano Ultegra · R8000 "Shimano Ultegra R8000, Weight: 95 g" (2) ← R8000 "Shimano Ultegra R8000, braze-on" (2); R8000 "Shimano Ultegra R8000" (0); no MPN "Shimano Ultegra 8000, 11 spd" (1); no MPN "Shimano Ultegra 8000" (1)
- Keep Shimano Ultegra Di2 · R8050 "Shimano Ultegra Di2 R8050, 2x11-speed, with au…" (4) ← R8050 "Shimano Ultegra Di2 R8050, braze-on" (2); R8050 "Shimano Ultegra R8050, Di2" (1); no MPN (no wording) (1)
- Keep Shimano Ultegra Di2 · FD-R8150 "FD-R8150 Ultegra Di2 12spd FR Derailleur Braze…" (4) ← R8150 "Shimano Ultegra R8150 Di2, braze-on, down swin…" (1); R8150 "Shimano Ultegra Di2 R8150" (1)

**Rear Derailleur** — 11 groups, 21 entries merged away
- Keep Shimano 105 · RD-R7000-GS "Shimano 105 RD-R7000-GS Black; 22 Speed" (1) ← RD-R7000 "Shimano 105 RD-R7000 GS 11sp" (1); R7000 "Shimano 105 R7000 GS, medium cage, 11-speed" (1)
- Keep Shimano 105 Di2 · RD-R7150 "Shimano, RD-R7150, 105 Di2 12-speed" (4) ← R7150 "Shimano R7150 Di2, 36T max cog" (3); R7150 "Shimano 105 Di2 R7150" (1); no MPN "Shimano R7150 Di2, 36T max cog" (1); no MPN "Shimano 105 Di2 7150" (1); no MPN "Shimano 105 Di2" (1)
- Keep Shimano Dura-Ace Di2 · R9150 "Shimano Dura-Ace Di2 R9150, short cage, 30T ma…" (0) ← no MPN (no wording) (0)
- Keep Shimano Dura-Ace Di2 · RD-R9250 "Shimano Dura-Ace Di2 RD-R9250; 24 Speed Electr…" (1) ← R9250 "Shimano Dura-Ace R9250, 12-speed" (0)
- Keep Shimano GRX Di2 · RX815 "Shimano GRX Di2 RX815 GS, Cage length: long" (1) ← RX815 "Shimano GRX Di2 RX815 GS" (1)
- Keep Shimano Ultegra · R8000 "Shimano Ultegra R8000 SS, Cage length: short" (2) ← R8000 "Shimano Ultegra R8000, short cage, 30T max cog" (1); R8000 "Shimano Ultegra R8000 SS, 11-speed, short cage…" (0)
- Keep Shimano Ultegra · RD-R8000-GS "Shimano Ultegra RD-R8000-GS; 22 Speed" (2) ← R8000 "Shimano Ultegra R8000, long cage, 34T max cog" (1)
- Keep Shimano Ultegra Di2 · RX805 "Shimano Ultegra RX, RX805" (0) ← no MPN "Shimano Ultegra RX, RX805" (2)
- Keep Shimano Ultegra Di2 · RD-R8150 "RD-R8150 Ultegra Di2 12spd Rear Derailleur" (3) ← RD-R8150 "SHIMANO Ultegra Di2 RD-R8150 12spd" (1); R8150 "Shimano Ultegra Di2 R8150, 12-speed" (1); R8150 "Shimano Ultegra R8150 Di2" (1)
- Keep Shimano Ultegra Di2 · RD-R8050 "Shimano Ultegra DI2, 11s, Short Cage (SS), 11-…" (4) ← R8050 "Shimano Ultegra Di2 R8050 SS, 11-speed, short …" (1); R8050 "Shimano Ultegra R8050, Di2" (1); no MPN (no wording) (1)
- Keep SRAM RED AXS · no MPN "SRAM RED eTAP AXS, 12-speed" (1) ← no MPN "SRAM Red eTap AXS / 12 Speed" (0)

**Shifters** — 8 groups, 20 entries merged away
- Keep Shimano 105 · ST-R7020 "Shimano 105 ST-R7020 2x11sp, Hydraulic disc br…" (2) ← ST-R7020 "Shimano 105 ST-R7020 Carbon; Dual control 22 S…" (2); R7020 "Shimano 105 R7020 hydraulic disc" (2)
- Keep Shimano 105 Di2 · R7170 "Shimano 105 R7170 Di2, 12 speed" (4) ← R7170 "Shimano 105 Di2 R7170, wireless, 12-speed" (3); R7170 "Shimano 105 Di2 R7170, wireless, 2x12" (1); no MPN "Shimano 105 R7170 Di2, 12 speed" (0)
- Keep Shimano Dura-Ace Di2 · R9170 "Shimano Dura-Ace Di2 R9170, 11 speed" (0) ← no MPN (no wording) (0)
- Keep Shimano Dura-Ace Di2 · ST-R9270 "Shimano Dura-Ace ST-R9270; 22 Speed Electronic…" (1) ← R9270 "Shimano Dura-Ace R9270, hydraulic disc" (0)
- Keep Shimano GRX 600 · ST-RX610 "Shimano GRX ST-RX610, 24 Speed" (1) ← ST-RX610 "SHIMANO GRX ST-RX610" (1)
- Keep Shimano Ultegra · R8020 "Shimano Ultegra R8020 2s, Weight: 10 g / Shima…" (3) ← R8020 "Shimano Ultegra R8020, 11 speed" (1); R8020 "Shimano Ultegra R8020 2s / Shimano Ultegra R80…" (0); no MPN "Shimano Ultegra 8020, 11 spd" (1); no MPN "Shimano Ultegra 8020" (1)
- Keep Shimano Ultegra Di2 · ST-R8170 "ST-R8170 Ultegra Di2 Hyd STI Lever 12spd RH, S…" (2) ← ST-R8170 "SHIMANO Ultegra Di2 ST-R8170 12spd" (2); ST-R8170 "ST-R8170 Ultegra Di2 Hyd STI Lever 2X LH" (0); R8170 "Shimano Ultegra R8170 Di2, 12 speed" (1); R8170 "Shimano Ultegra Di2 R8170, 2x12-speed" (1)
- Keep Shimano Ultegra Di2 · ST-R8070 "Shimano Ultegra DI2 Disc, 11s, SH ST-R8070" (4) ← R8070 "Shimano Ultegra Di2 Disc R8070" (2); R8070 "Shimano Ultegra Di2 R8070, 11-speed, Left-hand…" (1); R8070 "Shimano Ultegra R8070, Di2" (1); no MPN (no wording) (1)

**Bottom Bracket** — 4 groups, 6 entries merged away
- Keep BB86/BB92, BB86/BB92 · no MPN "BB86/BB92, press-fit" (5) ← no MPN "BB86/BB92, 86mm, press-fit" (1)
- Keep Shimano Tiagra · BB-RS500 "Shimano BB-RS500 PB" (1) ← SM-RS500-PB "Shimano SM-RS500-PB" (1)
- Keep Shimano Ultegra · no MPN "Shimano Pressfit, Press-Fit, 86,5 x 41mm, SM B…" (1) ← no MPN "Shimano SM-BB72-41B" (1); no MPN "Shimano, SM-BB72-41B, press fit for road" (1); no MPN "Shimano Pressfit BB72, Pressfit BB86 road stan…" (0)
- Keep Token Ninja Lite BB4124 · BB4124 "Token Ninja Lite BB4124, Bottom bracket standa…" (1) ← BB4124 "Token Ninja Lite BB4124, Weight: 83 g" (1)

**Brakes** — 6 groups, 12 entries merged away
- Keep Shimano 105 · BR-R7170 "Shimano 105 hydraulic disc, BR-R7170 flat moun…" (5) ← BR-R7170 "Shimano, BR-R7170 Hydraulic disc brake, includ…" (0); R7170 "Shimano 105 R7170 hydraulic disc, 160/160mm RT…" (1); no MPN "Shimano 105 hydraulic disc, BR-R7170 flat moun…" (1); no MPN "Shimano 105 7170 hydraulic disc, 160/160mm RT7…" (1); no MPN (no wording) (1)
- Keep Shimano 105 · BR-R7070 "Shimano BR-R7070 Hyd.Disc" (3) ← no MPN "Shimano 105 7070 hydro disc, 160/160mm RT56 ro…" (1)
- Keep Shimano Dura-Ace · BR-R9270 "Shimano BR-R9270 Hyd.Disc" (1) ← BR-R9270 "Front: Shimano Dura-Ace BR-R9270 hydraulic dis…" (0)
- Keep Shimano Ultegra · R8020 "Shimano Ultegra R8020 2s, Weight: 10 g / Shima…" (2) ← R8020 "Shimano Ultegra R8020 2s / Shimano Ultegra R80…" (0); no MPN "Shimano Ultegra 8020" (1)
- Keep Shimano Ultegra · BR-R8170 "SHIMANO Ultegra (BR-R8170)" (2) ← R8170 "Shimano Ultegra Di2 R8170 hydraulic disc, 160/…" (1)
- Keep Shimano Ultegra · R8070 "Shimano Ultegra Di2 R8070, 11-speed, Left-hand…" (1) ← R8070 "Shimano Ultegra R8070 hydraulic disc" (1); no MPN (no wording) (4)

**Rotors** — 1 groups, 3 entries merged away
- Keep Shimano RT800 · RT800 "Shimano RT800, Centerlock brake rotor featurin…" (1) ← RT800 "Shimano RT800, CenterLock, 160 mm" (1); RT800 "Shimano RT800, centerlock, 160mm" (1); RT800 "Shimano RT800, 160mm" (1)

**Brake Levers** — 3 groups, 4 entries merged away
- Keep Shimano 105 · R7170 "Shimano 105 Di2 R7170 hydraulic disc" (4) ← no MPN "Shimano 105 Di2 7170 hydraulic disc" (1)
- Keep Shimano Ultegra · R8020 "Shimano Ultegra R8020 2s, Weight: 10 g / Shima…" (2) ← R8020 "Shimano Ultegra R8020 2s / Shimano Ultegra R80…" (0)
- Keep Shimano Ultegra · ST-R8070 "Shimano Ultegra DI2 Disc, 11s, SH ST-R8070" (1) ← R8070 "Shimano Ultegra Di2 R8070, 11-speed, Left-hand…" (1); R8070 "Shimano Ultegra R8070, Di2" (1)

**Other categories** — 15 groups, 15 entries merged away (all shown; these are the same wording typed two ways)
- Fork: keep Canyon FK0070 CF Disc · FK0070 "Canyon FK0070 CF Disc, A robust carbon fibre f…" (1) ← FK0070 "Canyon FK0070 CF Disc, Material: Carbon, Steer…" (1)
- Frame: keep Giant Advanced-grade composite · no MPN "Advanced-grade composite, disc" (2) ← no MPN "Advanced-Grade Composite, disc" (1)
- Fork: keep Giant Advanced-grade composite · no MPN "Advanced-grade composite, full-composite OverD…" (2) ← no MPN "Advanced-Grade Composite, full-composite OverD…" (1)
- Headset: keep FSA Integrated · no MPN "FSA Integrated, sealed cartridge bearing, 1-1/…" (1) ← no MPN "FSA Integrated, sealed cartridge bearing, 1-1/…" (1)
- Headset: keep Integrated, Integrated · no MPN "Integrated, cartridge bearing, sealed, 1-1/8" …" (2) ← no MPN "Integrated, cartridge bearing, sealed, 1-1/8˝ …" (1)
- Headset: keep Integrated, Integrated · no MPN "Integrated, 1-1/8" - 1-1/4"" (1) ← no MPN "Integrated, 1-1/8" - 1-1/4" (1)
- Wheels: keep Enve Enve SES 5.6 · no MPN (no wording) (0) ← no MPN (no wording) (0)
- Wheels: keep ZIPP ZIPP 303S · no MPN (no wording) (1) ← no MPN (no wording) (0)
- Handlebars: keep BMC RAB 02 · no MPN "BMC RAB 02 / Ergo Top Shape / Compact Bend" (3) ← no MPN "BMC RAB 02, ergo top shape, compact bend" (1)
- Grips: keep Stratus Lite 2.0 · no MPN "Stratus Lite 2.0" (3) ← no MPN "Stratus Lite 2.0" (0)
- Saddle: keep Liv Contact SL (forward) · no MPN "Liv Contact SL (forward)" (1) ← no MPN "Liv Contact SL (forward)" (0)
- Saddle: keep Prologo Dimension · no MPN (no wording) (2) ← no MPN "Prologo Dimension" (1)
- Seatpost: keep Giant Variant composite · no MPN "Giant Variant composite" (1) ← no MPN "Giant Variant, composite" (0)
- Seatpost: keep S-Works Pave · no MPN "S-Works Pave" (0) ← no MPN "S-Works Pave" (0)
- Pedals: keep PEDALS NOT SUPPLIED · no MPN "PEDALS NOT SUPPLIED" (1) ← no MPN "PEDALS NOT SUPPLIED" (0)

## Uncertain entries, left alone

**Crank** (23)
- *no part number, could be more than one version:* Shimano 105 · no MPN "Shimano 105 with Power Pro power meter, 36/52 …" (1); Shimano Dura-Ace · no MPN "Shimano Dura-Ace, 36/52" (0); Shimano Shimano 105 · no MPN "Shimano 105 Chainring: 50/34T" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 11s" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 52-36 teeth, 165 mm-XXS, 170 …" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 50/34 (compact)" (3); Shimano Ultegra · no MPN "SHIMANO Ultegra 52-36T" (1); Shimano Ultegra · no MPN "Shimano Ultegra hollowtech 2, 50x34T w/o BB pa…" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 36/52" (1)
- *part number known, size/variant not stated:* Shimano 105 · R7100 "Shimano 105 R7100, 50/34" (1); Shimano 105 · R7100 "Size: 47, Shimano 105 R7100, 50/34, 165mm leng…" (3); Shimano 105 · FC-R7100 "Shimano 105 12sp, FC-R7100, for rear 12- speed…" (0); Shimano 105 · no MPN "Size: 47, Shimano 105 R7100, 50/34, 165mm leng…" (1); Shimano 105 · no MPN "Shimano 105 7100, BSA, 50/34: 165mm (44cm), 17…" (0); Shimano 105 · R7100 "Size: 47, Shimano 105 R7100, 50/34, 165mm leng…" (1); Shimano Dura-Ace FC-R9200 Crankset · no MPN (no wording) (1); Shimano Ultegra · R8000 "Shimano Ultegra R8000, Number of chainrings: 2" (3); Shimano Ultegra FC-R8000 Crankset · no MPN (no wording) (4); Shimano Ultegra FC-R8100 Crankset · no MPN (no wording) (3)
- *different product under one number (power meter, or 1x vs 2x):* Shimano Dura-Ace · R9100-P "Size: 47, Shimano Dura-Ace R9100-P Power Meter…" (0); Shimano Dura Ace R9100 · no MPN (no wording) (1); Shimano GRX 600 · FC-RX610-2 "Shimano GRX FC-RX610-2; 46-30" (1); Shimano GRX 600 · FC-RX610 "SHIMANO GRX FC-RX610 40T" (1)

**Cassette** (19)
- *no part number, could be more than one version:* Shimano 105 · no MPN "Shimano 105, 11-34, 11-speed" (2); Shimano 105 · no MPN "Shimano 105, 11-30, 11-speed" (0); Shimano 105 · no MPN "Shimano 105, 12-speed, 11x34" (1); Shimano 105 · no MPN "Shimano 105, 11-speed, 11-34t" (1); Shimano Dura-Ace · no MPN "Shimano Dura-Ace, 12-speed, 11-30t" (0); Shimano Dura-Ace · no MPN "Shimano Dura-Ace 11x28, 11-speed" (1); Shimano Ultegra · no MPN "SHIMANO Ultegra 11-30T" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 11-speed, 11-34t" (3); Shimano Ultegra · no MPN "Shimano Ultegra, 11-28, 11 speed" (1); Shimano Ultegra · no MPN "Shimano Ultegra 11x30, 11-Speed" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 11-32, 11 speed" (2); Shimano Ultegra · no MPN "Shimano Ultegra Di2 12sp, 11-30T" (1); SRAM Apex · no MPN (no wording) (1); SRAM Force · no MPN "SRAM Force, 12-speed, 10x28" (0); SRAM RED · no MPN "11 Speed" (0); SRAM RED · no MPN "SRAM Red AXS / 10-28T" (0); SRAM Rival · no MPN "SRAM Rival, 12-speed, 10x30" (1); SRAM Rival · no MPN "SRAM Rival, 12-speed, 10x36" (1)
- *part number known, size/variant not stated:* Shimano Ultegra · R8000 "Shimano Ultegra R8000" (1)

**Chain** (5)
- *no part number, could be more than one version:* Shimano 105 · no MPN "Shimano 105, 12-speed" (2); Shimano Ultegra · no MPN "SHIMANO Ultegra" (4); Shimano Ultegra · no MPN "Shimano Ultegra Di2 12sp" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 12-speed" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 11-speed" (2)

**Front Derailleur** (9)
- *no part number, could be more than one version:* Shimano 105 · no MPN "Shimano 105, braze-on" (1); Shimano 105 · no MPN "Shimano 105" (1); Shimano Dura-Ace Di2 · no MPN "Shimano Dura-Ace Di2, Electronic" (0); Shimano Ultegra · no MPN "Shimano Ultegra, braze-on" (3); Shimano Ultegra · no MPN "Shimano Ultegra" (1); Shimano Ultegra Di2 · no MPN "Shimano Ultegra Di2, braze-on" (1); Shimano Ultegra Di2 · no MPN "Shimano Ultegra Di2" (1); Shimano Ultegra Di2 · no MPN "Shimano Ultegra Di2 12sp" (1); Shimano Ultegra Di2 · no MPN "Shimano Ultegra DI2, 11s" (1)

**Rear Derailleur** (10)
- *no part number, could be more than one version:* Shimano 105 · no MPN "Shimano 105 GS" (1); Shimano 105 · no MPN "Shimano 105, 11-speed" (1); Shimano Dura-Ace Di2 · no MPN "Shimano Dura-Ace Di2, Electronic" (0); Shimano Ultegra · no MPN "Shimano Ultegra GS" (1); Shimano Ultegra · no MPN "Shimano Ultegra" (2); Shimano Ultegra · no MPN "Shimano Ultegra, GS" (1); Shimano Ultegra Di2 · no MPN "SHIMANO Ultegra Di2" (3); Shimano Ultegra Di2 · no MPN "Shimano Ultegra Di2 12sp" (1)
- *part number known, size/variant not stated:* Shimano Ultegra · no MPN "Shimano Ultegra 8000, 11 spd" (1); Shimano Ultegra · no MPN "Shimano Ultegra 8000" (1)

**Shifters** (10)
- *no part number, could be more than one version:* Shimano 105 · no MPN "Shimano 105, 2x11" (1); Shimano 105 Di2 · no MPN "Shimano 105 Di2" (1); Shimano Dura-Ace Di2 · no MPN "Shimano Dura-Ace Di2, Electronic" (0); Shimano Ultegra · no MPN "Shimano Ultegra, 11 speed" (2); Shimano Ultegra · no MPN "Shimano Ultegra disc" (1); Shimano Ultegra · no MPN "Shimano Ultegra hydro disc, 2x11" (1); Shimano Ultegra · no MPN "Shimano Ultegra, 11-speed" (0); Shimano Ultegra Di2 · no MPN "Shimano Ultegra Di2 Hydraulic" (1); Shimano Ultegra Di2 · no MPN "Shimano Ultegra Di2 12sp hydraulic disc brake …" (1); Shimano Ultegra Di2 · no MPN "SHIMANO Ultegra Di2" (1)

**Bottom Bracket** (6)
- *no part number, could be more than one version:* Praxis Praxis · no MPN "Praxis, Threaded bearings" (1); Praxis Praxis · no MPN "Praxis, T47 threaded, internal bearing" (4)
- *different threads/fit:* Shimano Tiagra · BB-RS500 "Shimano BB-RS500, BSA" (1); Shimano Ultegra · no MPN "Shimano Ultegra, BBR60" (3); Shimano Ultegra · no MPN "Shimano BBR60, ITA Threaded" (1); Shimano Ultegra · no MPN "BBR60 68mm Bottom Bracket" (1)

**Brakes** (14)
- *no part number, could be more than one version:* Shimano 105 · no MPN "Front: Shimano 105, hydraulic disc, Rear: Shim…" (1); Shimano 105 · no MPN "Shimano 105 hydraulic disc, flat mount" (1); Shimano Dura-Ace · no MPN "Size: 50, 52, 54, 56, 58, 60, 62, Shimano Ulte…" (1); Shimano GRX 800 · no MPN "Front: Shimano GRX 810 hydraulic disc, Rear: S…" (1); Shimano Ultegra · no MPN "Shimano Ultegra Disc" (1); Shimano Ultegra · no MPN "Shimano Ultegra hydro disc, 160/160mm RT30 rot…" (2); Shimano Ultegra · no MPN "Shimano Ultegra hydraulic disc, flat mount" (1); Shimano Ultegra · no MPN "Front: Shimano Ultegra, Hydraulic, Rear: Shima…" (3); Shimano Ultegra · no MPN "Shimano Ultegra, Hydraulic disc" (1); Shimano Ultegra · no MPN "Shimano Ultegra flat mount hydraulic disc" (1); Shimano Ultegra · no MPN "Shimano Ultegra hydraulic disc" (1); Shimano Ultegra · no MPN "Shimano Ultegra Di2, hydraulic disc, 140mm" (1)
- *rotor filed under brakes, sizes differ:* Shimano Ultegra · RT-MT800 "SHIMANO Ultegra RT-MT800 Rotors (160/140)" (1); Shimano XT · MT800 "Shimano MT800, centerlock, 160mm" (1)

**Rotors** (3)
- *part number known, size/variant not stated:* Shimano MT800 · MT800 "Shimano MT800" (4); Shimano MT800 · MT800 "Shimano MT800, Weight: 133 g" (1); Shimano RT-MT800 · RT-MT800 "SHIMANO RT-MT800" (1)

**Brake Levers** (6)
- *no part number, could be more than one version:* Shimano 105 · no MPN "Shimano 105 Di2" (1); Shimano Dura-Ace · no MPN "Shimano Dura-Ace Di2, Electronic" (0); Shimano Ultegra · no MPN "Shimano Ultegra" (1); Shimano Ultegra · no MPN "Shimano Ultegra hydro disc" (2); Shimano Ultegra · no MPN "Shimano Ultegra hydraulic" (1); Shimano Ultegra · no MPN "Shimano Ultegra Di2, hydraulic disc" (1)

**Wheels** (5)
- *same rim, different wheel builds:* DT Swiss R 470 · R470 "DT Swiss R470 DB, 28h" (3); DT Swiss R 470 · R470 "Front: DT Swiss R470 rim, 20mm internal width,…" (2); DT Swiss R 470 · R470 "Front: DT R470 Boost, 12x110mm, Rear: DT R470 …" (1); DT Swiss R 470 · R470 "Front: DT R470 Disc, sealed cartridge hubs, 14…" (0); DT Swiss R 470 · R470 "Front: DT R470 Disc, Rear: DT R470 Disc" (0)

**Hubs** (2)
- *front and rear hub:* Shimano RS470 · RS470 "Shimano RS470, 12x100mm centerlock" (1); Shimano RS470 · RS470 "Shimano RS470, 12x142mm centerlock" (1)
## Stage C: stop new duplicates (before any supplier parts are added)

- Imports look for an existing entry by brand plus normalised part number within the category. A stated size that conflicts (cage, range, teeth, length, rotor, mount) means a different part.
- Only when the incoming part has no part number does it fall back to model and wording, as today.
- The bike keeps its own wording: when an import matches an existing entry, the bike's description is stored on the bike, not written into the library and not replaced by the library's.
- Adding a component by hand warns when the same brand and part number already exists and offers to use it.
- The existing uniqueness rule stays as a backstop. I am not replacing it with a strict "one entry per part number" rule, because the uncertain entries above legitimately share part numbers and would block it.

Effect on other dealers: the new matching applies to everyone's future imports. No existing row of theirs changes. Only one other dealership has any components (17, one with a part number); the rest have none.

## Stage B: supplier parts as components, kept updated

### Matching
1. Barcode, against components in your dealership. Your current components have no barcodes, so at first this joins the same product from two suppliers; a matched component then stores the barcode for next time.
2. Brand plus normalised part number. Supplier codes are never treated as part numbers. The part number comes from a manufacturer-number column if the file has one, otherwise from the product name. MDI's name for SHIRDR7150 is "Shimano 105 Di2 R7150 12sp Rear Derailleur", which gives R7150 and links to your kept RD-R7150 entry. Its barcode 4550170234225 is saved on that entry. No seventh entry.
3. No match: a new component is created with the part number left empty unless one was found. The supplier code stays on the supplier link only.

The existing "Add to components" button saves the supplier code as the part number. It will use the same matcher instead.

### One component per product
A link table joins supplier parts to components: each supplier part links to one component, and a component can have several supplier parts. The first supplier linked supplies the details. Other suppliers only fill gaps (a missing picture or barcode). If the first supplier drops the part, the next one takes over.

### What supplier updates may change
- Only components that were created from a supplier list, have not been edited by hand, and are not fitted to any bike.
- Components you made, edited or use on a bike are linked and nothing else. At most an empty barcode or picture is filled.
- Bikes are never touched.
- Trade, retail and break prices are never copied. Specs are copied from an allowed list of fields, and a test fails if a price field gets through.

### Categories
The rule reads each word of the supplier category in any order, so "Derailleur Rear" (49 parts) and "Derailleur Front" (14) land correctly. Parts with no supplier category are sorted by product name: that is all 19,181 ZyroFisher parts and 3,942 from Chicken Cycle Kit, and it is less reliable.

Tested against all 876 real categories and every uncategorised name, a draft of the rule gives:
- About 8,500 parts in a real component type. Largest: tyres 1,819, handlebars 581, spokes 559, grips and bar tape 475, brakes 451, chains 447, wheels 409, cranks 407, cassettes 382.
- About 26,700 in Accessories:
  - 18,404 that are not bike spec parts: clothing, shoes, helmets, tools, spares, brake pads, cables, inner tubes, lights, locks, bags, bottles.
  - 846 complete bikes.
  - 167 chainrings and 86 rims, which have no component type.
  - 150 in supplier categories the rule does not know: MDI Electronic Transmission 25, Tools 19, Novelty 8, Batteries 4, Seatclamps 2, Corkscrews 2, Packing Materials 2, Bells 1, Embrocation 1; Chicken Cycle Kit Protection 37, WRL Electronic 15, Toe Clips & Straps 14, Sensors 7, Gifts 7, Phone Holders 4, Skewers 2.
  - 7,056 uncategorised names it cannot place. About 3,900 are Sapim spokes (Leader, Strong, Race, Laser, CX-Ray), which I will send to Spokes. Most of the rest are RockShox service parts and Leatt and Altura clothing.
- Known weak spot: 464 uncategorised parts land in Rear Shock and 351 in Fork, and many are probably service parts.

Before the first fill I will show you the final counts per type with samples, and wait for your go-ahead.

### Search and paging
- Components page: search and filtering run on the server, 25 per page, with a filter for "Mine", "From suppliers" or "All".
- Component picker on a bike: server search as you type, 20 results at a time.
- Both list components you already use on bikes first, then ones you made, then supplier ones.

## Order of work

1. Add the per-bike wording fields and the reader that uses them. Tests. You publish.
2. Take the backup. Save current wording on the 263 fitted parts.
3. Run the merge with its checks.
4. You check Rear Derailleur and a few bikes. Stop here until you say continue.
5. Stage C: new matching for imports and hand-added components. Tests.
6. Stage B set-up: link table, matcher, category rule, search and paging. Tests.
7. Show you the category counts and samples. Wait for go-ahead.
8. First fill for your dealership in batches of 1,000 with retry, then the same step runs after each supplier upload.

## What I have assumed; tell me if any is wrong

- All supplier parts are added, as you asked, which puts about 26,700 clothing, tool and spare lines into Accessories. The alternative is to add only bike spec parts (about 8,500).
- The first fill is for your dealership only. Other dealerships get theirs after their next supplier upload.
- The 112 uncertain entries stay as they are.
- The 297 components no bike uses are not deleted.

## Technical details

- New nullable columns on `bike_components`: `description`, `weight_g`, `spec_frozen boolean default false`. `resolvePart()` (`_shared/fitted-part.ts`, one copy for browser and functions): when `spec_frozen`, return the row's own brand, model, mpn, description, weight and attributes with no library fallback; otherwise as today. `BIKE_COMPONENTS_SELECT` gains the three columns.
- Merge runs from an explicit `(old_id, kept_id)` list generated from the approved groups, not from a fuzzy query, scoped `business_id = '3eb6de56-…'` on every statement.
- Transaction order: backup into `app_private` (REVOKE ALL from anon, authenticated, PUBLIC) → freeze 263 rows → `ALTER TABLE bike_components DISABLE TRIGGER clear_component_cost_on_swap_trigger, trg_shopify_manual_components` → repoint → enable both → delete 137 (the RESTRICT foreign key fails the run if any reference remains) → update 77 kept rows (full MPN, clean model, attributes merged with the kept entry winning) → assertions that RAISE on any difference. The trigger switch takes a brief exclusive lock on `bike_components` for all dealers, a second or two.
- `component_pn_key(text)`: immutable; upper-case, strip punctuation, strip a leading Shimano type prefix (RD, FD, ST, BR, CS, CN, FC, BB, SM, BL, SL, RT) and a trailing speed or cage suffix. Mirrored in a pure TypeScript module with Deno tests. Non-unique index on `(business_id, category_id, lower(brand), component_pn_key(mpn))`.
- `link_bike_components`: match order above under a per-key advisory lock; writes `description` and `spec_frozen = true` on the bike row. Stays SECURITY INVOKER.
- `components` gains `barcode`, `image_url`, `hand_edited_at` (set by a trigger on user edits, skipped during supplier sync).
- `component_supplier_links (component_id, supplier_price_id unique, business_id, is_primary)`: no direct access, tenant-scoped, read and written only through `parts_supplier_*` SECURITY DEFINER functions, following the supplier-parts rule in `src/components/parts/AGENTS.md`.
- `parts_supplier_components_sync(supplier, after_code, limit)`: chunked and called by the browser after an upload finishes, never inside `parts_supplier_import_finish`, which has already hit time limits.
- Category mapper: one pure module shared by browser and database tests, with the 876 real categories as a fixture.
- `components_search(query, category, scope, limit, offset)`: SECURITY INVOKER so existing policies apply; trigram index (`pg_trgm` is installed) on brand, model, mpn and barcode.
- Regression checks run as rollback-only SQL through the query tools, not as migrations.
- AGENTS.md: replace the "imported parts reuse a shared components row only when…" rule with the part-number rule; add the frozen-wording rule. Memory: update the supplier parts and component notes.

## Not checked

- The merge list comes from a script plus my reading of every drivetrain and brake group. I corrected eight groups by hand. Please read the list; anything you strike is removed before it runs.
- I have not confirmed whether Chicken Cycle Kit or ZyroFisher files carry a manufacturer part number column; MDI's does not.
- The database stopped answering for about five minutes while I was reading (01:44 to 01:50 UTC), then recovered. The merge will be run at a quiet moment.
