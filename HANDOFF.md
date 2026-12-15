# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 6 - Multi-doctor clinics, staff invites, permissions
- **Branch:** `phase-6-team`
- **Date:** 2026-12-15
- **Status:** Ready for testing. Phases 4 and 5 were skipped on request and are still open.

## Summary

A clinic can now have several doctors and a team. The owner adds doctor profiles, invites doctors and staff by email, and changes or removes their roles. Each role only sees what it may use: doctors manage their own hours and appointments, staff run the front desk, owners do everything. Patients pick a doctor when booking; the step is skipped if there's only one. People who belong to several clinics can switch between them.

## What was built

- **Permissions** in `lib/auth/permissions.ts` (unit-tested): one table maps roles to permissions (`clinic.manage`, `team.manage`, `doctors.manage`, `services.manage`, `availability.manageAll/manageOwn`, `appointments.view/book/manageAll/manageOwn`, `patients.view`). `requirePermission(p)` in `lib/auth/guards.ts` replaces role lists on pages and actions. Doctors can only change their own appointments and hours (`canManageAppointment`, `canManageSchedule`), checked on the server as well as in the UI.

  | Role   | Can                                                                                   |
  | ------ | ------------------------------------------------------------------------------------- |
  | Owner  | Everything, including settings, team and doctors                                      |
  | Staff  | Services, every doctor's hours, all appointments, booking, patients                   |
  | Doctor | Own hours and time off, own appointments (sees the whole calendar), booking, patients |

- **Doctors** at `/dashboard/doctors` (owner): add, edit and remove doctor profiles. The list shows whether each has a login and how many upcoming appointments they have. Removing is refused for the last doctor or one with upcoming appointments (soft delete; past appointments keep their doctor). New profiles have no hours, so they aren't bookable until hours are set.
- **Team** at `/dashboard/team` (owner):
  - Invite by email as Doctor or Staff. The link is valid for 7 days and stored only as a SHA-256 hash. Re-inviting the same email replaces the old link. Pending invites can be resent or revoked.
  - Change roles and remove members. A clinic always keeps at least one owner, even when two owners demote each other at the same moment (row locks).
  - Removing someone keeps their doctor profile and appointments but unlinks their login.
- **Invite page** at `/invite/[token]` (public): shows the clinic and role. Signed-out users sign in with the invited address and come back. Signed-in users with a different address are told to switch. Accepting is single-use and safe against double clicks, and doctors get a profile created automatically.
- **Clinic switcher** in the dashboard header for users in several clinics. It uses an `active_clinic` HttpOnly cookie, and only clinics the user really belongs to are accepted.
- **Multi-doctor booking**: public and staff booking get a "Choose a doctor" step when there's more than one doctor. The doctor is re-checked on the server (`doctorId` in `bookingSchema`). Two doctors can be booked at the same time; the overlap constraint is still per doctor.
- **Calendar and availability**: doctor filter chips on Appointments (`?doctor=`), the doctor's name on each appointment, a Doctor column in patient history, and a doctor picker on Availability (doctors only see their own).
- **Nav** only shows the links a role can open, and adds Doctors and Team.
- Fixed a Cache Components warning on the public booking and confirmation pages (`await connection()` before reading the DB).
- **Tests**:
  - 65 unit tests.
  - 72 DB tests, 15 of them new in `tests/db/team.test.ts`:
    - invites: replacing the link on re-invite, the one-open-invite rule, refusing existing members, RLS, revoke and expiry, wrong account, concurrent accept
    - members: the last-owner guard (including concurrent demotion), a role change creating a doctor profile, removal unlinking the login
    - doctors: two doctors booked at the same time, a doctor from another clinic rejected, the doctor removal guards, doctors limited to their own appointments
  - 9 e2e tests. The new `e2e/team.spec.ts` accepts an invite, checks the staff-only nav and that Team is blocked, and checks the link works only once.

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm e2e` (65 unit, 72 DB, 9 e2e)
3. Manual, with `pnpm dev`, signed in as the clinic owner:
   - **Doctors**: add a second doctor, then set their hours on **Availability** (pick them in the chips). Your public page now has a "Choose a doctor" step.
   - **Team**: invite a second email address of yours as Staff. Without `AUTH_RESEND_KEY` the invite link is printed in the terminal. Open it in a private window, sign in with that address and accept.
   - As the staff member: the nav has no Team, Doctors or Settings, and `/dashboard/team` sends you back to the overview.
   - Invite someone as Doctor. After accepting, they only see their own hours and only get status buttons on their own appointments.
   - Back as owner: change a role and remove a member. Try to demote yourself while you're the only owner (refused). Resend an invite and check the old link stops working, then revoke it.
   - If one account belongs to two clinics, the header shows a clinic switcher.

## Environment variables

| Name                  | Purpose                                                | New this phase? |
| --------------------- | ------------------------------------------------------ | --------------- |
| `AUTH_RESEND_KEY`     | Also sends team invites (otherwise the link is logged) | No              |
| `NEXT_PUBLIC_APP_URL` | Base URL for invite links                              | No              |

## Database / migrations

- `20261215000000_team_invitations`: a new tenant-owned `Invitation` table with RLS FORCE and audit triggers, and no DELETE for `clinic_app`. The hand-written SQL adds a partial unique index on `(clinicId, lower(email))` for open invites, plus CHECKs: email is lowercase, role is never OWNER, expiry is after creation. `prisma migrate diff` is empty. Apply with `pnpm db:deploy`.

## Decisions & trade-offs

- **Permissions live in code, not the DB.** A fixed role-to-permission table is simpler and fully testable. Custom roles can come later if clinics ask for them.
- **Doctors see the whole calendar** but only manage their own appointments, so they can cover for each other without editing each other's day.
- **Invites can't make owners.** Owners promote existing members from the Team page instead, so a leaked link can't grant full control.
- **Invite tokens are hashed** (SHA-256) and bound to the invited email; accepting needs a session with that exact address.
- **Doctor profiles survive member removal**, so history and upcoming appointments keep their doctor. The owner can remove the profile separately once it has no upcoming appointments.
- **The active clinic cookie is only a preference.** It is always matched against the user's real memberships.
- Phases 4 (billing) and 5 (patient portal) were skipped at the user's request. Nothing in this phase depends on them.

## Known issues / TODO

- Appointments can't be moved to another doctor yet (cancel and rebook).
- Removing a doctor with upcoming appointments is refused, rather than offering to reassign them.
- Members aren't emailed when their role changes or they're removed.
- `window.confirm` is still used for destructive actions (remove member or doctor, cancel). Replace it with an AlertDialog during UI polish.
- Staff can edit every doctor's hours; assigning staff to specific doctors isn't modelled.
- No subscription gating or plan limits on doctor or seat count yet (Phase 4).

## Next phase

- **Next:** Phase 4 - Stripe subscriptions, trial, plan limits, gating (still open), or Phase 5 - Patient portal
- **Start with:** for Phase 4, branch `phase-4-billing` from `main`.
  - Add Stripe products and prices (env) and a `/dashboard/billing` page (owner, `clinic.manage`) with Checkout (subscription mode, trial) and the Customer Portal.
  - Add `app/api/stripe/webhook/route.ts`: verify the signature, then run `claimStripeEvent` and the `Subscription` upsert in one `withSystem` transaction.
  - Gate `/dashboard` and `/c/[slug]` on subscription status (rule 6).
  - Plan limits can now include doctor and team-seat counts (`listDoctors`, `listTeam`).
