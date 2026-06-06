// AESTHETIC PHONE — Phase 2 feed + explore/search coverage.
// Scope: runtime-owned Aesthetic phone Feed and Explore/Search only. No
// post-focus viewer, comments sheet, save sheet, composer, messages, profile,
// desktop/tablet snapshot updates, or backend contract changes.

import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const PHONE_ROOT_SELECTOR =
  '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

function svgDataUri(bg: string, fg: string, label: string) {
  return `data:image/svg+xml,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760">
      <rect width="600" height="760" fill="${bg}"/>
      <circle cx="460" cy="160" r="150" fill="${fg}" opacity=".42"/>
      <text x="54" y="650" fill="#fff7ef" font-size="74" font-family="serif" font-style="italic">${label}</text>
    </svg>
  `)}`;
}

const FEED_ITEMS = [
  {
    id: 7101,
    text: "chrome lace over a night market wall",
    image: svgDataUri("#17100f", "#d96f68", "chrome lace"),
    author: { id: "991", username: "noirroom", displayName: "Noir Room" },
    metrics: { likes: 12, comments: 4, views: 20 },
    likedByMe: false,
    postType: "image",
  },
  {
    id: 7102,
    text: "soft static, torn poster, peach light",
    image: svgDataUri("#0b1214", "#7fbfad", "soft static"),
    author: { id: "992", username: "moodwire", displayName: "Moodwire" },
    metrics: { likes: 7, comments: 2, views: 13 },
    likedByMe: true,
    postType: "image",
  },
  {
    id: "seed:editorial-1",
    seedAssetId: "editorial-1",
    contentOrigin: "editorial_seed",
    postType: "editorial_seed",
    text: "Rora board seed",
    imageUrl: svgDataUri("#160b13", "#d6b56a", "rora seed"),
    curatedLabel: "Editorial seed",
    likeCount: 22,
    commentCount: 1,
  },
];

type Phase2MockOptions = {
  feedMode?: "items" | "empty" | "error" | "loading";
  exploreMode?: "items" | "empty" | "error";
};

async function mockPhase2Api(page: Page, options: Phase2MockOptions = {}) {
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];

  await page.route("**/verses/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method().toUpperCase();

    const record = async () => {
      let body: unknown = null;
      try {
        body = request.postDataJSON();
      } catch {
        body = request.postData() || null;
      }
      calls.push({ method, path, body });
    };

    if (path.endsWith("/verses/feed") && method === "GET") {
      if (options.feedMode === "loading") {
        await new Promise((resolve) => setTimeout(resolve, 8000));
      }
      if (options.feedMode === "error") {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "fixture feed failure" }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: options.feedMode === "empty" ? [] : FEED_ITEMS,
          nextCursor: null,
        }),
      });
    }

    if (path.endsWith("/verses/aesthetic/discovery") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            { id: "ethereal", title: "Ethereal" },
            { id: "pink", title: "Pink" },
            { id: "softgirl", title: "Soft Girl" },
            { id: "scene", title: "Scene" },
            { id: "grunge", title: "Grunge" },
            { id: "y2k", title: "Y2K" },
          ],
        }),
      });
    }

    if (path.endsWith("/verses/aesthetics/explore") && method === "GET") {
      if (options.exploreMode === "error") {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "fixture explore failure" }),
        });
      }
      if (options.exploreMode === "empty") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            trending: [],
            emergent: [],
            tasteRow: [
              {
                id: "goth",
                title: "Goth",
                subtitle: "dark lace, noir texture",
                seedText: "goth dark lace noir",
              },
              {
                id: "fairycore",
                title: "Fairycore",
                subtitle: "soft green light and glimmer",
                seedText: "fairycore green glimmer soft",
              },
            ],
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          trending: [
            {
              id: 7301,
              caption: "midnight chrome hallway with soft ember light",
              image: svgDataUri("#110d10", "#d96f68", "chrome"),
              like_count: 18,
              comment_count: 3,
              aesthetic_id: "chrome noir",
            },
            {
              id: 7302,
              caption: "soft glitch portrait under violet glass",
              image: svgDataUri("#0d1117", "#a381ff", "glitch"),
              like_count: 11,
              comment_count: 2,
              aesthetic_id: "glitch velvet",
            },
          ],
          emergent: [
            {
              id: "ember-glass",
              title: "Ember Glass",
              subtitle: "red-tinted chrome, wet city edges",
              image: svgDataUri("#10090a", "#d96f68", "ember"),
              seedText: "ember glass chrome red noir",
            },
            {
              id: "quiet-static",
              title: "Quiet Static",
              subtitle: "soft grain, night rooms, low glow",
              seedText: "quiet static soft night grain",
            },
          ],
        }),
      });
    }

    if (path.endsWith("/verses/search/history") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            { id: "hist-1", query: "pink chrome", seedText: "pink chrome", seedTags: ["pink", "chrome"] },
          ],
        }),
      });
    }

    if (/\/verses\/search\/history\/[^/]+$/i.test(path) && method === "DELETE") {
      await record();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }

    if (path.endsWith("/verses/search/submit") && method === "POST") {
      await record();
      const body = request.postDataJSON() as { query?: string };
      const query = String(body?.query || "search");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          seed: {
            kind: "search",
            title: query,
            seedId: "search-fixture",
            seedText: query,
            seedTags: [query.replace(/^#/, "")],
          },
          historyItem: { id: "hist-new", query, seedText: query, seedTags: [query] },
        }),
      });
    }

    if (path.endsWith("/verses/users/search") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          users: [
            { id: 991, username: "grunge.archive", displayName: "Grunge Archive" },
            { id: 992, username: "pinkroom", displayName: "Pink Room" },
          ],
        }),
      });
    }

    const profilePostsMatch = path.match(/\/verses\/users\/subacc\/([^/]+)\/posts$/);
    if (profilePostsMatch && method === "GET") {
      await record();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, posts: [] }),
      });
    }

    const profileSavedMatch = path.match(/\/verses\/users\/subacc\/([^/]+)\/saved$/);
    if (profileSavedMatch && method === "GET") {
      await record();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, savedPosts: [] }),
      });
    }

    const profileMatch = path.match(/\/verses\/users\/subacc\/([^/]+)$/);
    if (profileMatch && method === "GET") {
      await record();
      const id = profileMatch[1];
      const username = id === "991" ? "noirroom" : "moodwire";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          me: { id: "viewer-subacc" },
          user: {
            id,
            profiledata: { username, name: id === "991" ? "Noir Room" : "Moodwire" },
            acc_settings: { followers_count: 8, following_count: 4 },
            privacy: { accountPrivate: false, canViewPrivateContent: true, canViewCanvas: true },
          },
          isFollowing: false,
          requestPendingOutgoing: false,
        }),
      });
    }

    if (path.endsWith("/verses/boards") && method === "GET") {
      await record();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, boards: [] }),
      });
    }

    if (/\/verses\/posts\/[^/]+\/like$/i.test(path) && method === "POST") {
      await record();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ payload: { liked: true, like_count: 13 } }),
      });
    }

    if ((path.endsWith("/verses/feed/event") || path.endsWith("/verses/feed/seed-event")) && method === "POST") {
      await record();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }

    return route.fallback();
  });

  return calls;
}

async function gotoAestheticPhone(page: Page, surface: string = "feed", options: Phase2MockOptions = {}) {
  await mockAuthenticatedApi(page);
  const calls = await mockPhase2Api(page, options);
  await page.goto(`/verse/aesthetics/${surface}`);
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  return calls;
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate((rootSel) => {
    const root = document.querySelector(rootSel) as HTMLElement | null;
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      rootScrollWidth: root?.scrollWidth || 0,
      rootClientWidth: root?.clientWidth || 0,
    };
  }, PHONE_ROOT_SELECTOR);
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.rootClientWidth + 1);
}

test.describe("aesthetic-phone-feed-explore-phase2", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`feed and explore render real Phase 2 surfaces at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoAestheticPhone(page, "feed");

      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="topbar"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toBeVisible();
      await expect(page.locator(".main-shell-root")).toHaveCount(0);
      await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
      await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);

      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-feed"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} h2`, { hasText: "Aesthetic Feed" })).toBeVisible();
      await expect(page.getByText("Embedding-ranked media home")).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-context-chips"]`)).toBeVisible();
      const exploreHintWidth = await page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-feed__exploreHint`).evaluate((node) =>
        (node as HTMLElement).getBoundingClientRect().width
      );
      expect(exploreHintWidth).toBeGreaterThanOrEqual(112);
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-masonry"] [data-role="feed-card"]`)).toHaveCount(3);
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-tab-body"]`)).toHaveCount(0);
      await expectNoHorizontalOverflow(page);

      await page.goto("/verse/aesthetics/explore");
      await waitForAppReady(page, `${PHONE_ROOT_SELECTOR} [data-role="phone-explore"]`);
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-explore"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="aesthetic-discovery-grid"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="trending-tags"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-tab-body"]`)).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
    });
  }

  test("feed loading, empty, and error states render", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);

    await mockAuthenticatedApi(page);
    await mockPhase2Api(page, { feedMode: "loading" });
    await page.goto("/verse/aesthetics/feed");
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toBeVisible({ timeout: 120000 });
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-skeleton"]`)).toBeVisible({ timeout: 1000 });
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-masonry"] [data-role="feed-card"]`)).toHaveCount(3, { timeout: 12000 });

    await gotoAestheticPhone(page, "feed", { feedMode: "empty" });
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-state="empty"]`)).toBeVisible();

    await gotoAestheticPhone(page, "feed", { feedMode: "error" });
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-state="error"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-state="error"] button`, { hasText: "Retry" })).toBeVisible();
  });

  test("feed like, open, view, and hide event paths stay wired", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const calls = await gotoAestheticPhone(page, "feed");
    const firstCard = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-card"]`).first();
    await expect(firstCard).toBeVisible();

    await firstCard.locator('button[aria-label="Like post"]').click();
    await expect.poll(() => calls.some((call) => /\/verses\/posts\/7101\/like$/i.test(call.path))).toBeTruthy();

    await firstCard.click();
    await expect.poll(() => calls.some((call) => call.path.endsWith("/verses/feed/event") && JSON.stringify(call.body).includes('"open"'))).toBeTruthy();

    // Phase 3 — tapping a card now opens the full-screen Post Focus
    // surface. Navigate back to /feed so the hide-mode click target
    // (button on the feed header) and the next card tap aren't
    // intercepted by the Post Focus layer.
    await page.goto("/verse/aesthetics/feed");
    await waitForAppReady(page, `${PHONE_ROOT_SELECTOR} [data-role="phone-feed"]`);
    await page.locator(`${PHONE_ROOT_SELECTOR} button[aria-label="Toggle hide mode"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-card"]`).nth(1).click();
    await expect.poll(() => calls.some((call) => call.path.endsWith("/verses/feed/event") && JSON.stringify(call.body).includes('"hide"'))).toBeTruthy();

    await expect.poll(() => calls.some((call) => JSON.stringify(call.body).includes('"view"'))).toBeTruthy();
  });

  test("feed author tags are compact and navigate to the respective profile", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const calls = await gotoAestheticPhone(page, "feed");
    const firstAuthor = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-card-author-link"]`).first();
    await expect(firstAuthor).toBeVisible();

    const chipMetrics = await firstAuthor.evaluate((node) => {
      const el = node as HTMLElement;
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return {
        height: rect.height,
        fontSize: Number.parseFloat(style.fontSize || "0"),
      };
    });
    expect(chipMetrics.fontSize).toBeLessThanOrEqual(12);
    expect(chipMetrics.height).toBeLessThanOrEqual(28);

    await firstAuthor.click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"]`)).toBeVisible();
    await expect.poll(() => calls.some((call) => call.path.endsWith("/verses/users/subacc/991"))).toBeTruthy();
  });

  test("search submit returns to Feed with a search chip, then clearing restores default feed", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const calls = await gotoAestheticPhone(page, "feed");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-slot="search"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`)).toHaveAttribute("data-active-tab", "explore");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`)).toBeFocused();

    const fontSize = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`).evaluate((node) =>
      Number.parseFloat(window.getComputedStyle(node).fontSize || "0")
    );
    expect(fontSize).toBeGreaterThanOrEqual(16);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`).fill("pink chrome");
    await page.keyboard.press("Enter");

    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`)).toHaveAttribute("data-active-tab", "feed");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="search"]`)).toBeVisible();
    await expect.poll(() => calls.some((call) => call.path.endsWith("/verses/search/submit"))).toBeTruthy();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="search"] button`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="search"]`)).toHaveCount(0);
  });

  test("aesthetic discovery sets a vibe chip, clears seed, and returns to Feed", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "explore");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`).fill("pink chrome");
    await page.keyboard.press("Enter");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="search"]`)).toBeVisible();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="explore"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="aesthetic-discovery-grid"] button`, { hasText: "Grunge" }).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`)).toHaveAttribute("data-active-tab", "feed");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="vibe"]`)).toContainText("grunge");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="search"]`)).toHaveCount(0);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="vibe"] button`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-chip-kind="vibe"]`)).toHaveCount(0);
  });

  test("Explore users segment, no history clutter, and keyboard inset behavior work", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "explore");

    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="search-history"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="trending-tags"] [data-role="mobile-trending-post"]`)).toHaveCount(2);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="mobile-discover-new-aesthetics"] .av-phone-style-card`)).toHaveCount(2);

    await page.locator(`${PHONE_ROOT_SELECTOR} [role="tab"]`, { hasText: "Users" }).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`).fill("gr");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="user-results"] .av-phone-user-row`)).toHaveCount(2);

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    await expect(tabbar).toHaveAttribute("data-hidden", "false");
    await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      root?.style.setProperty("--mobile-keyboard-inset", "320px");
      window.dispatchEvent(new Event("resize"));
      window.visualViewport?.dispatchEvent(new Event("resize"));
    }, PHONE_ROOT_SELECTOR);
    await expect(tabbar).toHaveAttribute("data-hidden", "true");
  });

  test("Explore falls back when explore rails return sparse payloads", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "explore", { exploreMode: "empty" });

    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="trending-tags"] [data-role="mobile-trending-post"]`)).toHaveCount(2);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="mobile-discover-new-aesthetics"] .av-phone-style-card`)).toHaveCount(2);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="mobile-discover-new-aesthetics"]`)).toContainText("Discover aesthetics");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="mobile-discover-new-aesthetics"]`)).toContainText("Fairycore");
  });

  test("desktop and tablet-range Aesthetic paths do not mount the phone shell", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockPhase2Api(page);
    await page.goto("/verse/aesthetics/feed");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-shell"]')).toHaveCount(0);

    await page.setViewportSize({ width: 900, height: 1200 });
    await page.goto("/verse/aesthetics/feed");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-shell"]')).toHaveCount(0);
  });
});
