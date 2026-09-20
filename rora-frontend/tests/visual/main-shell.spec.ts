import { expect, test } from "@playwright/test";
import {
  DESKTOP_VIEWPORTS,
  expectBackdropBlur,
  mockAuthenticatedApi,
  snapshotName,
  waitForAppReady,
} from "./helpers";

test.describe("visual-main-shell", () => {
  for (const viewport of DESKTOP_VIEWPORTS) {
    test(`main-shell-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);

      await page.goto("/main/verses");
      await waitForAppReady(page, ".main-shell-root");
      await expectBackdropBlur(page, ".main-top-left");
      await expectBackdropBlur(page, ".main-bottom-dock-inner");

      await expect(page).toHaveScreenshot(snapshotName("main-shell", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });

      await page.getByRole("button", { name: "Verse settings" }).click();
      await expectBackdropBlur(page, ".main-verse-settings-drawer");
    });
  }
});

test("verse settings keeps a wide single-line header, static cards, and unclipped pinned actions", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await mockAuthenticatedApi(page);
  const joined = Array.from({ length: 12 }, (_, index) => ({
    verseType: index === 0 ? "aesthetics" : `test-verse-${index + 1}`,
    title: index === 0 ? "Aesthetics Verse" : `Representative Verse ${index + 1}`,
    isPredefined: true,
  }));
  await page.route("**/rora/main/verses/joined-list**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        joined,
        defaultVerse: "aesthetics",
        pinned: ["aesthetics", "test-verse-2"],
        favourites: ["aesthetics"],
      }),
    });
  });

  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await page.getByRole("button", { name: "Verse settings" }).click();

  const backdrop = page.locator(".main-verse-settings-overlay-backdrop");
  const drawer = page.locator(".main-verse-settings-drawer");
  const title = page.getByRole("heading", { name: "Verse Setting QA" });
  const openFull = page.getByRole("button", { name: "Open Verse Settings" });
  const close = page.getByRole("button", { name: "Close verse settings" });
  const defaultControl = page.locator(".main-verse-settings-default-row");
  const pinnedControl = page.locator(".main-verse-settings-pinned-row");
  const pinControl = page.locator(".main-verse-settings-pin-row");
  const pillRow = page.locator(".main-verse-settings-pill-row");

  await expect(backdrop).toBeVisible();
  await expect(drawer).toBeVisible();
  await expect(title).toBeVisible();
  await expect(openFull).toBeVisible();
  await expect(close).toBeVisible();
  await expect(defaultControl).toBeVisible();
  await expect(pinnedControl).toBeVisible();
  await expect(pinControl).toBeVisible();

  const headerGeometry = await drawer.evaluate((node) => {
    const titleNode = node.querySelector(".main-verse-settings-head h3");
    const actionNode = node.querySelector(".main-verse-settings-open-full");
    const titleRect = titleNode?.getBoundingClientRect();
    const actionRect = actionNode?.getBoundingClientRect();
    const style = actionNode ? window.getComputedStyle(actionNode) : null;
    return {
      drawerWidth: node.getBoundingClientRect().width,
      titleActionOverlap: Boolean(titleRect && actionRect && titleRect.right > actionRect.left),
      titleClientWidth: titleNode?.clientWidth || 0,
      titleScrollWidth: titleNode?.scrollWidth || 0,
      actionClientWidth: actionNode?.clientWidth || 0,
      actionScrollWidth: actionNode?.scrollWidth || 0,
      actionWhiteSpace: style?.whiteSpace || "",
      actionRadius: Number.parseFloat(style?.borderTopLeftRadius || "0"),
    };
  });
  expect(headerGeometry.drawerWidth).toBeGreaterThanOrEqual(550);
  expect(headerGeometry.titleActionOverlap).toBe(false);
  expect(headerGeometry.titleScrollWidth).toBeLessThanOrEqual(headerGeometry.titleClientWidth);
  expect(headerGeometry.actionScrollWidth).toBeLessThanOrEqual(headerGeometry.actionClientWidth);
  expect(headerGeometry.actionWhiteSpace).toBe("nowrap");
  expect(headerGeometry.actionRadius).toBeGreaterThan(15);

  const pinnedBefore = await pinnedControl.evaluate((node) => {
    const style = window.getComputedStyle(node);
    return { background: style.backgroundColor, border: style.borderColor, transform: style.transform };
  });
  await pinnedControl.hover();
  const pinnedAfter = await pinnedControl.evaluate((node) => {
    const style = window.getComputedStyle(node);
    return { background: style.backgroundColor, border: style.borderColor, transform: style.transform };
  });
  expect(pinnedAfter).toEqual(pinnedBefore);

  const firstPill = page.locator(".main-verse-settings-pill").first();
  await firstPill.hover();
  const pinnedClearance = await pillRow.evaluate((node) => {
    const remove = node.querySelector(".main-verse-settings-pill-remove");
    const rowRect = node.getBoundingClientRect();
    const removeRect = remove?.getBoundingClientRect();
    return {
      clientHeight: node.clientHeight,
      removeBottom: removeRect?.bottom || 0,
      removeTop: removeRect?.top || 0,
      rowBottom: rowRect.bottom,
      rowTop: rowRect.top,
    };
  });
  expect(pinnedClearance.clientHeight).toBeGreaterThanOrEqual(49);
  expect(pinnedClearance.removeTop).toBeGreaterThanOrEqual(pinnedClearance.rowTop);
  expect(pinnedClearance.removeBottom).toBeLessThanOrEqual(pinnedClearance.rowBottom);

  const info = page.getByRole("button", { name: "About the default verse" });
  await expect(info).toHaveCSS("border-top-width", "0px");
  await expect(info).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await info.hover();
  const infoPopover = page.locator(".main-verse-settings-info-popover");
  await expect(infoPopover).toBeVisible();
  expect(await infoPopover.evaluate((node) => Number(window.getComputedStyle(node).zIndex))).toBeGreaterThan(2_000_000_000);
  const desktopInfoGeometry = await page.evaluate(() => {
    const trigger = document.querySelector(".main-verse-settings-info")?.getBoundingClientRect();
    const popover = document.querySelector(".main-verse-settings-info-popover")?.getBoundingClientRect();
    return {
      triggerRight: trigger?.right || 0,
      popoverLeft: popover?.left || 0,
      popoverRight: popover?.right || 0,
      viewportWidth: window.innerWidth,
    };
  });
  expect(desktopInfoGeometry.popoverLeft).toBeGreaterThan(desktopInfoGeometry.triggerRight);
  expect(desktopInfoGeometry.popoverRight).toBeLessThanOrEqual(desktopInfoGeometry.viewportWidth);

  await close.hover();
  await expect(close).toHaveCSS("background-color", "rgba(174, 27, 45, 0.62)");

  await backdrop.click({ position: { x: 10, y: 10 } });
  await expect(drawer).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Verse Settings", exact: true }).click();
  await expect(drawer).toBeVisible();
  const compactHeaderGeometry = await drawer.evaluate((node) => {
    const drawerRect = node.getBoundingClientRect();
    const titleNode = node.querySelector(".main-verse-settings-head h3");
    const actionNode = node.querySelector(".main-verse-settings-open-full");
    const titleRect = titleNode?.getBoundingClientRect();
    const actionRect = actionNode?.getBoundingClientRect();
    return {
      actionInside: Boolean(actionRect && actionRect.right <= drawerRect.right - 8),
      actionSingleLine: Boolean(actionNode && actionNode.scrollWidth <= actionNode.clientWidth),
      actionRight: actionRect?.right || 0,
      drawerRight: drawerRect.right,
      drawerWidth: drawerRect.width,
      titleRight: titleRect?.right || 0,
      actionLeft: actionRect?.left || 0,
      titleActionOverlap: Boolean(titleRect && actionRect && titleRect.right > actionRect.left),
    };
  });
  expect(compactHeaderGeometry.actionInside, JSON.stringify(compactHeaderGeometry)).toBe(true);
  expect(compactHeaderGeometry.actionSingleLine).toBe(true);
  expect(compactHeaderGeometry.titleActionOverlap).toBe(false);

  await page.getByRole("button", { name: "About the default verse" }).click();
  await expect(infoPopover).toBeVisible();
  const touchInfoGeometry = await page.evaluate(() => {
    const trigger = document.querySelector(".main-verse-settings-info")?.getBoundingClientRect();
    const popover = document.querySelector(".main-verse-settings-info-popover")?.getBoundingClientRect();
    return {
      triggerRight: trigger?.right || 0,
      popoverLeft: popover?.left || 0,
      popoverRight: popover?.right || 0,
      viewportWidth: window.innerWidth,
    };
  });
  expect(touchInfoGeometry.popoverLeft).toBeGreaterThan(touchInfoGeometry.triggerRight);
  expect(touchInfoGeometry.popoverRight).toBeLessThanOrEqual(touchInfoGeometry.viewportWidth);
});
