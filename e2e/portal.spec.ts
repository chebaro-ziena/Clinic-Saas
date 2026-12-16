import { expect, test } from "@playwright/test";
import { e2eCronSecret } from "../playwright.config";
import { seedClinic, seedPatient } from "./seed";

test("a patient reschedules, then cancels, their appointment", async ({
  context,
  page,
  baseURL,
}) => {
  const clinic = await seedClinic();
  const patient = await seedPatient(clinic);
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: patient.sessionToken,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);

  await page.goto("/portal");
  const upcoming = page
    .getByRole("listitem")
    .filter({ hasText: "Consultation" });
  await expect(upcoming).toHaveCount(1);
  await expect(upcoming).toContainText("10:00");
  await expect(upcoming).toContainText("E2E Clinic");

  await upcoming.getByRole("link", { name: "Reschedule" }).click();
  await expect(
    page.getByRole("heading", { name: "Reschedule Consultation" }),
  ).toBeVisible();
  // Four days ahead, 14:00 UTC.
  await page
    .getByRole("navigation", { name: "Days" })
    .getByRole("link")
    .nth(4)
    .click();
  await page
    .getByRole("list", { name: "Times" })
    .getByRole("link", { name: "14:00" })
    .click();
  await page.getByRole("button", { name: /^Move to/ }).click();

  await expect(page).toHaveURL(/\/portal\?moved=1$/, { timeout: 15_000 });
  await expect(page.getByText("Your appointment was moved")).toBeVisible();
  const moved = page
    .getByRole("listitem")
    .filter({ hasText: "Consultation" })
    .filter({ hasText: "Confirmed" });
  await expect(moved).toContainText("14:00");

  page.once("dialog", (dialog) => void dialog.accept());
  await moved.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Appointment cancelled")).toBeVisible();
  await expect(page.getByText("No upcoming appointments")).toBeVisible();
});

test("the reminders cron route needs its secret", async ({ request }) => {
  const denied = await request.post("/api/cron/reminders", {
    headers: { authorization: "Bearer wrong" },
  });
  expect(denied.status()).toBe(401);

  const run = await request.post("/api/cron/reminders", {
    headers: { authorization: `Bearer ${e2eCronSecret}` },
  });
  expect(run.status()).toBe(200);
  expect(await run.json()).toHaveProperty("sent");
});
