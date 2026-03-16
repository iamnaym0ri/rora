import { devices, expect, test } from "@playwright/test";
import {
  expectBackdropBlur,
  mockAuthenticatedApi,
  snapshotName,
  waitForAppReady,
} from "./helpers";

const TABLET_USER_AGENT = devices["iPad Pro 11"].userAgent;

const TABLET_VIEWPORTS = [
  { width: 820, height: 1180 },
  { width: 1024, height: 768 },
];

const SECTION_CASES = [
  {
    key: "feed",
    label: "Feed",
    prefix: "tablet-feed",
    mockOptions: { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true },
    prepare: async (page) => {
      const packetList = page.locator(".main-packet-list");
      const packetCards = page.locator(".main-joined-grid.is-tablet-single-column > article");

      await expect(page.locator(".main-joined-grid.is-tablet-single-column")).toBeVisible({ timeout: 20000 });
      await expect(packetCards.first()).toBeVisible({ timeout: 20000 });
      await expect(page.locator(".main-joined-column")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);

      const initialCardCount = await packetCards.count();
      await expect(packetCards).toHaveCount(initialCardCount);

      await packetList.evaluate((node) => {
        node.scrollTo({ top: node.scrollHeight, behavior: "auto" });
      });

      await expect.poll(async () => packetCards.count(), { timeout: 20000 }).toBeGreaterThan(initialCardCount);
      await expect(page.locator(".main-bottom-dock")).toBeVisible({ timeout: 20000 });
      await expect.poll(
        async () => page.locator(".main-bottom-dock").evaluate((node) => window.getComputedStyle(node).position),
        { timeout: 5000 },
      ).toBe("fixed");

      await packetList.evaluate((node) => {
        node.scrollTo({ top: 0, behavior: "auto" });
      });

      const fab = page.getByRole("button", { name: "Open Friends Corner" });
      await expect(fab).toBeVisible({ timeout: 20000 });
      await fab.click();
      await expect(page.locator(".main-friends-corner.is-tablet-open")).toBeVisible({ timeout: 20000 });
      await expect(page.locator(".main-top-chrome[data-section='feed'] .main-top-create-btn")).toBeHidden();
      await expectBackdropBlur(page, [".main-friends-corner", ".main-top-left"]);
    },
  },
  {
    key: "messages",
    label: "Messages",
    prefix: "tablet-messages",
    mockOptions: { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true },
    prepare: async (page) => {
      await page.getByRole("button", { name: "Messages" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Messages", { timeout: 20000 });
      const rail = page.locator(".main-messages-left.is-tablet-collapsed");
      await expect(rail).toBeVisible({ timeout: 20000 });
      await expect(page.locator(".main-messages-side-panel")).toHaveCount(0);

      const collapsedWidth = await rail.evaluate((node) => node.getBoundingClientRect().width);
      await page.locator(".main-messages-tablet-rail-toggle").click();
      await expect(page.locator(".main-messages-left.is-tablet-expanded")).toBeVisible({ timeout: 20000 });
      await expect
        .poll(async () => page.locator(".main-messages-left").evaluate((node) => node.getBoundingClientRect().width), { timeout: 5000 })
        .toBeGreaterThan(collapsedWidth);

      await page.locator(".main-messages-tablet-rail-toggle.is-expanded").click();
      await expect(page.locator(".main-messages-left.is-tablet-collapsed")).toBeVisible({ timeout: 20000 });

      const dmAvatars = page.locator(".main-messages-tablet-avatar-btn");
      await expect(dmAvatars).toHaveCount(3);
      await dmAvatars.nth(1).click();
      await expect(page.locator(".main-chat-head h3")).toContainText("titsikisimps4y0u", { timeout: 20000 });

      const railToggle = page.locator(".main-messages-tablet-mode-toggle");
      await railToggle.click();
      await expect(rail).toHaveAttribute("data-collapsed-mode", "lookInto");
      await expect(rail).toHaveAttribute("data-verse-key", "aesthetics");
      await expect
        .poll(async () => rail.evaluate((node) => window.getComputedStyle(node.querySelector(".main-messages-tablet-rail-bg")).backgroundImage), { timeout: 5000 })
        .not.toBe("none");

      await page.locator(".main-messages-tablet-rail").dispatchEvent("touchstart", {
        touches: [{ identifier: 1, clientX: 160, clientY: 280 }],
      });
      await page.locator(".main-messages-tablet-rail").dispatchEvent("touchend", {
        changedTouches: [{ identifier: 1, clientX: 20, clientY: 280 }],
      });
      await expect(rail).toHaveAttribute("data-verse-key", "anime");

      await railToggle.click();
      await expect(rail).toHaveAttribute("data-collapsed-mode", "dms");

      const search = page.locator(".main-top-search");
      const searchWidthBefore = await search.evaluate((node) => node.getBoundingClientRect().width);
      await page.locator(".main-top-quick-access-tablet-toggle").click();
      await expect(page.locator(".main-top-quick-access-tablet.is-open")).toBeVisible({ timeout: 20000 });
      await expect
        .poll(async () => page.locator(".main-top-search").evaluate((node) => node.getBoundingClientRect().width), { timeout: 5000 })
        .toBeLessThan(searchWidthBefore);

      const actionsFab = page.getByRole("button", { name: "Open messages actions" });
      await expect(actionsFab).toBeVisible({ timeout: 20000 });
      await actionsFab.click();
      await expect(page.locator(".main-messages-tablet-actions-pill")).toBeVisible({ timeout: 20000 });
      await expectBackdropBlur(page, [".main-messages-tablet-actions-pill", ".main-top-left"]);
      await page.getByRole("button", { name: "Close messages actions" }).click();
      await expect(page.locator(".main-messages-tablet-actions-panel")).not.toHaveClass(/is-open/);

      await page.locator(".main-brand-title").click();
      await expect(page.locator(".main-top-quick-access-tablet")).not.toHaveClass(/is-open/);
    },
  },
  {
    key: "verses",
    label: "Verse Hub",
    prefix: "tablet-verses",
    mockOptions: { usePinnedWorkbenchFixture: true },
    prepare: async (page) => {
      await page.getByRole("button", { name: "Verse Hub" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Verse Hub", { timeout: 20000 });
      await expectBackdropBlur(page, [".main-verse-recommendation-column", ".main-top-left"]);
    },
  },
  {
    key: "overview",
    label: "Overview",
    prefix: "tablet-overview",
    mockOptions: { usePinnedWorkbenchFixture: true },
    prepare: async (page) => {
      await page.getByRole("button", { name: "Overview" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Overview", { timeout: 20000 });
      await expect(page.locator(".main-top-chrome[data-section='overview'] .main-top-create-btn")).toBeHidden();
      await expect(page.locator(".main-top-chrome[data-section='overview'] .main-top-verse-settings-btn")).toBeHidden();
      await expect(page.locator(".main-top-chrome[data-section='overview'] .main-top-main-settings-btn")).toBeHidden();
      await expect(page.locator(".main-cockpit-layout > .main-cockpit-detail")).toHaveCount(0);

      const widget = page.locator(".main-overview-tablet-widget");
      await expect(widget).toBeVisible({ timeout: 20000 });
      await expect(page.locator(".main-overview-top-row.is-tablet-widget-row")).toBeVisible({ timeout: 20000 });

      const initialSelectedId = await widget.getAttribute("data-selected-sub-id");
      const nextSlotId = await page.locator(".main-orbit-slot").evaluateAll((nodes, currentId) => {
        const next = nodes.find((node) => {
          const id = node.getAttribute("data-sub-id");
          return id && id !== currentId;
        });
        return next?.getAttribute("data-sub-id") || "";
      }, initialSelectedId);

      if (nextSlotId) {
        await page.locator(`.main-orbit-slot[data-sub-id="${nextSlotId}"] .vf-cockpit-slot`).click();
        await expect(widget).toHaveAttribute("data-selected-sub-id", nextSlotId);
      }

      await page.getByRole("button", { name: "Expand subaccount details" }).click();
      await expect(page.locator(".main-overview-tablet-detail-overlay")).toBeVisible({ timeout: 20000 });
      await page.locator(".main-overview-tablet-detail-overlay").click({ position: { x: 8, y: 8 } });
      await expect(page.locator(".main-overview-tablet-detail-overlay")).toHaveCount(0);

      const actionsFab = page.getByRole("button", { name: "Open overview actions" });
      await expect(actionsFab).toBeVisible({ timeout: 20000 });
      await actionsFab.click();
      await expect(page.locator(".main-overview-tablet-actions-pill")).toBeVisible({ timeout: 20000 });
      await expectBackdropBlur(page, [".main-overview-tablet-actions-pill", ".main-top-left"]);
      await page.getByRole("button", { name: "Close overview actions" }).click();
      await expect(page.locator(".main-overview-tablet-actions-panel")).not.toHaveClass(/is-open/);
    },
  },
  {
    key: "profile",
    label: "Profile",
    prefix: "tablet-profile",
    mockOptions: { usePinnedWorkbenchFixture: true },
    prepare: async (page) => {
      await page.getByRole("button", { name: "Profile" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Profile", { timeout: 20000 });
      await expectBackdropBlur(page, [".main-profile-activity-card", ".main-top-left"]);
    },
  },
];

test.describe("visual-tablet-layout", () => {
  for (const viewport of TABLET_VIEWPORTS) {
    for (const sectionCase of SECTION_CASES) {
      test(`${sectionCase.key}-${viewport.width}x${viewport.height}`, async ({ browser }) => {
        const context = await browser.newContext({
          viewport,
          hasTouch: true,
          isMobile: true,
          deviceScaleFactor: 2,
          userAgent: TABLET_USER_AGENT,
        });
        const page = await context.newPage();

        try {
          await mockAuthenticatedApi(page, sectionCase.mockOptions || {});
          await page.goto("/app");
          await waitForAppReady(page, ".main-shell-root");
          await sectionCase.prepare(page);

          await expect(page).toHaveScreenshot(snapshotName(sectionCase.prefix, viewport.width, viewport.height), {
            fullPage: true,
            animations: "disabled",
          });
        } finally {
          await context.close();
        }
      });
    }
  }
});
