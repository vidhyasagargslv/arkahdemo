import { expect, test } from "@playwright/test";

/**
 * Smoke tests — screen visibility / route health only.
 * Transactional business journeys live in arkah-v6-transactional.spec.ts.
 */
test.describe("Arkah Lighting V7 — Browser Smoke Tests", () => {
  test("Smoke — Core dashboard routes render without errors", async ({ page }) => {
    const routes = [
      "/dashboard/selling/sales-order",
      "/dashboard/selling/final-order",
      "/dashboard/overview/budget-allocation",
      "/dashboard/buying/purchase-list",
      "/dashboard/buying/purchase-order",
      "/dashboard/buying/grn",
      "/dashboard/stock/inventory",
      "/dashboard/configuration/settings",
    ];
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator("body")).toBeVisible();
      await expect(page.locator("main, [role='main'], body").first()).toBeVisible();
    }
  });

  test("Smoke — Settings exposes Reset Demo Data control", async ({ page }) => {
    await page.goto("/dashboard/configuration/settings");
    await expect(page.getByTestId("reset-demo-data")).toBeVisible();
    await expect(page.getByText(/Demo Data Management/i)).toBeVisible();
  });
});
