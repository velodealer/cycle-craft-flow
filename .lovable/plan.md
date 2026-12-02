# Better user management

Owners and admins get a clearer staff list and full control over each person: change their email, give them more than one role, and remove them.

## What changes on screen
- **Staff list**: search box, filter by role, each person shows all their role badges, status (active/disabled) and last sign-in.
- **Edit person**:
  - Change email — saved straight away (no waiting on the person to confirm), with a note that they sign in with the new email from now on.
  - Roles as tick boxes (e.g. Mechanic + Detailer, Admin + Accountant). At least one must stay ticked.
  - Optional "Send password reset" button.
- **Remove person**: confirmation asking you to type their name. Their past work (stage history, staff hours, jobs) is kept and shown as "Former staff"; they can no longer sign in.
- Safety rules: you can't remove yourself or take away your own admin/owner role, and a dealership always keeps at least one Dealership Owner or Admin.
- Only owners/admins of the same dealership can do any of this; super admin can do it for any dealership.

## How multiple roles work
A person gets everything each of their roles allows (Mechanic + Detailer sees both Jobs and Cleaning). Screens that hide money from mechanics keep hiding it unless the person also has a role that may see it.

## Technical details
- New `staff_roles` table (business_id, profile_id, role user_role, unique profile+role), tenant_scope restrictive policy, grants, RLS (read own / owner-admin read dealership; writes via edge function only). Back-filled from `profiles.role`.
- `has_role`, `has_any_role`, `get_current_user_role` rewritten to read `staff_roles` (keep signatures, so all ~200 existing policies gain multi-role automatically). `profiles.role` stays as the "primary" role for compatibility, kept in sync; `guard_profile_role_change` still blocks self-escalation.
- Frontend: `useAuth` exposes `roles: string[]` and `hasRole(...)`; replace single `profile.role ===` checks (sidebar, guards, cleaningAccess, financial hiding) with `hasRole`. Pure `src/lib/staffRoles.ts` for "can see financials", "last owner" rules, with Deno tests.
- New edge function `manage-staff-user` (JWT verified in handler, caller must be owner/admin of target's dealership, `assertTenantRow`): actions `update_email` (admin API, email_confirm), `set_roles`, `delete` (ban + delete auth user, profile marked `deleted_at`, name kept for history), `reset_password`. Last-owner and self rules enforced server-side.
- `profiles.deleted_at` column; lists of assignable staff skip removed people.
- `create-staff-user` accepts several roles.
- AGENTS.md rule: roles live in `staff_roles`, read through `has_role`/`has_any_role`.

## Open question
Removing someone keeps their history (recommended). Say if you instead want everything they did wiped.
