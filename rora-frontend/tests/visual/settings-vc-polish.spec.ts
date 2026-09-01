import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

test("desktop settings uses the full body beside the rail and separates row controls", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await page.goto("/settings");
  await waitForAppReady(page, ".main-settings-shell");

  const body = page.locator(".main-settings-body");
  const rail = page.locator(".main-settings-rail-wrap");
  const content = page.locator(".main-settings-content-shell");
  const row = page.locator(".main-settings-row").filter({ has: page.locator(".main-settings-toggle-switch") }).first();
  const copy = row.locator(".main-settings-row-copy");
  const control = row.locator(".main-settings-row-control");

  await expect(row).toBeVisible();
  await expect(page.locator(".main-settings-status-wrap")).toBeHidden();

  const geometry = await Promise.all([
    body.boundingBox(),
    rail.boundingBox(),
    content.boundingBox(),
    row.boundingBox(),
    copy.boundingBox(),
    control.boundingBox(),
  ]);
  const [bodyBox, railBox, contentBox, rowBox, copyBox, controlBox] = geometry;
  expect(bodyBox && railBox && contentBox && rowBox && copyBox && controlBox).toBeTruthy();
  expect(contentBox!.x).toBeGreaterThan(railBox!.x + railBox!.width);
  expect(Math.abs((contentBox!.x + contentBox!.width) - (bodyBox!.x + bodyBox!.width))).toBeLessThanOrEqual(2);
  expect(rowBox!.width).toBeGreaterThan(contentBox!.width * .8);
  expect(controlBox!.x).toBeGreaterThan(copyBox!.x + copyBox!.width - 1);
  expect(controlBox!.x + controlBox!.width).toBeGreaterThan(rowBox!.x + rowBox!.width * .7);
});

test("phone DM header keeps voice and video entry controls reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, {
    useDefaultTabletMessages: true,
    usePinnedWorkbenchFixture: true,
  });
  await page.goto("/main/messages");
  await waitForAppReady(page, ".main-messages-section.is-phone-messages");
  await page.locator(".main-thread-list .main-thread-row").first().click();

  const voice = page.getByRole("button", { name: "Start voice call" });
  const video = page.getByRole("button", { name: "Start video call" });
  await expect(voice).toBeVisible();
  await expect(video).toBeVisible();

  for (const button of [voice, video]) {
    const bounds = await button.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
        viewportWidth: document.documentElement.clientWidth,
      };
    });
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth);
    expect(bounds.width).toBeGreaterThanOrEqual(38);
    expect(bounds.height).toBeGreaterThanOrEqual(38);
  }

  const widths = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client + 1);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`VC room remains aligned at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/vc-room-harness.html");
    await expect(page.locator('[data-role="vc-room-harness"]')).toBeAttached();

    const overlay = page.locator(".main-vc-room-overlay");
    const shell = page.locator(".main-vc-room-shell");
    const tiles = page.locator(".main-vc-participant-tile");
    await expect(overlay).toBeVisible();
    await expect(tiles).toHaveCount(3);
    await expect(page.locator(".main-vc-participant-avatar")).toHaveCount(3);
    await expect(page.locator(".main-vc-speaking-wave.is-active")).toBeVisible();

    const bounds = await shell.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        viewportWidth: document.documentElement.clientWidth,
        viewportHeight: document.documentElement.clientHeight,
        docWidth: document.documentElement.scrollWidth,
      };
    });
    expect(bounds.left).toBeGreaterThanOrEqual(-1);
    expect(bounds.top).toBeGreaterThanOrEqual(-1);
    expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth + 1);
    expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewportHeight + 1);
    expect(bounds.docWidth).toBeLessThanOrEqual(bounds.viewportWidth + 1);

    const chatButton = page.getByRole("button", { name: "Chat" });
    await chatButton.click();
    await expect(page.locator(".main-vc-chat-panel")).toBeVisible();

    if (viewport.width <= 700) {
      await expect(page.locator(".main-vc-room-stage")).toBeHidden();
      const hangupSize = await page.getByRole("button", { name: "Leave call" }).evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      });
      expect(hangupSize.width).toBeGreaterThanOrEqual(48);
      expect(hangupSize.height).toBeGreaterThanOrEqual(48);
    }
  });
}
