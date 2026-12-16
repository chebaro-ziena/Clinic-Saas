#!/bin/sh
# Runs once, when the production volume is first created.
# POSTGRES_USER (owner) runs migrations; clinic_app is the least-privilege
# login the app uses, so Row Level Security applies to it.
set -eu
psql -v ON_ERROR_STOP=1 -v app_password="$APP_DB_PASSWORD" \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE clinic_app LOGIN PASSWORD :'app_password';
SQL
