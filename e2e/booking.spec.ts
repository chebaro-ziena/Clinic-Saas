import { expect, test, type Locator, type Page } from "@playwright/test";
import { seedClinic, type SeededClinic } from "./seed";

// Tests run in parallel, so each one books in its own clinic.
let clinic: SeededClinic;

test.beforeEach(async () => {
  clinic = await seedClinic();
});

/** Clicks a link and waits for the URL-driven step to render. */
const follow = async (page: Page, link: Locator) => {
  const href = await link.getAttribute("href");
  await link.click();
  if (href) await expect(page).toHaveURL(href);
};

/** Opens the booking page and shows tomorrow's free times for the service. */
const openTomorrow = async (page: Page) => {
  await page.goto(`/c/${clinic.slug}`);
  await expect(page.getByRole("heading", { name: "E2E Clinic" })).toBeVisible();
  await follow(page, page.getByRole("link", { name: /Consultation/ }));
  await follow(
    page,
    page.getByRole("navigation", { name: "Days" }).getByRole("link").nth(1),
  );
  const times = page.getByRole("list", { name: /Free times on/ });
  await expect(times).toBeVisible();
  return times.getByRole("link");
};

/** Picks tomorrow's first free time and returns its label. */
const pickFirstSlot = async (page: Page) => {
  const first = (await openTomorrow(page)).first();
  const label = (await first.textContent()) ?? "";
  await follow(page, first);
  await expect(
    page.getByRole("heading", { name: "Your details" }),
  ).toBeVisible();
  return label;
};

const fillDetails = async (page: Page, email: string) => {
  await page.getByLabel("Full name").fill("Pat E2E");
  await page.getByLabel("Email").fill(email);
};

test("a patient books an open slot and sees the confirmation", async ({
  page,
}) => {
  const time = await pickFirstSlot(page);
  expect(time).toBe("09:00");
  await fillDetails(page, "pat.e2e@example.com");
  await page.getByRole("button", { name: "Confirm booking" }).click();

  // Server action + redirect + render: slow when all e2e workers run at once.
  await expect(page).toHaveURL(new RegExp(`/c/${clinic.slug}/booked/`), {
    timeout: 15_000,
  });
  await expect(page.getByText("You're booked")).toBeVisible();
  await expect(
    page.getByRole("definition").filter({ hasText: "Consultation" }),
  ).toBeVisible();

  // The booked time is gone from the list.
  await expect((await openTomorrow(page)).first()).toHaveText("09:30");
});

test("shows field errors and keeps input", async ({ page }) => {
  await pickFirstSlot(page);
  await fillDetails(page, "not-an-email");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText("Enter a valid email.")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Pat E2E");
});

test("tells the second patient when a slot was just taken", async ({
  browser,
}) => {
  const first = await browser.newPage();
  const second = await browser.newPage();
  // Both open the same slot before either submits.
  const firstTime = await pickFirstSlot(first);
  const secondTime = await pickFirstSlot(second);
  expect(secondTime).toBe(firstTime);

  await fillDetails(first, "first@example.com");
  await first.getByRole("button", { name: "Confirm booking" }).click();
  await expect(first.getByText("You're booked")).toBeVisible();

  await fillDetails(second, "second@example.com");
  await second.getByRole("button", { name: "Confirm booking" }).click();
  await expect(second.getByText(/that time was just taken/)).toBeVisible();
});

test("unknown clinic shows not found", async ({ page }) => {
  await page.goto("/c/does-not-exist-anywhere");
  await expect(
    page.getByRole("heading", { name: "Clinic not found" }),
  ).toBeVisible();
});
