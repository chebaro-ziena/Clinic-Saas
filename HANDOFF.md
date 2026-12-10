# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 0 - Foundation
- **Branch:** `phase-0-foundation`
- **Date:** 2026-12-10
- **Status:** Ready for testing

## Summary

Phase 0 sets up the project skeleton: a Next.js 16 app with TypeScript, Tailwind v4 and shadcn/ui, Postgres via Docker, Prisma 7 with the full multi-tenant schema, Auth.js sign-in (Google and email magic link), a protected `/dashboard`, Vitest, Prettier and GitHub Actions CI. No product features yet. Its purpose is to give Phase 1 a working, tested base.

## What was built

- Next.js 16.5 app (App Router, Turbopack, `cacheComponents` on): `app/`
- Landing page `app/(marketing)/page.tsx`, sign-in page `app/(auth)/sign-in/page.tsx`, dashboard placeholder `app/dashboard/page.tsx`
- Prisma schema with all core models (User/Auth, Clinic, Membership, Doctor, Service, AvailabilityRule, TimeOff, Patient, Appointment, Subscription): `prisma/schema.prisma`
- Init migration plus a Postgres **exclusion constraint** that blocks overlapping PENDING/CONFIRMED appointments for the same doctor: `prisma/migrations/20261210000000_init/migration.sql`
- Prisma client singleton (pg driver adapter) `lib/db/client.ts` and tenant-scoped helpers `lib/db/tenant.ts`
- Auth.js v5 (database sessions, Prisma adapter, Google and Resend providers enabled only when env vars are set): `lib/auth/index.ts`, `lib/auth/guards.ts`, `app/api/auth/[...nextauth]/route.ts`
- `proxy.ts` redirects visitors without a session cookie away from `/dashboard`, `/portal` and `/admin`
- shadcn/ui (Base UI) button, card, input, label: `components/ui/`
- Loading and error UI: shadcn `Skeleton` plus reusable fallbacks in `components/feedback/` (`PageSkeleton`, `TextSkeleton`, `FormSkeleton`, `ErrorFallback`); `loading.tsx` for `/dashboard` and `/sign-in`; root `app/error.tsx` and `app/not-found.tsx`
- Agent skills in `.claude/skills/`: Prisma (`prisma/skills`) and shadcn (`shadcn/ui`), tracked in `skills-lock.json`
- Time helpers with tests: `lib/scheduling/time.ts`
- Docker Postgres `docker-compose.yml`, CI `.github/workflows/ci.yml`, Vitest `vitest.config.mts`, Prettier

## How to test

1. `pnpm install`
2. `cp .env.example .env` and set `AUTH_SECRET` (`pnpm dlx auth secret`)
3. `pnpm db:up && pnpm db:deploy`
4. `pnpm typecheck && pnpm lint && pnpm test && pnpm build` should all pass
5. `pnpm dev`, then:
   - `/` shows the landing page
   - `/dashboard` redirects to `/sign-in?callbackUrl=%2Fdashboard`
   - `/sign-in` shows "No sign-in provider configured" until you add Google or Resend keys
   - Optional: add `AUTH_GOOGLE_ID/SECRET` (redirect URI `http://localhost:3000/api/auth/callback/google`), sign in, and confirm you land on `/dashboard` with your email shown
6. Optional overlap check: insert two overlapping appointments for one doctor in `pnpm db:studio` or psql. The second insert must fail.

## Environment variables

| Name                                    | Purpose                                    | New this phase? |
| --------------------------------------- | ------------------------------------------ | --------------- |
| `DATABASE_URL`                          | Postgres connection (local Docker on 5434) | Yes             |
| `AUTH_SECRET`                           | Auth.js encryption secret                  | Yes             |
| `AUTH_URL`                              | App base URL for Auth.js                   | Yes             |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google OAuth (optional)                    | Yes             |
| `AUTH_RESEND_KEY` / `EMAIL_FROM`        | Magic-link email via Resend (optional)     | Yes             |
| `STRIPE_*`, `NEXT_PUBLIC_APP_URL`       | Placeholders for Phase 4                   | Yes             |

## Database / migrations

- `20261210000000_init`: all tables, plus `btree_gist` extension, `Appointment_no_overlap` exclusion constraint, and range CHECK constraints on Appointment and AvailabilityRule.

## Decisions & trade-offs

- **Postgres exclusion constraint** instead of a unique `(doctorId, startsAt)`: it catches partial overlaps of different-length services, not only identical start times.
- **Database sessions** (not JWT): role and membership checks can read the DB, and sessions can be revoked.
- **Proxy only checks the cookie**: real authorization happens in layouts and server actions (`requireUser`). Subscription gating comes in Phase 4.
- **Postgres in Docker only**: no Neon/Supabase. Production will also run Postgres in Docker (deploy setup in Phase 7).
- **Port 5434**: 5432 and 5433 were already in use on the dev machine.
- **Prisma pinned to 7.10.1**: `prisma@latest` resolved to an 8.0 RC.
- Agent skills are kept for Claude Code only (`.claude/skills`). The `.agents/` and `.windsurf/` copies are not used. Skills are excluded from Prettier.
- The shadcn CLI keeps writing `import { cn } from "cn"` (an unrelated npm package). It is fixed to `@/lib/utils`, and ESLint now errors on any import from `"cn"`. After `shadcn add`, run `pnpm remove cn` if the CLI reinstalled it.

## Known issues / TODO

- No sign-in provider works until Google or Resend keys are added to `.env`.
- `User.role` defaults to `PATIENT`. Phase 1 onboarding must set `DOCTOR` and create the clinic and `Membership(OWNER)`.
- Playwright is not set up yet. Add it with the first real user flow (Phase 2).
- CI has never run on GitHub yet. It runs on the first push or PR.

## Next phase

- **Next:** Phase 1 - Doctor onboarding and clinic setup
- **Start with:** branch `phase-1-onboarding` from `main`; build an onboarding flow (`/dashboard/onboarding`) that creates Clinic, Doctor and Membership(OWNER) and sets role=DOCTOR; add a `requireClinicMember()` guard; add Services CRUD and weekly availability and time-off editors using Server Actions + Zod, all through `lib/db/tenant.ts`.
