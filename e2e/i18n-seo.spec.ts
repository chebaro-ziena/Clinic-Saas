import { expect, test } from "@playwright/test";
import { seedClinic } from "./seed";

test("a patient switches the booking page to Arabic, right to left", async ({
  page,
}) => {
  const clinic = await seedClinic();
  await page.goto(`/c/${clinic.slug}`);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByText("Choose a service")).toBeVisible();

  await page.getByRole("button", { name: "العربية" }).click();
  await expect(page.getByText("اختر الخدمة")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");

  // The choice is kept on the next visit, before any script runs on the server.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("اختر الخدمة")).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByText("Choose a service")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("an Arabic browser gets Arabic without choosing", async ({ browser }) => {
  const clinic = await seedClinic();
  const context = await browser.newContext({ locale: "ar-LB" });
  const page = await context.newPage();
  await page.goto(`/c/${clinic.slug}`);
  await expect(page.getByText("اختر الخدمة")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await context.close();
});

test("booking pages are described for search engines", async ({
  page,
  request,
}) => {
  const clinic = await seedClinic();
  await page.goto(`/c/${clinic.slug}`);
  await expect(page).toHaveTitle(/E2E Clinic/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`/c/${clinic.slug}$`),
  );
  const jsonLd = await page
    .locator('script[type="application/ld+json"]')
    .textContent();
  expect(JSON.parse(jsonLd ?? "{}")).toMatchObject({
    "@type": "MedicalClinic",
    name: "E2E Clinic",
  });

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(`/c/${clinic.slug}</loc>`);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /dashboard");
});

test("clinics without an active plan stay out of the sitemap", async ({
  request,
}) => {
  const clinic = await seedClinic({ trialEnded: true });
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).not.toContain(`/c/${clinic.slug}</loc>`);
});
