# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 7 (part 2): analytics, i18n (Arabic RTL + English), SEO, Docker deploy
- **Branch:** `phase-7-launch`, cut from `main` after part 1 (`phase-7-admin`) was merged
- **Date:** 2026-12-16
- **Status:** Ready for testing. Phase 7 is ticked in the roadmap. Arabic covers everything patients see; most dashboard pages are still English (see Known issues).

## Summary

Clinic owners and staff get an analytics page. Patients can use the site in Arabic (right to left) or English, picked from their browser language or a switcher. Public booking pages are ready for search engines (sitemap, robots, canonical links, Open Graph, schema.org data). The app ships as a Docker image with a production compose file: Postgres, migrations, the app, and the hourly reminders cron.

## What was built

- **Analytics** (`/dashboard/analytics`, `features/analytics`, new permission `analytics.view` for OWNER and STAFF):
  - Ranges of 7, 30 or 90 days (`?range=`), computed in the clinic's timezone.
  - Tiles for booked, completed, no-show rate (out of appointments with an outcome), cancellation rate, and new patients (first appointment ever falls in the range).
  - Revenue from completed visits at current service prices, a daily bar chart (hover tooltips and a "Show as table" view), and breakdowns by service and by doctor.
  - The aggregation is pure (`metrics.ts`, unit-tested). The reads use the existing `(clinicId, startsAt)` and `(clinicId, patientId, startsAt)` partial indexes, so there's no migration.
- **i18n** (`lib/i18n`, rule 21 in CLAUDE.md):
  - Supports `en` and `ar`. A saved `locale` cookie wins, then `Accept-Language` (q-values respected), then English.
  - Typed dictionaries: `messages/en.ts` defines the shape and `ar.ts` must match it.
  - Server messages are translated at the action boundary (`translateState`).
  - A language switcher sits in the landing, sign-in, booking, portal, dashboard and admin headers.
  - `<html lang dir>` is set by a head script before first paint, since the root layout can't read cookies under Cache Components.
  - IBM Plex Sans Arabic is used for Arabic text.
  - Translated: landing, sign-in, public booking (all steps, the form and its errors), the confirmation page, the portal (list, cancel, reschedule, and action results), status badges, dashboard nav, sign-out, and the shared error fallback.
  - Dates use Arabic month and day names (`lib/scheduling/timezone.ts` formatters take a `locale`).
  - Layout direction: tables and spacing now use logical classes (`text-end`, `ms-`), and directional arrows flip in RTL.
- **SEO**:
  - `app/sitemap.ts`: the landing page plus booking pages of clinics on a trial or a live plan. It's built per request, so the Docker build needs no DB.
  - `app/robots.ts`: disallows `/dashboard`, `/portal`, `/admin`, `/invite`, `/api`, `/sign-in` and booking confirmations.
  - Booking pages get a localized title and description, a canonical URL, Open Graph and Twitter tags, and `MedicalClinic` JSON-LD. Clinics that aren't taking bookings get `noindex`.
  - Root `metadataBase` and the title template `%s · ClinicSaas`.
- **Deploy**:
  - `Dockerfile`: multi-stage, Next `output: "standalone"`, runs as a non-root user, with a healthcheck. It has a separate `migrate` target.
  - `docker-compose.prod.yml` has four services:
    - `db`: Postgres 17, no host port. On first start it creates the `clinic_app` login from `APP_DB_PASSWORD`.
    - `migrate`: a one-shot `prisma migrate deploy` run as the owner.
    - `app`: the app on `127.0.0.1:3000`, connecting as `clinic_app`.
    - `cron`: calls `POST /api/cron/reminders` at minute 5 of every hour.
  - `.gitattributes` keeps `*.sh` and the `Dockerfile` LF. README has a deploy section.
- **Tests**: 119 unit tests (new: analytics metrics, locale negotiation, translation, Arabic date formatting, the analytics permission). 104 DB tests (new: `tests/db/analytics.test.ts`, which checks clinic isolation, deleted rows, the range and new patients). New e2e file: `e2e/i18n-seo.spec.ts`.

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm e2e`
3. Manual:
   - Open a booking page `/c/<slug>` and click **العربية**. The page turns right to left, the text and dates are in Arabic, and the choice survives a reload. Submit the form empty: the errors are in Arabic. Book, then check the confirmation page and `/portal`.
   - Set the browser language to Arabic and open the site in a private window: it starts in Arabic.
   - As an owner or staff member, open **Analytics** and switch between 7, 30 and 90 days. As a doctor there's no link, and the URL redirects.
   - Open `/sitemap.xml` and `/robots.txt`, and view the source of a booking page (canonical link, `og:` tags, `application/ld+json`).
   - Deploy check: `docker build --target app --build-arg NEXT_PUBLIC_APP_URL=http://localhost:3000 -t clinicsaas .` should succeed with no database. Then run the full stack with `docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build` (see README).

## Environment variables

| Name                | Purpose                                                                                        | New this phase? |
| ------------------- | ---------------------------------------------------------------------------------------------- | --------------- |
| `POSTGRES_PASSWORD` | Production compose only: owner password, used by the migrate container                         | Yes             |
| `APP_DB_PASSWORD`   | Production compose only: password of the `clinic_app` login; the compose builds `DATABASE_URL` | Yes             |

`NEXT_PUBLIC_APP_URL` is now also a Docker build arg (it is inlined at build time), and it is the base for the sitemap, canonical URLs and `metadataBase`.

## Database / migrations

- No migrations. Analytics uses the existing partial indexes.
- Production init script `docker/postgres/prod-init/01-roles.sh` runs only when the volume is first created.

## Decisions & trade-offs

- **Language comes from a cookie, not the URL** (`/ar/...`). This kept every route, link and test as it was. The cost: search engines index booking pages in English (crawlers send no cookie), and there are no `hreflang` alternates. Move to locale segments if Arabic search traffic matters.
- **The head script sets `dir`**, not the server, because under Cache Components the root layout is part of the static shell. Pages render the right text on the server, so the only flash possible is the direction without JavaScript.
- **Server messages are translated by their English text** (`ar.errors`), so Zod schemas and services stay single-language and shared. Text that isn't listed shows in English rather than breaking.
- **Revenue in analytics uses current service prices.** Appointments don't store the price paid yet. That changes with "payment at booking".
- **Analytics are clinic-wide**, so doctors don't get them. A per-doctor view would need `canManageAppointment`-style scoping.
- **The sitemap is dynamic** (`connection()`), not `"use cache"`: a cached sitemap would query the DB at build time.

## Known issues / TODO

- **Dashboard pages beyond the nav are still English**: appointments, patients, services, availability, team, billing, settings, audit, analytics, onboarding, invite and admin. The pattern is in place: move strings into `messages/en.ts` and `ar.ts`, then `await getMessages()`.
- **Emails are English**, including booking confirmations and reminders. Reminders run from cron with no request, so they need a stored `Patient.locale` (migration) to know the patient's language.
- Field validation inside dashboard forms isn't translated yet (only the public booking and portal actions call `translateState`).
- Times stay 24-hour Latin digits in Arabic, on purpose, so they match the booking slots.
- Still open from earlier phases: audit log filters, cached admin stats, SMS reminders, patients can't edit their own profile, `window.confirm` should become AlertDialog, and Stripe disputes, refunds and Tax.

## Next phase

- **Next:** "Later" items: payment at booking, video visits, custom domains, mobile app. First, finish the dashboard and email translation listed above.
- **Start with:** after `phase-7-launch` is merged, branch `phase-8-<name>` from `main`. For emails, add `Patient.locale` (set at booking from `getLocale()`) and pass it to the templates and the reminders job.
