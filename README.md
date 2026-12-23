# ClinicSaas

ClinicSaas is a multi-tenant booking platform for clinics. Doctors subscribe, set up their clinic with services, doctors and opening hours, and their patients book open appointment slots online, in English or Arabic.

- **Clinics**: onboarding, services, availability and time off, a day or week calendar, patient records, team invites with roles (owner, staff, doctor), analytics, an audit log, and Stripe billing with a free trial.
- **Patients**: a public booking page at `/c/<clinic-slug>` with no account needed, email confirmations with a calendar invite, reminders, and a portal to cancel or reschedule.
- **Platform**: a read-only super-admin area, SEO metadata and a sitemap, and a Docker deploy.

## Tech stack

| Area       | Technology                                                                      |
| ---------- | ------------------------------------------------------------------------------- |
| Framework  | Next.js 16 (App Router, Cache Components, Server Actions), React 19, TypeScript |
| UI         | Tailwind CSS v4, shadcn/ui (Base UI), English and Arabic (RTL)                  |
| Database   | PostgreSQL 17 in Docker, Prisma 7 (`@prisma/adapter-pg`), Row Level Security    |
| Auth       | Auth.js v5: email magic link and Google, database sessions                      |
| Payments   | Stripe Billing: Checkout, Customer Portal, webhooks                             |
| Email      | Resend and React Email, `.ics` calendar invites                                 |
| Validation | Zod                                                                             |
| Time       | date-fns v4 and `@date-fns/tz` (stored in UTC, shown in the clinic's timezone)  |
| Testing    | Vitest (unit and database integration), Playwright (end-to-end)                 |

## Getting started

Requirements: Node.js 22+, pnpm, Docker.

```bash
pnpm install
cp .env.example .env          # fill in the secrets (see Environment)
pnpm db:up                    # start Postgres in Docker (host port 5434)
pnpm db:deploy                # apply migrations
pnpm dev                      # http://localhost:3000
```

Without Resend, emails (including magic links) are printed to the terminal. To try billing, run `stripe listen --forward-to localhost:3000/api/stripe/webhook`. To get access to `/admin`, sign in once, then run `pnpm admin:grant <email>`.

## Scripts

| Command                     | Purpose                                                           |
| --------------------------- | ----------------------------------------------------------------- |
| `pnpm dev` / `pnpm build`   | Development server / production build                             |
| `pnpm db:up`                | Start local Postgres (Docker Compose)                             |
| `pnpm db:migrate`           | Create and apply a migration (development)                        |
| `pnpm db:deploy`            | Apply existing migrations                                         |
| `pnpm db:studio`            | Browse the database                                               |
| `pnpm typecheck`            | Generate route types and run `tsc`                                |
| `pnpm lint` / `pnpm format` | ESLint / Prettier                                                 |
| `pnpm test`                 | Unit tests                                                        |
| `pnpm test:db`              | Database integration tests (RLS, constraints, audit, idempotency) |
| `pnpm e2e`                  | Playwright end-to-end tests on `:3100` against `clinic_saas_test` |
| `pnpm admin:grant <email>`  | Make a user a super-admin (`--revoke` to undo)                    |

## Backend map

### Request flow

```mermaid
flowchart LR
    Browser -->|cookie check only| Proxy[proxy.ts]
    Proxy --> Pages[Server Components<br/>app/]
    Browser -->|form submit| Actions[Server Actions<br/>features/*/actions.ts]
    Stripe -->|signed webhook| Webhook[app/api/stripe/webhook]
    Cron[Hourly scheduler] -->|Bearer CRON_SECRET| Reminders[app/api/cron/reminders]

    Pages --> Guards[lib/auth/guards.ts<br/>requireUser / requirePermission / requireAdmin]
    Actions --> Guards
    Guards --> Gating[lib/billing/access.ts<br/>trial or subscription]
    Actions -->|Zod parse| Services[features/*/service.ts]
    Pages --> Services
    Webhook --> Services
    Reminders --> Services

    Services --> Tenant[lib/db/tenant.ts<br/>withTenant / withSystem]
    Services --> Pure[lib/scheduling<br/>lib/billing pure logic]
    Services --> Email[lib/email<br/>Resend + .ics]
    Tenant --> PG[(PostgreSQL 17<br/>RLS · triggers · constraints)]
```

### Layers

| Layer          | Location                              | Responsibility                                                                                                        |
| -------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Edge           | `proxy.ts`                            | Sends visitors without a session cookie away from `/dashboard`, `/portal` and `/admin`. No database access.           |
| Routes         | `app/`                                | Server Components render pages. Each segment with data has `loading.tsx` (a skeleton) and `error.tsx`.                |
| Route handlers | `app/api/`                            | Auth.js, the Stripe webhook, and the reminders cron.                                                                  |
| Guards         | `lib/auth/`                           | Session, active clinic, role-to-permission table, billing gate, super-admin check.                                    |
| Actions        | `features/*/actions.ts`               | Guard, then Zod parse, then service call, then `revalidatePath`. Return `ActionState` to `useActionState` forms.      |
| Services       | `features/*/service.ts`               | All database work, inside `withTenant` (one clinic) or `withSystem` (trusted cross-tenant work).                      |
| Domain logic   | `lib/scheduling`, `lib/billing`       | Pure, unit-tested functions: slots, availability, timezones, patient policy, plan access and limits, webhook parsing. |
| Data access    | `lib/db/`                             | Prisma client, tenant transactions, idempotency, mapping database errors to domain errors.                            |
| Integrations   | `lib/billing/stripe.ts`, `lib/email/` | Stripe client, Resend sender, email templates, calendar invites.                                                      |

### Feature modules (`features/`)

| Module         | What it covers                                                    | Entry points                                   |
| -------------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| `clinic`       | Onboarding and clinic settings (`Clinic.details` JSONB)           | `/dashboard/onboarding`, `/dashboard/settings` |
| `doctors`      | Doctor profiles, within plan limits                               | `/dashboard/doctors`                           |
| `services`     | Services with duration and price                                  | `/dashboard/services`                          |
| `availability` | Weekly hours and time off for each doctor                         | `/dashboard/availability`                      |
| `booking`      | Public slot search and booking, confirmation email                | `/c/[clinicSlug]`                              |
| `appointments` | Calendar views, staff booking, status changes (`checkTransition`) | `/dashboard/appointments`                      |
| `patients`     | Patient list and history                                          | `/dashboard/patients`                          |
| `portal`       | Patients' own appointments: cancel and reschedule                 | `/portal`                                      |
| `reminders`    | Reminders sent about 24 hours ahead, at most once                 | `POST /api/cron/reminders`                     |
| `team`         | Invites, roles, removing members                                  | `/dashboard/team`, `/invite/[token]`           |
| `billing`      | Checkout, Customer Portal, webhook effects                        | `/dashboard/billing`, `/api/stripe/webhook`    |
| `analytics`    | Clinic metrics for owners and staff                               | Dashboard                                      |
| `audit`        | Read-only audit log viewer                                        | `/dashboard/audit`, `/admin/clinics/[id]`      |
| `admin`        | Read-only reads across all clinics for the super-admin            | `/admin`                                       |
| `preferences`  | Language preference                                               | Language switcher                              |

### Data model

```mermaid
erDiagram
    User ||--o{ Membership : has
    Clinic ||--o{ Membership : has
    Clinic ||--o{ Doctor : employs
    Clinic ||--o{ Service : offers
    Doctor ||--o{ AvailabilityRule : works
    Doctor ||--o{ TimeOff : takes
    Clinic ||--o{ Patient : serves
    Patient ||--o{ Appointment : books
    Doctor ||--o{ Appointment : sees
    Service ||--o{ Appointment : for
    Clinic ||--o| Subscription : pays
    Clinic ||--o{ Payment : records
    Clinic ||--o{ Invitation : sends
    Clinic ||--o{ AuditLog : logs
```

Also: Auth.js tables (`Account`, `Session`, `VerificationToken`), `IdempotencyKey`, and `ProcessedStripeEvent`.

### Data integrity guarantees

- **Tenant isolation**: every tenant table has a `clinicId` and forced Row Level Security keyed on `app.clinic_id`. The app connects as the least-privilege role `clinic_app`, and migrations run as the owner role. Queries outside a tenant transaction see no tenant rows.
- **No double booking**: the `Appointment_no_overlap` exclusion constraint rejects overlapping active appointments for the same doctor. Composite foreign keys keep related rows in the same clinic.
- **Idempotency**: booking and payment mutations take a client-generated key (`runIdempotent`), and the same key is sent to Stripe. Each webhook event is processed once (`claimStripeEvent`).
- **Subscription state comes only from webhooks**, never from client redirects.
- **Soft deletes**: core records are never hard-deleted (`DELETE` is revoked from `clinic_app`).
- **Access log**: every super-admin read across clinics goes through `withAdminAccess`, which appends an `AccessLog` row (who, why, which clinic) in the same transaction. The log is append-only, even for the owner role.
- **Audit trail**: Postgres triggers write every change to an append-only `AuditLog`, with the acting user.
- **Time**: stored in UTC, shown in the clinic's timezone.

## Environment

Copy `.env.example` to `.env`. Key variables:

| Variable                                                        | Purpose                                                                          |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `DATABASE_URL` / `MIGRATE_DATABASE_URL`                         | App role (`clinic_app`) / owner role for migrations                              |
| `AUTH_SECRET`, `AUTH_URL`                                       | Auth.js                                                                          |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`                          | Google sign-in (optional)                                                        |
| `AUTH_RESEND_KEY`, `EMAIL_FROM`                                 | Magic links and notification email                                               |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`                    | Stripe API and webhook signature                                                 |
| `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO`                      | Monthly price ids                                                                |
| `NEXT_PUBLIC_APP_URL`                                           | Public base URL (set at build time)                                              |
| `CRON_SECRET`                                                   | Bearer token for the reminders cron                                              |
| `DB_SUPERUSER_PASSWORD`, `DB_OWNER_PASSWORD`, `APP_DB_PASSWORD` | Production Docker stack only: superuser (emergencies), migration owner, app role |

Secrets live only in `.env`, which is git-ignored.

## Testing

```bash
pnpm typecheck && pnpm lint
pnpm test        # pure logic: scheduling, billing, permissions, formatting
pnpm test:db     # real Postgres: RLS, overlap constraint, audit triggers, idempotency, races
pnpm e2e         # browser flows: booking, dashboard, billing, team, portal, admin
```

Database and end-to-end tests run on a separate `clinic_saas_test` database. They create uniquely named fixtures, so they never reset the database.

## Deploy (Docker on a VPS)

```bash
cp .env.example .env.production   # real secrets; AUTH_URL / NEXT_PUBLIC_APP_URL = your https URL
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

This starts Postgres 17 (not published to the host) and runs `prisma migrate deploy` once as `clinic_owner`. It then starts the app on `127.0.0.1:3000` as the least-privilege `clinic_app` role, plus a cron container that calls `/api/cron/reminders` every hour.

Neither role is a superuser or has `BYPASSRLS`, so forced RLS applies to both. The `postgres` superuser is only for emergencies: keep `DB_SUPERUSER_PASSWORD` in a password manager, not on the server. A stack created before Phase 9 (where `clinic` is the superuser and migration role) needs a one-time `docker/postgres/upgrade/split-owner.sql`; the file explains how to run it.

- Put a TLS reverse proxy (Caddy, nginx) in front of port 3000.
- Point the Stripe webhook at `https://<host>/api/stripe/webhook`.
- `NEXT_PUBLIC_APP_URL` is baked in at build time, so rebuild after changing it.

## Project docs

- [`CLAUDE.md`](CLAUDE.md): architecture rules, conventions and roadmap.
- [`HANDOFF.md`](HANDOFF.md): status of the current phase, how to test it, and the next steps.
