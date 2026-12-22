# Walkthrough

- The current step is always derived from the dealership's real records in pure `src/lib/walkthroughRules.ts` (Deno test in `supabase/functions/_shared`); only what records cannot show is stored, through `walkthrough_save`, so progress survives sign-out and cannot be faked.
- Highlights are `data-tour` attributes on the app's real buttons, listed per stage in `src/lib/walkthroughContent.ts`; per-bike buttons use `useWalkthrough().mark(bikeId, name)` so only the demo bike's row is marked.
- Demo records stay out of every total: aggregate queries add `.eq('is_demo', false)` and list totals use `withoutDemo`; lists may still show them with `DemoBadge`.
