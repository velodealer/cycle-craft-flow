# Guided view for dealers: setup checklist plus interactive walkthrough

## What exists today

- A one-off setup sequence for admins and owners (identity and address, tax and invoicing, workshop bays, integrations). Once finished it never appears again.
- A Help page with ten written guides (taking in a bike, cleaning and inspection, repairs, listing, recording a sale, parts, collections, invoices, users, your data).
- Nothing that walks a person through the live screens, and nothing that shows how far a dealership has got with real work after setup.

## What dealers will get

### 1. "Getting started" checklist

A card on the Dashboard, also reachable from Help, listing the things a new dealership should do, each with a tick, a one-line reason and a button that takes them to the right place.

```text
Getting started                       4 of 9 done
[x] Finish dealership setup
[x] Add your workshop bays
[ ] Invite your team                  -> Settings, Users
[ ] Connect accounting (optional)     -> Settings, Integrations
[ ] Connect a sales channel (optional)-> Settings, Integrations
[x] Take in your first bike           -> Intake         [Show me]
[ ] Inspect it and decide repairs     -> Inspection     [Show me]
[ ] Photograph and list it            -> Photos         [Show me]
[ ] Record your first sale            -> Bikes          [Show me]
```

- Ticks come from the dealership's real records (a bike exists, a bike has been listed, a sale is recorded, a second staff member exists, an integration is connected), so nobody has to tick anything by hand and it can't be faked or forgotten.
- Optional items can be marked "Not needed" so the list can reach 100%.
- Admins and owners see the full list. Other staff see only the items for their own job (for example a mechanic sees intake, inspection, jobs and photos).
- The card can be hidden, and disappears by itself once everything is done. It can always be reopened from Help.
- Existing dealerships (Broximo and the others) will already show most items ticked, so they are not pushed through anything again.

### 2. Interactive walkthroughs

Short tours that run on the real screens: the page dims, one button or area is highlighted, and a small box explains what it is for, with Back, Next and Skip.

Tours, each 4 to 7 steps:

1. Finding your way around: the menu groups, Dashboard cards, where Help lives.
2. Taking in a bike: Submissions, Intake, filling in the spec, intake photos.
3. Cleaning, inspection and repairs: the checklist, adding issues, approving in Repairs, Jobs.
4. Photos and listing: the guided photo steps, listing check, choosing channels.
5. Selling a bike: Record sale, part exchange, invoice, handover.
6. Money and reports: invoices, reports, investors (admins, owners and accountants only).

- The first tour is offered once, the first time someone signs in after this goes live, with "Start tour" and "Not now".
- Each checklist item with a "Show me" button starts the matching tour.
- Help gets a "Guided tours" section listing every tour with Start or Replay and a "Done" mark.
- Tours follow each person's role: steps for screens they can't open are left out, and mechanics never see money steps, in line with the existing rule that mechanics only see asking prices.
- Tours only point and explain. They never create, change or delete records, so they are safe on a live dealership.
- If a screen has nothing on it yet (for example no bikes in Intake), the step explains the empty screen and what will appear there, rather than failing.
- Works on phones: the menu drawer is opened for menu steps and the explanation box sits at the bottom of the screen.
- Keyboard and screen-reader friendly: Escape closes, focus stays inside the box, reduced-motion respected.

## Assumptions to confirm

- Each person's tour progress is remembered against their own login, so it follows them between phone and computer.
- Tours use the dealership's real screens, not a separate practice dealership with sample bikes. A practice area is listed under optional ideas.
- Wording is written by me from the existing Help guides; you can edit it afterwards.

## Build order

1. Storage for each person's guide progress.
2. Checklist rules and the Dashboard card.
3. Tour engine (highlight, explanation box, moving between pages).
4. Tour content for the six tours, with role filtering.
5. Help page section and the first-sign-in prompt.
6. Tests and checks on desktop and phone, as an owner and as a mechanic.

## Technical details

- New table `guide_progress` (`user_id`, `business_id`, `guide_id` text, `status` in `completed|dismissed|not_needed`, timestamps; unique on user + guide). Grants to `authenticated` and `service_role`; RLS so a user reads and writes only their own rows; RESTRICTIVE `tenant_scope` policy plus `set_business_id_default` / `guard_business_id_change` triggers, matching the tenant isolation rule in AGENTS.md. `app_settings` is not used because its write policies are admin-only and it is keyed per dealership, not per person.
- Add `guide_progress` to the privacy export list and data map (it is tied to a user; no new personal details are collected).
- `src/lib/gettingStarted.ts`: pure, import-free rules that take counts/flags (bikes, listed bikes, sold bikes, staff count, bays, onboarding completed, integrations connected) and the caller's roles, and return checklist items with done state. Deno test in `supabase/functions/_shared` following the existing pure-module pattern.
- Checklist data via one hook using lightweight `count` / `head: true` queries; integration state from the existing non-secret `integrations` columns. Mechanic-only users get no financial queries.
- `src/lib/tours.ts`: tour definitions as data (`id`, `roles`, steps with `route`, `target`, `title`, `body`, `placement`, optional `emptyBody`). Role filtering reuses `useAuth().hasRole` and `hidesFinancials`.
- Tour engine built in-house on the existing Radix Popover/Portal (no new dependency): a provider mounted inside `Layout`, an SVG spotlight overlay, `data-tour="..."` anchors added to menu items, Dashboard cards and the key buttons on Intake, Inspection, Repairs, Jobs, Photos, bike detail and Record sale. It navigates with the router, waits for the anchor to mount, scrolls it into view, and skips a step whose anchor never appears.
- Sidebar steps open the mobile drawer through the existing sidebar context.
- `HelpPage.tsx`: new "Guided tours" section above the written guides. `BPSDashboard.tsx`: checklist card. `OnboardingPage.tsx`: the final "All set" step offers the first tour.
- Tests: Deno tests for checklist rules and for tour role filtering (mechanic gets no money steps); a rollback-only SQL check that one user cannot read or write another's progress; Playwright runs at 1280 and 402 as owner and mechanic covering start, next, back, skip, cross-page step, replay and checklist ticks.
- AGENTS.md: one rule that tours are data-driven, read-only and role-filtered through the same role helpers as the menu.

## Optional ideas

- A practice dealership with sample bikes so staff can press real buttons without touching live stock.
- Short videos or screenshots inside each Help guide.
- A manager view showing which staff have completed which tours.
- A "What's new" tour when a feature is added.
