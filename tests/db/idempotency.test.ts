import { beforeAll, describe, expect, it } from "vitest";
import { claimStripeEvent } from "@/lib/billing/stripe-events";
import { IdempotencyConflictError } from "@/lib/db/errors";
import { runIdempotent } from "@/lib/db/idempotency";
import { withSystem, withTenant } from "@/lib/db/tenant";
import { createClinicFixture, unique, type Fixture } from "./helpers";

let clinic: Fixture;

beforeAll(async () => {
  clinic = await createClinicFixture();
});

const createPayment = (key: string, amountCents: number) =>
  withTenant({ clinicId: clinic.clinicId }, (tx) =>
    runIdempotent({
      tx,
      clinicId: clinic.clinicId,
      key,
      scope: "payment.create",
      request: { amountCents },
      work: () =>
        tx.payment.create({
          data: { clinicId: clinic.clinicId, idempotencyKey: key, amountCents },
          select: { id: true, amountCents: true },
        }),
    }),
  );

describe("idempotent ACID operations", () => {
  it("runs once for concurrent duplicate requests and replays the result", async () => {
    const key = unique("pay");
    const results = await Promise.all(
      Array.from({ length: 6 }, () => createPayment(key, 5000)),
    );
    expect(new Set(results.map((result) => result.id)).size).toBe(1);

    const payments = await withTenant({ clinicId: clinic.clinicId }, (tx) =>
      tx.payment.findMany({ where: { idempotencyKey: key } }),
    );
    expect(payments).toHaveLength(1);
  });

  it("rejects reusing a key with a different payload", async () => {
    const key = unique("pay");
    await createPayment(key, 5000);
    await expect(createPayment(key, 9999)).rejects.toBeInstanceOf(
      IdempotencyConflictError,
    );
  });

  it("rolls the key back when the work fails, so a retry can succeed", async () => {
    const key = unique("pay");
    await expect(createPayment(key, -1)).rejects.toThrow(); // CHECK amountCents > 0
    await expect(createPayment(key, -1)).rejects.not.toBeInstanceOf(
      IdempotencyConflictError,
    );
  });

  it("processes a Stripe webhook event at most once", async () => {
    const event = { id: unique("evt"), type: "invoice.paid" };
    const claims = await Promise.all(
      Array.from({ length: 4 }, () =>
        withSystem((tx) => claimStripeEvent(tx, event)),
      ),
    );
    expect(claims.filter(Boolean)).toHaveLength(1);
  });
});

describe("clinic details JSONB", () => {
  it("stores and queries structured details", async () => {
    const found = await withTenant(
      { clinicId: clinic.clinicId },
      async (tx) => {
        await tx.clinic.update({
          where: { id: clinic.clinicId },
          data: {
            details: { languages: ["ar", "en"], website: "https://x.io" },
          },
        });
        return tx.clinic.findFirst({
          where: { details: { path: ["languages"], array_contains: ["ar"] } },
        });
      },
    );
    expect(found?.id).toBe(clinic.clinicId);
  });

  it("rejects non-object details", async () => {
    await expect(
      withTenant({ clinicId: clinic.clinicId }, (tx) =>
        tx.clinic.update({
          where: { id: clinic.clinicId },
          data: { details: [1, 2] },
        }),
      ),
    ).rejects.toThrow();
  });
});
