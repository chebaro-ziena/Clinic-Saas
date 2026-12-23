# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 9 (part 1): access audit, covering the role split and the access log for admin reads
- **Branch:** `phase-9-access-audit`, cut from `main` after `phase-8-landing` was merged
- **Date:** 2026-12-23
- **Status:** Ready for testing. Phase 9 is not ticked yet: part 2 (break-glass grants and the rest) is still open.

## Summary

RLS kept tenants apart, but two paths still bypassed it without leaving a trace:

- the database superuser, which was also the migration role
- the super-admin area, whose reads went through `withSystem` and were never logged (audit triggers only see writes)

Now production migrations run as a non-superuser owner. Every cross-tenant read by a person is written to an append-only `AccessLog` with who did it, why, and which clinic. That way, when a clinic asks whether anyone on the platform team looked at its data, the answer is in the database.

## What was built

- **`AccessLog` table** (migration `20261223000000_access_log`). Columns: actor, purpose, clinic, small JSON detail, time.
  - Append-only. `clinic_app` has no UPDATE, DELETE or TRUNCATE. A trigger also rejects those for every role, the owner included, so rewriting history means dropping the trigger first, and that is a visible schema change.
  - RLS: a clinic can read only the entries about itself (ready for a per-clinic report). An insert must use the actor set on the transaction (`app.user_id`), so nobody can log in someone else's name.
- **`withAdminAccess`** (`lib/db/tenant.ts`): system scope like `withSystem`, but it first appends the `AccessLog` row in the same transaction. The purpose is a typed union (`admin.overview`, `admin.clinic-search`, `admin.clinic-view`, `admin.clinic-audit`).
  - Every function in `features/admin/service.ts` and `listAuditLogAsAdmin` now uses it and takes the admin's user id. The pages pass `(await requireAdmin()).id`.
  - A DB test fails if those two files use `withSystem` again.
- **Production role split** (`docker-compose.prod.yml`, `docker/postgres/prod-init/01-roles.sh`):
  - `postgres`: superuser, for emergencies only.
  - `clinic_owner`: owns the database and runs migrations. It is not a superuser and has no BYPASSRLS, so forced RLS applies to it as well.
  - `clinic_app`: the app's login, same as before.
- **Upgrade script** for stacks created before this phase: `docker/postgres/upgrade/split-owner.sql`. On those stacks `clinic` is the bootstrap superuser, and Postgres won't remove SUPERUSER from that role. So the script moves ownership of every schema object to `clinic_owner` and sets its default grants for `clinic_app`. It is safe to re-run.
- **Tests:** 112 DB tests (8 new in `tests/db/access-log.test.ts`):
  - an entry is logged per admin read
  - a clinic sees only its own entries
  - a failed read leaves no entry
  - an entry in someone else's name is refused
  - UPDATE, DELETE and TRUNCATE are refused
  - the app role is not a superuser and has no BYPASSRLS
  - the admin code doesn't use `withSystem`

  121 unit tests, unchanged.

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db`
3. Manual:
   - Sign in as a super-admin (`pnpm admin:grant <email>`). Open `/admin`, search for a clinic, open it, and page through its audit log.
   - Then run `pnpm db:studio`, or `docker compose exec db psql -U clinic -d clinic_saas -c 'select * from "AccessLog" order by id desc limit 10'`. Each page view has a row with your user id, the purpose and the clinic.
   - Try changing an entry as the superuser: `update "AccessLog" set purpose = 'x'` fails with "AccessLog is append-only".
4. Production roles, checked during development:
   - **Fresh install:** a throwaway `postgres:17` container ran the new init script. Migrations ran as `clinic_owner`, and all DB tests passed. A table created later by `clinic_owner` was readable by `clinic_app`.
   - **Upgrade:** a scratch database was migrated as the old superuser `clinic`. `split-owner.sql` then ran twice; afterwards nothing in `public` was owned by `clinic`, migrations ran as `clinic_owner`, and all DB tests passed.
   - To repeat it, see the commands in the `split-owner.sql` header.

## Environment variables

| Name                    | Purpose                                                                                                              | New this phase? |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------- |
| `DB_SUPERUSER_PASSWORD` | Production compose only: the `postgres` superuser, for emergencies. Keep it in a password manager, not on the server | Yes             |
| `DB_OWNER_PASSWORD`     | Production compose only: `clinic_owner`, used by the migrate container                                               | Yes             |
| `POSTGRES_PASSWORD`     | Removed from `.env.production`. The compose now feeds the image's `POSTGRES_PASSWORD` from `DB_SUPERUSER_PASSWORD`   | Removed         |

## Database / migrations

- `20261223000000_access_log`: the `AccessLog` table, two indexes (`clinicId, createdAt DESC` and `actorUserId, createdAt DESC`), the RLS policies, and the append-only trigger. `prisma migrate diff` shows no difference.
- **Existing production stack:** before deploying this branch, run `docker/postgres/upgrade/split-owner.sql` once as `clinic`, with `-v owner_password=...`. Then set `DB_OWNER_PASSWORD` to the same value. Without it, the migrate container can't log in.
- Local dev is unchanged (`clinic` is still the local superuser and migration role). Moving local dev over would mean running the upgrade script on `clinic_saas` and `clinic_saas_test` and changing `MIGRATE_DATABASE_URL` and `scripts/test-db.mjs`.

## Decisions & trade-offs

- **Only reads by a person are logged.** Machine paths (public slug lookup, webhooks, the reminders cron, the patient portal reading the user's own records) stay on `withSystem`. Logging the public booking page would write a row on every anonymous page view.
- **The log is written in the read's transaction.** If the read fails, there is no entry, and no data was shown either. If the log write fails, the read doesn't happen.
- **No reason field yet.** Part 2 adds break-glass grants (a reason and an expiry). Each entry will then point to the grant.
- **`app.bypass_rls` is still a setting the app role can turn on.** The role split protects against people with database credentials, not against app code calling `withSystem`. Part 2 narrows that.

## Known issues / TODO

- There is no UI for the access log yet. Read it with SQL or Prisma Studio.
- `withSystem` is still a general bypass for machine paths (see above).
- Direct database sessions (`psql` as the superuser) aren't logged yet. That needs pgaudit.
- Still open from earlier phases: audit log filters, cached admin stats, SMS reminders, patients can't edit their own profile, `window.confirm` should become AlertDialog, and Stripe disputes, refunds and Tax.

## Next phase

- **Next:** Phase 9 part 2:
  - break-glass `AccessGrant` (the admin picks a clinic, types a reason, and gets at most 1 hour; RLS checks for a live grant instead of `app.bypass_rls`)
  - narrow `SECURITY DEFINER` functions for machine paths
  - pgaudit on the privileged roles, with logs shipped off the server
  - a per-clinic "Access to your data" report for owners
- **Start with:** after `phase-9-access-audit` is merged, branch `phase-9b-break-glass` from `main`.
