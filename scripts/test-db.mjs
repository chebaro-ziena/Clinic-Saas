// Applies migrations to the dedicated test database (non-destructive), then runs
// the DB integration tests. Tests create uniquely named fixtures, so no reset is needed.
// Usage: pnpm test:db   (requires `pnpm db:up`)
import { execSync } from "node:child_process";

const host = process.env.TEST_DB_HOST ?? "localhost:5434";
const env = {
  ...process.env,
  DATABASE_URL: `postgresql://clinic_app:clinic_app@${host}/clinic_saas_test?schema=public`,
  MIGRATE_DATABASE_URL: `postgresql://clinic:clinic@${host}/clinic_saas_test?schema=public`,
};
const run = (command) => execSync(command, { stdio: "inherit", env });

run("pnpm exec prisma migrate deploy");
run("pnpm exec vitest run --config vitest.db.config.mts");
