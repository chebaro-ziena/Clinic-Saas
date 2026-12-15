-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "MembershipRole" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "invitedById" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "acceptedById" TEXT,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_tokenHash_key" ON "Invitation"("tokenHash");

-- CreateIndex
CREATE INDEX "Invitation_clinicId_createdAt_idx" ON "Invitation"("clinicId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------- Hand-written (Prisma can't model these) ----------

-- One open invite per email per clinic (case-insensitive). Re-inviting refreshes it.
CREATE UNIQUE INDEX "Invitation_clinic_email_open_key"
  ON "Invitation" ("clinicId", lower("email"))
  WHERE "acceptedAt" IS NULL AND "revokedAt" IS NULL;

ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_email_lowercase"
  CHECK ("email" = lower("email"));
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_role_not_owner"
  CHECK ("role" <> 'OWNER');
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_expiry_after_create"
  CHECK ("expiresAt" > "createdAt");

-- Tenant isolation, same as the other tenant tables.
ALTER TABLE "Invitation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Invitation" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "Invitation"
  USING (app_rls_bypass() OR "clinicId" = app_current_clinic_id())
  WITH CHECK (app_rls_bypass() OR "clinicId" = app_current_clinic_id());

-- Invites are revoked, never deleted.
REVOKE DELETE ON "Invitation" FROM clinic_app;

CREATE TRIGGER "audit_Invitation" AFTER INSERT OR UPDATE OR DELETE ON "Invitation"
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();
