import { expect, test } from "@playwright/test";

test("la guía se abre", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
