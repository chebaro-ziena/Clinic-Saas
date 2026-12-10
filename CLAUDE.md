# ClinicSaas

Multi-tenant SaaS: doctors subscribe, set up a clinic with services and availability, and their patients book open appointment slots online.

## Stack
- Next.js 16 (latest, App Router) + React 19 + TypeScript strict, Tailwind v4 + shadcn/ui
  - Next 16: Turbopack is the default bundler; `params`/`searchParams`/`cookies()`/`headers()` are async (always `await` them); request interception lives in `proxy.ts` (formerly `middleware.ts`)
- PostgreSQL + Prisma
- Auth.js (NextAuth v5): email magic link + Google. Roles: `DOCTOR | STAFF | PATIENT | ADMIN`
- Stripe Billing (Checkout, Customer Portal, webhooks)
- Resend + React Email
- Zod validation, Server Actions for mutations
- date-fns / date-fns-tz for time handling
- Vitest (unit), Playwright (e2e). Deploy target: Vercel

## Commands
```
pnpm dev                  # start dev server
pnpm build                # production build
pnpm lint                 # eslint
pnpm typecheck            # tsc --noEmit
pnpm test                 # vitest
pnpm e2e                  # playwright
pnpm prisma migrate dev   # create/apply migration
pnpm prisma studio        # inspect DB
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

## Structure
```
app/
  (marketing)/        landing, pricing
  (auth)/             sign-in
  dashboard/          doctor/staff area (protected + subscription-gated)
  c/[clinicSlug]/     public booking page
  portal/             patient area
  admin/              platform super-admin
  api/stripe/webhook/ Stripe webhook
lib/
  db/                 prisma client + tenant-scoped helpers (tenant.ts)
  auth/               Auth.js config, session/role guards
  scheduling/         slot engine (pure functions)
  billing/            Stripe helpers, plan limits
  email/              templates + senders
  validation/         Zod schemas
components/
  ui/                 shadcn primitives
  <feature>/          feature components
prisma/schema.prisma
```

## Core data model
`User`, `Clinic`, `Membership(user, clinic, role)`, `Doctor`, `Service(duration, price)`,
`AvailabilityRule(weekday, start, end)`, `TimeOff`, `Appointment(status, startsAt, endsAt)`,
`Patient`, `Subscription`. Every tenant-owned table has `clinicId`.

## Rules (must follow)
1. **Tenant isolation**: never query tenant data without `clinicId`. Use helpers in `lib/db/tenant.ts`.
2. **Time**: store UTC in the DB. Convert to the clinic's timezone only at the UI and email edges.
3. **Mutations**: use Server Actions with Zod-validated input. Every action checks session, role, and clinic membership.
4. **Booking**: create appointments inside a DB transaction. Keep the DB constraint that prevents overlapping appointments per doctor, and never weaken it.
5. **Billing**: subscription state comes **only** from Stripe webhooks, never from client redirects.
6. **Gating**: `proxy.ts` blocks `/dashboard` and public booking when the clinic subscription is inactive.
7. Prefer Server Components. Add `"use client"` only for interactivity.
8. TypeScript: no `any`, no `as` casts unless unavoidable, `type` rather than `interface`, named exports.
9. Every change to `lib/scheduling` needs unit tests.
10. Secrets live only in `.env.local`. Keep `.env.example` in sync.

## Git & phase workflow (must follow)
- Repo: https://github.com/chebaro-ziena/Clinic-Saas.git (default branch `main`)
- **Every phase is done on its own branch** cut from the latest `main`:
  `git checkout main && git pull && git checkout -b phase-<N>-<short-name>` (e.g. `phase-1-onboarding`)
- Commit in small, meaningful commits on the phase branch. Push the branch to `origin`.
- **Never commit or push directly to `main`, and never merge.** The user tests the branch and merges it into `main` themselves.
- **At the end of each phase**, update `HANDOFF.md` (reusable template at the repo root) before the final commit:
  fill in the phase summary, what was built, how to test, env vars, migrations, known issues, and next steps.
  Keep the template's structure intact so it can be reused for the next phase.
- Also tick the phase in the Roadmap below when its branch is ready for review.
- Before starting a new phase, read `HANDOFF.md` to pick up context from the previous one.

## Roadmap
- [ ] Phase 0: Foundation (scaffold, Prisma, Auth.js, shadcn, CI)
- [ ] Phase 1: Doctor onboarding, clinic setup, services, availability, time off
- [ ] Phase 2: Slot engine + public booking `/c/[slug]` + confirmation email (MVP)
- [ ] Phase 3: Doctor dashboard (calendar, appointment status, patients)
- [ ] Phase 4: Stripe subscriptions, trial, plan limits, gating
- [ ] Phase 5: Patient portal (cancel/reschedule), reminders (cron), optional SMS
- [ ] Phase 6: Multi-doctor clinics, staff invites, permissions
- [ ] Phase 7: Super-admin, analytics, i18n (Arabic RTL + English), SEO, audit logs
- Later: payment at booking, video visits, custom domains, mobile app
