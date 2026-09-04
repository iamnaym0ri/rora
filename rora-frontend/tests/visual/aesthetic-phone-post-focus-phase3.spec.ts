// AESTHETIC PHONE — Phase 3 visual coverage for Post Focus + media +
// comments + save (parking3.md §TEST REQUIREMENTS FOR PHASE 3).
//
// Scope:
//   - full-screen phone Post Focus route
//   - direct URL /verse/aesthetics/feed/item?postId=…
//   - media hero + gallery dots/swipe
//   - immersive media viewer sub-state
//   - metadata drawer (author / caption / vibe tags / actions)
//   - related strip + empty state
//   - comments bottom sheet (loading / empty / send / keyboard)
//   - save-to-board bottom sheet (saved/unsaved per board)
//   - post actions sheet (role/owner gates)
//   - back behavior + feed scroll restoration
//   - desktop / tablet phone-shell-not-mounted regression
//
// Does NOT touch composer, messages, profile, boards, activity, tracker,
// or settings — those are Phases 4–6. Does NOT change backend/API/recipe/
// payload contracts.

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
      <circle cx="460" cy="160" r="150" fill="${fg}" opacity=".45"/>
      <text x="54" y="650" fill="#fff7ef" font-size="74" font-family="serif" font-style="italic">${label}</text>
    </svg>
  `)}`;
}

const FEED_ITEMS = [
  {
    id: 7201,
    text: "chrome lace over a night market wall",
    image: svgDataUri("#17100f", "#d96f68", "chrome lace"),
    author: { username: "noirroom", displayName: "Noir Room" },
    metrics: { likes: 12, comments: 4, views: 20 },
    likedByMe: false,
    postType: "image",
  },
  {
    id: 7202,
    text: "soft static, torn poster, ember light",
    image: svgDataUri("#0b1214", "#7fbfad", "soft static"),
    author: { username: "moodwire", displayName: "Moodwire" },
    metrics: { likes: 7, comments: 2, views: 13 },
    likedByMe: true,
    postType: "image",
  },
  {
    id: 7203,
    text: "kissing-rain neon vignette",
    image: svgDataUri("#180b14", "#ffb1c3", "kiss neon"),
    author: { username: "rhinestone.club", displayName: "Rhinestone Club" },
    metrics: { likes: 18, comments: 6, views: 55 },
    likedByMe: false,
    postType: "image",
  },
];

const RELATED_ITEMS = [
  {
    id: 7301,
    image: svgDataUri("#1a0e10", "#d96f68", "rel 1"),
    caption: "linked: lace 1",
  },
  {
    id: 7302,
    image: svgDataUri("#0d0f1b", "#7fbfad", "rel 2"),
    caption: "linked: static 2",
  },
  {
    id: 7303,
    image: svgDataUri("#171019", "#ffb1c3", "rel 3"),
    caption: "linked: neon 3",
  },
];

const POST_DETAIL_RESPONSE = {
  post: {
    id: 7201,
    text: "chrome lace over a night market wall",
    author: {
      id: 12001,
      subAccId: 12001,
      username: "noirroom",
      displayName: "Noir Room",
      pfp: svgDataUri("#1a0e10", "#d96f68", "NR"),
    },
    user_profile: {
      id: 12001,
      username: "noirroom",
      displayName: "Noir Room",
      pfp: svgDataUri("#1a0e10", "#d96f68", "NR"),
    },
    media: [
      { url: svgDataUri("#17100f", "#d96f68", "media A"), type: "image" },
      { url: svgDataUri("#0d0f1b", "#7fbfad", "media B"), type: "image" },
    ],
    hashtags: ["grunge", "chrome", "moodboard"],
    metric_counts: { likes: 12, comments: 4, saves: 3, views: 20 },
    liked_by_me: false,
    created_at: "2026-05-30T08:00:00.000Z",
    verse_subaccount_id: 12001,
  },
  breakdown: {
    title: "What's going on here",
    summary: "This post reads as Grunge with hints of Y2k.",
    motifs: [
      { id: "grunge", label: "Grunge" },
      { id: "chrome", label: "Chrome" },
    ],
    boardMatches: [
      {
        id: 9102,
        label: "Late lace",
        confidence: 65,
        reason: "Shares Grunge signals - 8 saved posts",
      },
    ],
    suggestions: [
      "Best save target right now is Late lace (65% rule match).",
      "Add 1-2 descriptive hashtags on future posts for stronger matching.",
    ],
    clipEnabled: false,
  },
  related: RELATED_ITEMS,
};

const POST_DETAIL_EMPTY_RELATED = {
  ...POST_DETAIL_RESPONSE,
  post: { ...POST_DETAIL_RESPONSE.post, id: 7299 },
  related: [],
};

const POST_DETAIL_BROKEN_MEDIA = {
  post: { ...POST_DETAIL_RESPONSE.post, id: 7290, media: [] },
  related: [],
};

const BOARDS_RESPONSE = {
  boards: [
    { id: 9101, name: "Soft chaos", itemCount: 3, isPrivate: false },
    { id: 9102, name: "Late lace", itemCount: 8, isPrivate: true },
  ],
};

const COMMENTS_RESPONSE_PRELOAD = {
  comments: [
    {
      id: 4001,
      post_id: 7201,
      text: "love the lace",
      created_at: "2026-05-30T09:00:00.000Z",
      user: { username: "stargirl", name: "Star Girl", pfp: null },
    },
    {
      id: 4002,
      post_id: 7201,
      text: "vibes",
      created_at: "2026-05-30T09:05:00.000Z",
      user: { username: "moodwire", name: "Moodwire", pfp: null },
    },
  ],
};

type Phase3MockOptions = {
  postDetail?: typeof POST_DETAIL_RESPONSE | typeof POST_DETAIL_EMPTY_RELATED | typeof POST_DETAIL_BROKEN_MEDIA;
  commentsState?: "loaded" | "empty";
};

async function mockPhase3Api(page: Page, options: Phase3MockOptions = {}) {
  const calls: Array<{ method: string; path: string; body?: unknown; query?: Record<string, string> }> = [];

  const recorder = async (route: import("@playwright/test").Route, status = 200, body?: unknown) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method().toUpperCase();
    const query: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      query[key] = value;
    });
    let parsedBody: unknown = null;
    try {
      parsedBody = request.postDataJSON();
    } catch {
      parsedBody = request.postData() || null;
    }
    calls.push({ method, path, body: parsedBody, query });
    return route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body ?? { ok: true }),
    });
  };

  await page.route("**/verses/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method().toUpperCase();

    if (path.endsWith("/verses/feed") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: FEED_ITEMS, nextCursor: null }),
      });
    }

    if (path.endsWith("/verses/feed/item") && method === "GET") {
      return recorder(route, 200, options.postDetail || POST_DETAIL_RESPONSE);
    }

    if (path.endsWith("/verses/feed/event") && method === "POST") {
      return recorder(route, 200, { ok: true });
    }

    if (/\/verses\/posts\/[^/]+\/like$/i.test(path) && method === "POST") {
      return recorder(route, 200, { payload: { liked: true, like_count: 13 } });
    }

    if (/\/verses\/posts\/[^/]+\/comments$/i.test(path) && method === "GET") {
      const body = options.commentsState === "empty" ? { comments: [] } : COMMENTS_RESPONSE_PRELOAD;
      return recorder(route, 200, body);
    }

    if (/\/verses\/posts\/[^/]+\/comments$/i.test(path) && method === "POST") {
      return recorder(route, 200, { ok: true, comment: { id: 4099 } });
    }

    if (path.endsWith("/verses/boards/my-saves") && method === "GET") {
      return recorder(route, 200, { boardIds: [9101] });
    }

    if (path.endsWith("/verses/boards") && method === "GET") {
      return recorder(route, 200, BOARDS_RESPONSE);
    }

    if (/\/verses\/boards\/[^/]+\/items$/i.test(path) && method === "POST") {
      return recorder(route, 200, { added: true, postSaveCount: 4, board: { id: 9102, itemCount: 9 } });
    }

    if (/\/verses\/boards\/[^/]+\/items\/[^/]+$/i.test(path) && method === "DELETE") {
      return recorder(route, 200, { removed: true });
    }

    return route.fallback();
  });

  return calls;
}

async function gotoAestheticPhone(page: Page, surface = "feed", search = "", options: Phase3MockOptions = {}) {
  await mockAuthenticatedApi(page);
  const calls = await mockPhase3Api(page, options);
  await page.goto(`/verse/aesthetics/${surface}${search}`);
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

async function openPostFocusFromFeed(page: Page, cardIndex = 0) {
  const card = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-card"]`).nth(cardIndex);
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toBeVisible();
}

test.describe("aesthetic-phone-post-focus-phase3", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`feed card opens full-screen Post Focus at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const calls = await gotoAestheticPhone(page);

      // 6 + 7. No Main shell, Main dock, Main topbar, or tablet chrome leak.
      await expect(page.locator(".main-shell-root")).toHaveCount(0);
      await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
      await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);
      await expect(page.locator(".aest-tablet-bottom-dock")).toHaveCount(0);
      await expect(page.locator(".aest-tablet-tracker-rail")).toHaveCount(0);

      // 1. Tap a media card → opens Post Focus.
      await openPostFocusFromFeed(page, 0);

      // 5. Renders as full-screen route-like state (covers viewport).
      const focus = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`);
      const focusBox = await focus.boundingBox();
      expect(focusBox?.width).toBeGreaterThanOrEqual(viewport.width - 1);

      // 2. OPEN_POST_FOCUS path mounts the runtime-owned post focus.
      await expect(focus).toHaveAttribute("data-loading", "false", { timeout: 4000 });

      // 8. Media hero renders at phone size and is ≥40% viewport height
      //    (blueprint says ~52dvh; allow tolerance for the runtime mock).
      const hero = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-hero"]`);
      await expect(hero).toBeVisible();
      const heroBox = await hero.boundingBox();
      expect(heroBox?.height).toBeGreaterThanOrEqual(viewport.height * 0.4);

      // 9 + 10. Gallery dots render and arrows shift active media.
      const dots = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="gallery-dots"] .av-phone-postFocus__galleryDot`);
      await expect(dots).toHaveCount(2);
      await expect(dots.first()).toHaveAttribute("data-active", "true");
      await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="gallery-nav"] button[aria-label="Next media"]`).click();
      await expect(dots.nth(1)).toHaveAttribute("data-active", "true", { timeout: 4000 });

      // 14. view event fires when opening.
      await expect
        .poll(() => calls.some((call) => call.path.endsWith("/verses/feed/event") && JSON.stringify(call.body).includes('"view"')))
        .toBeTruthy();

      // 39. no horizontal overflow.
      await expectNoHorizontalOverflow(page);
    });
  }

  test("post page renders author/caption/tags/action bar and masonry related posts", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    const focus = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`);
    const scrollInfo = await focus.evaluate((node) => {
      const el = node as HTMLElement;
      return {
        overflowY: window.getComputedStyle(el).overflowY,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      };
    });
    expect(["auto", "scroll"]).toContain(scrollInfo.overflowY);
    expect(scrollInfo.scrollHeight).toBeGreaterThan(scrollInfo.clientHeight);

    const drawerOverflow = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-drawer"]`).evaluate((node) =>
      window.getComputedStyle(node as HTMLElement).overflowY
    );
    expect(drawerOverflow).not.toBe("auto");
    expect(drawerOverflow).not.toBe("scroll");

    // 16. author + caption + vibe tags + actions render.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-author"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-caption"]`)).toContainText("chrome lace");
    const tags = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-vibe-tags"] .av-phone-postFocus__vibeTag`);
    await expect(tags).toHaveCount(3);
    const actionBar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-actions"]`);
    await expect(actionBar.locator('button[data-action="like"]')).toBeVisible();
    await expect(actionBar.locator('button[data-action="comment"]')).toBeVisible();
    await expect(actionBar.locator('button[data-action="share"]')).toBeVisible();
    await expect(actionBar.locator('button[data-action="save"]')).toBeVisible();
    const tagsFollowActions = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-drawer"]`).evaluate((node) => {
      const actions = node.querySelector('[data-role="post-focus-actions"]');
      const tagRail = node.querySelector('[data-role="post-focus-vibe-tags"]');
      return Boolean(actions && tagRail && (actions.compareDocumentPosition(tagRail) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    expect(tagsFollowActions).toBeTruthy();

    // 17. related masonry renders when fixture provides items.
    const relatedCards = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="related-strip"] .av-phone-postFocus__relatedCard`);
    await expect(relatedCards).toHaveCount(3);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="related-masonry"] .av-phone-postFocus__relatedCard`)).toHaveCount(3);
    const relatedShell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-related"]`);
    const relatedStrip = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="related-strip"]`);
    await expect.poll(() => relatedShell.evaluate((node) => getComputedStyle(node).position)).toBe("sticky");
    await expect.poll(() => relatedStrip.evaluate((node) => getComputedStyle(node).overflowY)).toBe("auto");
    await expect.poll(() => relatedStrip.evaluate((node) => getComputedStyle(node).touchAction)).toContain("pan-y");
  });

  test("related post navigation stacks and back unwinds to the previous post before returning", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="related-masonry"] .av-phone-postFocus__relatedCard`).first().click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toHaveAttribute("data-post-id", "7301");
    await expect(page).toHaveURL(/postId=7301/);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-back"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toHaveAttribute("data-post-id", "7201");
    await expect(page).toHaveURL(/postId=7201/);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-back"]`).click();
    await page.waitForURL((url) => !/\/feed\/item/.test(url.pathname), { timeout: 8000 });
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-feed"]`)).toBeVisible();
  });

  test("right swipe on Post Focus returns to Explore without unwinding related-post stack", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    const focus = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`);
    await focus.dispatchEvent("pointerdown", {
      pointerType: "touch",
      clientX: 20,
      clientY: 300,
      bubbles: true,
      cancelable: true,
    });
    await focus.dispatchEvent("pointerup", {
      pointerType: "touch",
      clientX: 132,
      clientY: 312,
      bubbles: true,
      cancelable: true,
    });

    await page.waitForURL((url) => /\/verse\/aesthetics\/explore\/?$/.test(url.pathname), { timeout: 8000 });
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-explore"]`)).toBeVisible();
  });

  test("related strip renders empty state when no items returned", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed", "", { postDetail: POST_DETAIL_EMPTY_RELATED });
    await openPostFocusFromFeed(page, 0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="related-empty"]`)).toBeVisible();
  });

  test("broken/legacy media keeps the post openable", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed", "", { postDetail: POST_DETAIL_BROKEN_MEDIA });
    await openPostFocusFromFeed(page, 0);

    // 11. broken/legacy media renders fallback but post is still open.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-slide"][data-state="broken-media"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-caption"]`)).toBeVisible();
  });

  test("direct URL opens Post Focus and uses /verses/feed/item endpoint", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    // 3 + 4. Direct URL /feed/item?postId=… mounts Post Focus and
    //        fetches details from the existing /verses/feed/item endpoint.
    const calls = await gotoAestheticPhone(page, "feed/item", "?postId=7201");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toBeVisible();
    await expect
      .poll(() => calls.some((call) => call.path.endsWith("/verses/feed/item") && call.query?.postId === "7201"))
      .toBeTruthy();
  });

  test("breakdown sheet opens with rules payload and closes from backdrop or swipe", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-breakdown"]`).click();
    const sheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="breakdown-sheet"]`);
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-role="breakdown-body"]')).toContainText("This post reads as Grunge");
    await expect(sheet.locator('[data-role="breakdown-motifs"]')).toContainText("Chrome");
    await expect(sheet.locator('[data-role="breakdown-matches"]')).toContainText("Late lace");
    await expect(sheet.locator('[data-role="breakdown-matches"]')).toContainText("65%");
    await expect(sheet.locator('[data-role="breakdown-suggestions"]')).toContainText("rule match");

    await page.mouse.click(PHONE_VIEWPORTS[1].width / 2, 220);
    await expect(sheet).toHaveCount(0);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-breakdown"]`).click();
    await expect(sheet).toBeVisible();
    const gripBox = await sheet.locator('[data-role="sheet-grip"]').boundingBox();
    if (!gripBox) throw new Error("Expected breakdown sheet grip to be measurable");
    await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2 + 130);
    await page.mouse.up();
    await expect(sheet).toHaveCount(0);
  });

  test("like uses existing like endpoint and updates optimistic state", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const calls = await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    // 15. like action uses existing handler.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-actions"] button[data-action="like"]`).click();
    await expect
      .poll(() => calls.some((call) => /\/verses\/posts\/7201\/like$/i.test(call.path) && call.method === "POST"))
      .toBeTruthy();
  });

  test("comments sheet opens, scrolls internally, sends through existing endpoint, supports empty state", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const calls = await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    // 19. comment action opens comments bottom sheet.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-actions"] button[data-action="comment"]`).click();
    const sheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="comments-sheet"]`);
    await expect(sheet).toBeVisible();

    // 21. comments input font-size is 16px minimum.
    const input = sheet.locator('input[data-role="comments-input"]');
    const fontSize = await input.evaluate((node) => Number.parseFloat(window.getComputedStyle(node).fontSize || "0"));
    expect(fontSize).toBeGreaterThanOrEqual(16);

    // 20. comments scroll internally — container has overflow auto.
    const list = sheet.locator('[data-role="comments-list"]');
    const overflowY = await list.evaluate((node) => window.getComputedStyle(node).overflowY);
    expect(["auto", "scroll"]).toContain(overflowY);
    await expect(list).toHaveAttribute("data-state", "loaded", { timeout: 4000 });
    await expect(list.locator('[data-role="comment-row"]')).toHaveCount(2);

    // 23. submitting comment posts to existing endpoint.
    await input.fill("first phone comment");
    await sheet.locator('button[data-role="comments-send"]').click();
    await expect
      .poll(() => calls.some((call) => /\/verses\/posts\/7201\/comments$/i.test(call.path) && call.method === "POST" && JSON.stringify(call.body).includes("first phone comment")))
      .toBeTruthy();

    // 24. comments empty state.
    await page.evaluate(() => window.history.back());
    await page.waitForLoadState("networkidle");
    await gotoAestheticPhone(page, "feed", "", { commentsState: "empty" });
    await openPostFocusFromFeed(page, 0);
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-actions"] button[data-action="comment"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="comments-empty"]`)).toBeVisible();
  });

  test("keyboard inset hides tab bar while comments composer is open", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    // 22. Tab bar already hidden because Post Focus full-screen route is
    //     active. Open comments + simulate keyboard rise and verify the
    //     bar stays hidden.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-actions"] button[data-action="comment"]`).click();
    await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      root?.style.setProperty("--mobile-keyboard-inset", "320px");
      window.dispatchEvent(new Event("resize"));
      window.visualViewport?.dispatchEvent(new Event("resize"));
    }, PHONE_ROOT_SELECTOR);
    await expect(tabbar).toHaveAttribute("data-hidden", "true");
  });

  test("save sheet opens, fetches boards, fires POST and DELETE, surfaces saved/unsaved state", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const calls = await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    // 26. save action opens save sheet.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-actions"] button[data-action="save"]`).click();
    const sheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="save-sheet"]`);
    await expect(sheet).toBeVisible();

    // 27. fetches my boards.
    await expect.poll(() => calls.some((call) => call.path.endsWith("/verses/boards") && call.method === "GET")).toBeTruthy();

    // 29. saved/unsaved state renders.
    const rows = sheet.locator('[data-role="save-list"] .av-phone-postFocus__boardBtn');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveAttribute("data-saved", "true"); // 9101 saved per fixture
    await expect(rows.nth(1)).toHaveAttribute("data-saved", "false");

    // 28. save/unsave fires existing endpoints.
    await rows.nth(1).click();
    await expect
      .poll(() => calls.some((call) => /\/verses\/boards\/9102\/items$/i.test(call.path) && call.method === "POST"))
      .toBeTruthy();

    await rows.nth(0).click();
    await expect
      .poll(() => calls.some((call) => /\/verses\/boards\/9101\/items\/7201$/i.test(call.path) && call.method === "DELETE"))
      .toBeTruthy();
  });

  test("post actions sheet opens with role-appropriate items and hides destructive owner action for non-owners", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    // 31. post actions / more button opens action sheet.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-more"]`).click();
    const sheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="actions-sheet"]`);
    await expect(sheet).toBeVisible();

    // 32. non-owner does NOT see owner-only destructive actions.
    await expect(sheet.locator('button[data-action="owner-delete"]')).toHaveCount(0);
    // Non-owner sees share, copy link, save shortcut, hide, report.
    await expect(sheet.locator('button[data-action="share"]')).toBeVisible();
    await expect(sheet.locator('button[data-action="copy-link"]')).toBeVisible();
    await expect(sheet.locator('button[data-action="hide"]')).toBeVisible();
    await expect(sheet.locator('button[data-action="report"]')).toBeVisible();
  });

  test("gallery and immersive viewer honor rapid two-way targets without skipped presses", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const carouselDetail = {
      ...POST_DETAIL_RESPONSE,
      post: {
        ...POST_DETAIL_RESPONSE.post,
        media: [
          ...POST_DETAIL_RESPONSE.post.media,
          { url: svgDataUri("#161008", "#d6b56a", "media C"), type: "image" },
          { url: svgDataUri("#091411", "#7fbfad", "media D"), type: "image" },
        ],
      },
    };
    await gotoAestheticPhone(page, "feed", "", { postDetail: carouselDetail });
    await openPostFocusFromFeed(page, 0);

    const dots = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="gallery-dots"] .av-phone-postFocus__galleryDot`);
    await expect(dots).toHaveCount(4);
    const next = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="gallery-nav"] button[aria-label="Next media"]`);
    await next.evaluate((node) => {
      (node as HTMLButtonElement).click();
      (node as HTMLButtonElement).click();
      (node as HTMLButtonElement).click();
    });
    await expect(dots.nth(3)).toHaveAttribute("data-active", "true");

    const previous = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="gallery-nav"] button[aria-label="Previous media"]`);
    await previous.evaluate((node) => {
      (node as HTMLButtonElement).click();
      (node as HTMLButtonElement).click();
    });
    await expect(dots.nth(1)).toHaveAttribute("data-active", "true");

    await dots.nth(2).click();
    await expect(dots.nth(2)).toHaveAttribute("aria-current", "true");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-expand"]`).click();
    const viewer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="immersive-viewer"]`);
    await expect(viewer).toBeVisible();
    const viewerNext = viewer.locator('button[aria-label="Next"]');
    await viewerNext.click();
    await expect(viewer.locator('[data-role="viewer-counter"]')).toHaveText("4/4");
    const viewerPrevious = viewer.locator('button[aria-label="Previous"]');
    await viewerPrevious.evaluate((node) => {
      (node as HTMLButtonElement).click();
      (node as HTMLButtonElement).click();
      (node as HTMLButtonElement).click();
    });
    await expect(viewer.locator('[data-role="viewer-counter"]')).toHaveText("1/4");
  });

  test("portaled Post Focus sheets contain internal clicks and restore focus after top-layer Escape", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page);
    await openPostFocusFromFeed(page, 0);

    const trigger = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-actions"] button[data-action="comment"]`);
    await trigger.click();
    const sheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="comments-sheet"]`);
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("data-av-sheet-owner", "aesthetic-phone-runtime");
    await expect(sheet).toHaveAttribute("data-top-layer", "true");
    await expect(sheet.locator('[data-role="sheet-body"]')).toBeVisible();

    const input = sheet.locator('[data-role="comments-input"]');
    await input.click();
    await input.fill("the sheet remains open");
    await expect(sheet).toBeVisible();
    await expect(input).toHaveValue("the sheet remains open");
    expect(await sheet.evaluate((node) => node.contains(document.activeElement))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toBeVisible();
  });

  test("back button closes top layer first: actions → viewer → post focus → feed with scroll restoration", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const calls = await gotoAestheticPhone(page);

    // Force the scroll container scrollHeight to exceed clientHeight.
    // Use a style on the feed root instead of injecting a child node, because
    // React may reconcile manual DOM children away during route-state updates.
    const content = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-content"]`);
    await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      const contentEl = root?.querySelector('[data-role="phone-content"]') as HTMLElement | null;
      if (!contentEl) return;
      const feed = contentEl.querySelector('[data-role="phone-feed"]') as HTMLElement | null;
      if (!feed) return;
      feed.style.paddingTop = "2400px";
    }, PHONE_ROOT_SELECTOR);
    await page.waitForTimeout(200);
    const beforeSet = await content.evaluate((node) => ({
      scrollHeight: (node as HTMLElement).scrollHeight,
      clientHeight: (node as HTMLElement).clientHeight,
      overflowY: window.getComputedStyle(node as HTMLElement).overflowY,
    }));
    expect(beforeSet.scrollHeight).toBeGreaterThan(beforeSet.clientHeight);
    await content.evaluate((node) => {
      (node as HTMLElement).scrollTop = 240;
    });
    const initialScroll = await content.evaluate((node) => (node as HTMLElement).scrollTop);
    expect(initialScroll, `scrollHeight=${beforeSet.scrollHeight} clientHeight=${beforeSet.clientHeight} overflowY=${beforeSet.overflowY}`).toBeGreaterThan(150);

    await openPostFocusFromFeed(page, 0);

    // 31. open actions sheet, then back closes the sheet (not Post Focus).
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-more"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="actions-sheet"]`)).toBeVisible();
    // Escape unwinds the top sheet first.
    await page.keyboard.press("Escape");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="actions-sheet"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toBeVisible();

    // 37 + 38. open + close immersive viewer.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-slide"]`).first().click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="immersive-viewer"]`)).toBeVisible();
    // Metadata drawer is visually obscured — focus marked viewer-open.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toHaveAttribute("data-viewer-open", "true");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="immersive-viewer"] [data-role="viewer-close"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="immersive-viewer"]`)).toHaveCount(0);

    // 12 + 13 + 36. Back button closes Post Focus and returns to Feed
    //               with scroll position restored.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="post-focus-back"]`).click();
    await page.waitForURL((url) => !/\/feed\/item/.test(url.pathname), { timeout: 8000 });
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-feed"]`)).toBeVisible();
    await expect
      .poll(async () => {
        return await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-content"]`).evaluate(
          (node) => (node as HTMLElement).scrollTop || 0
        );
      })
      .toBeGreaterThan(150);
  });

  test("desktop and tablet-range Aesthetic paths do not mount the phone shell or phone post focus", async ({ page }) => {
    // 40 + 41. Tablet / desktop regression.
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockPhase3Api(page);
    await page.goto("/verse/aesthetics/feed/item?postId=7201");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-post-focus"]')).toHaveCount(0);

    await page.setViewportSize({ width: 900, height: 1200 });
    await page.goto("/verse/aesthetics/feed/item?postId=7201");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-post-focus"]')).toHaveCount(0);
  });
});
