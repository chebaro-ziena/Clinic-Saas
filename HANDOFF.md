# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 9 (part 2): break-glass access grants for the super-admin area
- **Branch:** `phase-9b-break-glass`, cut from `main` after `phase-9-access-audit` (part 1) was merged
- **Date:** 2026-12-24
- **Status:** Ready for testing. Phase 9 is not ticked yet: narrow machine paths, pgaudit and the per-clinic access report are still open.

## Summary

Part 1 made sure every admin read was logged. Part 2 adds a second rule: an admin can't see a clinic's personal data at all without first opening a **break-glass grant**. A grant covers one clinic, needs a written reason, and lasts at most one hour. Reads under a grant run in **that clinic's tenant scope**, not the RLS bypass, so even an open grant can't reach another clinic. Each read is logged with its grant, and the clinic sees the grant in its own audit log.

## What was built

- **`AccessGrant` table** (migration `20261224000000_access_grants`). Columns: clinic, admin, reason, `expiresAt`, `revokedAt`.
  - Enforced by the DB:
    - a grant lasts more than 0 and at most 60 minutes
    - the reason has at least 10 non-blank characters
    - the insert must be in the acting admin's own name, for the clinic in scope (RLS)
    - only `revokedAt` may change, and only once (trigger), so a grant can't be extended or reopened
    - no DELETE or TRUNCATE
  - RLS like other tenant tables: a clinic sees only grants on itself.
  - The audit trigger is attached, so opening or ending a grant shows up in the clinic's audit log as "Platform support access", labelled with the reason (Arabic: وصول فريق دعم المنصة).
  - `AccessLog.grantId` links every granted read to its grant.
- **`withGrantedAccess`** (`lib/db/tenant.ts`): runs in `withTenant` for the clinic, checks for a live grant held by this admin, logs the read with the grant, then runs the query. Without a grant it throws `AccessGrantRequiredError`. Purposes now come in two typed tiers: `PlatformAccessPurpose` (`withAdminAccess`) and `ClinicAccessPurpose` (`withGrantedAccess`).
- **Admin service** (`features/admin/service.ts`):
  - `getClinicForAdmin` now returns only the summary (billing and usage counts, the same as the search list), with no grant needed.
  - The team moved to `getClinicTeamForAdmin`, which needs a grant. `listAuditLogAsAdmin` needs a grant too.
  - New: `openAccessGrant` (reuses a live grant rather than stacking another), `revokeAccessGrant`, `getLiveGrant`.
- **Actions** (`features/admin/actions.ts`): `openAccessGrantAction` and `revokeAccessGrantAction`, each running `requireAdmin` → Zod (`features/admin/schemas.ts`) → service → `revalidatePath`.
- **UI** (`/admin/clinics/[id]`): the summary card is always shown.
  - Without a grant: a "Clinic data is locked" card with the request form (reason, 15/30/60 minutes).
  - With a grant: a banner (expiry, reason, "End access now"), the team and the audit log. If the grant runs out mid-render, the page falls back to locked.
- **Tests:**
  - 122 DB tests, 10 new in `tests/db/access-grant.test.ts`:
    - no grant means no data and no log entry
    - each read is logged with its grant
    - a live grant is reused
    - other clinics and other admins are refused
    - reads stay in tenant scope
    - grants stop working when they expire or are ended
    - the clinic sees the grant in its audit log
    - the DB caps the window and the reason
    - no grant in someone else's name
    - revoke only
  - 122 unit tests.
  - The admin e2e test now covers the full flow: locked → open with a reason → read → end.

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm e2e`. Only `e2e/admin.spec.ts` was run during development; the other e2e specs weren't.
3. Manual:
   - As a super-admin, open `/admin`, search for a clinic, and open it. You see billing and usage, and "Clinic data is locked".
   - Submit the form with a short reason: you get a field error. Then enter a real reason and pick 15 minutes: the team and the audit log appear, and the first audit row is "Platform support access".
   - Sign in as that clinic's owner and open `/dashboard/audit`: the same grant is listed with your reason.
   - Back in `/admin`, click "End access now": the page is locked again.
   - Run `select purpose, "grantId" from "AccessLog" order by id desc limit 5`: the granted reads carry the grant id.

## Environment variables

| Name | Purpose                      | New this phase? |
| ---- | ---------------------------- | --------------- |
| —    | No new environment variables | —               |

## Database / migrations

- `20261224000000_access_grants`: the `AccessGrant` table, its window and reason checks, the FK to `Clinic`, a partial index for live-grant lookup (`clinicId, adminId, expiresAt DESC WHERE revokedAt IS NULL`), a `(clinicId, createdAt DESC)` index, RLS, the revoke-only and no-delete triggers, the audit trigger, and `AccessLog.grantId` with its FK. `prisma migrate diff` shows no difference.
- Production: no manual steps (part 1's `split-owner.sql` is still needed for stacks created before Phase 9).

## Decisions & trade-offs

- **Two tiers.** Aggregate metadata (clinic names, billing state, counts) stays readable without a grant so support can find the right clinic. Anything with personal data (team emails, the audit log with old and new row values) needs a grant. New admin views must pick a tier on purpose; the purpose types make that explicit.
- **Self-service, not approved by a second person.** One admin opens their own grant. That's enough for a team of one or two. A second-person approval step would plug into `openAccessGrant`.
- **The app clock sets `createdAt` and `expiresAt`** in the same call, so the DB's one-hour check compares them with each other, not with the DB clock. Expiry is checked against the app clock too.
- **Grants are enforced in the app layer plus the DB, not by the DB alone.** The DB guarantees grant integrity (window, owner, revoke-only, audit) and keeps granted reads inside one tenant. But `clinic_app` can still set `app.clinic_id` itself (that's how `withTenant` works), so the DB can't prove the app checked a grant. The guard is that admin code may only use the two logged helpers (a test checks this).

## Known issues / TODO

- There's no screen listing all grants or access log entries across clinics. Read them with SQL or Prisma Studio.
- `withSystem` is still a general bypass for machine paths (webhooks, cron, slug lookup).
- Direct database sessions aren't logged yet (pgaudit).
- Still open from earlier phases: audit log filters, cached admin stats, SMS reminders, patients can't edit their own profile, `window.confirm` should become AlertDialog, and Stripe disputes, refunds and Tax.

## Next phase

- **Next:** Phase 9 part 3:
  - a per-clinic "Access to your data" page for owners (it can read `AccessGrant` and `AccessLog` in tenant scope already)
  - narrow `SECURITY DEFINER` functions for machine paths, to retire `app.bypass_rls`
  - pgaudit on the privileged roles, with logs shipped off the server
- **Start with:** after `phase-9b-break-glass` is merged, branch `phase-9c-<name>` from `main`.
