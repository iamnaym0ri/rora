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

test("desktop settings keeps action surfaces compact and offers ownership to friends", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await mockAuthenticatedApi(page);

  await page.route("**/rora/main/account/sessions**", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const sessions = [
      { id: "current", current: true, label: "Chrome on Linux", network: "Local network" },
      ...Array.from({ length: 8 }, (_, index) => ({
        id: `other-${index + 1}`,
        current: false,
        label: index % 2 ? "Safari on Linux" : "Unknown device",
        network: "89.222.103.x",
        lastActiveAt: "2026-09-01T12:00:00.000Z",
        signedInAt: "2026-09-01T11:00:00.000Z",
      })),
    ];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ sessions }) });
  });
  await page.route("**/rora/main/auth/connect/status**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      providers: {
        discord: { connected: true, email: "visual@example.com", connectedAt: "2026-03-11T00:00:00.000Z" },
      },
    }),
  }));
  await page.route("**/rora/main/account/deletion**", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        holdDays: 30,
        pending: null,
        blockers: [
          { verseId: 701, name: "Aesthetic Verse", status: "active", activeMemberCount: 4 },
          { verseId: 702, name: "Anime Verse", status: "active", activeMemberCount: 2 },
        ],
        willErase: [{ verseId: 703, name: "Quiet Verse", status: "active", activeMemberCount: 0 }],
      }),
    });
  });
  await page.route("**/rora/main/verses/701/transfer-candidates**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      verseId: 701,
      candidates: [{ userId: 2002, username: "friend_only", displayName: "Friend Only", relationship: "friend" }],
    }),
  }));

  await page.goto("/settings");
  await waitForAppReady(page, ".main-settings-shell");

  const sessionBox = page.locator(".main-settings-session-action-box");
  await sessionBox.scrollIntoViewIfNeeded();
  await expect(sessionBox).toBeVisible();
  const sessionGeometry = await sessionBox.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const control = node.parentElement?.getBoundingClientRect();
    return { width: rect.width, right: rect.right, controlRight: control?.right || 0 };
  });
  expect(sessionGeometry.width).toBeLessThanOrEqual(681);
  expect(Math.abs(sessionGeometry.controlRight - sessionGeometry.right)).toBeLessThanOrEqual(2);
  await page.screenshot({ path: testInfo.outputPath("session-action-box.png") });

  const connectedCard = page.locator("#settings-connected-accounts");
  await connectedCard.scrollIntoViewIfNeeded();
  const connectedMeta = connectedCard.locator(".main-settings-connected-meta").filter({ hasText: "visual@example.com" });
  await expect(connectedMeta).toBeVisible();
  const metaGeometry = await connectedMeta.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const cell = node.closest(".main-settings-provider-cell")?.getBoundingClientRect();
    return { right: rect.right, cellRight: cell?.right || 0, textAlign: getComputedStyle(node).textAlign };
  });
  expect(Math.abs(metaGeometry.cellRight - metaGeometry.right)).toBeLessThanOrEqual(2);
  expect(metaGeometry.textAlign).toBe("right");
  await page.screenshot({ path: testInfo.outputPath("connected-account-meta.png") });

  const dangerCard = page.locator("#settings-danger");
  await dangerCard.scrollIntoViewIfNeeded();
  const targetSelect = dangerCard.getByRole("combobox", { name: "Choose Verse or all populated Verses" });
  await targetSelect.selectOption("all");
  const recipientSelect = dangerCard.getByRole("combobox", { name: "Choose the new owner" });
  await expect(recipientSelect.getByRole("option", { name: "Friend Only" })).toHaveCount(1);
  await recipientSelect.selectOption("2002");
  await expect(dangerCard.getByRole("button", { name: "Hand over" })).toBeEnabled();

  const passiveRow = targetSelect.locator("xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' main-settings-row ')]").first();
  const rowBefore = await passiveRow.evaluate((node) => {
    const style = getComputedStyle(node);
    return { transform: style.transform, background: style.backgroundColor, border: style.borderColor };
  });
  await passiveRow.hover({ position: { x: 8, y: 8 } });
  const rowAfter = await passiveRow.evaluate((node) => {
    const style = getComputedStyle(node);
    return { transform: style.transform, background: style.backgroundColor, border: style.borderColor };
  });
  expect(rowAfter).toEqual(rowBefore);

  const selectBorderBefore = await targetSelect.evaluate((node) => getComputedStyle(node).borderColor);
  await targetSelect.hover();
  const selectBorderAfter = await targetSelect.evaluate((node) => getComputedStyle(node).borderColor);
  expect(selectBorderAfter).not.toBe(selectBorderBefore);

  const includeEmptyToggle = dangerCard.locator(".main-settings-transfer-include");
  const toggleBox = includeEmptyToggle.locator(".main-settings-force-check-box");
  const toggleBorderBefore = await toggleBox.evaluate((node) => getComputedStyle(node).borderColor);
  await includeEmptyToggle.hover();
  const toggleBorderAfter = await toggleBox.evaluate((node) => getComputedStyle(node).borderColor);
  expect(toggleBorderAfter).not.toBe(toggleBorderBefore);

  await dangerCard.getByRole("button", { name: "Hand over" }).click();
  await expect(page.getByRole("dialog", { name: "Confirm transfer offer" })).toContainText(
    "all your populated Verses to Friend Only",
  );
  await expect(page.getByRole("dialog", { name: "Confirm transfer offer" })).toContainText(
    "automatically joins every transferred Verse as its owner",
  );
  await page.screenshot({ path: testInfo.outputPath("friend-handover-confirmation.png") });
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
