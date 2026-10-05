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
    const feed = document.querySelector(".main-feed-section");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      feedClientWidth: feed?.clientWidth || 0,
      feedScrollWidth: feed?.scrollWidth || 0,
      shellClientWidth: shell?.clientWidth || 0,
      shellScrollWidth: shell?.scrollWidth || 0,
    };
  });

  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
  expect(metrics.feedScrollWidth).toBeLessThanOrEqual(metrics.feedClientWidth + 1);
}

async function preparePhoneFeed(page, viewport) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page, {
    useDefaultTabletFeed: true,
    usePinnedWorkbenchFixture: true,
  });

  await page.goto("/main/feed");
  await waitForAppReady(page, ".main-feed-section.is-phone-feed");
  await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
  await expect(page.locator(".main-mobile-topbar")).toBeVisible();
  await expect(page.locator(".main-mobile-dock")).toBeVisible();
  await expect(page.locator(".main-joined-grid.is-phone-single-column")).toBeVisible();
  await expect(page.locator(".main-feed-packet-shell").first()).toBeVisible({ timeout: 20000 });
  await expectNoHorizontalOverflow(page);
}

test.describe("mobile-feed-phase2", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`feed-phone-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await preparePhoneFeed(page, viewport);

      const columnCount = await page.locator(".main-joined-grid.is-phone-single-column").evaluate((node) => {
        return window.getComputedStyle(node).gridTemplateColumns.split(" ").filter(Boolean).length;
      });
      expect(columnCount).toBe(1);

      const packetList = page.locator(".main-packet-list");
      const scrollMetrics = await packetList.evaluate((node) => {
        const before = node.scrollTop;
        node.scrollTo({ top: Math.min(360, node.scrollHeight), behavior: "auto" });
        return {
          before,
          after: node.scrollTop,
          canScroll: node.scrollHeight > node.clientHeight,
        };
      });
      expect(scrollMetrics.canScroll).toBeTruthy();
      expect(scrollMetrics.after).toBeGreaterThanOrEqual(scrollMetrics.before);

      const firstCard = page.locator(".main-feed-packet-shell").first();
      const firstMedia = firstCard.locator(".main-media-tile-media, .vf-card, .vf-fallback-card").first();
      await expect(firstMedia).toBeVisible({ timeout: 20000 });

      const widthMetrics = await page.evaluate(() => {
        const card = document.querySelector(".main-feed-packet-shell");
        const media = card?.querySelector(".main-media-tile-media, .vf-card, .vf-fallback-card");
        return {
          cardWidth: card?.getBoundingClientRect().width || 0,
          mediaWidth: media?.getBoundingClientRect().width || 0,
          viewportWidth: document.documentElement.clientWidth,
        };
      });
      expect(widthMetrics.cardWidth).toBeLessThanOrEqual(widthMetrics.viewportWidth);
      expect(widthMetrics.mediaWidth).toBeLessThanOrEqual(widthMetrics.cardWidth + 1);
    });
  }

  test("feed actions comments and friends sheet are phone-safe", async ({ page }) => {
    await preparePhoneFeed(page, { width: 390, height: 844 });

    const firstCard = page.locator(".main-media-tile").first();
    await expect(firstCard).toBeVisible({ timeout: 20000 });
    await expect(firstCard.locator(".main-media-tile-actions")).toBeVisible();

    const actionMetrics = await firstCard.locator(".main-media-tile-actions").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
      return {
        actionBottom: rect.bottom,
        actionWidth: rect.width,
        dockTop: dock?.top || window.innerHeight,
        viewportWidth: document.documentElement.clientWidth,
      };
    });
    expect(actionMetrics.actionWidth).toBeLessThanOrEqual(actionMetrics.viewportWidth);
    expect(actionMetrics.actionBottom).toBeLessThan(actionMetrics.dockTop);

    await firstCard.getByRole("button", { name: "Open comments" }).click();
    const openComments = firstCard.locator(".main-media-tile-comments.is-open");
    await expect(openComments).toBeVisible();
    await expect(openComments.locator(".main-media-comment-composer textarea")).toBeVisible();

    const composerMetrics = await openComments.locator(".main-media-comment-composer").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        viewportHeight: window.innerHeight,
      };
    });
    expect(composerMetrics.bottom).toBeLessThanOrEqual(composerMetrics.viewportHeight + 1);

    await firstCard.getByRole("button", { name: "Close comments" }).click();
    await expect(page.locator(".main-media-tile-comments.is-open")).toHaveCount(0);

    await page.getByRole("button", { name: "Open Friends Corner" }).click();
    await expect(page.locator(".main-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-feed-mobile-friends-sheet")).toBeVisible();
    await expect(page.locator(".main-feed-mobile-friends-sheet .main-friend-row").first()).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator(".main-feed-mobile-friends-sheet")).toHaveCount(0);
  });

  test("feed auto-loads older packets on phone without a load more button", async ({ page }) => {
    await preparePhoneFeed(page, { width: 390, height: 844 });

    await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);

    const autoLoadResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname.endsWith("/rora/main/feed/joined-verses")
        && url.searchParams.get("before") === "feed-page-2"
        && response.status() === 200;
    });

    await page.locator(".main-packet-list").evaluate((node) => {
      node.scrollTo({ top: node.scrollHeight, behavior: "auto" });
    });

    await autoLoadResponse;
    await expect(page.locator(".main-feed-packet-shell")).toHaveCount(10);
  });

  test("phone media keeps double-tap like without opening the desktop isolate overlay", async ({ page }) => {
    await preparePhoneFeed(page, { width: 390, height: 844 });

    const firstCard = page.locator(".main-media-tile").first();
    const mediaSurface = firstCard.locator(".main-media-single, .main-media-carousel-viewport").first();
    await mediaSurface.click();
    await expect(page.locator(".main-feed-post-overlay-backdrop")).toHaveCount(0);

    const likeReq = page.waitForRequest((req) =>
      /\/rora\/main\/feed\/posts\/[^/]+\/interaction$/.test(new URL(req.url()).pathname) && req.method() === "POST",
    );
    await mediaSurface.dblclick();
    await likeReq;
    await expect(page.locator(".main-feed-post-overlay-backdrop")).toHaveCount(0);
    await expect(firstCard.getByRole("button", { name: "Like post" })).toHaveClass(/is-liked/);
  });

  test("feed empty state remains dock-safe on phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });

    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-feed-section.is-phone-feed");
    const feedEmptyState = page.locator(".main-feed-stream > .main-empty-state");
    await expect(feedEmptyState).toBeVisible({ timeout: 20000 });
    await expectNoHorizontalOverflow(page);

    const stateMetrics = await feedEmptyState.evaluate((node) => {
      // C0 intentionally lets the Feed background extend beneath the glass
      // dock. Its empty-state text must still clear the dock; testing the
      // background box would reject that presentation without testing overlap.
      const textRects: DOMRect[] = [];
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        textRects.push(range.getBoundingClientRect());
      }
      const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
      return {
        textNodes: textRects.length,
        bottom: Math.max(...textRects.map((rect) => rect.bottom)),
        dockTop: dock?.top || window.innerHeight,
      };
    });
    expect(stateMetrics.textNodes).toBeGreaterThan(0);
    expect(stateMetrics.bottom).toBeLessThanOrEqual(stateMetrics.dockTop + 1);
  });
});
