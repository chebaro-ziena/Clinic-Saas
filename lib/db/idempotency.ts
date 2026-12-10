import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@/lib/generated/prisma/client";
import { IdempotencyConflictError } from "@/lib/db/errors";
import type { ClinicId, TxClient } from "@/lib/db/tenant";

type IdempotentInput<T> = {
  tx: TxClient;
  clinicId: ClinicId;
  /** Client-generated key (e.g. crypto.randomUUID() created once per form submit). */
  key: string;
  /** What the key is used for, e.g. "booking.create" or "payment.create". */
  scope: string;
  /** The request payload. Reusing a key with a different payload is rejected. */
  request: unknown;
  work: () => Promise<T>;
};

const hashRequest = (scope: string, request: unknown): string =>
  createHash("sha256")
    .update(`${scope}:${JSON.stringify(request)}`)
    .digest("hex");

/**
 * Exactly-once execution of `work` per (clinicId, key), inside the caller's
 * transaction (call it from `withTenant`).
 *
 * - First call inserts the key, runs `work`, stores the JSON result.
 * - A concurrent duplicate blocks on the key's unique index until the first
 *   transaction commits, then replays the stored result instead of running `work` again.
 * - If `work` throws, the whole transaction (including the key) rolls back, so
 *   the client can safely retry.
 */
export const runIdempotent = async <T>({
  tx,
  clinicId,
  key,
  scope,
  request,
  work,
}: IdempotentInput<T>): Promise<T> => {
  const requestHash = hashRequest(scope, request);

  const inserted = await tx.$executeRaw`
    INSERT INTO "IdempotencyKey" ("clinicId", "key", "scope", "requestHash")
    VALUES (${clinicId}, ${key}, ${scope}, ${requestHash})
    ON CONFLICT ("clinicId", "key") DO NOTHING`;

  if (inserted === 0) {
    const existing = await tx.idempotencyKey.findUniqueOrThrow({
      where: { clinicId_key: { clinicId, key } },
    });
    if (existing.scope !== scope || existing.requestHash !== requestHash) {
      throw new IdempotencyConflictError(key);
    }
    return existing.response as T;
  }

  const result = await work();
  await tx.idempotencyKey.update({
    where: { clinicId_key: { clinicId, key } },
    data: {
      response:
        result === undefined || result === null
          ? Prisma.JsonNull
          : (JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue),
    },
  });
  return result;
};
