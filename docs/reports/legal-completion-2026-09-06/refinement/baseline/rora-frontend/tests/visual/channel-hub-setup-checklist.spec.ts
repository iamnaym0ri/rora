// Channel Hub setup checklist — browser evidence.
//
// FIXTURE-ONLY page, no network, no persistence. What this proves that a unit
// test cannot: the puck lands clear of the global Command launcher's anchor,
// the rail is readable over the stage it covers, an observed step and a
// recorded step both render as done, a finished checklist disappears, a
// non-owner never sees it, and `rora:owner-setup:reveal` brings a dismissed
// checklist back.

import { test, expect } from "@playwright/test";

const HARNESS = "/channel-hub-setup-harness.html";

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await page.waitForSelector('[data-role="setup-harness"]');
});

test("the puck renders bottom-left and clears the Command launcher anchor", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const puck = page.locator(".chsetup-bubble");
  await expect(puck).toBeVisible();

  const puckBox = (await puck.boundingBox())!;
  const launcherBox = (await page.locator(".chsh-launcher").boundingBox())!;

  // No overlap with the launcher, in either axis.
  const overlaps =
    puckBox.x < launcherBox.x + launcherBox.width &&
    puckBox.x + puckBox.width > launcherBox.x &&
    puckBox.y < launcherBox.y + launcherBox.height &&
    puckBox.y + puckBox.height > launcherBox.y;
  expect(overlaps).toBe(false);

  // Bottom-inline-start, so it does not fight the mast or the launcher.
  expect(puckBox.x).toBeLessThan(120);
  expect(puckBox.y).toBeGreaterThan(900 - 200);

  await expect(page.locator(".chsetup")).toHaveAttribute("data-completed", "0");
  await expect(page.locator(".chsetup")).toHaveAttribute("data-total", "5");
  await page.screenshot({ path: "test-results/chsetup-closed-1440.png" });
});

test("opening the puck shows every step, none done on a fresh Verse", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator(".chsetup-bubble").click();
  await expect(page.locator(".chsetup-rail")).toBeVisible();
  await expect(page.locator('[data-role="owner-setup-task"]')).toHaveCount(5);
  await expect(page.locator('[data-role="owner-setup-task"].is-done')).toHaveCount(0);
  await page.screenshot({ path: "test-results/chsetup-open-fresh-1440.png" });
});

test("an OBSERVED step and a RECORDED step both render done, and stay distinguishable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.selectOption(".chsh-controls select", { index: 2 }); // mixed
  await page.locator(".chsetup-bubble").click();

  await expect(page.locator('[data-role="owner-setup-task"].is-done')).toHaveCount(4);
  await expect(page.locator('[data-task-key="create-first-channel"]')).toHaveAttribute("data-task-source", "observed");
  await expect(page.locator('[data-task-key="copy-invite"]')).toHaveAttribute("data-task-source", "recorded");
  await expect(page.locator(".chsetup")).toHaveAttribute("data-completed", "4");

  // Unfinished first: the next thing to do is the first thing under the pointer.
  const first = page.locator('[data-role="owner-setup-task"]').first();
  await expect(first).toHaveAttribute("data-task-key", "set-channel-topic");
  await page.screenshot({ path: "test-results/chsetup-open-mixed-1440.png" });
});

test("a finished checklist disappears entirely", async ({ page }) => {
  await page.selectOption(".chsh-controls select", { index: 3 }); // finished
  await expect(page.locator(".chsetup")).toHaveCount(0);
});

test("a member never sees it", async ({ page }) => {
  await page.selectOption(".chsh-controls select >> nth=1", "member");
  await expect(page.locator(".chsetup")).toHaveCount(0);
});

test("a step click emits the declared destination and closes the rail", async ({ page }) => {
  await page.locator(".chsetup-bubble").click();
  await page.locator('[data-task-key="create-first-channel"]').click();
  await expect(page.locator(".chsetup-rail")).toHaveCount(0);
  await expect(page.locator(".chsh-log code").first()).toContainText(
    'OPEN_COMMAND_PANEL  {"initialSection":"recipe","focusCommandId":"owner:create-channel"}',
  );
});

test("copy-invite also records a click, because nothing can observe it", async ({ page }) => {
  await page.locator(".chsetup-bubble").click();
  await page.locator('[data-task-key="copy-invite"]').click();
  const lines = await page.locator(".chsh-log code").allTextContents();
  expect(lines.some((line) => line.startsWith("COMPLETE_SETUP_TASK"))).toBe(true);
});

test("rora:owner-setup:reveal brings a dismissed checklist back, open", async ({ page }) => {
  await page.locator(".chsetup-bubble").click();
  await page.locator(".chsetup-x").click();
  await expect(page.locator(".chsetup")).toHaveCount(0);

  await page.locator(".chsh-controls button").click();
  await expect(page.locator(".chsetup-rail")).toBeVisible();
});

test("Escape closes the rail and returns focus to the puck", async ({ page }) => {
  await page.locator(".chsetup-bubble").click();
  await expect(page.locator(".chsetup-rail")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".chsetup-rail")).toHaveCount(0);
  await expect(page.locator(".chsetup-bubble")).toBeFocused();
});

test("phone: the puck lifts clear of the bottom chrome and the rail fits", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const puck = page.locator(".chsetup-bubble");
  const box = (await puck.boundingBox())!;
  expect(box.y + box.height).toBeLessThan(844 - 60);

  await puck.click();
  const rail = (await page.locator(".chsetup-rail").boundingBox())!;
  expect(rail.x).toBeGreaterThanOrEqual(0);
  expect(rail.x + rail.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/chsetup-open-390.png" });
});
