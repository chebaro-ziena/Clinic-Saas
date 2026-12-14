# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 3 - Doctor dashboard (calendar, appointment status, patients)
- **Branch:** `phase-3-dashboard`
- **Date:** 2026-12-14
- **Status:** Ready for testing

## Summary

The clinic can now run its day from the dashboard. A day/week calendar shows every appointment in the clinic's timezone. Staff mark appointments completed, no-show or cancelled (cancelling frees the slot). They can book walk-ins and phone calls with the same free times as online booking, and they can search patients and open each patient's history. Owners get an email for every new online booking, and the overview shows what's coming up.

## What was built

- **Appointments** `/dashboard/appointments` (any clinic member):
  - Week view (7 day columns, Monday first; today highlighted) and day view (detailed list with phone, notes and status buttons). Navigation is URL-driven: `?view=day|week&date=yyyy-MM-dd`, previous/next/today.
  - Status changes via `setAppointmentStatusAction`. The rules live in `features/appointments/status.ts` (unit-tested):
    - PENDING → CONFIRMED / CANCELLED
    - CONFIRMED → COMPLETED / NO_SHOW / CANCELLED
    - COMPLETED ↔ NO_SHOW, to fix a wrong outcome
    - CANCELLED is final
    - Outcomes can only be recorded once the appointment has started. Cancelling asks for confirmation.
  - **Optimistic concurrency**: the client sends the status it saw (`from`), and the server only applies the change if it is still that status. Otherwise it says "Someone else just changed this appointment".
- **New appointment** `/dashboard/appointments/new`: staff book for a patient with the same steps and slot rules as the public page (`BookingFlow` is now shared, with `basePath` and `action` props). The audit log records the staff member as the actor, and the patient still gets the confirmation email.
- **Patients** `/dashboard/patients`: search by name, email or phone (case-insensitive), 50 per page, with appointment count and latest appointment. `/dashboard/patients/[patientId]`: contact details, counts (appointments, completed, no-shows), and full history with status buttons.
- **Overview**: a "Coming up" card (today's active count plus the next 5 appointments), a working "Open booking page" button, and updated text now that booking is live.
- **New-booking email to owners** (`lib/email/templates/new-booking.tsx`) for online bookings only, with a link to that day in the calendar. Shared submit logic lives in `features/booking/submit.ts`, and emails are sent in `features/booking/email.ts` (`sendBookingEmails`).
- **Pure helpers** (unit-tested): `lib/scheduling/calendar.ts` (Monday-start weeks, local dates, grouping by day), `features/appointments/view.ts` (resolves `?view&date` into a UTC range), and `formatDateInZone`.
- **Services**: `features/appointments/service.ts` (list by range, patient history, agenda summary, status change) and `features/patients/service.ts` (search with stats, get patient). Relations are joined in memory so queries in a transaction run one at a time.
- Dashboard nav: added Appointments and Patients, and the nav is now inside `<Suspense>` (`usePathname()` on dynamic routes requires it under Cache Components).
- **Tests**: 57 unit tests, 57 DB tests (14 new in `tests/db/dashboard.test.ts`: status rules, slot freed on cancel, audit actor, stale-status conflicts, cross-clinic access, range queries, search and stats, history order, staff booking actor, owner-only notifications), and 8 e2e tests (4 new in `e2e/dashboard.spec.ts`, signed in via a seeded database session).

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm e2e` (57 unit, 57 DB, 8 e2e)
3. Manual, with `pnpm dev`, signed in as the clinic owner:
   - Book something on your public page (`/c/<slug>`). Without `AUTH_RESEND_KEY` the terminal logs two emails (patient and owner); with a key, the owner's email links to that day.
   - **Appointments**: the week view shows it. Click the day to see the details. Use previous/next/today and the Day/Week toggle.
   - **Cancel** it (confirm the dialog). It shows as Cancelled, and the time is free again on the public page.
   - **New appointment**: book a walk-in for tomorrow. You land on that day with an "Appointment booked" banner.
   - Outcomes: Completed/No-show buttons only appear once an appointment has started. To try them now, book a slot soon after the one-hour notice and wait, or rely on the e2e test, which seeds yesterday's appointments.
   - **Patients**: search by part of a name, email or phone. Open a patient to see their history and counts.
   - Open the same day in two tabs, change a status in one, then try a different change in the other: you get "Someone else just changed this appointment".

## Environment variables

| Name              | Purpose                                   | New this phase? |
| ----------------- | ----------------------------------------- | --------------- |
| `AUTH_RESEND_KEY` | Also sends the owners' new-booking emails | No              |
| None new          | Phase 3 needs no new configuration        | —               |

## Database / migrations

- None. Queries use the existing partial indexes: `Appointment (clinicId, startsAt)` for the calendar, `(clinicId, patientId, startsAt DESC)` for history, and the patient name/email/phone indexes for exact-ish lookups.

## Decisions & trade-offs

- **Agenda-style week grid** instead of a time-grid calendar: simpler, mobile-friendly, and enough for one doctor. A drag-and-drop time grid can come with multi-doctor in Phase 6.
- **Optimistic concurrency on status** (`from` → `to`), not row locks: no lock is held while the user decides, and stale screens can't override each other.
- **CANCELLED is final.** Re-activating could collide with a new booking in the freed slot, so staff book again instead.
- **Staff bookings follow the public slot rules** (working hours, time off, 60-minute notice). They don't notify the owners, since staff made them, but they still email the patient.
- **Any clinic member** can view and change appointments and patients. Finer permissions come in Phase 6.
- **Patient search uses `ILIKE '%term%'`**, which can't use the B-tree indexes. That's fine at clinic scale (50-row pages). If a clinic grows to tens of thousands of patients, add `pg_trgm` GIN indexes.
- The **"Coming up"** card counts today's active appointments in the clinic timezone, and lists the next 5 from now (any day).

## Known issues / TODO

- No rescheduling yet: cancel and book again (patient-side reschedule is Phase 5).
- Cancelling doesn't email the patient yet. Add it with Phase 5's reminder and notification work.
- Patients can't be edited, merged or deleted from the dashboard yet.
- Cancel uses `window.confirm` (same as services). Replace both with an AlertDialog during UI polish.
- The calendar shows the single doctor's appointments; doctor filtering comes with multi-doctor clinics (Phase 6).
- No subscription gating yet (Phase 4).

## Next phase

- **Next:** Phase 4 - Stripe subscriptions, trial, plan limits, gating
- **Start with:** branch `phase-4-billing` from `main`. Add Stripe products/prices (env), a `/dashboard/billing` page with Checkout (subscription mode, trial) and the Customer Portal, and `app/api/stripe/webhook/route.ts`: verify the signature, then `claimStripeEvent` plus the `Subscription` upsert in one `withSystem` transaction. Subscription state comes only from webhooks. Gate `/dashboard` (except billing/settings) and `/c/[slug]` when the subscription is inactive (rule 6; check in layouts, since `proxy.ts` can't read the DB cheaply). Add plan limits (e.g. services count) and DB tests for webhook idempotency.
