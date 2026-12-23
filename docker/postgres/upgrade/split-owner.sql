-- One-time upgrade for databases created before the owner/superuser split,
-- where the migration role ("clinic") is also the bootstrap superuser.
-- Postgres won't strip SUPERUSER from the bootstrap role, so ownership moves
-- to a new non-superuser role, clinic_owner, which then runs migrations.
--
-- Run once per database, as the current owner, for example:
--   docker compose -f docker-compose.prod.yml exec -T db \
--     psql -U clinic -d clinic_saas -v ON_ERROR_STOP=1 \
--     -v owner_password="$DB_OWNER_PASSWORD" < docker/postgres/upgrade/split-owner.sql
-- Then point MIGRATE_DATABASE_URL at clinic_owner. Safe to re-run.

SELECT format(
  'CREATE ROLE clinic_owner LOGIN PASSWORD %L NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE',
  :'owner_password'
) WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'clinic_owner') \gexec

BEGIN;

SELECT format('ALTER DATABASE %I OWNER TO clinic_owner', current_database()) \gexec

DO $$
DECLARE
  r record;
BEGIN
  -- Tables (their identity/serial sequences follow them).
  FOR r IN
    SELECT c.oid::regclass AS name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
      AND c.relowner = current_user::regrole
      AND NOT EXISTS (SELECT FROM pg_depend d
                      WHERE d.objid = c.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO clinic_owner', r.name);
  END LOOP;

  -- Standalone sequences.
  FOR r IN
    SELECT c.oid::regclass AS name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'S'
      AND c.relowner = current_user::regrole
      AND NOT EXISTS (SELECT FROM pg_depend d
                      WHERE d.objid = c.oid AND d.deptype IN ('e', 'a', 'i'))
  LOOP
    EXECUTE format('ALTER SEQUENCE %s OWNER TO clinic_owner', r.name);
  END LOOP;

  -- Functions (RLS helpers, audit and append-only triggers), not extension ones.
  FOR r IN
    SELECT p.oid::regprocedure AS name
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proowner = current_user::regrole
      AND NOT EXISTS (SELECT FROM pg_depend d
                      WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER ROUTINE %s OWNER TO clinic_owner', r.name);
  END LOOP;

  -- Enums and domains (table row types follow their tables).
  FOR r IN
    SELECT t.oid::regtype AS name
    FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e', 'd')
      AND t.typowner = current_user::regrole
      AND NOT EXISTS (SELECT FROM pg_depend d
                      WHERE d.objid = t.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE %s OWNER TO clinic_owner', r.name);
  END LOOP;
END
$$;

-- Tables that future migrations create are owned by clinic_owner, so the app's
-- default grants must be set for that role too.
ALTER DEFAULT PRIVILEGES FOR ROLE clinic_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO clinic_app;
ALTER DEFAULT PRIVILEGES FOR ROLE clinic_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO clinic_app;

COMMIT;
