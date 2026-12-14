import { expect, test, type Page } from "@playwright/test";
import { seedClinic, type SeededClinic } from "./seed";

let clinic: SeededClinic;

const yesterday = () => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

test.beforeEach(async ({ context, baseURL }) => {
  clinic = await seedClinic({ pastAppointments: ["Yara Past", "Omar Past"] });
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: clinic.sessionToken,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
});

/** Clicks a link and waits for the URL-driven step to render. */
const follow = async (page: Page, name: RegExp | string) => {
  const link = page.getByRole("link", { name }).first();
  const href = await link.getAttribute("href");
  await link.click();
  if (href) await expect(page).toHaveURL(href);
};

test("staff book a walk-in, then cancel it", async ({ page }) => {
  await page.goto("/dashboard/appointments");
  await follow(page, "New appointment");
  await follow(page, /Consultation/);
  await page
    .getByRole("navigation", { name: "Days" })
    .getByRole("link")
    .nth(1)
    .click();
  await expect(page).toHaveURL(/date=/);
  await expect(page.getByRole("list", { name: /Free times on/ })).toBeVisible();
  await follow(page, "09:00");

  await page.getByLabel("Full name").fill("Walk In");
  await page.getByLabel("Email").fill("walk.in@example.com");
  await page.getByRole("button", { name: "Confirm booking" }).click();

  await expect(page.getByText("Appointment booked.")).toBeVisible();
  const list = page.getByRole("list", { name: "Appointments" });
  await expect(list.getByText("Walk In")).toBeVisible();
  await expect(list.getByText("Confirmed")).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Cancel: Walk In" }).click();
  await expect(page.getByText("Marked as cancelled.")).toBeVisible();
  await expect(list.getByText("Cancelled")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Cancel: Walk In" }),
  ).toHaveCount(0);
});

test("record outcomes for yesterday's appointments", async ({ page }) => {
  await page.goto(`/dashboard/appointments?view=day&date=${yesterday()}`);
  const list = page.getByRole("list", { name: "Appointments" });
  await expect(list.getByRole("listitem")).toHaveCount(2);

  await page.getByRole("button", { name: "Completed: Yara Past" }).click();
  await expect(page.getByText("Marked as completed.")).toBeVisible();
  await page.getByRole("button", { name: "No-show: Omar Past" }).click();
  await expect(page.getByText("Marked as no-show.")).toBeVisible();

  const row = (name: string) =>
    list.getByRole("listitem").filter({ hasText: name });
  await expect(row("Yara Past")).toContainText("Completed");
  await expect(row("Omar Past")).toContainText("No-show");
  // Each outcome can still be corrected to the other one.
  await expect(
    page.getByRole("button", { name: "No-show: Yara Past" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Completed: Omar Past" }),
  ).toBeVisible();

  // The week view shows both on yesterday's column.
  await page.goto(`/dashboard/appointments?view=week&date=${yesterday()}`);
  await expect(page.getByText("Yara Past")).toBeVisible();
});

test("search patients and open their history", async ({ page }) => {
  await page.goto("/dashboard/patients");
  await expect(page.getByRole("link", { name: "Yara Past" })).toBeVisible();

  await page.getByRole("searchbox", { name: "Search patients" }).fill("omar");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=omar/);
  await expect(page.getByRole("link", { name: "Yara Past" })).toHaveCount(0);

  await follow(page, "Omar Past");
  await expect(page.getByRole("heading", { name: "Omar Past" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Consultation" })).toBeVisible();
});

test("the overview links to the calendar and booking page", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page.getByText("Coming up")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open booking page" }),
  ).toHaveAttribute("href", `/c/${clinic.slug}`);
  await follow(page, "Open calendar");
  await expect(
    page.getByRole("heading", { name: "Appointments" }),
  ).toBeVisible();
});
