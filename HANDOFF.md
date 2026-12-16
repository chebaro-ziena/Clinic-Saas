# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 7 (part 1) - Super-admin and audit log viewer
- **Branch:** `phase-7-admin`, cut from `phase-5-portal` (Phase 5 isn't merged into `main` yet; merge it first and this diff shrinks to Phase 7 only)
- **Date:** 2026-12-16
- **Status:** Part 1 is ready for testing. i18n (Arabic RTL), SEO and the Docker deploy are still open, so Phase 7 stays unticked in the roadmap.

## Summary

The platform now has a super-admin area at `/admin`. It lists every clinic with its plan or trial state and usage, shows platform totals, and opens any clinic's team and audit log. It is read-only. Clinic owners get their own audit log in the dashboard: every change to their clinic's data, who made it, and when.

## What was built

- **Super-admin** (`app/admin`, `features/admin/service.ts`):
  - `requireAdmin` (`lib/auth/guards.ts`) reads `User.role` from the database on every request. Anyone who isn't `ADMIN` gets a 404, so the area doesn't reveal it exists.
  - `/admin`: tiles for clinics, active clinics (trial or paid), users and appointments in the last 30 days, then a searchable (name or slug), paginated clinic list. Each row shows the billing state (`accessBadge`), doctors, team, patients and appointments in the last 30 days. Deleted clinics are included and marked.
  - `/admin/clinics/[clinicId]`: billing and usage, the team with roles, and the clinic's audit log. The id is validated with `z.cuid()`.
  - Every admin read goes through `withSystem`. There are no admin mutations.
  - `pnpm admin:grant <email>` (`scripts/grant-admin.mjs`) makes a user who has signed in once an admin. `--revoke` sets them back to `PATIENT`.
- **Audit log viewer** (`features/audit`):
  - `/dashboard/audit` for owners (new permission `audit.view`, OWNER only), with an "Audit log" nav link.
  - Read through `withTenant`, so RLS limits it to the owner's clinic. Uses the existing `(clinicId, createdAt DESC)` index; no new query pattern or index.
  - Each entry shows the time in the clinic's timezone, the actor (or "System" for webhooks and the cron job), the action and table in plain words, the record's name, and an expandable list of changed fields. `updatedAt` is left out, and Stripe ids are hidden (`features/audit/format.ts`).
- **Shared**: a `Pager` component and a `pageParam` helper in `components/layout/pager.tsx`.
- **Tests**:
  - 102 unit tests. New: `features/audit/format.test.ts` and `features/admin/format.test.ts`, plus an `audit.view` case in the permissions test.
  - 103 DB tests. New: `tests/db/admin-audit.test.ts`. It covers the actor and order of entries, owners never seeing another clinic's entries, the admin reading one clinic at a time, and usage and billing counts.
  - 14 e2e tests. New: `e2e/admin.spec.ts`. An owner reads their audit log and gets a 404 on `/admin`, and an admin searches for a clinic and opens it.

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm e2e` (102 unit, 103 DB, 14 e2e)
3. Manual:
   - As a clinic owner, open **Audit log** in the dashboard. Edit a service, then reload: the change is at the top with your name and the changed field.
   - As staff or a doctor, there's no Audit log link, and `/dashboard/audit` redirects to the overview.
   - Open `/admin` while signed in as a normal user: "Page not found".
   - Run `pnpm admin:grant <your email>` and reload `/admin`. Search for a clinic, open it, and check the team, usage and audit log.
   - `pnpm admin:grant <your email> --revoke` takes it away again.

## Environment variables

| Name | Purpose                    | New this phase? |
| ---- | -------------------------- | --------------- |
| None | No new variables this part | No              |

`pnpm admin:grant` uses the existing `DATABASE_URL`.

## Database / migrations

- No migrations. The audit viewer uses the existing `AuditLog (clinicId, createdAt DESC)` index. The admin usage counts filter by clinic id with the existing per-tenant partial indexes.

## Decisions & trade-offs

- **The admin area is read-only.** Platform-level fixes (extending a trial, refunds) still go through Stripe or SQL, so nothing in `/admin` can change tenant data or skip the audit trail.
- **The admin role lives on `User.role` and is checked in the database on every request**, not in the session or the proxy. Revoking takes effect on the next page load.
- **404 instead of a redirect** for non-admins, so the admin URL doesn't reveal what it is.
- **Audit log is owner-only.** It holds patients' personal data and every staff change. Staff and doctors already see what they need in their own pages.
- **Offset pagination** (50 per page) is simple and fast enough at this size. Switch to keyset pagination on `(createdAt, id)` if a clinic's log reaches hundreds of thousands of rows.

## Known issues / TODO

- **Still open for Phase 7:** i18n (Arabic RTL and English), SEO (metadata and sitemap for `/c/[slug]`), and the production `Dockerfile`, plus a compose file for app, Postgres and the hourly reminders cron.
- The audit log has no filters yet (table, actor, date). A table filter needs an `AuditLog (clinicId, tableName, createdAt DESC)` index (rule 16).
- The admin usage stats count on every page load. Cache them or move them to a materialized view if the platform grows.
- From Phase 5: SMS reminders aren't built, patients can't edit their name or phone, and `window.confirm` is still used for cancel and remove (switch to AlertDialog).
- Disputes, refunds and Stripe Tax are still open from Phase 4.

## Next phase

- **Next:** Phase 7 (part 2): i18n, SEO and the Docker deploy
- **Start with:** after `phase-5-portal` and `phase-7-admin` are merged, branch `phase-7-deploy` (or `phase-7-i18n`) from `main`.
  - `Dockerfile` (standalone Next output) and a `docker-compose.prod.yml` with app, Postgres 17, a migrate step (`MIGRATE_DATABASE_URL`) and an hourly cron container calling `/api/cron/reminders`.
  - `generateMetadata` and `app/sitemap.ts` for public booking pages (active clinics only, through `withSystem`).
  - i18n: locale routing or a cookie, with `dir="rtl"` for Arabic. Format dates in the clinic's timezone and the user's locale.
