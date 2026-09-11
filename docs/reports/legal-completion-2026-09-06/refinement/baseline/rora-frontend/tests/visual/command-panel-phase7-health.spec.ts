import { expect, test } from "@playwright/test";

const HARNESS = "/operational-telemetry-harness.html";

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await expect(page.locator('[data-role="operational-telemetry-harness"]')).toBeVisible();
  await expect(page.locator('[data-role="telemetry-loading"]')).toHaveCount(0);
});

test("diagnostics renders plain-language sections, complete rows, and semantic values", async ({ page }) => {
  await page.locator('[data-role="show-health"]').click();
  const health = page.locator('[data-role="health-diagnostics"]');
  await expect(health).toBeVisible();

  const current = health.locator('[data-role="health-current-measure"]');
  await expect(current).toHaveCount(5);
  await expect(health.locator('[data-role="health-probe-signal"]')).toHaveCount(3);
  await expect(health).toContainText("Still learning this Verse");
  await expect(health).toContainText("Trend checks need 35 days of history; 1 day is ready.");
  await expect(health).toContainText("Every expected monitoring check-in was recorded.");
  await expect(health).toContainText("Saves that failed in this period.");
  await expect(health).not.toContainText("Raw measures");

  const currentRows = await current.evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));
  expect(new Set(currentRows.map((top) => Math.round(top))).size).toBe(1);

  const sectionBorder = await health.locator('[data-role="health-current"]').evaluate(
    (element) => getComputedStyle(element).borderColor,
  );
  const cardBorder = await current.first().evaluate((element) => getComputedStyle(element).borderColor);
  expect(sectionBorder).toBe("rgba(255, 255, 255, 0.2)");
  expect(cardBorder).toBe("rgba(255, 255, 255, 0.1)");

  const goodMeasure = health.locator('[data-health-measure="failed_writes"]');
  await expect(goodMeasure).toHaveAttribute("data-health-tone", "good");
  const goodColor = await goodMeasure.locator(".v-command-panel-telemetry-number")
    .evaluate((element) => getComputedStyle(element).color);
  expect(goodColor).toBe("rgba(126, 232, 164, 0.98)");

  const picker = page.locator('[data-role="diagnostics-window"]');
  const option = picker.locator("option").first();
  await expect(picker).toHaveCSS("background-color", "rgb(5, 5, 5)");
  await expect(option).toHaveCSS("background-color", "rgb(5, 5, 5)");
  await expect(option).toHaveCSS("color", "rgb(255, 255, 255)");
});

test("an unrecorded value stays neutral instead of looking broken or becoming zero", async ({ page }) => {
  await page.locator('[data-role="show-health-never-reported"]').click();
  const dependency = page.locator('[data-health-measure="dependencies_unavailable"]');
  await expect(dependency).toHaveAttribute("data-health-tone", "none");
  await expect(dependency.locator('[data-value-state="unavailable"]')).toContainText("Nothing yet");
  await expect(dependency.locator('[data-value-state="ok"]')).toHaveCount(0);
  await expect(dependency).toContainText("No activity has produced this value yet.");
  const neutralColor = await dependency.locator(".v-command-panel-telemetry-number")
    .evaluate((element) => getComputedStyle(element).color);
  expect(neutralColor).toBe("rgb(255, 255, 255)");
});

test("a forced diagnostics read failure is red, actionable, and never replaced by zero", async ({ page }) => {
  await page.locator('[data-role="show-health-read-failure"]').click();
  const unavailable = page.locator('[data-role="telemetry-source-unavailable"]');
  await expect(unavailable).toBeVisible();
  await expect(unavailable).toHaveAttribute("data-value-tone", "failed");
  await expect(unavailable).toContainText("Couldn't load health diagnostics");
  await expect(unavailable).toContainText("Refresh may resolve it");
  await expect(page.locator('[data-role="health-current-measure"]')).toHaveCount(0);
  await expect(page.locator('[data-role="telemetry-value"]')).toHaveCount(0);
});
