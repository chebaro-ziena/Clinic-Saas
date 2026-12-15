# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 5 - Patient portal (cancel/reschedule), reminders (cron), optional SMS
- **Branch:** `phase-5-portal`
- **Date:** 2026-12-15
- **Status:** Ready for testing. SMS was deferred (optional); see Known issues.

## Summary

Patients can now manage their own appointments. They sign in at `/portal` with the email they booked with, see every appointment they have at any clinic, and can cancel or move one online until 24 hours before it starts. The clinic's owners get an email for each change. Patients also get a reminder email about a day before, from an hourly cron job that sends each reminder at most once. When staff cancel an appointment, the patient now gets an email too.

## What was built

- **Portal** at `/portal`:
  - Signing in links the user to their patient records in every clinic by email, ignoring case (`linkPatientRecords`). Auth.js has verified that email through the magic link or Google. Records already linked to another account are left alone.
  - Upcoming appointments are shown separately from past and cancelled ones, with the clinic, doctor, phone and time in the clinic's timezone.
  - "Book again" links point to the clinic's public page.
- **Cancel** (`cancelAsPatient`): uses the same rules as staff (`checkTransition`, optimistic `from`, rule 19) plus the 24-hour notice. The slot is free again right away.
- **Reschedule** at `/portal/appointments/[id]/reschedule` (`rescheduleAsPatient`):
  - Same doctor and service. The patient picks a day, then a free time.
  - The old appointment is cancelled and the new one created in **one transaction**, so a failed move leaves the original untouched.
  - The old slot is freed first, so the new time may overlap it. The new time is checked like a new booking, and the overlap constraint is the final guard.
  - Exactly once per idempotency key (rule 5), so a double click moves the appointment once. If two moves of the same appointment run at once, exactly one wins.
  - Refused within 24 hours or when the clinic isn't active (no subscription or trial).
- **Ownership**: every portal action resolves the appointment through `getOwnedAppointment`, which requires the patient record to be linked to the signed-in user. It then works in `withTenant` with the user as audit actor. Portal actions use `requireUser` (documented as a rule 3 exception in CLAUDE.md).
- **Reminders** (`features/reminders/service.ts`, `app/api/cron/reminders/route.ts`):
  - `POST /api/cron/reminders` with `Authorization: Bearer $CRON_SECRET` (constant-time compare). Run it hourly.
  - It finds active appointments starting within 24 hours whose reminder isn't sent yet. It skips appointments booked less than 30 hours ahead, since the confirmation was enough, and clinics that aren't active.
  - Each reminder is claimed (`reminderSentAt`) before sending, so overlapping runs send it once. If the send fails, the claim is released and the next run retries.
- **Emails**:
  - Confirmations now link to the portal.
  - The patient gets a new confirmation when an appointment is moved, with the old time and a calendar invite.
  - The patient gets a cancellation email whether they cancelled or the clinic did.
  - Owners get "cancelled" or "moved" emails when a patient changes something online.
  - The reminder email is new.
- **Links**: the booking confirmation page and the onboarding screen point patients to My appointments. The confirmation page no longer shows the patient's email, since anyone with its link can open it.
- **Rules** in `lib/scheduling/patient-policy.ts` (unit-tested): 24-hour change notice, reminder 24 hours ahead, and a minimum 6-hour gap after booking.
- **Fixed in the e2e seed**: node-postgres sent JS dates in the machine's local timezone, so seeded appointments were stored at the wrong hour. The seed now passes ISO strings.
- **Tests**:
  - 93 unit tests.
  - 99 DB tests, 11 of them new in `tests/db/portal.test.ts`:
    - access: linking across clinics in any letter case, a stranger can't see, cancel or move an appointment
    - cancel: freeing the slot, the 24-hour notice, a stale status
    - reschedule: replays, moving onto the old slot, a taken time leaving the original, concurrent moves, notice and billing checks
    - reminders: sent exactly once with overlapping runs; late bookings, far-off appointments and inactive clinics skipped
  - 12 e2e tests. The new `e2e/portal.spec.ts` reschedules and then cancels through the real pages, and checks that the cron route rejects a wrong secret.

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm e2e` (93 unit, 99 DB, 12 e2e)
3. Add `CRON_SECRET` to `.env` (`openssl rand -hex 32`) and restart `pnpm dev`.
4. Manual:
   - Book on your public page `/c/<slug>` with an email you can sign in with. The confirmation email (logged in the terminal without Resend) now links to the portal.
   - In a private window, open `/portal` and sign in with that email. Your appointment is listed.
   - **Reschedule**: pick another day and time, then "Move to …". You land on My appointments with "Your appointment was moved". The dashboard calendar shows the old one cancelled and the new one confirmed, and the owner gets a "Moved" email.
   - **Cancel**: confirm the dialog. The time is free again on the public page, the patient gets a cancellation email, and the owner gets one too.
   - Appointments less than 24 hours away show no Reschedule or Cancel buttons.
   - From the dashboard, cancel an appointment as staff: the patient gets an email saying the clinic cancelled it.
   - **Reminders**: book something more than 30 hours ahead, then set its `startsAt` to about 20 hours from now in `pnpm db:studio`. Run `curl -X POST -H "Authorization: Bearer <CRON_SECRET>" localhost:3000/api/cron/reminders`. The response shows `sent: 1`, and running it again shows `sent: 0`.

## Environment variables

| Name          | Purpose                                                        | New this phase? |
| ------------- | -------------------------------------------------------------- | --------------- |
| `CRON_SECRET` | Bearer token for `POST /api/cron/reminders` (hourly scheduler) | Yes             |

In production, schedule the cron call hourly, for example from host cron or a small scheduler container next to the app: `0 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/reminders`. This will be part of the Docker deploy in Phase 7.

## Database / migrations

- `20261217000000_portal_reminders`:
  - `Appointment.reminderSentAt` column.
  - Partial indexes (rule 16): `Patient (lower(email))` and `Patient (userId)` for portal linking; `Appointment (patientId, startsAt DESC)` for the cross-clinic list; `Appointment (startsAt) WHERE reminderSentAt IS NULL AND status IN (PENDING, CONFIRMED)` for the cron job.
  - `prisma migrate diff` is empty. Apply with `pnpm db:deploy`.

## Decisions & trade-offs

- **Portal identity is the verified email.** Booking stays account-free, and patients sign in with the same address later. No password, no separate patient signup.
- **Rescheduling is cancel plus create in one transaction**, not editing the time in place. History stays truthful (the old row is CANCELLED, and the audit log has both), and the new time goes through exactly the same slot checks as a new booking.
- **The 24-hour notice is a fixed constant** (`PATIENT_CHANGE_NOTICE_HOURS`). A per-clinic setting could go into `Clinic.details` later.
- **Reminders are sent at most once.** Claim before send, release on failure: a crash between claiming and sending loses at most that one reminder instead of risking duplicates.
- **Patients can always cancel online** (with 24 hours' notice), even when the clinic's subscription lapsed. Rescheduling counts as booking, so it's blocked then.
- **Reschedule keeps the same doctor and service.** Changing either is a new booking.

## Known issues / TODO

- **SMS reminders are not built** (optional in the roadmap). The reminder service is the place to add a Twilio sender, plus a phone opt-in on the booking form.
- The reschedule page offers times on the normal slot grid, which excludes the appointment's own current slot.
- Patients can't edit their name or phone in the portal yet.
- A patient whose email has a different letter case in two clinics is linked to both (intended), but if staff change a patient's email after linking, the link stays with the old account.
- `window.confirm` is still used for cancel (portal and dashboard). Replace it with an AlertDialog during UI polish.
- Disputes, refunds and Stripe Tax are still open from Phase 4.

## Next phase

- **Next:** Phase 7 - Super-admin, analytics, i18n (Arabic RTL + English), SEO, audit logs, and the Docker deploy
- **Start with:** branch `phase-7-admin` from `main`.
  - `/admin` for `Role.ADMIN`: clinics, subscriptions, usage, and `withSystem` reads only.
  - An audit log viewer per clinic (`AuditLog` is append-only).
  - i18n with Arabic RTL.
  - Metadata and sitemap for public booking pages.
  - The production `Dockerfile`, plus a compose file for app, Postgres and the hourly reminders cron.
