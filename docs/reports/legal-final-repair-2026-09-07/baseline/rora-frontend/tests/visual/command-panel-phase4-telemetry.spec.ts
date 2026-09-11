// Command Panel V2, Phase 4 browser evidence. The fixture mounts the real
// shared read hook and render primitives; only its transport is deterministic.

import { test, expect } from "@playwright/test";

const HARNESS = "/operational-telemetry-harness.html";
const EVIDENCE_DIR = "../docs/reports/command-panel-phase-4-evidence";

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await expect(page.locator('[data-role="operational-telemetry-harness"]')).toBeVisible();
  await expect(page.locator('[data-role="telemetry-loading"]')).toHaveCount(0);
});

test("the three value states are visibly distinct", async ({ page }) => {
  const grid = page.locator('[data-role="telemetry-three-state-grid"]');
  await expect(grid.locator('[data-value-state="ok"]')).toContainText("0");
  await expect(grid.locator('[data-value-state="unavailable"]')).toContainText("Unavailable");
  await expect(grid.locator('[data-value-state="unavailable"]')).toContainText("dependency is unavailable");
  await expect(grid.locator('[data-value-state="not_applicable"]')).toContainText("n/a");
  await page.screenshot({ path: `${EVIDENCE_DIR}/three-state-rendering.png`, fullPage: true });
});

test("EXIT TEST — a failed read renders unavailable with a reason, never zero", async ({ page }) => {
  await page.locator('[data-role="force-read-failure"]').click();
  const unavailable = page.locator('[data-role="telemetry-read-unavailable"]');
  await expect(unavailable).toBeVisible();
  await expect(unavailable).toContainText("Unavailable");
  await expect(unavailable).toContainText("Operational telemetry store is unavailable.");
  await expect(page.locator('[data-role="telemetry-value"]')).toHaveCount(0);
  await page.locator('[data-role="operational-telemetry-harness"]').screenshot({
    path: `${EVIDENCE_DIR}/forced-read-failure.png`,
  });
});

test("a Verse with no retained observation says no history yet", async ({ page }) => {
  await page.locator('[data-role="show-no-history"]').click();
  const history = page.locator('[data-role="telemetry-no-history"]');
  await expect(history).toBeVisible();
  await expect(history).toContainText("No history yet");
  await expect(page.locator('[data-role="telemetry-history"]')).toHaveCount(0);
  await page.screenshot({ path: `${EVIDENCE_DIR}/no-history-yet.png`, fullPage: true });
});
