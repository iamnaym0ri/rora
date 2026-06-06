// AESTHETIC PHONE — Phase 6 visual/contract coverage for Profile + Boards
// + Activity + Tracker + Settings. Uses existing /verses endpoints only.

import { expect, test, Page, Route } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const PHONE_ROOT_SELECTOR =
  '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

function image(label: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1100">
      <rect width="900" height="1100" fill="#20110f" />
      <rect x="90" y="100" width="720" height="860" rx="44" fill="#f0a18a" opacity=".42" />
      <text x="450" y="570" text-anchor="middle" fill="#efe6d8" font-size="86" font-family="Arial">${label}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const SELF_ID = "9001";
const OTHER_ID = "sub-200";
const PRIVATE_ID = "sub-private";

const POSTS = [
  {
    id: "701",
    caption: "profile grid post",
    media: [{ url: image("P1"), type: "image" }],
    author: { id: SELF_ID, username: "visual_user", name: "Visual User" },
    metrics: { likeCount: 4, commentCount: 2 },
  },
  {
    id: "702",
    caption: "second grid post",
    media: [{ url: image("P2"), type: "image" }],
    author: { id: SELF_ID, username: "visual_user", name: "Visual User" },
    metrics: { likeCount: 2, commentCount: 0 },
  },
  {
    id: "703",
    caption: "third grid post",
    media: [{ url: image("P3"), type: "image" }],
    author: { id: SELF_ID, username: "visual_user", name: "Visual User" },
    metrics: { likeCount: 1, commentCount: 1 },
  },
];

const EDIT_POST_DETAIL = {
  post: {
    id: "701",
    caption: "profile grid post",
    text: "profile grid post",
    visibility: "public",
    contentWarning: false,
    vibeTags: ["profile", "grid"],
    primaryAesthetic: "grunge",
    media: [
      {
        id: "profile-media-701",
        url: image("P1"),
        type: "image",
        kind: "image",
        isCover: true,
        name: "profile-grid-post.jpg",
        size: 7010,
      },
    ],
    author: { id: SELF_ID, username: "visual_user", name: "Visual User" },
  },
};

const BOARDS = [
  {
    id: "board-1",
    name: "Noir references",
    description: "saved studies",
    isPrivate: false,
    displayImageUrl: image("COVER"),
    itemCount: 4,
    items: [
      { id: "bi-1", postId: "701", media: [{ url: image("B1"), type: "image" }] },
      { id: "bi-2", postId: "702", media: [{ url: image("B2"), type: "image" }] },
      { id: "bi-3", postId: "703", media: [{ url: image("B3"), type: "image" }] },
      { id: "bi-4", postId: "704", media: [{ url: image("B4"), type: "image" }] },
    ],
  },
  {
    id: "board-2",
    name: "Soft archive",
    description: "",
    isPrivate: true,
    itemCount: 3,
    items: [
      { id: "bi-5", postId: "702", media: [{ url: image("B5"), type: "image" }] },
      { id: "bi-6", postId: "703", media: [{ url: image("B6"), type: "image" }] },
      { id: "bi-7", postId: "704", media: [{ url: image("B7"), type: "image" }] },
    ],
  },
  {
    id: "board-3",
    name: "Single pull",
    description: "",
    isPrivate: false,
    itemCount: 1,
    items: [{ id: "bi-8", postId: "703", media: [{ url: image("B8"), type: "image" }] }],
  },
  {
    id: "board-4",
    name: "Empty board",
    description: "",
    isPrivate: false,
    itemCount: 0,
    items: [],
  },
];

const SAVED_POSTS = [
  {
    id: "801",
    caption: "saved noir study",
    media: [{ url: image("S1"), type: "image" }],
    boardTitle: "Noir references",
    author: { id: OTHER_ID, username: "aurora", name: "Aurora" },
  },
  {
    id: "802",
    caption: "saved soft archive",
    media: [{ url: image("S2"), type: "image" }],
    boardTitle: "Soft archive",
    author: { id: OTHER_ID, username: "aurora", name: "Aurora" },
  },
];

const ACTIVITY = [
  {
    id: "act-request",
    activity_type: "follow_request",
    is_read: false,
    created_at: "2026-06-02T12:00:00.000Z",
    payload: {
      requesterSubAccId: OTHER_ID,
      actor: { id: OTHER_ID, username: "aurora", name: "Aurora" },
    },
  },
  {
    id: "act-like",
    activity_type: "like_post",
    is_read: false,
    created_at: "2026-06-02T11:00:00.000Z",
    payload: {
      postId: "701",
      actors: [{ id: OTHER_ID, username: "aurora", name: "Aurora" }],
      post: POSTS[0],
    },
  },
  {
    id: "act-follow",
    activity_type: "follow",
    is_read: true,
    created_at: "2026-06-01T11:00:00.000Z",
    payload: {
      subAccId: OTHER_ID,
      actor: { id: OTHER_ID, username: "aurora", name: "Aurora" },
    },
  },
  {
    id: "act-private",
    activity_type: "follow",
    is_read: true,
    created_at: "2026-06-01T10:00:00.000Z",
    payload: {
      subAccId: PRIVATE_ID,
      actor: { id: PRIVATE_ID, username: "locked", name: "Locked" },
    },
  },
];

type MockResult = {
  calls: Array<{ method: string; path: string; body?: unknown; query: Record<string, string> }>;
};

async function mockPhase6Api(page: Page): Promise<MockResult> {
  const calls: MockResult["calls"] = [];

  const record = async (route: Route, status: number, body: unknown) => {
    const request = route.request();
    const url = new URL(request.url());
    const query: Record<string, string> = {};
    url.searchParams.forEach((value, key) => { query[key] = value; });
    let parsedBody: unknown = null;
    try {
      parsedBody = request.postDataJSON();
    } catch {
      parsedBody = request.postData() || null;
    }
    calls.push({ method: request.method().toUpperCase(), path: url.pathname, body: parsedBody, query });
    return route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  };

  await page.route("**/verses/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!path.startsWith("/verses/")) return route.fallback();

    if (path.includes("/verses/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: 501 }) });
    }

    if (path.includes("/verses/enter/")) {
      const routePayload = { id: 501, layout: {}, regions: {}, features: [] };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verse: {
            id: 501,
            key: "aesthetics",
            routes: {
              feed: routePayload,
              explore: routePayload,
              messages: routePayload,
              profile: routePayload,
              activity: routePayload,
              settings: routePayload,
            },
            rooms: [],
          },
          subAcc: {
            id: SELF_ID,
            versetype: "aesthetics",
            username: "visual_user",
            profiledata: { username: "visual_user", name: "Visual User", bio: "curates texture", pfp: image("AV"), banner: image("BAN") },
            acc_settings: { followers_count: 12, following_count: 8 },
          },
        }),
      });
    }

    if (path.endsWith("/verses/activity/unread-count")) return record(route, 200, { ok: true, unread: 3 });
    if (path.endsWith("/verses/activity") && method === "GET") return record(route, 200, { ok: true, items: ACTIVITY });
    if (path.endsWith("/verses/activity/read") && method === "POST") return record(route, 200, { ok: true, updated: 1 });
    if (path.endsWith("/verses/activity/read-all") && method === "POST") return record(route, 200, { ok: true, updated: 3 });
    if (path.endsWith("/verses/activity/unread") && method === "POST") return record(route, 200, { ok: true, updated: 1 });
    if (path.endsWith("/verses/activity/delete") && method === "POST") return record(route, 200, { ok: true, deleted: 1 });
    if (path.endsWith("/verses/users/follow/request/respond") && method === "POST") return record(route, 200, { ok: true });

    const savedMatch = path.match(/\/verses\/users\/subacc\/([^/]+)\/saved$/);
    if (savedMatch && method === "GET") {
      if (savedMatch[1] === PRIVATE_ID) return record(route, 403, { error: "Account is private" });
      return record(route, 200, { ok: true, savedPosts: SAVED_POSTS });
    }

    const postsMatch = path.match(/\/verses\/users\/subacc\/([^/]+)\/posts$/);
    if (postsMatch && method === "GET") {
      if (postsMatch[1] === PRIVATE_ID) return record(route, 403, { error: "Account is private" });
      return record(route, 200, { ok: true, posts: POSTS });
    }

    const profileMatch = path.match(/\/verses\/users\/subacc\/([^/]+)$/);
    if (profileMatch && method === "GET") {
      const id = profileMatch[1];
      if (id === PRIVATE_ID) {
        return record(route, 200, {
          me: { id: SELF_ID },
          user: {
            id,
            profiledata: { username: "locked", name: "Locked" },
            acc_settings: { followers_count: 1, following_count: 1 },
            privacy: { accountPrivate: true, canViewPrivateContent: false, canViewCanvas: false, requestPendingOutgoing: true },
          },
          isFollowing: false,
          requestPendingOutgoing: true,
        });
      }
      const isOther = id === OTHER_ID;
      return record(route, 200, {
        me: { id: SELF_ID },
        user: {
          id,
          profiledata: {
            username: isOther ? "aurora" : "visual_user",
            name: isOther ? "Aurora" : "Visual User",
            bio: isOther ? "gloss archive" : "curates texture",
            pfp: image(isOther ? "AU" : "AV"),
            banner: image(isOther ? "AUR" : "BAN"),
          },
          acc_settings: { followers_count: isOther ? 33 : 12, following_count: isOther ? 7 : 8 },
          privacy: { accountPrivate: false, canViewPrivateContent: true, canViewCanvas: true },
        },
        isFollowing: false,
        requestPendingOutgoing: false,
        dmThreadId: null,
      });
    }

    if (path.endsWith("/verses/users/follow/toggle") && method === "POST") {
      return record(route, 200, { ok: true, isFollowing: true, requestPending: false, me: { acc_settings: { following_count: 9 } } });
    }

    if (path.endsWith("/verses/dm/thread") && method === "POST") {
      return record(route, 200, { ok: true, thread: { id: "dm-created" } });
    }
    if (path.endsWith("/verses/dm/messages") && method === "GET") {
      return record(route, 200, { ok: true, messages: [], thread: { id: "dm-created", title: "Aurora", isGroup: false } });
    }
    if (path.endsWith("/verses/dm/read") && method === "POST") return record(route, 200, { ok: true });
    if (path.endsWith("/verses/dm/threads") && method === "GET") return record(route, 200, { threads: [] });

    if (path.endsWith("/verses/boards") && method === "GET") return record(route, 200, { ok: true, boards: BOARDS });
    if (path.endsWith("/verses/boards") && method === "POST") return record(route, 201, { ok: true, board: { ...BOARDS[0], id: "board-created", name: "Created board" } });
    const boardMatch = path.match(/\/verses\/boards\/([^/]+)$/);
    if (boardMatch && method === "GET") {
      const board = BOARDS.find((row) => row.id === boardMatch[1]) || BOARDS[0];
      return record(route, 200, { ok: true, board });
    }
    if (boardMatch && method === "PATCH") return record(route, 200, { ok: true, board: { ...BOARDS[0], name: "Edited board" } });
    if (boardMatch && method === "DELETE") return record(route, 200, { ok: true });

    if (path.endsWith("/verses/aesthetic/tracker") && method === "GET") {
      return record(route, 200, {
        ok: true,
        tracker: {
          status: "forming",
          summary: { quickSignal: { confidence: 0.42, distinctiveness: 0.58, latelyConfidence: 0.34, evolutionStatus: "forming" } },
          snapshot: {
            status: "forming",
            identity: { label: "Noir Soft", confidence: 0.42, topAesthetics: [{ id: "noir", label: "Noir" }, { id: "softgirl", label: "Soft Girl" }] },
            layers: {
              core: { status: "forming", identity: { label: "Noir Soft", confidence: 0.42 }, signals: { distinctiveness: 0.58, evolutionStatus: "forming" } },
              lately: { status: "forming", identity: { label: "Gloss", confidence: 0.34 }, signals: {} },
              relationship: { alignment: 0.66 },
            },
          },
          details: { sections: { yourAesthetic: { core: { confidence: 0.42, distinctiveness: 0.58 }, lately: { confidence: 0.34 } } } },
        },
      });
    }
    if (path.endsWith("/verses/aesthetic/tracker/refresh") && method === "POST") {
      return record(route, 200, { ok: true, tracker: { status: "forming", summary: {}, snapshot: null } });
    }

    if (path.endsWith("/verses/settings") && method === "GET") {
      return record(route, 200, {
        ok: true,
        settings: {
          profile: { username: "visual_user", displayName: "Visual User", bio: "curates texture", banner: image("SB"), pfp: image("SP") },
          privacy: { accountPrivate: false, allowDMs: "followers", allowFollows: true, profileVisibility: "everyone" },
          notifications: { likes: true, comments: true, follows: true, dms: true },
        },
      });
    }
    if (path.endsWith("/verses/settings") && method === "PATCH") return record(route, 200, { ok: true, settings: {} });
    if (path.endsWith("/verses/settings/profile-media") && method === "POST") return record(route, 200, { ok: true, kind: "pfp", url: image("UP") });

    if (path.endsWith("/verses/feed/item") && method === "GET") return record(route, 200, { ok: true, post: POSTS[0], related: [] });
    if (path.endsWith("/verses/feed") && method === "GET") return record(route, 200, { ok: true, items: POSTS, nextCursor: null });
    if (path.endsWith("/verses/aesthetic/posts/get") && method === "GET") return record(route, 200, EDIT_POST_DETAIL);
    if (path.endsWith("/verses/aesthetic/posts/update") && method === "POST") return record(route, 200, { ok: true, postId: "701", post: EDIT_POST_DETAIL.post });
    if (path.includes("/verses/posts/") && method === "POST") return record(route, 200, { ok: true });
    if (path.includes("/verses/posts/") && method === "GET") return record(route, 200, { ok: true, comments: [] });

    if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") return record(route, 200, { ok: true });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });

  return { calls };
}

async function gotoAestheticPhone(page: Page, surface = "profile") {
  await mockAuthenticatedApi(page);
  const mock = await mockPhase6Api(page);
  await page.goto(`/verse/aesthetics/${surface}`);
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  return mock;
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

test.describe("aesthetic-phone-you-phase6", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`profile route renders real You profile at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoAestheticPhone(page, "profile");

      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-tab-body"][data-tab="you"]`)).toHaveCount(0);
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-collage-banner"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-avatar-overlap"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-stats"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-quick-rail"] [data-rail]`)).toHaveCount(4);
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-tabs"] button`)).toHaveCount(3);

      const columns = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-posts-grid"]`).evaluate((node) => {
        return window.getComputedStyle(node as HTMLElement).gridTemplateColumns.split(" ").filter(Boolean).length;
      });
      expect(columns).toBe(3);
      await expectNoHorizontalOverflow(page);
    });
  }

  test("Profile saved tab renders saved posts from the profile saved endpoint", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "profile");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-tabs"] button`, { hasText: "Saved" }).click();

    const savedGrid = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-saved-grid"]`);
    await expect(savedGrid).toBeVisible();
    await expect(savedGrid.locator("button")).toHaveCount(SAVED_POSTS.length);
    await expect(savedGrid.locator("button").first()).toContainText("Noir references");
    await expect.poll(() =>
      mock.calls.some((call) => call.method === "GET" && call.path.endsWith("/verses/users/subacc/9001/saved"))
    ).toBeTruthy();
  });

  test("Boards quick rail opens list, detail, create/edit controls, and item post focus", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "profile");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-tabs"] button`, { hasText: "Boards" }).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-boards-grid"] .av-phone-board-card`)).toHaveCount(4);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-boards-grid"] .av-phone-board-card__covers`).first()).toHaveAttribute("data-cover-mode", "explicit");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-quick-rail"] [data-rail="boards"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-boards"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "true");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-boards-grid"] .av-phone-board-card`)).toHaveCount(4);
    const boardCovers = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-boards-grid"] .av-phone-board-card__covers`).evaluateAll((nodes) =>
      nodes.map((node) => ({
        mode: node.getAttribute("data-cover-mode"),
        count: node.getAttribute("data-cover-count"),
        images: node.querySelectorAll("img").length,
      }))
    );
    expect(boardCovers).toEqual([
      { mode: "explicit", count: "1", images: 1 },
      { mode: "grid", count: "3", images: 3 },
      { mode: "single", count: "1", images: 1 },
      { mode: "empty", count: "0", images: 0 },
    ]);
    await expect.poll(() => mock.calls.some((call) => call.method === "GET" && call.path.endsWith("/verses/boards"))).toBeTruthy();

    await page.locator(`${PHONE_ROOT_SELECTOR} [aria-label="Create board"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-form-sheet"]`)).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-form-sheet"] input:not([type="file"])`).first().fill("Phase board");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-form-sheet"] button`, { hasText: "Save board" }).click();
    await expect.poll(() => mock.calls.some((call) => call.method === "POST" && call.path.endsWith("/verses/boards"))).toBeTruthy();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-detail"]`)).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-detail"] [aria-label="Back to boards"]`).click();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-boards-grid"] .av-phone-board-card`).first().click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-detail"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-masonry"] button`)).toHaveCount(4);
    await page.locator(`${PHONE_ROOT_SELECTOR} [aria-label="Board actions"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-sheet"] button`, { hasText: "Edit board" }).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-form-sheet"] input:not([type="file"])`).first().fill("Edited board");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-form-sheet"] button`, { hasText: "Save board" }).click();
    await expect.poll(() => mock.calls.some((call) => call.method === "PATCH" && call.path.includes("/verses/boards/"))).toBeTruthy();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-board-masonry"] button`).first().click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toBeVisible();
  });

  test("Profile grid edit opens Composer edit mode and saves through update endpoint", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "profile");

    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-posts-grid"]`)).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-posts-grid"] [aria-label="Edit post"]`).first().click();

    const composer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`);
    await expect(composer).toBeVisible();
    await expect(page).toHaveURL(/\/verse\/aesthetics\/compose/);
    await expect.poll(() =>
      mock.calls.some((call) => call.method === "GET" && call.path.endsWith("/verses/aesthetic/posts/get") && call.query.postId === "701")
    ).toBeTruthy();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-publish"]`)).toContainText("Save");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-caption"]`)).toHaveValue("profile grid post");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-caption"]`).fill("profile grid post edited");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="composer-publish"]`).click();
    await expect.poll(() =>
      mock.calls.some((call) => call.method === "POST" && call.path.endsWith("/verses/aesthetic/posts/update"))
    ).toBeTruthy();
    const updateCall = mock.calls.find((call) => call.method === "POST" && call.path.endsWith("/verses/aesthetic/posts/update"));
    expect(String(updateCall?.body || "")).toContain('"postId":"701"');
    expect(String(updateCall?.body || "")).toContain("profile grid post edited");
  });

  test("Activity route opens full-screen, shows badge data, requests, selection, and profile stack", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "activity");

    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-activity"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-slot="activity"] .av-phone-topbar__badge`)).toContainText("3");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="activity-follow-requests"]`)).toBeVisible();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="activity-follow-requests"] button`, { hasText: "Accept" }).click();
    await expect.poll(() =>
      mock.calls.some((call) => call.path.endsWith("/verses/users/follow/request/respond") && JSON.stringify(call.body).includes("accept"))
    ).toBeTruthy();

    await page.locator(`${PHONE_ROOT_SELECTOR} [aria-label="Select activity"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-activity-row`).first().click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="activity-selection-bar"] button`, { hasText: "Unread" }).click();
    await expect.poll(() => mock.calls.some((call) => call.path.endsWith("/verses/activity/unread"))).toBeTruthy();

    await page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-activity-row`).nth(1).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"]`)).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"] button`, { hasText: "Follow" }).click();
    await expect.poll(() => mock.calls.some((call) => call.path.endsWith("/verses/users/follow/toggle"))).toBeTruthy();
  });

  test("Other-user profile message creates DM thread and lands in Phase 5 detail", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "activity");

    await page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-activity-row`).nth(1).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"]`)).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"] button`, { hasText: "Message" }).click();
    await expect.poll(() => mock.calls.some((call) => call.path.endsWith("/verses/dm/thread"))).toBeTruthy();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-detail"]`)).toBeVisible();
  });

  test("Tracker quick rail renders status hero, section tabs, signals, chips, share, and refresh", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "profile");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-quick-rail"] [data-rail="tracker"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-tracker"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tracker-status-hero"]`)).toContainText("core aesthetic is still forming");
    // Second pass: the phone tracker now mirrors desktop with four sections.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-tracker__tab`)).toHaveCount(4);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tracker-signals"]`)).toContainText("Trust");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tracker-signals"]`)).toContainText("Uniqueness");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tracker-taste-chips"]`)).toContainText("Noir");
    // Section switching: Timeline tab swaps the active section body in place.
    await page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-tracker__tab`, { hasText: "Timeline" }).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role^="tracker-timeline-"]`).first()).toBeVisible();
    // All-UIs share entry point.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [aria-label="Share tracker"]`)).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [aria-label="Refresh tracker"]`).click();
    await expect.poll(() => mock.calls.some((call) => call.path.endsWith("/verses/aesthetic/tracker/refresh"))).toBeTruthy();
  });

  test("Settings quick rail renders grouped rows, 16px controls, dirty save/discard, and PATCH", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "profile");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-quick-rail"] [data-rail="settings"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-settings"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="settings-identity"]`)).toBeVisible();
    const settingsOverflow = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-settings"]`).evaluate((node) => {
      const settings = node as HTMLElement;
      const body = settings.querySelector(".av-phone-settings__body") as HTMLElement | null;
      const tabs = settings.querySelector(".av-phone-settings__tabs") as HTMLElement | null;
      return {
        settingsClientWidth: settings.clientWidth,
        settingsScrollWidth: settings.scrollWidth,
        bodyClientWidth: body?.clientWidth || 0,
        bodyScrollWidth: body?.scrollWidth || 0,
        tabsClientWidth: tabs?.clientWidth || 0,
        tabsScrollWidth: tabs?.scrollWidth || 0,
        tabsOverflowX: tabs ? window.getComputedStyle(tabs).overflowX : "",
      };
    });
    expect(settingsOverflow.settingsScrollWidth).toBeLessThanOrEqual(settingsOverflow.settingsClientWidth + 1);
    expect(settingsOverflow.bodyScrollWidth).toBeLessThanOrEqual(settingsOverflow.bodyClientWidth + 1);
    expect(settingsOverflow.tabsScrollWidth).toBeGreaterThan(settingsOverflow.tabsClientWidth);
    expect(["auto", "scroll"]).toContain(settingsOverflow.tabsOverflowX);

    const fontSizes = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-settings"] input:not([type="file"]), ${PHONE_ROOT_SELECTOR} [data-role="phone-settings"] textarea, ${PHONE_ROOT_SELECTOR} [data-role="phone-settings"] select`).evaluateAll((nodes) =>
      nodes.map((node) => Number.parseFloat(window.getComputedStyle(node as HTMLElement).fontSize || "0"))
    );
    expect(fontSizes.every((size) => size >= 16)).toBeTruthy();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-settings"] input:not([type="file"]):not([type="checkbox"])`).first().fill("visual_user_2");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="settings-dirty-bar"]`)).toBeVisible();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="settings-dirty-bar"] button`, { hasText: "Save" }).click();
    await expect.poll(() => mock.calls.some((call) => call.method === "PATCH" && call.path.endsWith("/verses/settings"))).toBeTruthy();
  });

  test("Private/restricted profile state renders without content leak", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "activity");

    await page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-activity-row`).nth(2).click();
    const profile = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"]`);
    await expect(profile).toBeVisible();
    await expect(profile.locator('[data-role="profile-private-state"]')).toBeVisible();
    await expect(profile.locator('[data-role="profile-posts-grid"]')).toHaveCount(0);
    await expect(profile.locator('[data-role="profile-saved-grid"]')).toHaveCount(0);
  });
});
