# Handoff

> Reusable template. At the end of each phase, overwrite the sections below for that phase.
> Keep the headings unchanged. Older handoffs remain available in git history.

## Phase

- **Phase:** 4 - Stripe subscriptions, trial, plan limits, gating
- **Branch:** `phase-4-billing`
- **Date:** 2026-12-15
- **Status:** Ready for testing. The code is tested against a simulated Stripe (signed webhook payloads); a real test-mode checkout needs your Stripe keys (see How to test).

## Summary

Clinics now pay. Every new clinic gets a 14-day free trial with everything included and no card. The owner picks Starter or Pro on the new Billing page and pays through Stripe Checkout; plan changes, card updates, invoices and cancelling go through the Stripe Customer Portal. Subscription state is only ever written by the Stripe webhook. When the trial ends without a plan, or a subscription ends, the dashboard sends everyone to Billing and the public booking page stops taking bookings. Data is kept. Plans limit the number of doctors and team members.

## What was built

- **Plans** in `lib/billing/plans.ts`:

  | Plan    | Doctors | Team members | Stripe price env       |
  | ------- | ------- | ------------ | ---------------------- |
  | Starter | 1       | 3            | `STRIPE_PRICE_STARTER` |
  | Pro     | 10      | 25           | `STRIPE_PRICE_PRO`     |

  The free trial gets Pro limits. An unknown price falls back to Starter.

- **Access rules** in `lib/billing/access.ts` (pure, unit-tested):
  - A live Stripe subscription (ACTIVE or TRIALING) gives access on its plan.
  - PAST_DUE keeps access while Stripe retries the card. Stripe cancels once retries run out, and the webhook then turns access off.
  - Otherwise the free trial applies until `Clinic.trialEndsAt`.
  - Stripe statuses `unpaid`, `incomplete_expired` and `paused` count as cancelled.
- **Gating** (rule 6): `requireClinicMember` and `requirePermission` now load the clinic's billing access and redirect to `/dashboard/billing` when it's inactive. This covers every page and every server action. Only the billing page and its actions pass `allowInactive`. The public page shows "not taking online bookings right now", and `bookAppointment` re-checks access inside its transaction.
- **Billing page** at `/dashboard/billing`:
  - Every member sees the status: trial days left, plan and renewal date, ending, payment failed, or paused.
  - Only the owner (new `billing.manage` permission) can choose a plan or open "Manage billing" (Customer Portal).
  - After Checkout, the page waits for the webhook and refreshes itself; it never trusts the redirect.
  - Without Stripe configured, it says which env vars are missing.
- **Checkout** (`features/billing/service.ts`):
  - A Stripe customer is created once per clinic (Stripe idempotency key `customer-<clinicId>`), and only the customer ID is stored.
  - The Checkout Session is created through `runIdempotent`, and the client's key is also Stripe's `Idempotency-Key` (rule 5).
  - Free-trial days left (more than 48 hours) carry over as a Stripe trial, so subscribing early costs nothing extra.
  - Checkout is refused if the clinic already has a live subscription (use the portal to switch).
- **Webhook** at `app/api/stripe/webhook/route.ts`:
  - Verifies the signature on the raw body; errors return 400 or 500 so Stripe retries.
  - Handles `customer.subscription.created/updated/deleted/paused/resumed` and `invoice.payment_failed` (emails the owners).
  - Events are validated with Zod (`lib/billing/events.ts`) and mapped by Stripe customer ID, not metadata.
  - `claimStripeEvent` runs in the same transaction as the update, so duplicate deliveries are no-ops.
  - Out-of-order events are ignored using `Subscription.lastEventAt`. A late "deleted" for a replaced subscription can't end the live one.
- **Plan limits**: adding a doctor, inviting someone, and making someone a doctor are checked against the plan. Pending invites reserve a seat, so accepting never fails. The checks run under a row lock on the clinic, so two requests can't both take the last slot. The error messages point to Billing.
- **Nav and banner**: Billing link for owners, and a bar when the trial ends within 3 days or a payment failed.
- **Skills**: installed Stripe's official skills (`stripe-best-practices`, `stripe-docs`, `stripe-implementation-planner`). The pack's payment-sending, provisioning and Connect skills were removed as not relevant.
- **Tests**:
  - 89 unit tests, 24 of them new for access rules, plans and event parsing.
  - 88 DB tests, 16 of them new in `tests/db/billing.test.ts`:
    - trial and gating: the trial default, booking stopped after the trial, subscription RLS
    - webhooks: customer linking, activation by webhook, duplicates (also concurrent), stale events, replaced subscription, past-due vs cancelled, unknown customer, side-effect claim
    - limits: doctors, the concurrent last doctor slot, seats with pending invites, doctor invites, role change
  - 10 e2e tests. The new `e2e/billing.spec.ts` checks that an expired trial gates the dashboard and booking, a forged webhook is rejected, a signed webhook activates the clinic, and a retried event is a no-op.

## How to test

1. `pnpm install && pnpm db:up && pnpm db:deploy`
2. `pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm e2e` (89 unit, 88 DB, 10 e2e). These need no Stripe account.
3. Stripe test mode, once:
   - In the Stripe Dashboard (test mode), create two products, **Starter** and **Pro**, each with a monthly price. Put the price IDs in `.env` as `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_PRO`, and the test secret key as `STRIPE_SECRET_KEY`.
   - Settings → Billing → Customer portal: save the default configuration (allow plan switching between the two products, card updates and cancellation).
   - Run `stripe listen --forward-to localhost:3000/api/stripe/webhook` and put the printed `whsec_...` in `STRIPE_WEBHOOK_SECRET`. Restart `pnpm dev`.
4. Manual, with `pnpm dev`, as the clinic owner:
   - **Billing** shows "Free trial: 14 days left" for existing clinics, which got 14 days from the migration.
   - Choose Pro and pay with `4242 4242 4242 4242`. Back on Billing, the page updates to "Pro plan (trial)" within a few seconds, with the first charge at the end of your free trial.
   - **Manage billing**: switch to Starter, then cancel at period end. Billing shows "ending".
   - Run `stripe trigger invoice.payment_failed`: the owners get a "Payment failed" email (logged in the terminal without Resend).
   - To try gating, end the trial in the DB (`pnpm db:studio`, set the clinic's `trialEndsAt` in the past) and cancel the subscription in Stripe. Every page now sends you to Billing, and `/c/<slug>` stops taking bookings. Subscribing again turns both back on.
   - Limits: on Starter, adding a second doctor or a fourth team member is refused with an upgrade message.

## Environment variables

| Name                    | Purpose                                           | New this phase?          |
| ----------------------- | ------------------------------------------------- | ------------------------ |
| `STRIPE_SECRET_KEY`     | Stripe API (Checkout, Customer Portal, customers) | Already listed; now used |
| `STRIPE_WEBHOOK_SECRET` | Verifies webhook signatures                       | Already listed; now used |
| `STRIPE_PRICE_STARTER`  | Monthly price ID of the Starter product           | Yes                      |
| `STRIPE_PRICE_PRO`      | Monthly price ID of the Pro product               | Yes                      |

In production, add a Dashboard webhook endpoint at `https://<domain>/api/stripe/webhook` with exactly these events: `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.payment_failed`.

## Database / migrations

- `20261216000000_billing_trial`:
  - `Clinic.trialEndsAt` (default now + 14 days; existing clinics get 14 days from the migration).
  - `Subscription.lastEventAt`, for out-of-order webhooks.
  - `prisma migrate diff` is empty. Apply with `pnpm db:deploy`.

## Decisions & trade-offs

- **The free trial needs no card** and is tracked in our DB (`trialEndsAt`). Stripe only gets involved when the owner picks a plan, and the remaining trial days move into Stripe's trial so the first charge is at the original trial end.
- **Gating lives in the guards, not `proxy.ts`.** The proxy can't query Postgres cheaply, and guarding in `requireClinicMember` also covers server actions. CLAUDE.md rule 6 was updated.
- **Past due keeps access.** Locking a clinic out on the first failed charge would hurt patients; Stripe's retries decide.
- **Webhooks map by Stripe customer ID** (Stripe's recommendation), not metadata. The customer is linked before Checkout, so every subscription event finds its clinic.
- **Order safety by event time** (`lastEventAt`) instead of re-fetching the subscription from Stripe on each event. This needs no extra API call and is testable without network.
- **Limits are enforced when something is added.** A downgrade doesn't remove existing doctors or members; it only blocks adding more until the clinic is within the plan.
- **Prices aren't shown in the app.** Stripe Checkout and the portal show the real price, so the app never disagrees with Stripe.

## Known issues / TODO

- **Tax:** Stripe Tax is not enabled (`automatic_tax` is off). If you charge US or EU customers, set it up before going live: register in Stripe Tax, set a tax code on each product, then enable `automatic_tax` on Checkout. See https://docs.stripe.com/billing/taxes/collect-taxes.
- Disputes, refunds and early fraud warnings (`charge.dispute.created`, `charge.refunded`, `radar.early_fraud_warning.created`) aren't handled. Stripe recommends acting on them before going live; for now they're visible only in the Stripe Dashboard.
- There's no yearly billing, and no seat-based price (plans are flat).
- Existing clinics got a fresh 14-day trial when the migration ran. Adjust `trialEndsAt` by hand for any clinic that should start paying sooner.
- The e2e booking test needed a longer timeout (15 s) for the post-booking redirect when all workers run at once. The same step already took most of its 5 s budget before this phase.
- Phase 5 (patient portal, reminders) is still open.

## Next phase

- **Next:** Phase 5 - Patient portal (cancel/reschedule), reminders (cron), optional SMS
- **Start with:** branch `phase-5-portal` from `main`.
  - Patient sign-in (magic link, role PATIENT) leading to `/portal`, listing their appointments across clinics. Resolve them via `Patient.email` with `withSystem`, then use `withTenant` per clinic.
  - Cancel through `checkTransition` (rule 19).
  - Reschedule as a new booking with the old one cancelled in one transaction (overlap constraint, idempotency key).
  - Reminder emails from a cron route (signed or secret-protected) that finds tomorrow's CONFIRMED appointments and sends them exactly once (a `reminderSentAt` column claimed with a conditional update).
  - Respect billing: skip reminders for inactive clinics (`accessFromBilling`).
