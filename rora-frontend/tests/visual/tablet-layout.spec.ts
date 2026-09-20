import { devices, expect, test } from "@playwright/test";
import {
  expectBackdropBlur,
  mockAuthenticatedApi,
  snapshotName,
  waitForAppReady,
} from "./helpers";

const TABLET_USER_AGENT = devices["iPad Pro 11"].userAgent;

const TABLET_SNAPSHOT_VIEWPORTS = [
  { width: 820, height: 1180 },
  { width: 1024, height: 768 },
];

const OVERVIEW_VISUAL_VIEWPORTS = [
  { width: 834, height: 1112 },
  { width: 1366, height: 1024 },
];

const TABLET_SCALING_VIEWPORTS = [
  { width: 600, height: 960 },
  { width: 744, height: 1133 },
  { width: 768, height: 1024 },
  { width: 800, height: 1280 },
  { width: 820, height: 1180 },
  { width: 834, height: 1112 },
  { width: 1024, height: 768 },
  { width: 1366, height: 1024 },
];

async function createTabletContext(browser, viewport) {
  return browser.newContext({
    viewport,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    userAgent: TABLET_USER_AGENT,
  });
}

async function expectFlexDirection(page, selector, value) {
  await expect
    .poll(
      async () => page.locator(selector).evaluate((node) => window.getComputedStyle(node).flexDirection),
      { timeout: 5000 },
    )
    .toBe(value);
}

async function expectNoShellOverflow(page) {
  const metrics = await page.evaluate(() => ({
    docClientHeight: document.documentElement.clientHeight,
    docClientWidth: document.documentElement.clientWidth,
    docScrollHeight: document.documentElement.scrollHeight,
    docScrollWidth: document.documentElement.scrollWidth,
  }));

  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.docScrollHeight).toBeLessThanOrEqual(metrics.docClientHeight + 1);
}

async function prepareOverviewTablet(page) {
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
}

async function getOverviewOrbitMetrics(page) {
  return page.locator(".main-cockpit-orbit").evaluate((orbit) => {
    const orbitRect = orbit.getBoundingClientRect();
    const coreRect = orbit.querySelector(".main-account-core")?.getBoundingClientRect() || null;
    const slots = Array.from(orbit.querySelectorAll(".main-orbit-slot")).map((slot) => {
      const rect = slot.getBoundingClientRect();
      const cardRect = slot.querySelector(".vf-cockpit-slot")?.getBoundingClientRect() || rect;
      const slotKey = Array.from(slot.classList).find((className) => className.startsWith("slot-")) || "slot";
      return {
        card: {
          bottom: cardRect.bottom,
          bottomDelta: orbitRect.bottom - cardRect.bottom,
          height: cardRect.height,
          left: cardRect.left,
          leftDelta: cardRect.left - orbitRect.left,
          right: cardRect.right,
          rightDelta: orbitRect.right - cardRect.right,
          top: cardRect.top,
          topDelta: cardRect.top - orbitRect.top,
          width: cardRect.width,
        },
        key: slotKey,
        wrapper: {
          bottom: rect.bottom,
          bottomDelta: orbitRect.bottom - rect.bottom,
          height: rect.height,
          left: rect.left,
          leftDelta: rect.left - orbitRect.left,
          right: rect.right,
          rightDelta: orbitRect.right - rect.right,
          top: rect.top,
          topDelta: rect.top - orbitRect.top,
          width: rect.width,
        },
      };
    });

    const gapBetweenRects = (a, b) => {
      const horizontalGap = Math.max(0, a.left - b.right, b.left - a.right);
      const verticalGap = Math.max(0, a.top - b.bottom, b.top - a.bottom);
      return Math.hypot(horizontalGap, verticalGap);
    };

    let minCardGap = Number.POSITIVE_INFINITY;
    let minWrapperGap = Number.POSITIVE_INFINITY;
    for (let index = 0; index < slots.length; index += 1) {
      for (let compareIndex = index + 1; compareIndex < slots.length; compareIndex += 1) {
        minCardGap = Math.min(minCardGap, gapBetweenRects(slots[index].card, slots[compareIndex].card));
        minWrapperGap = Math.min(minWrapperGap, gapBetweenRects(slots[index].wrapper, slots[compareIndex].wrapper));
      }
    }

    const leftCardEdgeGap = Math.min(...slots.map((slot) => slot.card.leftDelta));
    const rightCardEdgeGap = Math.min(...slots.map((slot) => slot.card.rightDelta));
    const topCardEdgeGap = Math.min(...slots.map((slot) => slot.card.topDelta));
    const bottomCardEdgeGap = Math.min(...slots.map((slot) => slot.card.bottomDelta));
    const leftWrapperEdgeGap = Math.min(...slots.map((slot) => slot.wrapper.leftDelta));
    const rightWrapperEdgeGap = Math.min(...slots.map((slot) => slot.wrapper.rightDelta));

    const cardDistancesFromCore = slots.map((slot) => {
      if (!coreRect) return { key: slot.key, distance: 0 };
      const coreCenterX = coreRect.left + (coreRect.width / 2);
      const coreCenterY = coreRect.top + (coreRect.height / 2);
      const cardCenterX = slot.card.left + (slot.card.width / 2);
      const cardCenterY = slot.card.top + (slot.card.height / 2);
      return {
        key: slot.key,
        distance: Math.hypot(cardCenterX - coreCenterX, cardCenterY - coreCenterY),
      };
    });

    return {
      bottomCardEdgeGap,
      cardDistancesFromCore,
      leftCardEdgeGap,
      leftWrapperEdgeGap,
      minCardGap,
      minWrapperGap,
      orbit: {
        height: orbitRect.height,
        width: orbitRect.width,
      },
      rightCardEdgeGap,
      rightWrapperEdgeGap,
      slots,
      topCardEdgeGap,
    };
  });
}

async function expectOverviewOrbitWithinSection(page, viewport) {
  const orbitMetrics = await getOverviewOrbitMetrics(page);

  for (const slot of orbitMetrics.slots) {
    expect(slot.wrapper.leftDelta).toBeGreaterThanOrEqual(-1);
    expect(slot.wrapper.rightDelta).toBeGreaterThanOrEqual(-1);
    expect(slot.wrapper.topDelta).toBeGreaterThanOrEqual(-1);
    expect(slot.wrapper.bottomDelta).toBeGreaterThanOrEqual(-1);
    expect(slot.card.leftDelta).toBeGreaterThanOrEqual(-1);
    expect(slot.card.rightDelta).toBeGreaterThanOrEqual(-1);
    expect(slot.card.topDelta).toBeGreaterThanOrEqual(-1);
    expect(slot.card.bottomDelta).toBeGreaterThanOrEqual(-1);
  }

  expect(orbitMetrics.minCardGap).toBeGreaterThanOrEqual(viewport.width >= 960 ? 22 : 16);
  expect(orbitMetrics.minWrapperGap).toBeGreaterThanOrEqual(8);

  const shouldBeEdgeLed = viewport.width >= 960;
  if (shouldBeEdgeLed) {
    expect(orbitMetrics.leftCardEdgeGap).toBeLessThanOrEqual(72);
    expect(orbitMetrics.rightCardEdgeGap).toBeLessThanOrEqual(72);
  } else {
    expect(orbitMetrics.leftCardEdgeGap).toBeLessThanOrEqual(140);
    expect(orbitMetrics.rightCardEdgeGap).toBeLessThanOrEqual(140);
  }
}

const SECTION_CASES = [
  {
    key: "feed",
    label: "Feed",
    prefix: "tablet-feed",
    // Its prepare step never navigates; `/app` opens the Verse Hub now.
    path: "/main/feed",
    mockOptions: { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true },
    prepare: async (page) => {
      const packetList = page.locator(".main-packet-list");
      const packetCards = page.locator(".main-joined-grid.is-tablet-single-column .main-feed-packet-shell");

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
      await expect(page.getByText(/server connection is responding again/i)).toBeHidden({ timeout: 5000 });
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
    prepare: prepareOverviewTablet,
  },
  {
    key: "profile",
    label: "Profile",
    prefix: "tablet-profile",
    mockOptions: { usePinnedWorkbenchFixture: true },
    prepare: async (page) => {
      await page.getByRole("button", { name: "Profile", exact: true }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Profile", { timeout: 20000 });
      await expectBackdropBlur(page, [".main-profile-activity-card", ".main-top-left"]);
    },
  },
];

test.describe("visual-tablet-layout", () => {
  for (const viewport of TABLET_SNAPSHOT_VIEWPORTS) {
    for (const sectionCase of SECTION_CASES) {
      test(`${sectionCase.key}-${viewport.width}x${viewport.height}`, async ({ browser }) => {
        const context = await createTabletContext(browser, viewport);
        const page = await context.newPage();

        try {
          await mockAuthenticatedApi(page, sectionCase.mockOptions || {});
          await page.goto((sectionCase as { path?: string }).path || "/app");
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

test.describe("visual-tablet-overview-expanded", () => {
  for (const viewport of OVERVIEW_VISUAL_VIEWPORTS) {
    test(`overview-${viewport.width}x${viewport.height}`, async ({ browser }) => {
      const context = await createTabletContext(browser, viewport);
      const page = await context.newPage();

      try {
        await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
        await page.goto("/main/verses");
        await waitForAppReady(page, ".main-shell-root");
        await prepareOverviewTablet(page);

        await expect(page).toHaveScreenshot(snapshotName("tablet-overview", viewport.width, viewport.height), {
          fullPage: true,
          animations: "disabled",
        });
      } finally {
        await context.close();
      }
    });
  }
});

test.describe("tablet-scaling-guards", () => {
  for (const viewport of TABLET_SCALING_VIEWPORTS) {
    test(`scaling-${viewport.width}x${viewport.height}`, async ({ browser }) => {
      const context = await createTabletContext(browser, viewport);
      const page = await context.newPage();

      try {
        await mockAuthenticatedApi(page, {
          useDefaultTabletFeed: true,
          useDefaultTabletMessages: true,
          usePinnedWorkbenchFixture: true,
        });
        await page.goto("/main/verses");
        await waitForAppReady(page, ".main-shell-root");

        await expectFlexDirection(page, ".main-top-chrome", "row");
        await expectNoShellOverflow(page);

        await page.getByRole("button", { name: "Messages" }).click();
        await expect(page.locator(".main-shell-watermark span")).toHaveText("Messages", { timeout: 20000 });
        await expectFlexDirection(page, ".main-top-chrome", "row");
        await expectFlexDirection(page, ".main-chat-head", "row");
        await expectNoShellOverflow(page);

        await page.getByRole("button", { name: "Profile", exact: true }).click();
        await expect(page.locator(".main-shell-watermark span")).toHaveText("Profile", { timeout: 20000 });
        await expectFlexDirection(page, ".main-top-chrome", "row");
        await expectFlexDirection(page, ".main-profile-header", "row");
        await expectFlexDirection(page, ".main-profile-activity-row", "row");
        await expect
          .poll(
            async () => page.locator(".main-profile-pfp, .main-profile-pfp-fallback").first().evaluate((node) => node.getBoundingClientRect().width),
            { timeout: 5000 },
          )
          .toBeGreaterThanOrEqual(110);
        await expectNoShellOverflow(page);

        await page.getByRole("button", { name: "Overview" }).click();
        await expect(page.locator(".main-shell-watermark span")).toHaveText("Overview", { timeout: 20000 });
        await expectFlexDirection(page, ".main-top-chrome", "row");
        await expect(page.locator(".main-overview-tablet-widget")).toBeVisible({ timeout: 20000 });
        await expectOverviewOrbitWithinSection(page, viewport);
        await expectNoShellOverflow(page);
      } finally {
        await context.close();
      }
    });
  }
});
