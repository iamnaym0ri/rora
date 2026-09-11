import { expect, test } from "@playwright/test";

import {
  openReader,
  VERSE_ID,
} from "./reader-stabilization.fixture";

test("Reader Analytics omits breakdown concepts its recipe does not declare", async ({ page }) => {
  await openReader(page, { width: 1440, height: 900 }, "owner");

  // Register after the shared fixture's broad `/verses/**` fallback. Analytics
  // has not mounted yet, so this still intercepts its first telemetry read.
  await page.route(`**/verses/${VERSE_ID}/operational-telemetry**`, (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      telemetry: {
        available: true,
        scope: "analytics",
        window: "7d",
        historyStartsAt: "2026-08-22T21:01:07.000Z",
        retention: { eventsDays: 90, hourlyDays: 400, dailyDays: 1095, slicedDays: 400 },
        dimensions: [],
        rows: [
          {
            metricKey: "entity.topics.count",
            family: "entity",
            label: "Topics",
            kind: "gauge",
            bucket: { kind: "current", start: "2026-08-23T00:00:00.000Z" },
            coordinate: { kind: "verse", key: "all" },
            sliced: false,
            values: { value: { state: "ok", value: 2 } },
          },
          {
            metricKey: "entity.works.count",
            family: "entity",
            label: "Works",
            kind: "gauge",
            bucket: { kind: "current", start: "2026-08-23T00:00:00.000Z" },
            coordinate: { kind: "verse", key: "all" },
            sliced: false,
            values: { value: { state: "ok", value: 3 } },
          },
        ],
      },
    }),
  }));

  await page.keyboard.press("Control+K");
  const panel = page.locator('[data-role="command-panel"]').first();
  await expect(panel).toBeVisible();
  await panel.locator('[data-role="command-panel-section-button"][data-section="analytics"]').click();

  await expect(panel.locator('[data-role="analytics-totals"]')).toBeVisible();
  await expect(panel.locator('[data-role="verse-stats-row"]')).toHaveCount(2);
  await expect(panel.locator('[data-role="analytics-metric-breakdown"]')).toHaveCount(0);
  await expect(panel.getByText("Broken down by channel", { exact: true })).toHaveCount(0);
  await expect(panel.getByText("This recipe has no channels", { exact: false })).toHaveCount(0);
});
