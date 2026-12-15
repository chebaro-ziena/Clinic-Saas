-- Phase 4: billing.
-- Free trial without a card: every clinic gets 14 days from creation.
-- Existing clinics get 14 days from when this migration runs.
ALTER TABLE "Clinic" ADD COLUMN "trialEndsAt" TIMESTAMP(3) NOT NULL DEFAULT (now() + '14 days'::interval);

-- `created` of the last Stripe event applied to the row. Webhooks can arrive
-- out of order; older events than this are ignored.
ALTER TABLE "Subscription" ADD COLUMN "lastEventAt" TIMESTAMP(3);
