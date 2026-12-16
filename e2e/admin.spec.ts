import { expect, test, type BrowserContext } from "@playwright/test";
import { seedAdmin, seedClinic } from "./seed";

const signIn = (context: BrowserContext, token: string, url?: string) =>
  context.addCookies([
    {
      name: "authjs.session-token",
      value: token,
      url,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);

test("the owner reads the clinic's audit log; the admin area is hidden", async ({
  context,
  page,
  baseURL,
}) => {
  const clinic = await seedClinic();
  await signIn(context, clinic.sessionToken, baseURL);

  await page.goto("/dashboard/audit");
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: /Created\s+Service/ }),
  ).toBeVisible();

  // Streaming responses are already 200 when notFound() runs; check the page.
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await expect(page.getByText("Platform")).toHaveCount(0);
});

test("a super-admin finds a clinic and opens its audit log", async ({
  context,
  page,
  baseURL,
}) => {
  const clinic = await seedClinic();
  const admin = await seedAdmin();
  await signIn(context, admin.sessionToken, baseURL);

  await page.goto(`/admin?q=${clinic.slug}`);
  await page.getByRole("link", { name: "E2E Clinic" }).click();
  await expect(page.getByRole("heading", { name: "E2E Clinic" })).toBeVisible();
  await expect(page.getByText(`/c/${clinic.slug} · UTC`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
});
