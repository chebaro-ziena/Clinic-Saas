// Makes an existing user a platform super-admin (User.role = ADMIN), or
// revokes it with --revoke. The user must have signed in once.
// Usage: pnpm admin:grant you@example.com [--revoke]
import "dotenv/config";
import pg from "pg";

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error("Usage: pnpm admin:grant <email> [--revoke]");
  process.exit(1);
}
const role = flag === "--revoke" ? "PATIENT" : "ADMIN";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const { rowCount } = await client.query(
    `UPDATE "User" SET "role" = $1::"Role", "updatedAt" = now() WHERE lower("email") = lower($2)`,
    [role, email],
  );
  if (rowCount === 0) {
    console.error(`No user with email ${email}. Sign in once first.`);
    process.exitCode = 1;
  } else {
    console.log(`${email} is now ${role}.`);
  }
} finally {
  await client.end();
}
