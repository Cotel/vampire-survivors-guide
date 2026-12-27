import { expect, test } from "@playwright/test";

import { chooseBaseGame, openSection, profileFor, signIn } from "./profile.ts";

test("la lista de sesiones permite cerrar otro dispositivo", async ({
  browser,
  page,
}, { project }) => {
  const profile = profileFor(41, project.name);
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0",
  });
  const other = await context.newPage();
  await signIn(other, profile);
  await signIn(page, profile);
  await chooseBaseGame(page);
  await openSection(page, "Profile");
  const sessions = page.getByRole("region", { name: "Open sessions" });

  await expect(sessions.getByRole("listitem")).toHaveCount(2);
  await expect(
    sessions.getByRole("listitem").filter({ hasText: "this device" })
  ).toHaveCount(1);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );

  expect(overflow).toBeLessThanOrEqual(0);

  await sessions
    .getByRole("button", { name: "Close Firefox on Linux" })
    .click();

  await expect(sessions.getByRole("listitem")).toHaveCount(1);
  await expect(sessions.getByRole("listitem")).toContainText("this device");

  await other.reload();

  await expect(
    other.getByRole("link", { name: "Sign in with Steam" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await context.close();
});

test("si no se puede cerrar una sesión, lo dice y sigue en la lista", async ({
  page,
}, { project }) => {
  const profile = profileFor(42, project.name);
  await signIn(page, profile);
  await page.context().clearCookies();
  await signIn(page, profile);
  await chooseBaseGame(page);
  await openSection(page, "Profile");
  await page.route("**/api/sessions?*", async (route) => {
    await route.fulfill({ status: 500 });
  });
  const sessions = page.getByRole("region", { name: "Open sessions" });
  await sessions.getByRole("button", { name: /^Close /u }).click();

  await expect(sessions.getByRole("alert")).toHaveText(
    "We couldn't close it. Try again."
  );
  await expect(sessions.getByRole("listitem")).toHaveCount(2);

  await page.unrouteAll({ behavior: "wait" });
  await sessions.getByRole("button", { name: /^Close /u }).click();

  await expect(sessions.getByRole("listitem")).toHaveCount(1);
  await expect(sessions.getByRole("alert")).toBeHidden();
});
