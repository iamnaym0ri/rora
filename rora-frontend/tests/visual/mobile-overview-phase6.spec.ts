import { expect, test, Page } from "@playwright/test";
import {
  mockAuthenticatedApi,
  waitForAppReady,
} from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => {
    const shell = document.querySelector(".main-shell-root");
    const section = document.querySelector(".main-overview-section");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      sectionClientWidth: (section as HTMLElement)?.clientWidth || 0,
      sectionScrollWidth: (section as HTMLElement)?.scrollWidth || 0,
      shellClientWidth: (shell as HTMLElement)?.clientWidth || 0,
      shellScrollWidth: (shell as HTMLElement)?.scrollWidth || 0,
    };
  });

  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
  expect(metrics.sectionScrollWidth).toBeLessThanOrEqual(metrics.sectionClientWidth + 1);
}

// Spec-local overrides for the verse endpoints Overview touches outside the
// shared /rora/main/** mock. Registered after mockAuthenticatedApi so they take
// precedence (Playwright matches routes in reverse registration order). No
// backend or shared-helper changes — desktop/tablet fixtures stay untouched.
async function applyOverviewVerseExtras(page: Page) {
  await page.route("**/verses/users/subacc/**/connections**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ followers: [{ id: 1 }, { id: 2 }], following: [{ id: 3 }] }),
    });
  });

  await page.route("**/verses/activity/read-all", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.route("**/verses/activity/read", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.route("**/verses/activity**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            id: "verse-activity-1",
            activity_type: "like_post",
            is_read: false,
            created_at: "2026-05-20T10:00:00.000Z",
            payload: { actor: { username: "fanorbit", displayName: "fan orbit" } },
          },
        ],
      }),
    });
  });

  await page.route("**/verses/posts/**/comments**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ comments: [] }) });
  });
}

async function preparePhoneOverview(
  page: Page,
  viewport: { width: number; height: number },
  { withCockpit = true } = {},
) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: withCockpit });
  await applyOverviewVerseExtras(page);

  await page.goto("/main/overview");
  await waitForAppReady(page, ".main-overview-section.is-phone-overview");
  await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
  await expect(page.locator(".main-mobile-topbar")).toBeVisible();
  await expect(page.locator(".main-mobile-dock")).toBeVisible();
}

test.describe("mobile-overview-phase6", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`overview-cockpit-phone-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await preparePhoneOverview(page, viewport);

      // 1+2. Phone root marker active in cockpit state.
      const section = page.locator(".main-overview-section.is-phone-overview");
      await expect(section).toHaveAttribute("data-phone-overview-view", "cockpit");

      // 4. Cockpit home renders: summary chips + default/active primary card.
      await expect(page.locator(".main-overview-mobile-summary")).toBeVisible();
      const primary = page.locator(".main-overview-mobile-primary");
      await expect(primary).toBeVisible();

      // 7. Unread/badge summary visible (mainUnreadCount=4 in fixture).
      const unreadChip = page.locator(".main-overview-mobile-chip.is-unread");
      await expect(unreadChip).toBeVisible();

      // 3. No horizontal overflow.
      await expectNoHorizontalOverflow(page);

      // 5. Primary card fits viewport width.
      const primaryWidth = await primary.evaluate((node) => ({
        cardWidth: node.getBoundingClientRect().width,
        viewportWidth: document.documentElement.clientWidth,
      }));
      expect(primaryWidth.cardWidth).toBeLessThanOrEqual(primaryWidth.viewportWidth);

      // 6. Slot/subaccount cards fit width.
      const slots = page.locator(".main-overview-mobile-slot-chip");
      expect(await slots.count()).toBeGreaterThanOrEqual(2);
      const slotCount = await slots.count();
      for (let i = 0; i < slotCount; i += 1) {
        const w = await slots.nth(i).evaluate((node) => ({
          width: node.getBoundingClientRect().width,
          viewportWidth: document.documentElement.clientWidth,
        }));
        expect(w.width).toBeLessThanOrEqual(w.viewportWidth);
      }

      // 8. Primary actions sit above the bottom dock.
      const openMetrics = await primary.locator(".main-overview-mobile-action.is-primary").evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
        return {
          bottom: rect.bottom,
          width: rect.width,
          dockTop: dock?.top || window.innerHeight,
          viewportWidth: document.documentElement.clientWidth,
        };
      });
      expect(openMetrics.width).toBeLessThanOrEqual(openMetrics.viewportWidth);
      expect(openMetrics.bottom).toBeLessThanOrEqual(openMetrics.dockTop + 1);
    });
  }

  test("panel drill-in opens and closes", async ({ page }) => {
    await preparePhoneOverview(page, { width: 390, height: 844 });

    await page.getByRole("button", { name: "Open panel" }).click();
    await expect(page.locator(".main-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-overview-mobile-panel")).toBeVisible();

    // Section reflects the panel drill-in state.
    await expect(page.locator(".main-overview-section.is-phone-overview"))
      .toHaveAttribute("data-phone-overview-view", "panel");

    const sheetMetrics = await page.locator(".main-mobile-sheet").evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(sheetMetrics.width).toBeLessThanOrEqual(sheetMetrics.viewportWidth + 1);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator(".main-overview-mobile-panel")).toHaveCount(0);
    await expect(page.locator(".main-overview-section.is-phone-overview"))
      .toHaveAttribute("data-phone-overview-view", "cockpit");
  });

  test("aesthetic panel switch shows loading veil and remains closable", async ({ page }) => {
    await preparePhoneOverview(page, { width: 390, height: 844 });

    await page.route("**/verses/activity**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              id: "aesthetic-delayed-activity",
              activity_type: "like_post",
              is_read: false,
              created_at: "2026-05-20T10:00:00.000Z",
              payload: { actor: { username: "fanorbit", displayName: "fan orbit" } },
            },
          ],
        }),
      });
    });

    await page.getByRole("button", { name: "Open panel" }).click();
    await expect(page.locator(".main-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-overview-native-aesthetic")).toBeVisible();

    const surface = page.locator(".main-overview-mobile-panel-surface");
    await page.getByRole("tab", { name: "Activity" }).click();
    await expect(surface).toHaveAttribute("data-panel-key", "activity");
    await expect(surface).toHaveAttribute("data-loading", "true");
    await expect(surface.locator(".main-overview-mobile-panel-loading")).toBeVisible();

    await expect(surface).toHaveAttribute("data-loading", "false");
    await expect(page.locator(".activity-list")).toBeVisible();

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator(".main-overview-mobile-panel")).toHaveCount(0);
    await expect(page.locator(".main-overview-section.is-phone-overview"))
      .toHaveAttribute("data-phone-overview-view", "cockpit");
  });

  test("pin/default/deactivate action sheet opens and closes", async ({ page }) => {
    await preparePhoneOverview(page, { width: 390, height: 844 });

    await page.getByRole("button", { name: "Subaccount actions" }).click();
    await expect(page.locator(".main-mobile-action-list")).toBeVisible();

    // Real control actions are present and map to existing handlers. The default
    // subaccount is auto-selected, so the default action reads "Already default".
    await expect(page.getByRole("button", { name: /Set as default|Already default/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Pin subaccount|Unpin subaccount/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Deactivate" })).toBeVisible();

    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".main-mobile-action-list")).toHaveCount(0);
  });

  test("deactivate action opens the existing deactivate flow phone-safe", async ({ page }) => {
    await preparePhoneOverview(page, { width: 360, height: 740 });

    await page.getByRole("button", { name: "Subaccount actions" }).click();
    await page.getByRole("button", { name: "Deactivate" }).click();

    const modal = page.locator(".main-modal-card");
    await expect(modal).toBeVisible();
    const modalMetrics = await modal.evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(modalMetrics.width).toBeLessThanOrEqual(modalMetrics.viewportWidth + 1);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".main-modal-card")).toHaveCount(0);
  });

  test("edit slots overlay opens phone-safe", async ({ page }) => {
    await preparePhoneOverview(page, { width: 390, height: 844 });

    await page.getByRole("button", { name: "Edit Slots" }).click();
    const panel = page.locator(".main-slot-edit-panel");
    await expect(panel).toBeVisible();
    const widths = await panel.evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(widths.width).toBeLessThanOrEqual(widths.viewportWidth + 1);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".main-slot-edit-panel")).toHaveCount(0);
  });

  test("activity panel + read control is phone-safe", async ({ page }) => {
    await preparePhoneOverview(page, { width: 390, height: 844 });

    // Anime slot (non-aesthetic) exposes the profile content tabs with activity.
    await page.locator(".main-overview-mobile-slot-chip").nth(1).click();
    await page.getByRole("button", { name: "Open panel" }).click();
    await expect(page.locator(".main-overview-mobile-panel")).toBeVisible();

    // Scope to the profile content tabs (the panel rail also has an "Activity" tab).
    await page.locator(".main-overview-content-tabs").getByRole("button", { name: "Activity" }).click();

    const markRead = page.getByRole("button", { name: "Mark read" }).first();
    await expect(markRead).toBeVisible();
    const metrics = await markRead.evaluate((node) => ({
      right: node.getBoundingClientRect().right,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(metrics.right).toBeLessThanOrEqual(metrics.viewportWidth + 1);
    await expectNoHorizontalOverflow(page);
  });

  test("empty cockpit is dock-safe with a real CTA", async ({ page }) => {
    await preparePhoneOverview(page, { width: 360, height: 740 }, { withCockpit: false });

    const empty = page.locator(".main-overview-mobile-empty");
    await expect(empty).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const metrics = await empty.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        dockTop: dock?.top || window.innerHeight,
      };
    });
    expect(metrics.bottom).toBeLessThanOrEqual(metrics.dockTop + 1);

    // CTA routes to the real Verse Hub.
    await expect(page.getByRole("button", { name: "Browse verses" })).toBeVisible();
  });
});
