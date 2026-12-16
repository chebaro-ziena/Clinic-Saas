# ClinicSaas

Online appointment booking SaaS for clinics. See `CLAUDE.md` for stack, commands and rules, and `HANDOFF.md` for the current phase status.

```
pnpm install
cp .env.example .env
pnpm db:up && pnpm db:deploy
pnpm dev
```

## Deploy (Docker on a VPS)

```
cp .env.example .env.production   # real secrets, AUTH_URL / NEXT_PUBLIC_APP_URL = your https URL
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

This starts Postgres 17 (not published to the host), runs `prisma migrate deploy` once as the owner, then starts the app on `127.0.0.1:3000` as the least-privilege `clinic_app` role, plus a cron container that calls `/api/cron/reminders` hourly. Put a TLS reverse proxy (Caddy, nginx) in front of port 3000 and point the Stripe webhook at `https://<host>/api/stripe/webhook`. `NEXT_PUBLIC_APP_URL` is baked in at build time, so rebuild after changing it.
