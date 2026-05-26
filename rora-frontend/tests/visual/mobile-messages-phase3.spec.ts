import { expect, test } from "@playwright/test";
import {
  mockAuthenticatedApi,
  waitForAppReady,
} from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

async function expectNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => {
    const shell = document.querySelector(".main-shell-root");
    const section = document.querySelector(".main-messages-section");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      sectionClientWidth: section?.clientWidth || 0,
      sectionScrollWidth: section?.scrollWidth || 0,
      shellClientWidth: shell?.clientWidth || 0,
      shellScrollWidth: shell?.scrollWidth || 0,
    };
  });

  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
  expect(metrics.sectionScrollWidth).toBeLessThanOrEqual(metrics.sectionClientWidth + 1);
}

async function preparePhoneMessages(page, viewport, { withMessages = true } = {}) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page, {
    useDefaultTabletMessages: withMessages,
    usePinnedWorkbenchFixture: true,
  });

  await page.goto("/main/messages");
  await waitForAppReady(page, ".main-messages-section.is-phone-messages");
  await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
  await expect(page.locator(".main-mobile-topbar")).toBeVisible();
  await expect(page.locator(".main-mobile-dock")).toBeVisible();
}

test.describe("mobile-messages-phase3", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`messages-list-phone-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await preparePhoneMessages(page, viewport);

      // Default phone state shows the one-column thread list.
      const core = page.locator(".main-messaging-core");
      await expect(core).toHaveAttribute("data-phone-view", "list");
      await expect(page.locator(".main-messages-left")).toBeVisible();
      await expect(page.locator(".main-messages-center")).toBeHidden();

      const firstRow = page.locator(".main-thread-list .main-thread-row").first();
      await expect(firstRow).toBeVisible();
      await expect(page.getByText("2 new messages")).toBeVisible();
      await expectNoHorizontalOverflow(page);

      // The thread list is the internal vertical scroll surface.
      const listMetrics = await page.locator(".main-thread-list").evaluate((node) => {
        const style = window.getComputedStyle(node);
        return { overflowY: style.overflowY };
      });
      expect(["auto", "scroll", "overlay"]).toContain(listMetrics.overflowY);

      // Thread rows fit the phone width.
      const rowMetrics = await firstRow.evaluate((node) => ({
        rowWidth: node.getBoundingClientRect().width,
        viewportWidth: document.documentElement.clientWidth,
      }));
      expect(rowMetrics.rowWidth).toBeLessThanOrEqual(rowMetrics.viewportWidth);
    });
  }

  test("opening a thread shows the active conversation screen and back works", async ({ page }) => {
    await preparePhoneMessages(page, { width: 390, height: 844 });

    const core = page.locator(".main-messaging-core");
    await page.locator(".main-thread-list .main-thread-row").first().click();

    await expect(core).toHaveAttribute("data-phone-view", "thread");
    await expect(page.locator(".main-messages-center")).toBeVisible();
    await expect(page.locator(".main-messages-left")).toBeHidden();
    await expect(page.locator(".main-chat-compose")).toBeVisible();
    await expect(page.locator(".main-messages-mobile-back")).toBeVisible();
    await expect(page.locator(".main-mobile-dock")).toBeHidden();
    await expectNoHorizontalOverflow(page);

    // Messages fit the phone width.
    const rowWidth = await page.locator(".main-chat-row").first().evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(rowWidth.width).toBeLessThanOrEqual(rowWidth.viewportWidth + 1);

    // Composer input row can own the viewport bottom when the section dock hides.
    const composeMetrics = await page.locator(".main-chat-compose-row").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        composeBottom: rect.bottom,
        composeWidth: rect.width,
        viewportHeight: window.innerHeight,
        viewportWidth: document.documentElement.clientWidth,
      };
    });
    expect(composeMetrics.composeWidth).toBeLessThanOrEqual(composeMetrics.viewportWidth);
    expect(composeMetrics.composeBottom).toBeLessThanOrEqual(composeMetrics.viewportHeight + 1);

    // Back returns to the thread list.
    await page.locator(".main-messages-mobile-back").click();
    await expect(core).toHaveAttribute("data-phone-view", "list");
    await expect(page.locator(".main-messages-left")).toBeVisible();
    await expect(page.locator(".main-mobile-dock")).toBeVisible();
  });

  test("reply preview, gif sheet, and details sheet are phone-safe", async ({ page }) => {
    await preparePhoneMessages(page, { width: 390, height: 844 });
    await page.locator(".main-thread-list .main-thread-row").first().click();
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");

    // Reply preview appears above the composer and can be cancelled.
    await page.locator(".main-chat-row .main-chat-row-reply").first().click();
    const replybar = page.locator(".main-chat-replybar");
    await expect(replybar).toBeVisible();
    const replyMetrics = await replybar.evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(replyMetrics.width).toBeLessThanOrEqual(replyMetrics.viewportWidth);
    await page.getByRole("button", { name: "Cancel reply" }).click();
    await expect(replybar).toHaveCount(0);

    // GIF picker opens as a bottom sheet and closes.
    await page.getByRole("button", { name: "Open GIF picker" }).click();
    const gifModal = page.locator(".main-gif-modal");
    await expect(gifModal).toBeVisible();
    const gifMetrics = await page.locator(".main-gif-modal-card").evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(gifMetrics.width).toBeLessThanOrEqual(gifMetrics.viewportWidth + 1);
    await page.getByRole("button", { name: "Close GIF picker" }).click();
    await expect(gifModal).toHaveCount(0);

    // Details sheet opens and closes.
    await page.locator(".main-messages-mobile-detail-btn").click();
    await expect(page.locator(".main-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-messages-mobile-detail-sheet")).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator(".main-messages-mobile-detail-sheet")).toHaveCount(0);
  });

  test("look into thread opens as the active-thread screen", async ({ page }) => {
    await preparePhoneMessages(page, { width: 390, height: 844 });

    await page.getByRole("button", { name: "Look Into", exact: true }).click();
    const lookRow = page.locator(".main-look-into-list .main-look-into-row").first();
    await expect(lookRow).toBeVisible();
    // Switching the rail keeps the list screen.
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "list");

    await lookRow.click();
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
    await expect(page.locator(".main-messages-center")).toBeVisible();
    await expect(page.locator(".main-messages-mobile-back")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("empty thread list is dock-safe on phone", async ({ page }) => {
    await preparePhoneMessages(page, { width: 360, height: 740 }, { withMessages: false });

    const emptyState = page.locator(".main-thread-list .main-empty-state");
    await expect(emptyState).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const stateMetrics = await emptyState.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        dockTop: dock?.top || window.innerHeight,
      };
    });
    expect(stateMetrics.bottom).toBeLessThanOrEqual(stateMetrics.dockTop + 1);
  });
});
