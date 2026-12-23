#!/bin/sh
# Runs once, when the production volume is first created, as the superuser
# (POSTGRES_USER=postgres). The superuser is for emergencies only: nothing in
# the stack logs in with it day to day.
#   clinic_owner  owns the schema and runs migrations. Not a superuser and no
#                 BYPASSRLS, so forced RLS applies to it too.
#   clinic_app    least-privilege login the app uses.
set -eu
psql -v ON_ERROR_STOP=1 \
  -v owner_password="$DB_OWNER_PASSWORD" -v app_password="$APP_DB_PASSWORD" \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE clinic_owner LOGIN PASSWORD :'owner_password'
  NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE clinic_app LOGIN PASSWORD :'app_password'
  NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
SELECT format('ALTER DATABASE %I OWNER TO clinic_owner', current_database()) \gexec
SQL
