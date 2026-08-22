import { expect, test } from "@playwright/test";

const HARNESS = "/operational-telemetry-harness.html";

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await expect(page.locator('[data-role="operational-telemetry-harness"]')).toBeVisible();
  await expect(page.locator('[data-role="telemetry-loading"]')).toHaveCount(0);
});

test("the four health facts render with exact rollup provenance and no claim", async ({ page }) => {
  await page.locator('[data-role="show-health"]').click();
  const health = page.locator('[data-role="health-diagnostics"]');
  await expect(health).toBeVisible();
  await expect(health.locator('[data-role="health-current-measure"]')).toHaveCount(4);
  await expect(health.locator('[data-health-measure="failed_writes"]')).toContainText("health.fixture-writes · failed · verse/all hour rows · 24h");
  await expect(health.locator('[data-health-measure="degraded_reads"]')).toContainText("health.fixture-reads · degraded · verse/all hour rows · 24h");
  await expect(health).toContainText("Facts only · no score or anomaly claim");
  await expect(health.locator('[data-role="health-coverage"]')).toContainText("trusted platform heartbeat store is not installed");
});

test("a never-reported dependency is visibly different from a last-observed available dependency", async ({ page }) => {
  await page.locator('[data-role="show-health"]').click();
  const dependency = page.locator('[data-health-measure="dependencies_unavailable"]');
  await expect(dependency.locator('[data-value-state="ok"]')).toContainText("0");

  await page.locator('[data-role="show-health-never-reported"]').click();
  await expect(dependency.locator('[data-value-state="unavailable"]')).toContainText("Unavailable");
  await expect(dependency).toContainText("No retained observation is available");
  await expect(dependency.locator('[data-value-state="ok"]')).toHaveCount(0);
});

test("a forced diagnostics read failure renders unavailable with a reason and no zero", async ({ page }) => {
  await page.locator('[data-role="show-health-read-failure"]').click();
  const unavailable = page.locator('[data-role="telemetry-source-unavailable"]');
  await expect(unavailable).toBeVisible();
  await expect(unavailable).toContainText("Health diagnostics unavailable");
  await expect(unavailable).toContainText("source could not be read");
  await expect(page.locator('[data-role="health-current-measure"]')).toHaveCount(0);
  await expect(page.locator('[data-role="telemetry-value"]')).toHaveCount(0);
});
