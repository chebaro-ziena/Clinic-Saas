# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 2 - Slot engine + public booking + confirmation email (MVP)
- **Branch:** `phase-2-booking`
- **Date:** 2026-12-10
- **Status:** Ready for testing

## Summary

Patients can now book online without an account. They open `/c/<clinic-slug>`, pick a service, a day and a free time (shown in the clinic's timezone), and enter their name and email. The appointment is created exactly once, even on double submits and concurrent bookings of the same slot, and the patient gets a confirmation page and an email with an `.ics` calendar invite. A pure, DST-aware slot engine computes free times from weekly hours, time off and existing appointments. Playwright e2e tests cover the booking flow.

## What was built

- **Slot engine** `lib/scheduling/slots.ts` (pure, 19 unit tests): `generateSlots` turns wall-clock weekly rules into UTC slots and removes time off, active appointments, past times and the minimum notice. DST-safe: 09:00 stays 09:00 local, and intervals that cross a DST change get one slot fewer or more. Also `localToday`, `addLocalDays`, `localDateSpanToUtc`, `isLocalDate`.
- **Booking service** `features/booking/service.ts`:
  - `getPublicClinic(slug)`: slug lookup in `withSystem`, everything else in `withTenant`. Returns the first doctor and active services; null for unknown or soft-deleted clinics.
  - `getAvailableSlots`: one local day, inside a 30-day window, 60-minute minimum notice (`features/booking/schemas.ts`).
  - `bookAppointment`: `withTenant` + `runIdempotent` (scope `booking.create`). It re-checks the service and slot inside the transaction, finds or creates the patient race-safely (`INSERT … ON CONFLICT` on the case-insensitive email index), and creates a CONFIRMED appointment. `Appointment_no_overlap` is the final guard: overlaps map to `SlotUnavailableError`.
  - `getBookingDetails`: for the confirmation page and email.
- **Public action** `features/booking/actions.ts`: Zod-validated (`bookingSchema`), friendly errors for taken slots, hidden services and reused keys. It redirects to the confirmation page and sends the email after the response (`after()`), only when this request created the booking (not on replays).
- **Pages**: `app/c/[clinicSlug]/` (booking steps driven by `?service&date&time`, so they work without client JS and are linkable), plus `loading.tsx`, `error.tsx`, `not-found.tsx` and metadata; `app/c/[clinicSlug]/booked/[appointmentId]/` (confirmation, `noindex`).
- **Booking form** `features/booking/components/booking-form.tsx`: the idempotency key is generated per page render on the server, so a double click books once.
- **Email** `lib/email/`: `sendEmail` (Resend, with its idempotency key; logs instead of sending without `AUTH_RESEND_KEY`), `buildIcs` (RFC 5545: escaping, line folding, UTC; unit-tested), the React Email template `templates/booking-confirmation.tsx` (render-tested), and `features/booking/email.ts`.
- **Timezone helpers**: `formatTimeInZone`, `formatLocalDateLabel` (+ tests).
- **Tests**: 41 unit tests, 43 DB tests (14 new in `tests/db/booking.test.ts`: windows, blocked times, replay, concurrent double submit, key reuse, 6 patients racing for one slot, off-grid/past/closed times, hidden and cross-clinic services, same email in different case concurrently, cross-clinic lookups), 4 Playwright e2e tests (`e2e/booking.spec.ts`).
- **Playwright**: `playwright.config.ts` builds and starts the app on port 3100 against `clinic_saas_test`; `e2e/seed.ts` seeds a fresh clinic per test. CI installs Chromium, runs `pnpm e2e` and uploads traces when a test fails.
- New dependencies: `resend`, `react-email`, `@react-email/render`, `@playwright/test` (dev).

## How to test

1. `pnpm install && pnpm exec playwright install chromium`
2. `pnpm db:up && pnpm db:deploy`
3. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm e2e` (41 unit, 43 DB, 4 e2e). `pnpm e2e` builds the app and runs on port 3100, so `pnpm dev` can keep running.
4. Manual, with `pnpm dev`:
   - Sign in and finish onboarding (or use your Phase 1 clinic), add a bookable service, and check your hours.
   - Open the booking link from the dashboard overview (`/c/<slug>`) in a private window. Pick the service, a day and a time, then submit with your email.
   - You land on "You're booked". The time is now gone from the list.
   - Without `AUTH_RESEND_KEY`, the terminal logs `[email] (not sent …)`. With a Resend key, the email arrives with `appointment.ics`; open it to check the time in your calendar.
   - Open the same slot in two tabs and submit both: the second one shows "that time was just taken".
   - Add time off covering a day: that day shows no free times. Hide the service: it disappears from the page.
   - `/c/unknown` shows "Clinic not found".

## Environment variables

| Name                       | Purpose                                                             | New this phase? |
| -------------------------- | ------------------------------------------------------------------- | --------------- |
| `AUTH_RESEND_KEY`          | Also used for booking confirmation emails (logged when empty)       | No (now used)   |
| `EMAIL_FROM`               | Sender for confirmations; its address is the `.ics` organizer       | No (now used)   |
| `E2E_PORT`, `TEST_DB_HOST` | Optional overrides for Playwright (defaults 3100, `localhost:5434`) | Yes (optional)  |

## Database / migrations

- None. Phase 2 uses the existing schema, the `Appointment_no_overlap` constraint, the patient email partial unique index and `IdempotencyKey`.

## Decisions & trade-offs

- **The URL drives the booking steps** (`?service&date&time`), rendered on the server: shareable, back-button friendly, no client state. Each step is a navigation (~one round trip).
- **The slot is re-validated inside the booking transaction** against rules, time off and appointments, so crafted requests can't book closed, past or off-grid times. The exclusion constraint still decides races.
- **Slot step = service duration** (e.g. 30-minute services start every 30 minutes). `generateSlots` supports a separate `stepMinutes` if clinics want finer grids later.
- **Patients are matched by email (case-insensitive)**. Existing patient name and phone are not overwritten by public submissions.
- **The idempotency key comes from the server render**. A reload or picking another slot gives a new key; a double submit reuses it. A failed attempt rolls back its key, so retrying the same slot works.
- **Email is sent after the response** (`after()`) and is best-effort: a Resend failure is logged and doesn't fail the booking. Resend's idempotency key (`booking-confirmation/<id>`) prevents duplicate sends.
- **Public bookings have no audit actor** (`actorUserId` is null), because patients book without an account.
- **The confirmation page is public by appointment id** (an unguessable cuid). It shows no patient data except what the patient entered; it is marked `noindex`.
- **Queries inside a transaction run one at a time**: Prisma runs `Promise.all` and nested relation selects in parallel on the one connection, which pg 8 deprecates.
- **E2E uses a production build** (`next start`): it's closer to real use and doesn't clash with a running `pnpm dev`.

## Known issues / TODO

- Patients can't cancel or reschedule yet (Phase 5). The email tells them to contact the clinic.
- The clinic is not notified of new bookings yet; bookings appear in the Phase 3 dashboard.
- No rate limiting or bot protection on the public booking action yet. Add it before launch (e.g. per-IP limits and a honeypot/Turnstile).
- No subscription gating of `/c/[slug]` yet (Phase 4, rule 6).
- Prices are shown without a currency (Phase 4).
- The confirmation page is reachable by anyone with the link. Phase 5's patient portal can replace it with a signed token.
- CI's e2e job hasn't run on GitHub yet. It runs on the first push or PR.

## Next phase

- **Next:** Phase 3 - Doctor dashboard (calendar, appointment status, patients)
- **Start with:** branch `phase-3-dashboard` from `main`. Add `/dashboard/appointments` (day/week calendar in the clinic timezone, reading `Appointment` with the `(clinicId, doctorId, startsAt)` partial index), status changes (CONFIRMED → COMPLETED / NO_SHOW / CANCELLED) through Server Actions with `requireClinicMember`, manual booking by staff that reuses `bookAppointment` (pass the member's `userId` for the audit log), and a `/dashboard/patients` list and detail page with appointment history. Consider a "new booking" email to the clinic.
