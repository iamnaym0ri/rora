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
  await page.route("**/rora/main/verses/metadata**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        metadata: {
          aesthetics: {
            displayName: "Aesthetics Verse",
            heroImageUrl: "https://assets.test/verse-hero.jpg",
            browseAnimationUrl: "https://assets.test/verse-search-banner.gif",
          },
          tech: {
            displayName: "Tech Verse",
            browseAnimationUrl: null,
          },
        },
      }),
    });
  });

  await page.route("**/rora/main/verses/likes**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ likes: [{ verse_key: "aesthetics", kind: "predefined" }] }),
    });
  });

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
      const primary = page.locator('[data-role="verse-membership-preview"]');
      await expect(primary).toBeVisible();
      // The phone cockpit has no heading of its own; the top bar names it.
      await expect(page.locator(".main-overview-mobile-head")).toHaveCount(0);
      await expect(page.locator(".main-mobile-title-copy > p")).toHaveText("Rora.Overview");
      await expect(page.getByRole("button", { name: "Edit Slots" })).toHaveCount(0);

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
      await expect(slots.first()).toHaveCSS("background-image", /verse-search-banner\.gif/);
      await expect(slots.first()).not.toHaveCSS("background-image", /verse-hero\.jpg/);
      await expect(slots.first().locator(".main-overview-mobile-slot-chip-copy")).toContainText("Aesthetics Verse");
      await expect(slots.first().locator(".main-overview-mobile-slot-chip-flag.is-default")).toBeVisible();
      await expect(slots.first().locator(".main-overview-mobile-slot-chip-flag.is-pin")).toBeVisible();
      await expect(slots.first().locator(".main-overview-mobile-slot-chip-flag.is-favourite")).toBeVisible();
      await expect(slots.first().locator(".main-overview-mobile-slot-chip-flag.is-liked")).toBeVisible();
      const tagPlacement = await slots.first().locator(".main-overview-mobile-slot-chip-flags").evaluate((node) => {
        const tags = node.getBoundingClientRect();
        const card = node.parentElement?.getBoundingClientRect();
        return {
          topGap: card ? tags.top - card.top : Number.POSITIVE_INFINITY,
          rightGap: card ? card.right - tags.right : Number.POSITIVE_INFINITY,
        };
      });
      expect(tagPlacement.topGap).toBeLessThanOrEqual(12);
      expect(tagPlacement.rightGap).toBeLessThanOrEqual(12);
      await expect(slots.last()).toHaveCSS("background-image", /gradient/);
      await expect(slots.last()).not.toHaveCSS("background-image", /url\(/);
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

      // The selected card consumes the remaining stage height and starts right
      // after the selector; it is no longer a short profile card parked at the
      // bottom of a large unused band.
      const fittedPreview = await primary.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const selector = document.querySelector(".main-overview-mobile-switcher")?.getBoundingClientRect();
        const stage = document.querySelector(".main-overview-mobile-stage")?.getBoundingClientRect();
        return {
          height: rect.height,
          gapFromSelector: selector ? rect.top - selector.bottom : Number.POSITIVE_INFINITY,
          gapToStageBottom: stage ? stage.bottom - rect.bottom : Number.POSITIVE_INFINITY,
        };
      });
      expect(fittedPreview.height).toBeGreaterThan(180);
      expect(fittedPreview.gapFromSelector).toBeLessThanOrEqual(9);
      expect(fittedPreview.gapToStageBottom).toBeLessThanOrEqual(6);
      await expect(primary).not.toContainText("Followers");
      await expect(primary).not.toContainText("Following");

      // Overview itself is a fixed cockpit surface. Its content must fit; hiding
      // overflow is not enough if the lower controls would be clipped.
      const verticalFit = await page.locator(".main-overview-mobile-stage").evaluate((node) => ({
        clientHeight: node.clientHeight,
        scrollHeight: node.scrollHeight,
        overflowY: window.getComputedStyle(node).overflowY,
      }));
      expect(verticalFit.overflowY).toBe("hidden");
      expect(verticalFit.scrollHeight).toBeLessThanOrEqual(verticalFit.clientHeight + 1);
    });
  }

  test("panel drill-in opens and closes", async ({ page }) => {
    await preparePhoneOverview(page, { width: 390, height: 844 });

    await page.getByRole("button", { name: "Open panel" }).click();
    const sheet = page.locator(".main-overview-subaccount-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("data-sheet-expanded", "false");
    await expect(page.locator(".main-overview-mobile-panel")).toBeVisible();
    await expect(page.locator('[data-role="verse-membership-widget"]')).toBeVisible();

    // Section reflects the panel drill-in state.
    await expect(page.locator(".main-overview-section.is-phone-overview"))
      .toHaveAttribute("data-phone-overview-view", "panel");

    const sheetMetrics = await sheet.evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      height: node.getBoundingClientRect().height,
      viewportWidth: document.documentElement.clientWidth,
      viewportHeight: window.innerHeight,
    }));
    expect(sheetMetrics.width).toBeLessThanOrEqual(sheetMetrics.viewportWidth + 1);
    expect(sheetMetrics.height).toBeLessThan(sheetMetrics.viewportHeight * 0.7);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator(".main-overview-mobile-panel")).toHaveCount(0);
    await expect(page.locator(".main-overview-section.is-phone-overview"))
      .toHaveAttribute("data-phone-overview-view", "cockpit");
  });

  test("membership sheet expands upward and remains swipe-down closable", async ({ page }) => {
    await preparePhoneOverview(page, { width: 390, height: 844 });
    await page.getByRole("button", { name: "Open panel" }).click();
    const sheet = page.locator(".main-overview-subaccount-sheet");
    const grab = sheet.locator(".main-mobile-sheet-handle");

    await grab.dispatchEvent("touchstart", { touches: [{ identifier: 1, clientX: 195, clientY: 700 }] });
    await grab.dispatchEvent("touchmove", { touches: [{ identifier: 1, clientX: 195, clientY: 580 }] });
    await grab.dispatchEvent("touchend", { changedTouches: [{ identifier: 1, clientX: 195, clientY: 580 }] });
    await expect(sheet).toHaveAttribute("data-sheet-expanded", "true");

    const expanded = await sheet.evaluate((node) => ({
      top: node.getBoundingClientRect().top,
      height: node.getBoundingClientRect().height,
      viewportHeight: window.innerHeight,
    }));
    expect(expanded.top).toBeLessThanOrEqual(16);
    expect(expanded.height).toBeGreaterThan(expanded.viewportHeight * 0.8);

    await grab.dispatchEvent("touchstart", { touches: [{ identifier: 2, clientX: 195, clientY: 120 }] });
    await grab.dispatchEvent("touchmove", { touches: [{ identifier: 2, clientX: 195, clientY: 270 }] });
    await grab.dispatchEvent("touchend", { changedTouches: [{ identifier: 2, clientX: 195, clientY: 270 }] });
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

    await page.locator(".main-mobile-action-list").getByRole("button", { name: "Cancel" }).click();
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

    await modal.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".main-modal-card")).toHaveCount(0);
  });

  test("active search filters only by Verse of origin and selection stays compact", async ({ page }) => {
    await preparePhoneOverview(page, { width: 390, height: 844 });

    const search = page.getByRole("searchbox", { name: "Search subaccounts by Verse of origin" });
    await expect(search).toHaveAttribute("placeholder", "Search subaccounts by Verse");
    await search.fill("anime");
    const results = page.locator(".main-overview-mobile-slot-chip");
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText("Anime Verse");
    await results.first().click();
    await expect(page.locator(".main-vmw-preview-copy h3")).toHaveText("Anime Verse");
    await expect(page.locator(".main-overview-subaccount-sheet")).toHaveCount(0);
  });

  test("selected membership preview follows each Verse recipe instead of profile social stats", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await applyOverviewVerseExtras(page);
    await page.route("**/rora/main/overview/poll**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          cockpit: {
            visible: [
              {
                id: 9901,
                verseId: 7001,
                verseKey: "aesthetics",
                verseName: "Aesthetics Verse",
                isDefault: true,
                isPredefined: true,
                state: "active",
              },
              {
                id: 9902,
                verseId: 7002,
                verseKey: "quiet-archive",
                verseName: "Quiet Archive",
                recipeKey: "reader",
                isPredefined: false,
                state: "active",
                browseAnimationUrl: "https://assets.test/reader-search-banner.gif",
              },
            ],
            overflow: [],
            deactivated: [],
          },
          mainUnreadCount: 0,
          membershipPayloads: {
            7001: {
              available: true,
              verseId: 7001,
              isPredefined: true,
              recipeLabel: "Founding Verse",
              identity: {
                name: "Aesthetics Verse",
                heroImageUrl: "https://assets.test/aesthetics-hero.jpg",
                visibility: "public",
              },
              viewer: { role: "member", standing: "active", isDefault: true, isPinned: false },
              headline: {
                members: 30,
                content: { key: "posts", label: "Posts", value: 3000 },
              },
              facts: [],
              details: [],
              attention: [],
              controls: [],
            },
            7002: {
              available: true,
              verseId: 7002,
              isPredefined: false,
              recipeKey: "reader",
              recipeLabel: "Reader",
              identity: {
                name: "Quiet Archive",
                heroImageUrl: "https://assets.test/reader-hero.jpg",
                visibility: "unlisted",
              },
              viewer: { role: "owner", standing: "active", isDefault: false, isPinned: true },
              headline: {
                members: 8,
                content: { key: "works", label: "Works", value: 17 },
              },
              facts: [{ key: "topics", label: "Topics", value: 5 }],
              details: [],
              attention: [],
              controls: [],
            },
          },
        }),
      });
    });

    await page.goto("/main/overview");
    await waitForAppReady(page, ".main-overview-section.is-phone-overview");

    const preview = page.locator('[data-role="verse-membership-preview"]');
    await expect(preview.locator('[data-fact-key="posts"]')).toContainText("3K");

    await page.getByRole("button", { name: "Select Quiet Archive subaccount" }).click();
    await expect(preview.locator(".main-vmw-preview-copy h3")).toHaveText("Quiet Archive");
    await expect(preview.locator(".main-vmw-preview-hero")).toHaveCSS("background-image", /reader-hero\.jpg/);
    await expect(preview.locator('[data-fact-key="members"]')).toContainText("8");
    await expect(preview.locator('[data-fact-key="works"]')).toContainText("17");
    await expect(preview).not.toContainText("Followers");
    await expect(preview).not.toContainText("Following");
    await expect(preview).not.toContainText("Posts");

    await preview.getByRole("button", { name: "Open panel" }).click();
    const fullWidget = page.locator('[data-role="verse-membership-widget"]');
    await expect(fullWidget).toContainText("Quiet Archive");
    await expect(fullWidget.locator('[data-fact-key="works"]')).toContainText("17");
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
