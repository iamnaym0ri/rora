// AESTHETIC PHONE — Phase 8A visual polish regression coverage.
// Locks in the changes from `docs/parking3.md`:
//   1. Near-black neutral color token base (no brown/sepia dominance).
//   2. Every icon-bearing button renders a non-zero-width svg child.
//   3. Explore discovery cards do not collapse below readable width.
//   4. Chat composer attach/send controls render visible glyphs.
//   5. Topbar icon trio is visible on dark glass at 360/390/430.
//   6. No horizontal overflow / no Phase X marker text leaks.
//
// Scope: Aesthetic phone runtime only. No backend / payload assertions.

import { expect, test, Page, Route } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady, stabilizeForScreenshot } from "./helpers";

const PHONE_ROOT_SELECTOR = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

function profileImage(label: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1100">
      <rect width="900" height="1100" fill="#050506" />
      <rect x="90" y="120" width="720" height="760" rx="42" fill="#f0a18a" opacity=".34" />
      <text x="450" y="575" text-anchor="middle" fill="#efe6d8" font-size="96" font-family="Arial">${label}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const PROFILE_POSTS = [
  {
    id: "profile-post-1",
    caption: "first profile post",
    text: "first profile post",
    media: [
      { url: profileImage("P1A"), type: "image" },
      { url: profileImage("P1B"), type: "image" },
    ],
    likeCount: 32,
    commentCount: 2,
    saveCount: 5,
    createdAt: "2026-06-03T12:00:00.000Z",
  },
  {
    id: "profile-post-2",
    caption: "second profile post",
    media: [{ url: profileImage("P2"), type: "image" }],
    likeCount: 9,
    commentCount: 0,
    saveCount: 1,
  },
  {
    id: "profile-post-3",
    caption: "third profile post",
    media: [{ url: profileImage("P3"), type: "image" }],
    likeCount: 4,
    commentCount: 1,
    saveCount: 0,
  },
];

const PROFILE_BOARDS = [
  {
    id: "board-1",
    name: "Noir references",
    itemCount: 2,
    items: [
      { postId: "profile-post-1", media: [{ url: profileImage("S1"), type: "image" }] },
      { postId: "profile-post-2", media: [{ url: profileImage("S2"), type: "image" }] },
    ],
  },
  {
    id: "board-2",
    name: "Soft archive",
    itemCount: 1,
    items: [{ postId: "profile-post-3", media: [{ url: profileImage("S3"), type: "image" }] }],
  },
];

const ACTIVITY_ITEMS = [
  {
    id: "activity-post-open",
    activity_type: "like_post",
    is_read: false,
    created_at: "2026-06-03T12:00:00.000Z",
    payload: {
      postId: "feed-post-1",
      actors: [{ id: "actor-1", username: "aurora", name: "Aurora", pfp: profileImage("AU") }],
      post: PROFILE_POSTS[0],
    },
  },
];

const RELATED_POSTS = [
  { id: "related-1", image: profileImage("R1"), caption: "related one" },
  { id: "related-2", image: profileImage("R2"), caption: "related two" },
  { id: "related-3", image: profileImage("R3"), caption: "related three" },
  { id: "related-4", image: profileImage("R4"), caption: "related four" },
];

const DM_THREADS = [
  {
    id: "thread-lucy",
    lastMessageText: "Testing testing",
    lastMessageAt: new Date(Date.now() - 12 * 60_000).toISOString(),
    unreadCount: 1,
    other: {
      id: 9102,
      presence: { status: "idle", lastActiveAt: new Date(Date.now() - 9 * 60_000).toISOString() },
      profiledata: {
        name: "lucy",
        username: "lucy",
        pfp: profileImage("LU"),
      },
    },
  },
];

const DM_MESSAGES = [
  {
    id: "dm-0",
    sender_subaccount_id: 9102,
    content: "",
    created_at: new Date(Date.now() - 26 * 3_600_000).toISOString(),
    sender: { id: 9102, profiledata: { name: "lucy", username: "lucy", pfp: profileImage("LU") } },
    attachments: [
      { name: "mood.png", type: "image/png", url: profileImage("IMG") },
      { name: "notes.pdf", type: "application/pdf", url: "" },
    ],
  },
  {
    id: "dm-1",
    sender_subaccount_id: 9102,
    content: "Yow!",
    created_at: new Date(Date.now() - 18 * 60_000).toISOString(),
    sender: { id: 9102, profiledata: { name: "lucy", username: "lucy", pfp: profileImage("LU") } },
  },
  {
    id: "dm-2",
    sender_subaccount_id: 9001,
    content: "Hello motherr",
    created_at: new Date(Date.now() - 12 * 60_000).toISOString(),
    profiledata: { name: "missMakim4", username: "missMakim4", pfp: profileImage("ME") },
  },
];

async function gotoAestheticPhone(page: Page, surface: string = "feed") {
  await mockAuthenticatedApi(page);
  await page.goto(`/verse/aesthetics/${surface}`);
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await stabilizeForScreenshot(page);
}

async function gotoAestheticPhoneProfileWithContent(page: Page) {
  await mockAuthenticatedApi(page);
  await page.route("**/verses/users/subacc/*/posts**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, posts: PROFILE_POSTS }),
    });
  });
  await page.route("**/verses/users/subacc/*/saved**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, savedPosts: [] }),
    });
  });
  await page.route("**/verses/boards**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, boards: PROFILE_BOARDS }),
    });
  });
  await page.route("**/verses/posts/*/comments**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        comments: [
          { id: "c1", text: "texture goes hard", author: { username: "aurora", name: "Aurora" } },
          { id: "c2", text: "saved this", author: { username: "sable", name: "Sable" } },
        ],
      }),
    });
  });
  await page.goto("/verse/aesthetics/profile");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await stabilizeForScreenshot(page);
}

async function gotoAestheticPhoneProfileWithRecoverableErrors(page: Page) {
  await mockAuthenticatedApi(page);
  const attempts = { posts: 0, boards: 0, saved: 0, comments: 0 };
  const failOnce = async (
    route: Route,
    resource: keyof typeof attempts,
    successBody: Record<string, unknown>,
  ) => {
    attempts[resource] += 1;
    if (attempts[resource] === 1) {
      return route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: `${resource} temporarily unavailable` }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, ...successBody }),
    });
  };

  await page.route("**/verses/users/subacc/*/posts**", (route) => (
    failOnce(route, "posts", { posts: PROFILE_POSTS })
  ));
  await page.route("**/verses/users/subacc/*/saved**", (route) => (
    failOnce(route, "saved", { savedPosts: [PROFILE_POSTS[0]] })
  ));
  await page.route("**/verses/boards**", (route) => (
    failOnce(route, "boards", { boards: PROFILE_BOARDS })
  ));
  await page.route("**/verses/posts/*/comments**", (route) => (
    failOnce(route, "comments", {
      comments: [
        { id: "retry-comment", text: "loaded after retry", author: { username: "aurora", name: "Aurora" } },
      ],
    })
  ));
  await page.goto("/verse/aesthetics/profile");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await stabilizeForScreenshot(page);
  return attempts;
}

async function gotoAestheticPhoneProfileForIdentityRace(page: Page) {
  await mockAuthenticatedApi(page);
  const profiles: Record<string, { name: string; username: string; profileDelay: number; contentDelay: number }> = {
    "9102": { name: "Slow profile", username: "slow_profile", profileDelay: 650, contentDelay: 0 },
    "9103": { name: "Middle profile", username: "middle_profile", profileDelay: 0, contentDelay: 650 },
    "9104": { name: "Final profile", username: "final_profile", profileDelay: 0, contentDelay: 0 },
  };
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const fulfill = async (route: Route, body: Record<string, unknown>, delay = 0) => {
    if (delay) await pause(delay);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, ...body }),
    }).catch(() => {});
  };

  await page.route("**/verses/users/subacc/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const match = path.match(/\/verses\/users\/subacc\/(9102|9103|9104)(?:\/(posts|saved))?$/);
    if (!match) return route.fallback();
    const [, id, resource] = match;
    const profile = profiles[id];
    if (resource === "posts") {
      return fulfill(route, {
        posts: [{
          id: `${id}-post`,
          caption: `${profile.name} post`,
          media: [{ url: profileImage(`${id} POST`), type: "image" }],
        }],
      }, profile.contentDelay);
    }
    if (resource === "saved") {
      return fulfill(route, { savedPosts: [] }, profile.contentDelay);
    }
    return fulfill(route, {
      isFollowing: false,
      me: { id: 9001 },
      user: {
        id: Number(id),
        profiledata: {
          name: profile.name,
          username: profile.username,
          pfp: profileImage(`${id} AVATAR`),
          banner: profileImage(`${id} BANNER`),
        },
        acc_settings: { followers_count: 2, following_count: 3 },
      },
    }, profile.profileDelay);
  });
  await page.route("**/verses/boards**", async (route) => {
    const id = new URL(route.request().url()).searchParams.get("subAccId") || "";
    if (!profiles[id]) return route.fallback();
    return fulfill(route, { boards: [] }, profiles[id].contentDelay);
  });

  await page.goto("/verse/aesthetics/profile");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile"] .av-phone-profile__nameBlock h2`)).toBeVisible();
}

async function setPhoneProfileStack(page: Page, subAccId: number) {
  await page.evaluate((id) => {
    const current = window.history.state || {};
    const currentRouteState = current.usr && typeof current.usr === "object" ? current.usr : {};
    const nextRouteState = {
      ...currentRouteState,
      phoneProfileStack: {
        subAccId: id,
        verseType: "aesthetics",
        tab: "posts",
        openedAt: Date.now(),
      },
    };
    window.history.pushState({ ...current, usr: nextRouteState }, "", window.location.href);
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
  }, subAccId);
}

async function mockPhonePostFocusEndpoints(page: Page) {
  await page.route("**/verses/feed/item**", async (route) => {
    const url = new URL(route.request().url());
    const postId = url.searchParams.get("postId") || "feed-post-1";
    const base = postId.startsWith("related")
      ? { id: postId, caption: postId, media: [{ url: profileImage(postId.toUpperCase()), type: "image" }], likeCount: 4, commentCount: 1 }
      : { ...PROFILE_POSTS[0], id: "feed-post-1" };
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, post: base, related: RELATED_POSTS }),
    });
  });
  await page.route("**/verses/posts/*/comments**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ ok: true, comments: [] }),
  }));
}

async function gotoActivityWithPostNotification(page: Page) {
  await mockAuthenticatedApi(page);
  await mockPhonePostFocusEndpoints(page);
  await page.route("**/verses/activity/unread-count**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ ok: true, unread: 1 }),
  }));
  await page.route("**/verses/activity**", async (route) => {
    const method = route.request().method().toUpperCase();
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/verses/activity") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, items: ACTIVITY_ITEMS }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.goto("/verse/aesthetics/activity");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await stabilizeForScreenshot(page);
}

async function gotoMessagesWithDms(page: Page) {
  await mockAuthenticatedApi(page);
  await page.route("**/verses/dm/threads**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ ok: true, threads: DM_THREADS }),
  }));
  await page.route("**/verses/dm/messages**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      ok: true,
      messages: DM_MESSAGES,
      thread: { id: "thread-lucy", other: DM_THREADS[0].other, members: [] },
    }),
  }));
  await page.goto("/verse/aesthetics/messages");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await stabilizeForScreenshot(page);
}

async function gotoExploreWithSearchMocks(page: Page) {
  await mockAuthenticatedApi(page);
  await page.route("**/verses/search/history**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      ok: true,
      items: [
        { id: "hist-content", query: "lace" },
        { id: "hist-user", query: "@lucy", subAccId: 9102, username: "lucy", displayName: "lucy", pfp: profileImage("LU") },
      ],
    }),
  }));
  await page.route("**/verses/users/subacc/9102**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/posts")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, posts: [] }) });
    }
    if (path.endsWith("/saved")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, savedPosts: [] }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        isFollowing: true,
        requestPending: false,
        dmThreadId: "thread-lucy",
        me: { id: 9001 },
        user: {
          id: 9102,
          profiledata: {
            name: "lucy",
            username: "lucy",
            pfp: profileImage("LU"),
            banner: profileImage("BANNER"),
          },
          acc_settings: { followers_count: 1, following_count: 1 },
        },
      }),
    });
  });
  await page.route("**/verses/users/follow/toggle", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ ok: true, isFollowing: false, requestPending: false }),
  }));
  await page.route("**/verses/users/search**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      ok: true,
      users: [
        { id: 9102, username: "lucy", displayName: "lucy", pfp: profileImage("LU") },
        { id: 9103, username: "luna", displayName: "Luna", pfp: profileImage("LN") },
      ],
    }),
  }));
  await page.route("**/verses/feed**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/verses/feed/item")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          post: { ...PROFILE_POSTS[0], id: "content-1" },
          related: RELATED_POSTS,
        }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        items: [
          { id: "content-1", imageUrl: profileImage("C1") },
          { id: "content-2", imageUrl: profileImage("C2") },
        ],
      }),
    });
  });
  await page.route("**/verses/boards**", async (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ ok: true, boards: [] }),
  }));
  await page.goto("/verse/aesthetics/explore");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await stabilizeForScreenshot(page);
}

async function gotoActivityWithRecencyGroups(page: Page) {
  await mockAuthenticatedApi(page);
  const now = Date.now();
  const items = [
    { ...ACTIVITY_ITEMS[0], id: "act-hours", created_at: new Date(now - 2 * 3_600_000).toISOString() },
    { ...ACTIVITY_ITEMS[0], id: "act-days", created_at: new Date(now - 2 * 86_400_000).toISOString() },
    { ...ACTIVITY_ITEMS[0], id: "act-week", created_at: new Date(now - 10 * 86_400_000).toISOString() },
    { ...ACTIVITY_ITEMS[0], id: "act-months", created_at: new Date(now - 45 * 86_400_000).toISOString() },
  ];
  await page.route("**/verses/activity**", async (route) => {
    const method = route.request().method().toUpperCase();
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/verses/activity") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, items }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.goto("/verse/aesthetics/activity");
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await stabilizeForScreenshot(page);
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

test.describe("aesthetic-phone-phase8a-visual-polish", () => {
  test("color tokens are neutral near-black (no brown/sepia cast)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const tokens = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (!root) return null;
      const style = window.getComputedStyle(root);
      const parseRgb = (raw: string) => {
        const m = raw.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
        if (!m) return null;
        return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
      };
      return {
        bg: style.getPropertyValue("--av-bg").trim(),
        bgSoft: style.getPropertyValue("--av-bg-soft").trim(),
        panel: style.getPropertyValue("--av-panel").trim(),
        panelStrong: style.getPropertyValue("--av-panel-strong").trim(),
        surface: style.getPropertyValue("--av-surface").trim(),
        card: style.getPropertyValue("--av-card").trim(),
        border: style.getPropertyValue("--av-border").trim(),
        borderSoft: style.getPropertyValue("--av-border-soft").trim(),
        glass: style.getPropertyValue("--av-glass").trim(),
        accent: style.getPropertyValue("--av-accent").trim(),
        bone: style.getPropertyValue("--av-bone").trim(),
        gold: style.getPropertyValue("--av-gold").trim(),
        glassRgb: parseRgb(style.getPropertyValue("--av-glass").trim()),
      };
    }, PHONE_ROOT_SELECTOR);

    expect(tokens).not.toBeNull();
    if (!tokens) return;

    // Background is near-black, not pure black.
    expect(tokens.bg.toLowerCase()).toBe("#050506");
    expect(tokens.bgSoft.toLowerCase()).toBe("#08080a");
    expect(tokens.panel).toMatch(/rgba?\(\s*12\s*,\s*12\s*,\s*14\s*,\s*0\.9/i);
    expect(tokens.panelStrong).toMatch(/rgba?\(\s*8\s*,\s*8\s*,\s*10\s*,\s*0\.96/i);

    // Surface/card/border tokens exist as neutral white-alpha values.
    expect(tokens.surface).toMatch(/rgba?\(\s*255\s*,\s*255\s*,\s*255/);
    expect(tokens.card).toMatch(/rgba?\(\s*255\s*,\s*255\s*,\s*255/);
    expect(tokens.border).toMatch(/rgba?\(\s*255\s*,\s*255\s*,\s*255/);
    expect(tokens.borderSoft).toMatch(/rgba?\(\s*255\s*,\s*255\s*,\s*255/);

    // Glass is neutral RGB — red channel must not dominate green/blue
    // (which is what produces the brown/sepia perception).
    expect(tokens.glassRgb).not.toBeNull();
    if (tokens.glassRgb) {
      const { r, g, b } = tokens.glassRgb;
      expect(Math.abs(r - g)).toBeLessThanOrEqual(4);
      expect(Math.abs(r - b)).toBeLessThanOrEqual(6);
      expect(r).toBeLessThanOrEqual(20);
    }

    // Identity tokens are preserved.
    expect(tokens.accent.toLowerCase()).toBe("#f0a18a");
    expect(tokens.bone.toLowerCase()).toBe("#efe6d8");
    expect(tokens.gold.toLowerCase()).toBe("#d6b56a");
  });

  test("profile banner is full-width and avatar overlaps its lower-left edge", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "profile");

    const hero = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-collage-banner"]`);
    const avatar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-avatar-overlap"]`);
    const vibe = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-collage-banner"] [data-role="profile-banner-vibe"]`);
    await expect(hero).toBeVisible();
    await expect(avatar).toBeVisible();
    await expect(vibe).toBeVisible();

    const geometry = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      const heroEl = root?.querySelector('[data-role="profile-collage-banner"]') as HTMLElement | null;
      const avatarEl = root?.querySelector('[data-role="profile-avatar-overlap"]') as HTMLElement | null;
      const vibeEl = root?.querySelector('[data-role="profile-banner-vibe"]') as HTMLElement | null;
      if (!heroEl || !avatarEl || !vibeEl) return null;
      const rootRect = root.getBoundingClientRect();
      const heroRect = heroEl.getBoundingClientRect();
      const avatarRect = avatarEl.getBoundingClientRect();
      const vibeRect = vibeEl.getBoundingClientRect();
      const style = window.getComputedStyle(avatarEl);
      return {
        rootLeft: rootRect.left,
        rootRight: rootRect.right,
        heroLeft: heroRect.left,
        heroRight: heroRect.right,
        heroBottom: heroRect.bottom,
        avatarTop: avatarRect.top,
        avatarBottom: avatarRect.bottom,
        avatarLeft: avatarRect.left,
        avatarWidth: avatarRect.width,
        avatarHeight: avatarRect.height,
        vibeTop: vibeRect.top,
        vibeBottom: vibeRect.bottom,
        borderRadius: Number.parseFloat(style.borderTopLeftRadius || "0"),
      };
    }, PHONE_ROOT_SELECTOR);

    expect(geometry).not.toBeNull();
    if (!geometry) return;
    expect(geometry.heroLeft).toBeLessThanOrEqual(geometry.rootLeft + 2);
    expect(geometry.heroRight).toBeGreaterThanOrEqual(geometry.rootRight - 2);
    expect(geometry.avatarTop).toBeLessThan(geometry.heroBottom);
    expect(geometry.avatarBottom).toBeGreaterThan(geometry.heroBottom + 20);
    expect(geometry.avatarLeft).toBeGreaterThanOrEqual(geometry.rootLeft + 16);
    expect(geometry.vibeTop).toBeGreaterThanOrEqual(geometry.heroBottom - 70);
    expect(geometry.vibeBottom).toBeLessThanOrEqual(geometry.heroBottom - 6);
    expect(Math.abs(geometry.avatarWidth - geometry.avatarHeight)).toBeLessThanOrEqual(1);
    expect(geometry.borderRadius).toBeGreaterThanOrEqual((geometry.avatarWidth / 2) - 1);
  });

  test("profile social stats are flat and quick rail stays on one soft row", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "profile");

    const order = await page
      .locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-stats"] [data-stat]`)
      .evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.stat));
    expect(order).toEqual(["followers", "following"]);

    const tabLabels = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-tabs"] button`).allInnerTexts();
    expect(tabLabels).toEqual(["Posts (0)", "Boards (0)", "Saved (0)"]);

    const layout = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      const stats = root?.querySelector('[data-role="profile-stats"]') as HTMLElement | null;
      const rail = root?.querySelector('[data-role="profile-quick-rail"]') as HTMLElement | null;
      const tabs = root?.querySelector('[data-role="profile-tabs"]') as HTMLElement | null;
      const statNodes = Array.from(stats?.querySelectorAll("[data-stat]") || []) as HTMLElement[];
      const railNodes = Array.from(rail?.querySelectorAll("[data-rail]") || []) as HTMLElement[];
      const tabNodes = Array.from(tabs?.querySelectorAll("button") || []) as HTMLElement[];
      const rectOf = (node: HTMLElement) => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
      };
      const statStyle = (node: HTMLElement) => {
        const style = window.getComputedStyle(node);
        return {
          background: style.backgroundColor,
          borderTopWidth: style.borderTopWidth,
        };
      };
      return {
        statColumns: stats ? window.getComputedStyle(stats).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
        railColumns: rail ? window.getComputedStyle(rail).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
        tabsJustifyContent: tabs ? window.getComputedStyle(tabs).justifyContent : "",
        statRects: statNodes.map(rectOf),
        statStyles: statNodes.map(statStyle),
        railRects: railNodes.map(rectOf),
        tabRects: tabNodes.map(rectOf),
      };
    }, PHONE_ROOT_SELECTOR);

    expect(layout.statColumns).toBe(2);
    expect(layout.railColumns).toBe(4);
    expect(layout.tabsJustifyContent).toBe("space-around");
    expect(layout.statRects).toHaveLength(2);
    expect(layout.statStyles).toHaveLength(2);
    expect(layout.railRects).toHaveLength(4);
    expect(layout.tabRects).toHaveLength(3);

    const [followers, following] = layout.statRects;
    expect(Math.abs(followers.top - following.top)).toBeLessThanOrEqual(1);
    expect(layout.statStyles[0].borderTopWidth).toBe("0px");
    expect(layout.statStyles[1].borderTopWidth).toBe("0px");
    expect(layout.statStyles[0].background).toBe("rgba(0, 0, 0, 0)");
    expect(layout.statStyles[1].background).toBe("rgba(0, 0, 0, 0)");

    const [tracker, activity, boardsButton, settings] = layout.railRects;
    expect(Math.abs(tracker.top - activity.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(tracker.top - boardsButton.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(tracker.top - settings.top)).toBeLessThanOrEqual(1);
    expect(tracker.left).toBeLessThan(activity.left);
    expect(activity.left).toBeLessThan(boardsButton.left);
    expect(boardsButton.left).toBeLessThan(settings.left);
  });

  test("profile post tabs show counts and grid opens vertical native post feed", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhoneProfileWithContent(page);

    const tabs = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-tabs"]`);
    const postOpenButtons = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-posts-grid"] [data-role="profile-post-open"]`);
    await expect(postOpenButtons).toHaveCount(3);
    await expect(tabs).toHaveAttribute("role", "tablist");
    await expect(tabs.locator("button").nth(0)).toHaveText("Posts (3)");
    await expect(tabs.locator("button").nth(1)).toHaveText("Boards (2)");
    await expect(tabs.locator("button").nth(2)).toHaveText("Saved (3)");
    await expect(tabs.locator("button").nth(0)).toHaveAttribute("aria-selected", "true");

    await tabs.locator("button").nth(0).focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.locator("button").nth(1)).toBeFocused();
    await expect(tabs.locator("button").nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-boards-grid"]`)).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.locator("button").nth(0)).toBeFocused();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-posts-grid"]`)).toBeVisible();

    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-posts-grid"] button button`)).toHaveCount(0);
    await expect(postOpenButtons.first().locator("img")).toHaveAttribute("alt", "first profile post");

    await postOpenButtons.first().click();
    const viewer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-post-scroll-view"]`);
    await expect(viewer).toBeVisible();
    await expect(viewer).toHaveAttribute("role", "dialog");
    await expect(viewer).toHaveAttribute("aria-modal", "true");
    await expect(viewer.locator(".av-phone-profile-post-viewer__bar button")).toHaveCount(1);
    await expect(viewer.locator(".av-phone-profile-post-viewer__back")).toBeFocused();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toHaveCount(0);
    await expect(viewer.locator('[data-role="profile-post-view-item"]')).toHaveCount(3);
    await expect(viewer.locator('[data-role="profile-post-inline-stats"] button[aria-label="Likes"]')).toHaveCount(0);
    await expect(viewer.locator('[data-role="profile-post-inline-stats"] button[aria-label="Saves"]')).toHaveCount(0);
    await expect(viewer.locator('[data-role="profile-post-inline-stats"] .av-phone-profile-post__stat')).toHaveCount(9);
    await expect(viewer.locator(".av-phone-profile-post__slide img").first()).toHaveAttribute("alt", "first profile post (1 of 2)");
    const viewerGeometry = await viewer.evaluate((node, rootSelector) => {
      const root = document.querySelector(rootSelector as string) as HTMLElement | null;
      const content = root?.querySelector('[data-role="phone-content"]') as HTMLElement | null;
      const routePane = root?.querySelector('[data-role="phone-tab-pane"]') as HTMLElement | null;
      const rect = (node as HTMLElement).getBoundingClientRect();
      const rootRect = root?.getBoundingClientRect();
      return {
        left: rect.left,
        width: rect.width,
        rootLeft: rootRect?.left ?? 0,
        rootWidth: rootRect?.width ?? 0,
        inContent: Boolean(content?.contains(node)),
        inRoutePane: Boolean(routePane?.contains(node)),
      };
    }, PHONE_ROOT_SELECTOR);
    expect(viewerGeometry.inContent).toBeFalsy();
    expect(viewerGeometry.inRoutePane).toBeFalsy();
    expect(Math.abs(viewerGeometry.left - viewerGeometry.rootLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(viewerGeometry.width - viewerGeometry.rootWidth)).toBeLessThanOrEqual(1);

    const scrollMetrics = await viewer.locator('[data-role="profile-post-scroll-container"]').evaluate((node) => ({
      scrollHeight: (node as HTMLElement).scrollHeight,
      clientHeight: (node as HTMLElement).clientHeight,
    }));
    expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight + 100);

    const firstCarousel = viewer.locator('[data-role="profile-post-carousel"]').first();
    await expect(firstCarousel).toHaveAttribute("data-count", "2");
    const carouselSnap = await firstCarousel.locator(".av-phone-profile-post__carouselViewport").evaluate((node) => {
      const style = window.getComputedStyle(node as HTMLElement);
      return { scrollSnapType: style.scrollSnapType, overflowX: style.overflowX };
    });
    expect(carouselSnap.scrollSnapType).toContain("x");
    expect(["auto", "scroll"]).toContain(carouselSnap.overflowX);

    await firstCarousel.locator(".av-phone-profile-post__carouselViewport").evaluate((node) => {
      const el = node as HTMLElement;
      el.scrollTo({ left: el.clientWidth, behavior: "auto" });
    });
    await expect(firstCarousel.locator(".av-phone-profile-post__dots button").nth(1)).toHaveAttribute("data-active", "true");

    await viewer.locator(".av-phone-profile-post__commentsToggle").first().click();
    await expect(viewer.locator('[data-role="profile-post-comments"] article')).toHaveCount(2);

    await viewer.locator(".av-phone-profile-post-viewer__back").click();
    await expect(viewer).toHaveCount(0);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-posts-grid"] [data-role="profile-post-open"]`).nth(2).click();
    await expect(viewer).toBeVisible();
    const orderedPostIds = await viewer.locator('[data-role="profile-post-view-item"]').evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).dataset.postId)
    );
    expect(orderedPostIds).toEqual(["profile-post-3", "profile-post-1", "profile-post-2"]);

    const reopenGeometry = await viewer.evaluate((node, rootSelector) => {
      const root = document.querySelector(rootSelector as string) as HTMLElement | null;
      const rect = (node as HTMLElement).getBoundingClientRect();
      const rootRect = root?.getBoundingClientRect();
      return {
        left: rect.left,
        width: rect.width,
        rootLeft: rootRect?.left ?? 0,
        rootWidth: rootRect?.width ?? 0,
      };
    }, PHONE_ROOT_SELECTOR);
    expect(Math.abs(reopenGeometry.left - reopenGeometry.rootLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(reopenGeometry.width - reopenGeometry.rootWidth)).toBeLessThanOrEqual(1);

    const viewerBox = await viewer.boundingBox();
    expect(viewerBox).toBeTruthy();
    await page.mouse.move((viewerBox?.x || 0) + 24, (viewerBox?.y || 0) + 180);
    await page.mouse.down();
    await page.mouse.move((viewerBox?.x || 0) + 132, (viewerBox?.y || 0) + 184, { steps: 6 });
    await page.mouse.up();
    await expect(viewer).toHaveCount(0);
  });

  test("profile collections and comments recover through scoped Retry controls", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const attempts = await gotoAestheticPhoneProfileWithRecoverableErrors(page);
    const profile = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile"]`);

    await expect(profile.locator('.av-phone-profile__empty[data-state="error"]')).toContainText("posts temporarily unavailable");
    await profile.locator('.av-phone-profile__empty[data-state="error"] button', { hasText: "Retry" }).click();
    await expect(profile.locator('[data-role="profile-posts-grid"] [data-role="profile-post-open"]')).toHaveCount(3);
    expect(attempts.posts).toBe(2);

    await profile.locator('[data-role="profile-posts-grid"] [data-role="profile-post-open"]').first().click();
    const viewer = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-post-scroll-view"]`);
    await viewer.locator(".av-phone-profile-post__commentsToggle").first().click();
    const commentError = viewer.locator('.av-phone-profile__inlineState[role="alert"]').first();
    await expect(commentError).toContainText("comments temporarily unavailable");
    await commentError.locator("button", { hasText: "Retry" }).click();
    await expect(viewer.locator('[data-role="profile-post-comments"] article')).toHaveCount(1);
    expect(attempts.comments).toBe(2);
    await viewer.locator(".av-phone-profile-post-viewer__back").click();
    await expect(viewer).toHaveCount(0);

    await profile.locator('[data-role="profile-tabs"] button', { hasText: "Boards" }).click();
    await expect(profile.locator('.av-phone-profile__empty[data-state="error"]')).toContainText("boards temporarily unavailable");
    await profile.locator('.av-phone-profile__empty[data-state="error"] button', { hasText: "Retry" }).click();
    await expect(profile.locator('[data-role="profile-boards-grid"] .av-phone-board-card')).toHaveCount(2);
    expect(attempts.boards).toBe(2);

    await profile.locator('[data-role="profile-tabs"] button', { hasText: "Saved" }).click();
    const savedGrid = profile.locator('[data-role="profile-saved-grid"]');
    await expect(savedGrid.locator('.av-phone-profile__inlineState[role="alert"]')).toContainText("saved temporarily unavailable");
    await savedGrid.locator('.av-phone-profile__inlineState button', { hasText: "Retry" }).click();
    await expect(savedGrid.locator('[data-role="profile-post-open"]')).toHaveCount(1);
    expect(attempts.saved).toBe(2);
  });

  test("profile identity and collections ignore superseded requests", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhoneProfileForIdentityRace(page);

    await setPhoneProfileStack(page, 9102);
    const profile = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"]`);
    await expect(profile).toBeVisible();
    await setPhoneProfileStack(page, 9103);
    await expect(profile.locator(".av-phone-profile__nameBlock h2")).toHaveText("Middle profile");

    // Middle's profile is current now, but its three collection requests are
    // deliberately still in flight when the identity changes again.
    await setPhoneProfileStack(page, 9104);
    await expect(profile.locator(".av-phone-profile__nameBlock h2")).toHaveText("Final profile");
    await expect(profile.locator('[data-role="profile-posts-grid"] [data-role="profile-post-open"]')).toHaveCount(1);
    await expect(profile.locator('[data-role="profile-posts-grid"] img')).toHaveAttribute("alt", "Final profile post");

    await page.waitForTimeout(850);
    await expect(profile).not.toContainText("Slow profile");
    await expect(profile).not.toContainText("Middle profile");
    await expect(profile.locator('[data-role="profile-posts-grid"] img')).toHaveAttribute("alt", "Final profile post");
  });

  test("activity post focus returns to activity and related posts use vertical masonry", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoActivityWithPostNotification(page);

    const activity = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-activity"]`);
    await expect(activity).toBeVisible();
    await expect(activity.locator(".av-phone-activity-row__thumb img")).toBeVisible();
    await activity.locator(".av-phone-activity-row").first().click();

    const focus = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`);
    await expect(focus).toBeVisible();
    const masonry = focus.locator('[data-role="related-masonry"]');
    await expect(masonry).toBeVisible();
    await expect(masonry.locator(".av-phone-postFocus__relatedCard")).toHaveCount(4);
    const relatedLayout = await masonry.evaluate((node) => {
      const style = window.getComputedStyle(node as HTMLElement);
      return {
        columns: style.gridTemplateColumns.split(" ").filter(Boolean).length,
        gridAutoFlow: style.gridAutoFlow,
      };
    });
    expect(relatedLayout.columns).toBe(2);
    expect(relatedLayout.gridAutoFlow).not.toContain("column");

    await focus.locator('[data-role="post-focus-back"]').click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-activity"]`)).toBeVisible();
    expect(new URL(page.url()).pathname).toMatch(/\/verse\/aesthetics\/activity$/);
  });

  for (const viewport of PHONE_VIEWPORTS) {
    test(`topbar icon buttons render visible glyphs at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoAestheticPhone(page, "feed");

      const buttons = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="topbar"] .av-phone-topbar__icon-btn`).all();
      expect(buttons.length).toBeGreaterThanOrEqual(3);

      for (const btn of buttons) {
        const svg = btn.locator("svg").first();
        await expect(svg).toBeVisible();
        const dims = await svg.evaluate((el) => {
          const r = (el as SVGElement).getBoundingClientRect();
          return { w: r.width, h: r.height };
        });
        expect(dims.w).toBeGreaterThanOrEqual(16);
        expect(dims.h).toBeGreaterThanOrEqual(16);
      }
    });
  }

  test("feed header toggles (hide / layout) render visible svgs", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const toggles = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-feed__iconBtn`);
    await expect(toggles).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const svg = toggles.nth(i).locator("svg").first();
      await expect(svg).toBeVisible();
      const w = await svg.evaluate((el) => (el as SVGElement).getBoundingClientRect().width);
      expect(w).toBeGreaterThanOrEqual(14);
    }
  });

  test("center compose nav is circular and label-free", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const compose = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-tabbar__item--elevated`);
    const geometry = await compose.evaluate((node) => {
      const tabbar = node.closest('[data-role="tabbar"]') as HTMLElement | null;
      const icon = node.querySelector(".av-phone-tabbar__icon") as HTMLElement | null;
      const svg = icon?.querySelector("svg") as SVGElement | null;
      const label = node.querySelector(".av-phone-tabbar__label") as HTMLElement | null;
      const tabbarRect = tabbar?.getBoundingClientRect();
      const rect = icon?.getBoundingClientRect();
      const svgRect = svg?.getBoundingClientRect();
      const style = icon ? window.getComputedStyle(icon) : null;
      const labelStyle = label ? window.getComputedStyle(label) : null;
      const iconCenterY = rect ? rect.top + rect.height / 2 : 0;
      const svgCenterY = svgRect ? svgRect.top + svgRect.height / 2 : 0;
      const tabbarCenterY = tabbarRect ? tabbarRect.top + 29 : 0;
      return {
        width: rect?.width || 0,
        height: rect?.height || 0,
        radius: Number.parseFloat(style?.borderTopLeftRadius || "0"),
        labelDisplay: labelStyle?.display || "",
        iconCenterDelta: Math.abs(iconCenterY - tabbarCenterY),
        svgCenterDelta: Math.abs(svgCenterY - iconCenterY),
      };
    });
    expect(Math.abs(geometry.width - geometry.height)).toBeLessThanOrEqual(1);
    expect(geometry.radius).toBeGreaterThanOrEqual((geometry.width / 2) - 1);
    expect(geometry.labelDisplay).toBe("none");
    expect(geometry.iconCenterDelta).toBeLessThanOrEqual(2);
    expect(geometry.svgCenterDelta).toBeLessThanOrEqual(1);
  });

  for (const viewport of PHONE_VIEWPORTS) {
    test(`explore discovery cards are readable at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoAestheticPhone(page, "explore");

      // Discovery cards exist.
      const cards = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-discovery-card`);
      const count = await cards.count();
      expect(count).toBeGreaterThanOrEqual(4);

      // Each card is at least 100px wide — never the sliver regression.
      for (let i = 0; i < Math.min(count, 6); i++) {
        const w = await cards.nth(i).evaluate((el) => el.getBoundingClientRect().width);
        expect(w).toBeGreaterThanOrEqual(110);
      }

      // Labels are NOT truncated to a single letter — at least one label is
      // longer than 2 characters.
      const labels = await page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-discovery-card > span`).allInnerTexts();
      const meaningful = labels.filter((t) => t.replace(/\s+/g, "").length > 2);
      expect(meaningful.length).toBeGreaterThan(0);
    });
  }

  test("messages header does not duplicate the topbar Aesthetic/Messages pair", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");

    const inboxKickers = await page
      .locator(`${PHONE_ROOT_SELECTOR} .av-phone-messages-inbox__kicker`)
      .allInnerTexts();
    for (const text of inboxKickers) {
      expect(text.toLowerCase()).not.toContain("aesthetic");
      expect(text).toContain("DMs");
    }
  });

  test("messages default to DMs, remove private row, and support swipe switching", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    let groupPayload: Record<string, unknown> | null = null;
    await gotoMessagesWithDms(page);
    await page.route("**/verses/dm/thread", async (route) => {
      groupPayload = JSON.parse(route.request().postData() || "{}");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, thread: { id: "thread-group" } }),
      });
    });

    const inbox = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-inbox"]`);
    await expect(inbox).toHaveAttribute("data-segment", "dms");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-private-messages"]`)).toHaveCount(0);

    const segmentLabels = await page
      .locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] button span`)
      .allInnerTexts();
    expect(segmentLabels).toEqual(["DMs", "Rooms"]);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-row"]`)).toHaveCount(1);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-create-group"]`)).toBeVisible();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-create-group"]`).click();
    const groupSheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-group-create-sheet"]`);
    await expect(groupSheet).toBeVisible();
    await groupSheet.locator('[data-role="phone-dm-group-candidates"] button').first().click();
    await groupSheet.locator("input").fill("soft launch");
    await groupSheet.locator(".av-phone-chat-sheet__row").filter({ hasText: "Create group" }).click();
    await expect.poll(() => groupPayload).not.toBeNull();
    expect(groupPayload?.isGroup).toBe(true);
    expect(groupPayload?.participantSubAccIds).toEqual([9102]);

    await inbox.dispatchEvent("touchstart", { touches: [{ identifier: 1, clientX: 320, clientY: 260 }] });
    await inbox.dispatchEvent("touchend", { changedTouches: [{ identifier: 1, clientX: 80, clientY: 264 }] });
    await expect(inbox).toHaveAttribute("data-segment", "rooms");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-rooms"]`)).toBeVisible();

    await inbox.dispatchEvent("touchstart", { touches: [{ identifier: 2, clientX: 80, clientY: 260 }] });
    await inbox.dispatchEvent("touchend", { changedTouches: [{ identifier: 2, clientX: 320, clientY: 264 }] });
    await expect(inbox).toHaveAttribute("data-segment", "dms");
  });

  test("dm detail shows peer pfp, activity status, and separate chat bubbles", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoMessagesWithDms(page);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-row"]`).first().click();
    const detail = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-detail"]`);
    await expect(detail).toBeVisible();
    await expect(detail.locator(".av-phone-chat-detail__avatar img")).toBeVisible();
    await expect(detail.locator(".av-phone-chat-detail__title")).toHaveText("lucy");
    await expect(detail.locator(".av-phone-chat-detail__sub")).toContainText("Idle");
    await expect(detail.locator('[data-role="phone-chat-msg"]')).toHaveCount(3);
    await expect(detail.locator('[data-role="phone-chat-day-group"]')).toHaveCount(2);
    await detail.locator('[data-role="phone-chat-list"]').evaluate((node) => {
      (node as HTMLElement).scrollTop = 0;
    });
    await expect(detail.locator(".av-phone-chat-msg__attach.is-image img")).toBeVisible();
    await expect(detail.locator(".av-phone-chat-msg__attach.is-file")).toBeVisible();

    const bodyBackgrounds = await detail.locator('[data-role="phone-chat-msg"]').evaluateAll((nodes) =>
      nodes.map((node) => {
        const body = node.querySelector(".av-phone-chat-msg__body") as HTMLElement | null;
        return body ? window.getComputedStyle(body).backgroundColor : "";
      })
    );
    expect(bodyBackgrounds.every((value) => value === "rgba(0, 0, 0, 0)")).toBeTruthy();

    const bubbleStyles = await detail.locator(".av-phone-chat-msg__text").evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = (node as HTMLElement).getBoundingClientRect();
        const style = window.getComputedStyle(node as HTMLElement);
        const owner = (node as HTMLElement).closest('[data-role="phone-chat-msg"]') as HTMLElement | null;
        return {
          own: owner?.dataset.own === "true",
          left: rect.left,
          right: rect.right,
          background: style.backgroundColor || "",
          radius: Number.parseFloat(style.borderTopLeftRadius || "0"),
        };
      })
    );
    expect(bubbleStyles.every((row) => row.radius >= 16)).toBeTruthy();
    expect(bubbleStyles.every((row) => row.background !== "rgba(0, 0, 0, 0)")).toBeTruthy();
    const other = bubbleStyles.find((row) => !row.own);
    const own = bubbleStyles.find((row) => row.own);
    expect(own && other ? own.left < other.left : false).toBeTruthy();

    await detail.locator('[data-role="phone-chat-details"]').click();
    const details = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-details-sheet"]`);
    await expect(details.locator('[data-role="phone-chat-thread-delete"]')).toBeVisible();
    await expect(details.locator('[data-role="phone-chat-thread-block"]')).toBeDisabled();
  });

  test("chat composer attach + send buttons render icons (room chat)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");

    await page.locator('[data-role="phone-messages-segments"] [data-segment="rooms"]').click();
    const mainRow = page.locator('[data-role="phone-room-row"][data-room-key="main"]').first();
    await mainRow.click();
    await page.waitForTimeout(400);

    const attach = page.locator('[data-role="phone-chat-attach"]').first();
    const send = page.locator('[data-role="phone-chat-send"]').first().or(page.locator('.av-phone-chat-detail__send').first());

    await expect(attach).toBeVisible();
    const attachSvgW = await attach.locator("svg").first().evaluate((el) => (el as SVGElement).getBoundingClientRect().width);
    expect(attachSvgW).toBeGreaterThanOrEqual(14);

    await expect(send).toBeVisible();
    const sendSvgW = await send.locator("svg").first().evaluate((el) => (el as SVGElement).getBoundingClientRect().width);
    expect(sendSvgW).toBeGreaterThanOrEqual(14);
  });

  test("explore keeps controls steady and uses @ for people search overlay", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoExploreWithSearchMocks(page);

    const sticky = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="explore-sticky-controls"]`);
    const scroller = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="explore-card-scroll"]`);
    const beforeTop = await sticky.evaluate((node) => node.getBoundingClientRect().top);
    await scroller.evaluate((node) => { (node as HTMLElement).scrollTop = 180; });
    const afterTop = await sticky.evaluate((node) => node.getBoundingClientRect().top);
    expect(Math.abs(beforeTop - afterTop)).toBeLessThanOrEqual(1);

    const labelsLayout = await page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-segments`).evaluate((node) => {
      const style = window.getComputedStyle(node as HTMLElement);
      return { display: style.display, justifyContent: style.justifyContent };
    });
    expect(labelsLayout.display).toBe("flex");
    expect(labelsLayout.justifyContent).toBe("space-around");

    const input = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="search-results-overlay"]`)).toHaveCount(0);
    await input.click();
    const overlay = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="search-results-overlay"]`);
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('[data-role="search-history"]')).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR}`).getByText("Make this my feed")).toHaveCount(0);

    await input.fill("@lu");
    await expect(overlay).toHaveAttribute("data-mode", "users");
    await expect(overlay.locator('[data-role="user-results"] .av-phone-user-row')).toHaveCount(2);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-segments button`).nth(1)).toHaveClass(/is-active/);

    await input.fill("lace");
    await expect(overlay).toHaveAttribute("data-mode", "content");
    await expect(overlay.locator('[data-role="content-results"] .av-phone-result-card')).toHaveCount(2);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-segments button`).nth(0)).toHaveClass(/is-active/);

    await overlay.locator('[data-role="search-result-post"]').first().click();
    const focus = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`);
    await expect(focus).toBeVisible();
    await focus.locator('[data-role="post-focus-back"]').click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-explore"]`)).toBeVisible();

    await input.fill("@lu");
    await overlay.locator('[data-role="search-result-user"]').first().click();
    const profile = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile-stack"]`);
    await expect(profile).toBeVisible();
    await expect(profile.locator(".av-phone-profile__actions button")).toHaveCount(2);
    const viewedLayout = await profile.evaluate((node) => {
      const actions = Array.from(node.querySelectorAll(".av-phone-profile__actions button")) as HTMLElement[];
      const stats = node.querySelector('[data-role="profile-stats"]') as HTMLElement | null;
      const back = node.querySelector(".av-phone-fullroute__icon--profileBack") as HTMLElement | null;
      const rect = (el: HTMLElement | null) => {
        const r = el?.getBoundingClientRect();
        return r ? { left: r.left, top: r.top, bottom: r.bottom, width: r.width, height: r.height } : null;
      };
      const backStyle = back ? window.getComputedStyle(back) : null;
      return {
        firstAction: rect(actions[0] || null),
        secondAction: rect(actions[1] || null),
        stats: rect(stats),
        back: rect(back),
        backRadius: Number.parseFloat(backStyle?.borderTopLeftRadius || "0"),
      };
    });
    expect(viewedLayout.firstAction && viewedLayout.secondAction).toBeTruthy();
    if (viewedLayout.firstAction && viewedLayout.secondAction && viewedLayout.stats && viewedLayout.back) {
      expect(Math.abs(viewedLayout.firstAction.top - viewedLayout.secondAction.top)).toBeLessThanOrEqual(1);
      expect(viewedLayout.firstAction.bottom).toBeLessThan(viewedLayout.stats.top);
      expect(viewedLayout.back.left).toBeLessThanOrEqual(18);
      expect(viewedLayout.backRadius).toBeGreaterThanOrEqual((viewedLayout.back.width / 2) - 1);
    }
    const followButton = profile.locator(".av-phone-profile__actions button").first();
    await expect(followButton).toContainText("Following");
    await followButton.click();
    await expect(followButton).toContainText("Follow");
  });

  test("activity groups notifications by relative time and rows span full width", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoActivityWithRecencyGroups(page);

    const groupLabels = await page
      .locator(`${PHONE_ROOT_SELECTOR} [data-role="activity-event-group"] h3`)
      .allInnerTexts();
    const monthDate = new Date(Date.now() - 45 * 86_400_000);
    const sameYear = monthDate.getFullYear() === new Date().getFullYear();
    const monthLabel = monthDate.toLocaleDateString(undefined, {
      month: "long",
      year: sameYear ? undefined : "numeric",
    });
    expect(groupLabels).toEqual(["2 hours ago", "2 days ago", "a week ago", monthLabel]);

    const rowGeometry = await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-activity"]`).evaluate((activity) => {
      const row = activity.querySelector(".av-phone-activity-row") as HTMLElement | null;
      const activityRect = (activity as HTMLElement).getBoundingClientRect();
      const rowRect = row?.getBoundingClientRect();
      return {
        activityLeft: activityRect.left,
        activityRight: activityRect.right,
        rowLeft: rowRect?.left || 0,
        rowRight: rowRect?.right || 0,
      };
    });
    expect(rowGeometry.rowLeft).toBeLessThanOrEqual(rowGeometry.activityLeft + 1);
    expect(rowGeometry.rowRight).toBeGreaterThanOrEqual(rowGeometry.activityRight - 1);
  });

  for (const viewport of PHONE_VIEWPORTS) {
    test(`no horizontal overflow on feed/explore/messages at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      for (const surface of ["feed", "explore", "messages"]) {
        await gotoAestheticPhone(page, surface);
        await expectNoHorizontalOverflow(page);
      }
    });
  }

  test("no Phase X / dev-text / placeholder markers leak into UI", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    for (const surface of ["feed", "explore", "messages", "profile"]) {
      await gotoAestheticPhone(page, surface);
      const text = await page.locator(PHONE_ROOT_SELECTOR).innerText();
      expect(text).not.toMatch(/Phase\s*\d/i);
      expect(text).not.toMatch(/TODO/i);
      expect(text).not.toMatch(/FIXME/i);
      expect(text).not.toMatch(/lorem ipsum/i);
    }
  });

  test("global lucide svgs do not collapse to width:0 inside flex containers", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const zeroWidthSvgs = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (!root) return 0;
      const svgs = Array.from(root.querySelectorAll('svg[class*="lucide"]')) as SVGElement[];
      return svgs.filter((s) => {
        const r = s.getBoundingClientRect();
        return r.width === 0 && r.height > 0;
      }).length;
    }, PHONE_ROOT_SELECTOR);

    expect(zeroWidthSvgs).toBe(0);
  });
});
