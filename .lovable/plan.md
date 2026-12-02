# Staff hours by book time

Each task gets a set "book time" (standard minutes). When a staff member completes a task, they are credited its book time. Staff Activity then shows, per person per day, every task done, its book time, and the total hours — so you can compare it against their shift.

## What the dealer sets up
- A new **Book times** section in Settings (owner/admin only) with a default time for each task type:
  - Intake, Cleaning, Inspection, Photos, Listing, Collection prep
- Repairs: each workshop job gets its own book time, filled from the dealer's default repair time but editable on the job (e.g. "Replace chain – 0.5h").

## How tasks are credited
- Intake, cleaning, inspection and photos are credited to the person who completed that stage on the bike (taken from the bike's stage history), on the day they completed it.
- Repairs are credited to the mechanic assigned to the job when it is marked done.
- The book time is saved with the task when it is completed, so changing defaults later doesn't rewrite past days.
- Owners/admins can correct a credited time or who it's credited to, with a reason.

## Staff Activity page
- Pick a person and a day (or a week).
- List: time completed, task (e.g. "Cleaned BPS-CAN-0304"), bike link, book time.
- Totals: total booked hours for the day, split by task type, and count of bikes worked on.
- Optional shift length (e.g. 8h) per staff member, showing booked hours vs shift as a percentage.
- Week view: one row per day with total booked hours.
- Staff see only their own; owners/admins see everyone.

## Technical details
- New table `task_time_entries` (business_id, profile_id, bike_id, job_id nullable, task_type, book_minutes, completed_at, source, adjusted_by, adjust_reason) with tenant_scope policy, business triggers, grants, RLS (own rows or admin/owner).
- Book time defaults stored in `app_settings` under `book_times:<business_id>`; `validate_app_setting` extended.
- New `jobs.book_minutes` column.
- Entries written inside `change_bike_stage` (and the cleaning completion path) and on job completion, so every path records time consistently; idempotent per bike+task+person.
- Shift length: `profiles.shift_minutes` (nullable).
- Pure rules module for totals with a Deno test.

## Open question
- Past days: should we back-fill entries from existing stage history using today's book times, or start tracking from now?
