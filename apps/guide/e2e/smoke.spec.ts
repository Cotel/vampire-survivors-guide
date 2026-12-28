import { expect, test } from "@playwright/test";

import { settled } from "./profile.ts";

test("la guía se abre", async ({ page }) => {
  await page.goto("/");
  await settled(page);

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
