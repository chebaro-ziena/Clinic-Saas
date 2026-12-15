import { expect, test } from "@playwright/test";
import { seedClinic, seedInvite } from "./seed";

test("an invited staff member joins and sees only staff pages", async ({
  context,
  page,
  baseURL,
}) => {
  const clinic = await seedClinic();
  const invite = await seedInvite(clinic.clinicId);
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: invite.inviteeSessionToken,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);

  await page.goto(`/invite/${invite.token}`);
  await expect(page.getByText("Join E2E Clinic")).toBeVisible();
  await page.getByRole("button", { name: "Accept invitation" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const nav = page.getByRole("navigation", { name: "Dashboard" });
  await expect(nav.getByRole("link", { name: "Appointments" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Team" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveCount(0);

  // Pages outside the role redirect back to the overview.
  await page.goto("/dashboard/team");
  await expect(page).toHaveURL(/\/dashboard$/);

  // The link is single-use.
  await page.goto(`/invite/${invite.token}`);
  await expect(page.getByText("already used")).toBeVisible();
});
