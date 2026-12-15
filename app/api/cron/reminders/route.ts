import { timingSafeEqual } from "node:crypto";
import { sendDueReminders } from "@/features/reminders/service";

const isAuthorized = (header: string | null, secret: string) => {
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
};

/**
 * Sends due appointment reminders. Call hourly from a scheduler:
 * `curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/reminders`
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron] CRON_SECRET is not set");
    return new Response("Cron not configured", { status: 500 });
  }
  if (!isAuthorized(request.headers.get("authorization"), secret)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const run = await sendDueReminders();
  return Response.json(run);
}
