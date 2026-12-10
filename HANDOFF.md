# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 1 - Doctor onboarding and clinic setup
- **Branch:** `phase-1-onboarding`
- **Date:** 2026-12-10
- **Status:** Ready for testing

## Summary

A signed-in doctor can now create a clinic, manage the services patients can book, set weekly working hours and time off, and edit the clinic profile (including the JSONB `details`). Everything goes through tenant-scoped (RLS) transactions with audit logging. This is all the data Phase 2's slot engine and public booking page need.

## What was built

- **Onboarding** `/dashboard/onboarding`: clinic name, booking address (auto-suggested slug), timezone (browser default), phone, address, doctor name and specialty. One `withSystem` transaction creates Clinic, Membership(OWNER), Doctor, default hours (Mon to Fri, 09:00 to 17:00) and sets `User.role = DOCTOR` (`features/clinic/`).
- **Guards** `lib/auth/guards.ts`: `requireUser`, `getActiveMembership`, `requireClinicMember(roles)` (redirects to onboarding when there is no clinic, and to the dashboard when the role is wrong).
- **Dashboard shell** `app/dashboard/(shell)/`: header, nav, sign out, per-route `loading.tsx` skeletons and an `error.tsx`.
- **Overview** `/dashboard`: setup checklist + booking link preview.
- **Services** `/dashboard/services` (OWNER/STAFF): table, add/edit dialog, bookable toggle, soft delete (`features/services/`).
- **Availability** `/dashboard/availability` (OWNER/DOCTOR): weekly editor with multiple intervals per day and live overlap validation; time off in clinic timezone, stored in UTC (`features/availability/`).
- **Settings** `/dashboard/settings` (OWNER): name, slug, timezone, phone, address, plus `details` (description, website, languages) merged into JSONB (`features/clinic/`).
- Shared: `ActionState` helpers, `Field`, `SubmitButton`, `useActionToast`, sonner toasts, `TableSkeleton`.
- Pure logic + unit tests: `lib/scheduling/availability.ts`, `lib/scheduling/timezone.ts`.
- New shadcn components: textarea, badge, separator, sonner, table, dialog, switch, native-select.

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build` (14 unit + 29 DB tests)
3. `pnpm dev`, sign in with Google or a magic link:
   - First sign-in → onboarding. Type a clinic name and watch the address auto-fill. Try a reserved slug like `admin` → field error. Submit → overview.
   - Second account with the same slug → "This address is already taken."
   - Services: add "Consultation, 30 min, 25", edit it, toggle bookable, delete it (it stays in the DB with `deletedAt`).
   - Availability: change hours, add a second interval, make two overlap → Save is disabled with a message. Save → reload keeps it. Add time off, check the time shown, remove it.
   - Settings: change name/timezone/languages, save, reload. Visiting `/dashboard/onboarding` again redirects to the dashboard.
   - Optional: `pnpm db:studio` → `AuditLog` shows every change with your user id.

## Environment variables

| Name                  | Purpose                                         | New this phase? |
| --------------------- | ----------------------------------------------- | --------------- |
| `NEXT_PUBLIC_APP_URL` | Base URL shown for the booking link             | No (now used)   |
| Auth keys             | Google / Resend sign-in (needed to test the UI) | No              |

## Database / migrations

- None. Phase 1 only uses the Phase 0 schema.

## Decisions & trade-offs

- **Feature folders** (`features/<name>/{schemas,service,actions,components}`): actions stay thin (auth → Zod → service → revalidate), and services are DB-tested without Next.js.
- **One doctor per clinic for now**: availability edits the owner's doctor profile (`getManagedDoctor`). Multi-doctor selection is Phase 6.
- **Weekly schedule saved as a whole week** (delete + insert in one transaction): simpler than diffing, and atomic.
- **Availability minutes are clinic-local wall-clock time**; time off is converted to UTC with `@date-fns/tz` at the action boundary.
- **First membership = active clinic**: clinic switching comes later.
- **`await connection()` in `getSessionUser`**: Auth.js uses `crypto.getRandomValues` before reading cookies, which Cache Components rejects during prerender.
- **Forms keep input on validation errors** by echoing submitted values in `ActionState.values` (React 19 resets forms after actions).

## Known issues / TODO

- Server Actions were not driven through a real browser in automated tests (the services they call are covered by the 29 DB tests; pages were smoke-tested with a seeded session). Add Playwright in Phase 2.
- The timezone list comes from `Intl` on server and client; a differing runtime list could cause a harmless hydration warning.
- Delete confirmation uses `window.confirm`; replace it with an AlertDialog when we polish UI.
- Prices have no currency yet (shown as a plain number). Add a clinic currency with Phase 4 billing.

## Next phase

- **Next:** Phase 2 - Slot engine + public booking page `/c/[slug]` + confirmation email
- **Start with:** branch `phase-2-booking` from `main`. Build a pure `lib/scheduling/slots.ts` (weekly rules in clinic timezone − time off − active appointments → slots for a service duration, with DST tests). Public page `/c/[slug]` (load clinic by slug via `withSystem`, then `withTenant`). Booking action using `runIdempotent` + catching `isOverlapViolation`. Confirmation email via Resend with an .ics attachment. Add Playwright e2e for the booking flow.
