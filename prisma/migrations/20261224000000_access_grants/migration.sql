-- Break-glass access: a super-admin opens a short, reasoned grant for one
-- clinic before reading its data. Reads under a grant run in that clinic's
-- tenant scope (not the RLS bypass) and each one is logged with the grant.

-- CreateTable
CREATE TABLE "AccessGrant" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessGrant_pkey" PRIMARY KEY ("id"),
    -- At most one hour, never back-dated, and a reason a reviewer can act on.
    CONSTRAINT "AccessGrant_window_check"
      CHECK ("expiresAt" > "createdAt" AND "expiresAt" <= "createdAt" + interval '1 hour'),
    CONSTRAINT "AccessGrant_reason_check" CHECK (length(btrim("reason")) >= 10)
);

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Live-grant lookup: (clinic, admin), newest first.
CREATE INDEX "AccessGrant_clinicId_adminId_expiresAt_idx"
  ON "AccessGrant"("clinicId", "adminId", "expiresAt" DESC) WHERE "revokedAt" IS NULL;
CREATE INDEX "AccessGrant_clinicId_createdAt_idx" ON "AccessGrant"("clinicId", "createdAt" DESC);

-- AlterTable: which grant an access was made under.
ALTER TABLE "AccessLog" ADD COLUMN "grantId" TEXT;
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_grantId_fkey"
  FOREIGN KEY ("grantId") REFERENCES "AccessGrant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------- Privileges ----------
REVOKE DELETE, TRUNCATE ON "AccessGrant" FROM clinic_app;

ALTER TABLE "AccessGrant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccessGrant" FORCE ROW LEVEL SECURITY;
-- Grants are scoped to their clinic like any tenant row, so a clinic can see
-- who opened access to it; inserts must be in the acting admin's own name.
CREATE POLICY "tenant_read" ON "AccessGrant" FOR SELECT
  USING (app_rls_bypass() OR "clinicId" = app_current_clinic_id());
CREATE POLICY "admin_insert" ON "AccessGrant" FOR INSERT
  WITH CHECK ("clinicId" = app_current_clinic_id()
    AND "adminId" = NULLIF(current_setting('app.user_id', true), ''));
CREATE POLICY "admin_revoke" ON "AccessGrant" FOR UPDATE
  USING ("clinicId" = app_current_clinic_id()
    AND "adminId" = NULLIF(current_setting('app.user_id', true), ''));

-- A grant can only be ended early: every other column is frozen, and an
-- ended grant stays ended.
CREATE FUNCTION access_grant_revoke_only() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."clinicId" IS DISTINCT FROM OLD."clinicId"
     OR NEW."adminId" IS DISTINCT FROM OLD."adminId"
     OR NEW."reason" IS DISTINCT FROM OLD."reason"
     OR NEW."expiresAt" IS DISTINCT FROM OLD."expiresAt"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt"
     OR OLD."revokedAt" IS NOT NULL
     OR NEW."revokedAt" IS NULL THEN
    RAISE EXCEPTION 'AccessGrant can only be revoked once';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER "AccessGrant_revoke_only"
  BEFORE UPDATE ON "AccessGrant"
  FOR EACH ROW EXECUTE FUNCTION access_grant_revoke_only();

CREATE TRIGGER "AccessGrant_no_delete"
  BEFORE DELETE ON "AccessGrant"
  FOR EACH ROW EXECUTE FUNCTION access_log_immutable();

CREATE TRIGGER "AccessGrant_no_truncate"
  BEFORE TRUNCATE ON "AccessGrant"
  FOR EACH STATEMENT EXECUTE FUNCTION access_log_immutable();

-- Opening or ending a grant shows up in the clinic's own audit log.
CREATE TRIGGER "audit_AccessGrant" AFTER INSERT OR UPDATE OR DELETE ON "AccessGrant"
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();
