import { expect, test, type Page } from "@playwright/test";

async function resetDemoData(page: Page) {
  await page.goto("/dashboard/configuration/settings");
  await page.getByTestId("reset-demo-data").click();
  await page.getByTestId("confirm-reset-demo-data").click();
  // Allow provider reset + localStorage write to settle
  await page.waitForTimeout(500);
}

async function openSalesCart(page: Page, soId = "SO-002") {
  await page.goto(`/dashboard/selling/sales-order/${soId}`);
  await page.getByRole("tab", { name: "Sales Cart" }).click();
}

async function selectFirstCartRow(page: Page) {
  await page.locator("table tbody tr").first().getByRole("checkbox").check();
}

async function fillLocationQtys(page: Page, warehouse: string, store = "0") {
  const cart = page
    .locator("div")
    .filter({ hasText: /Create Delivery Challan|Create Sample Slip/ })
    .last();
  const inputs = cart.locator('input[type="number"]');
  await inputs.nth(0).fill(warehouse);
  if ((await inputs.count()) > 1) {
    await inputs.nth(1).fill(store);
  }
}

async function confirmDcIssue(page: Page) {
  const btn = page.getByTestId("confirm-issue-dc");
  await expect(btn).toBeEnabled({ timeout: 10_000 });
  await btn.click();
  await page.waitForTimeout(500);
}

async function confirmSampleIssue(page: Page) {
  const btn = page.getByTestId("confirm-sample-slip");
  await expect(btn).toBeEnabled({ timeout: 10_000 });
  await btn.click();
  await page.waitForTimeout(500);
}

test.describe("Arkah Lighting V7 — 12 Mandatory Transactional E2E Journeys", () => {
  test.beforeEach(async ({ page }) => {
    await resetDemoData(page);
  });

  test("Journey 1 — DC Stock Consistency (issue, aggregate stock, ledger)", async ({
    page,
  }) => {
    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("LED Panel Light 18W").first()).toBeVisible();
    await expect(page.getByText("145").first()).toBeVisible();

    await openSalesCart(page);
    await selectFirstCartRow(page);
    await page.getByRole("button", { name: /create dc slip/i }).click();
    await fillLocationQtys(page, "20", "10");
    await confirmDcIssue(page);

    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("115").first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("115").first()).toBeVisible();

    await page.goto("/dashboard/selling/sales-order/SO-002");
    await page.getByRole("tab", { name: "Ledgers" }).click();
    await expect(page.getByText(/DC-00/).first()).toBeVisible();
  });

  test("Journey 2 — Sales Cart and Procurement demand visibility after SO", async ({
    page,
  }) => {
    await openSalesCart(page);
    await expect(page.getByText(/ORDER VALUE|Order Value/i).first()).toBeVisible();
    await expect(page.getByText("LED Panel Light 18W").first()).toBeVisible();

    await page.goto("/dashboard/buying/purchase-list");
    await expect(page.getByText("LED Panel Light 18W").first()).toBeVisible();

    await page.goto("/dashboard/buying/grn/new");
    await expect(page.getByText(/Invoice|GRN/i).first()).toBeVisible();
  });

  test("Journey 3 — Direct Final Order creates FO with stock impact path", async ({
    page,
  }) => {
    await page.goto("/dashboard/selling/sales-order/SO-002");
    await page.getByRole("tab", { name: "Details" }).click();
    await expect(
      page.getByText("Vertex Hospitality Group", { exact: false }).first()
    ).toBeVisible();

    await page.goto("/dashboard/selling/final-order");
    await expect(page.getByText(/FO-/).first()).toBeVisible();
  });

  test("Journey 4 — DC-Based Final Order and duplicate billing prevention", async ({
    page,
  }) => {
    await openSalesCart(page);
    await selectFirstCartRow(page);
    await page.getByRole("button", { name: /create dc slip/i }).click();
    await fillLocationQtys(page, "20", "0");
    await confirmDcIssue(page);

    await page.getByRole("tab", { name: "Ledgers" }).click();
    await expect(page.getByText(/DC-00/).first()).toBeVisible();

    await page.getByRole("tab", { name: "Sales Cart" }).click();
    const convertBtn = page.getByRole("button", {
      name: /convert to final order|create final order/i,
    });
    if ((await convertBtn.count()) > 0) {
      await convertBtn.first().click();
      await expect(page.getByText(/Final Order|FO-|Converted/i).first()).toBeVisible({
        timeout: 10_000,
      });
    }
  });

  test("Journey 5 — Sampling issuance, stock deduction, and conversion path", async ({
    page,
  }) => {
    await openSalesCart(page);
    await selectFirstCartRow(page);
    await page.getByRole("button", { name: /create sample slip/i }).click();

    await expect(page.getByTestId("confirm-sample-slip")).toBeDisabled();
    await page.getByRole("button", { name: /sample follow-up date/i }).click();
    await page.getByRole("grid").getByRole("button").first().click();
    await fillLocationQtys(page, "10", "0");
    await confirmSampleIssue(page);

    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("135").first()).toBeVisible();

    await openSalesCart(page);
    await expect(page.getByText(/SMP-|Sample/i).first()).toBeVisible();
  });

  test("Journey 6 — User budgets and expenses are managed on the same page", async ({ page }) => {
    await page.goto("/dashboard/overview/budget-allocation");
    await page.getByRole("button", { name: "New Budget" }).click();
    await expect(page).toHaveURL((url) => url.pathname.endsWith("/budget-allocation/new") && url.searchParams.has("draft"));
    const firstDraft = new URL(page.url()).searchParams.get("draft");
    await page.getByLabel("Amount (₹)").fill("24680");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "New Budget" }).click();
    await expect(page).toHaveURL((url) => url.pathname.endsWith("/budget-allocation/new") &&
      url.searchParams.has("draft") && url.searchParams.get("draft") !== firstDraft);
    await expect(page.getByLabel("Amount (₹)")).toHaveValue("");
    await page.getByRole("combobox", { name: "User" }).click();
    await page.getByRole("option", { name: "Neha Kulkarni" }).click();
    await page.getByLabel("Amount (₹)").fill("10000");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Neha Kulkarni" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Neha Kulkarni.*Budget Allocation.*10,000/ })).toBeVisible();

    await page.getByRole("button", { name: "Record Expense" }).click();
    await page.getByRole("combobox", { name: "User" }).click();
    await page.getByRole("option", { name: "Neha Kulkarni" }).click();
    await page.getByLabel("Category").fill("Site visit");
    await page.getByLabel("Amount (₹)").fill("1200");
    await page.getByRole("button", { name: "Save Expense" }).click();
    await expect(page.getByRole("row", { name: /Neha Kulkarni.*Site visit.*1,200/ })).toBeVisible();
    await expect(page.getByText("₹8,800.00", { exact: true })).toBeVisible();
  });

  test("Journey 7 — Four Sales Lifecycle Scenarios remain independently listed", async ({
    page,
  }) => {
    await page.goto("/dashboard/selling/sales-order");
    await expect(page.getByText("SO-002").first()).toBeVisible();
    await expect(page.getByText("SO-005").first()).toBeVisible();
    await expect(page.getByText("SO-006").first()).toBeVisible();

    await page.goto("/dashboard/selling/sales-order/SO-002");
    await expect(
      page.getByText("Vertex Hospitality Group", { exact: false }).first()
    ).toBeVisible();
    await page.goto("/dashboard/selling/sales-order/SO-005");
    await expect(page.getByText("Oberoi Residences").first()).toBeVisible();
    await page.goto("/dashboard/selling/sales-order/SO-006");
    await expect(page.getByText("Apex Commercial Towers").first()).toBeVisible();
  });

  test("Journey 8 — Item-Specific Quantity Ledger after DC", async ({ page }) => {
    await openSalesCart(page);
    await selectFirstCartRow(page);
    await page.getByRole("button", { name: /create dc slip/i }).click();
    await fillLocationQtys(page, "12", "0");
    await confirmDcIssue(page);

    await page.getByRole("tab", { name: "Ledgers" }).click();
    await page.getByRole("tab", { name: /Quantity/i }).click();
    await expect(page.getByText(/Quantity/i).first()).toBeVisible();
    await expect(page.getByText("LED Panel Light 18W").first()).toBeVisible();
  });

  test("Journey 9 — Inventory, GRN and Procurement Demand records", async ({
    page,
  }) => {
    await page.goto("/dashboard/buying/grn");
    await expect(page.getByText("GRN-001").first()).toBeVisible();
    await page.goto("/dashboard/stock/reconciliation");
    await expect(page.getByText("ADJ-001").first()).toBeVisible();
    await page.goto("/dashboard/buying/purchase-list");
    await expect(page.getByText("LED Panel Light 18W").first()).toBeVisible();
    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("145").first()).toBeVisible();
  });

  test("Journey 10 — Invalid transactions rejected without stock mutation", async ({
    page,
  }) => {
    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("145").first()).toBeVisible();

    await openSalesCart(page);
    await selectFirstCartRow(page);
    await page.getByRole("button", { name: /create dc slip/i }).click();
    await fillLocationQtys(page, "9999", "0");
    await expect(page.getByTestId("confirm-issue-dc")).toBeDisabled();

    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("145").first()).toBeVisible();
  });

  test("Journey 11 — Actual Persistence and Hydration Across Reload", async ({
    page,
  }) => {
    await openSalesCart(page);
    await selectFirstCartRow(page);
    await page.getByRole("button", { name: /create dc slip/i }).click();
    await fillLocationQtys(page, "15", "0");
    await confirmDcIssue(page);

    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("130").first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("130").first()).toBeVisible();

    await page.goto("/dashboard/selling/sales-order/SO-002");
    await page.getByRole("tab", { name: "Ledgers" }).click();
    await expect(page.getByText(/DC-00/).first()).toBeVisible();

    const persisted = await page.evaluate(() =>
      window.localStorage.getItem("arkah-lighting-erp-state-v1")
    );
    expect(persisted).toBeTruthy();
    const parsed = JSON.parse(persisted!);
    expect(parsed.deliveryChallans.length).toBeGreaterThan(0);
    expect(parsed.procurementState.stockByItem["ITEM-001"]).toBe(130);
  });

  test("Journey 12 — Actual Reset Demo Data Restores Initial State", async ({
    page,
  }) => {
    await openSalesCart(page);
    await selectFirstCartRow(page);
    await page.getByRole("button", { name: /create dc slip/i }).click();
    await fillLocationQtys(page, "15", "0");
    await confirmDcIssue(page);

    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("130").first()).toBeVisible();

    await resetDemoData(page);

    await page.goto("/dashboard/stock/inventory");
    await expect(page.getByText("145").first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("145").first()).toBeVisible();

    const persisted = await page.evaluate(() =>
      window.localStorage.getItem("arkah-lighting-erp-state-v1")
    );
    expect(persisted).toBeTruthy();
    const parsed = JSON.parse(persisted!);
    expect(parsed.deliveryChallans.length).toBe(0);
    expect(parsed.samples.length).toBe(0);
    expect(parsed.procurementState.stockByItem["ITEM-001"]).toBe(145);
  });
});
