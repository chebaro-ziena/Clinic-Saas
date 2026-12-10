-- Runs once, when the Docker volume is first created.
-- clinic      = owner/superuser, used only for migrations (MIGRATE_DATABASE_URL)
-- clinic_app  = least-privilege login used by the app (DATABASE_URL); RLS applies to it
CREATE ROLE clinic_app LOGIN PASSWORD 'clinic_app';
CREATE DATABASE clinic_saas_test OWNER clinic;
