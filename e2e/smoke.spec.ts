import { expect, test } from "@playwright/test";

import { gotoHydrated } from "./hydration";

test.skip(!process.env.SMOKE_BASE_URL, "SMOKE_BASE_URL not set");

// Read-only, so it runs in every environment. A smoke test that creates or changes data also carries
// @writes in its title (or { tag: "@writes" }) and then runs only in dev (#474). Open pages with gotoHydrated
// before filling or clicking: an input before hydration does a native submit and creates nothing.

test("AC-001.1 AC-001.2 the start page shows the task list or No tasks yet @smoke", async ({ page }) => {
  await gotoHydrated(page, "/");
  const list = page.getByRole("region", { name: "Task list" });
  await expect(list).toBeVisible();
  await expect(list.getByRole("listitem").first().or(page.getByText("No tasks yet"))).toBeVisible();
  await expect(page.getByRole("button", { name: "Add task" })).toBeVisible();
});

test("AC-001.3 a created task is the last row, also after a reload @smoke @writes", async ({ page }) => {
  const title = `smoke-${crypto.randomUUID()}`;
  await gotoHydrated(page, "/");
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Add task" }).click();
  const rows = page.getByRole("region", { name: "Task list" }).getByRole("listitem");
  await expect(rows.last()).toContainText(title);
  await gotoHydrated(page, "/");
  await expect(rows.last()).toContainText(title);
});

test("the root page loads at the base URL @smoke", async ({ page }) => {
  await gotoHydrated(page, "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
