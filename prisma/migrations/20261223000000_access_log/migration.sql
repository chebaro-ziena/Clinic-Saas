-- Access log: one append-only row per cross-tenant read by a person
-- (super-admin), written by withAdminAccess (lib/db/tenant.ts) in the same
-- transaction as the read. Audit triggers only see writes; this covers reads.

-- CreateTable
CREATE TABLE "AccessLog" (
    "id" BIGSERIAL NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "clinicId" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccessLog_clinicId_createdAt_idx" ON "AccessLog"("clinicId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AccessLog_actorUserId_createdAt_idx" ON "AccessLog"("actorUserId", "createdAt" DESC);

-- ---------- Append-only for the app ----------
-- The default privileges grant UPDATE/DELETE; take them back.
REVOKE UPDATE, DELETE, TRUNCATE ON "AccessLog" FROM clinic_app;

ALTER TABLE "AccessLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccessLog" FORCE ROW LEVEL SECURITY;
-- A clinic can read who accessed its data; system scope reads everything.
CREATE POLICY "tenant_read" ON "AccessLog" FOR SELECT
  USING (app_rls_bypass() OR "clinicId" = app_current_clinic_id());
-- The actor must be the user set on the transaction: no logging in someone else's name.
CREATE POLICY "actor_insert" ON "AccessLog" FOR INSERT
  WITH CHECK ("actorUserId" = NULLIF(current_setting('app.user_id', true), ''));

-- Even the owner role cannot rewrite history without dropping the trigger first
-- (which is itself a visible schema change).
CREATE FUNCTION access_log_immutable() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AccessLog is append-only';
END
$$;

CREATE TRIGGER "AccessLog_immutable"
  BEFORE UPDATE OR DELETE ON "AccessLog"
  FOR EACH ROW EXECUTE FUNCTION access_log_immutable();

CREATE TRIGGER "AccessLog_no_truncate"
  BEFORE TRUNCATE ON "AccessLog"
  FOR EACH STATEMENT EXECUTE FUNCTION access_log_immutable();
