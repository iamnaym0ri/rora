// PHASE 7 — Shared Aesthetic Verse phone API mock.
//
// Consolidates the Phase 2/3/4/5/6 mock surfaces so the Phase 7 verification
// specs can spin up the full phone experience (Feed/Explore/PostFocus/
// Composer/Messages/Profile/Boards/Activity/Tracker/Settings) without each
// spec re-declaring 300+ lines of route handlers. Strictly uses existing
// endpoints from the blueprint API map — Phase 7 verifies the build, it does
// NOT introduce new endpoints, request shapes, or response contracts.
//
// Plain `.ts` (not `*.spec.ts`) so Playwright does not collect this file as
// a test.

import { expect, Page, Route } from "@playwright/test";

export type RecordedCall = {
  method: string;
  path: string;
  body?: unknown;
  query: Record<string, string>;
};

export type Phase7MockMode = "default" | "empty" | "error" | "private" | "media-heavy" | "broken-media";

export type Phase7MockOptions = {
  feedMode?: "items" | "empty" | "error" | "media-heavy" | "broken-media";
  composerMode?: "create" | "edit" | "upload-failure";
  profileMode?: "default" | "private" | "sparse" | "media-heavy";
  messagesMode?: "default" | "empty" | "send-failure";
  activityMode?: "default" | "empty" | "with-requests";
  boardsMode?: "default" | "empty";
  trackerMode?: "default" | "forming" | "error";
  unreadCount?: number;
};

export const SELF_ID = "9001";
export const OTHER_ID = "sub-200";
export const PRIVATE_ID = "sub-private";

export function image(label: string, palette = "#20110f", accent = "#f0a18a") {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1100">
      <rect width="900" height="1100" fill="${palette}" />
      <rect x="90" y="100" width="720" height="860" rx="44" fill="${accent}" opacity=".42" />
      <text x="450" y="570" text-anchor="middle" fill="#efe6d8" font-size="86" font-family="Arial">${label}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function broken() {
  return "https://broken.invalid/missing.png";
}

function buildPosts(mode: Phase7MockOptions["feedMode"] = "items") {
  if (mode === "empty") return [];
  if (mode === "broken-media") {
    return [
      {
        id: "post-broken",
        caption: "media should fail",
        text: "media should fail",
        media: [{ url: broken(), type: "image" }],
        author: { id: SELF_ID, username: "visual_user", displayName: "Visual User" },
        metrics: { likeCount: 1, commentCount: 0 },
        likedByMe: false,
      },
    ];
  }
  if (mode === "media-heavy") {
    return Array.from({ length: 24 }, (_, index) => ({
      id: `post-${index}`,
      caption: `feed media post ${index}`,
      text: `feed media post ${index}`,
      media: [{ url: image(`F${index}`, "#11070a", index % 2 ? "#7fbfad" : "#f0a18a"), type: "image" }],
      author: { id: OTHER_ID, subAccId: OTHER_ID, username: "rora", displayName: "rora.Aesthetic" },
      metrics: { likeCount: index % 5, commentCount: index % 3 },
      likedByMe: index % 4 === 0,
    }));
  }
  return [
    {
      id: "post-1",
      caption: "chrome lace over a night market wall",
      text: "chrome lace over a night market wall",
      media: [{ url: image("F1"), type: "image" }],
      author: { id: SELF_ID, username: "visual_user", displayName: "Visual User" },
      metrics: { likeCount: 12, commentCount: 4 },
      likedByMe: false,
    },
    {
      id: "post-2",
      caption: "soft static, torn poster, peach light",
      text: "soft static, torn poster, peach light",
      media: [{ url: image("F2", "#0b1214", "#7fbfad"), type: "image" }],
      author: { id: SELF_ID, username: "visual_user", displayName: "Visual User" },
      metrics: { likeCount: 7, commentCount: 2 },
      likedByMe: true,
    },
    {
      id: "post-3",
      caption: "gold ribbon study",
      text: "gold ribbon study",
      media: [{ url: image("F3", "#160b13", "#d6b56a"), type: "image" }],
      author: { id: SELF_ID, username: "visual_user", displayName: "Visual User" },
      metrics: { likeCount: 22, commentCount: 1 },
      likedByMe: false,
    },
  ];
}

function buildBoards(mode: Phase7MockOptions["boardsMode"] = "default") {
  if (mode === "empty") return [];
  return [
    {
      id: "board-1",
      name: "Noir references",
      description: "saved studies",
      isPrivate: false,
      itemCount: 3,
      items: [
        { id: "bi-1", postId: "post-1", media: [{ url: image("B1"), type: "image" }] },
        { id: "bi-2", postId: "post-2", media: [{ url: image("B2"), type: "image" }] },
        { id: "bi-3", postId: "post-3", media: [{ url: image("B3"), type: "image" }] },
      ],
    },
    {
      id: "board-2",
      name: "Soft archive",
      description: "",
      isPrivate: true,
      itemCount: 1,
      items: [{ id: "bi-5", postId: "post-2", media: [{ url: image("B5"), type: "image" }] }],
    },
  ];
}

function buildActivity(mode: Phase7MockOptions["activityMode"] = "default") {
  if (mode === "empty") return [];
  const base = [
    {
      id: "act-1",
      activity_type: "like",
      is_read: false,
      created_at: new Date().toISOString(),
      payload: {
        postId: "post-1",
        post: { id: "post-1", media: [{ url: image("AC1") }] },
        actor: { id: OTHER_ID, username: "aurora" },
      },
    },
    {
      id: "act-2",
      activity_type: "comment",
      is_read: true,
      created_at: new Date(Date.now() - 86_400_000).toISOString(),
      payload: {
        postId: "post-2",
        post: { id: "post-2", media: [{ url: image("AC2") }] },
        actor: { id: OTHER_ID, username: "aurora" },
      },
    },
  ];
  if (mode === "with-requests") {
    return [
      {
        id: "req-1",
        activity_type: "follow_request",
        is_read: false,
        created_at: new Date().toISOString(),
        payload: { actor: { id: OTHER_ID, username: "aurora", subAccId: OTHER_ID } },
      },
      ...base,
    ];
  }
  return base;
}

function buildTracker(mode: Phase7MockOptions["trackerMode"] = "default") {
  if (mode === "error") return null;
  return {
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
  };
}

export async function mockAestheticPhonePhase7(page: Page, options: Phase7MockOptions = {}) {
  const calls: RecordedCall[] = [];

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

  // SINGLE dispatcher for /rora/main/** because Playwright runs handlers in
  // REVERSE registration order (last-registered wins). Specific handlers
  // would be shadowed by a wildcard catch-all here.
  await page.route("**/rora/main/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;

    if (path.endsWith("/rora/main/csrf")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ token: "phase7-csrf-token" }),
      });
    }
    if (path.endsWith("/rora/main/me")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ user: { id: 1001, username: "visual_user", display_name: "Visual User", profile_picture: "" } }),
      });
    }
    if (path.endsWith("/rora/main/legal/consent-status")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          acceptedAll: true,
          requiredVersions: { terms: "current", privacy: "current" },
          acceptedTerms: { isCurrent: true, version: "current", acceptedAt: "2026-01-01T00:00:00.000Z" },
          acceptedPrivacy: { isCurrent: true, version: "current", acceptedAt: "2026-01-01T00:00:00.000Z" },
        }),
      });
    }
    if (path.endsWith("/rora/main/verses/joined-list")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          joined: [{ verseType: "aesthetics", title: "Aesthetics Verse" }],
          defaultVerse: "aesthetics",
          pinned: ["aesthetics"],
          favourites: ["aesthetics"],
        }),
      });
    }
    if (path.endsWith("/rora/main/verses/joined")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          subaccounts: [{ verseType: "aesthetics", id: SELF_ID, username: "visual_user" }],
          settingsContext: { defaultVerse: "aesthetics", pinnedVerses: ["aesthetics"], favouriteVerses: ["aesthetics"] },
        }),
      });
    }
    if (path.endsWith("/rora/main/verses/metadata")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ metadata: {} }) });
    }
    if (path.endsWith("/rora/main/calls/active")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ activeCall: null }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });

  await page.route("**/verses/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method().toUpperCase();
    if (!path.startsWith("/verses/")) return route.fallback();

    if (path.includes("/verses/resolve/")) {
      return record(route, 200, { verseId: 501 });
    }

    if (path.includes("/verses/enter/")) {
      const routePayload = { id: 501, layout: {}, regions: {}, features: [] };
      return record(route, 200, {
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
          rooms: [
            { id: 1, key: "main", name: "main", pinned: true, unread: 1, presence: { active: 4 } },
            { id: 2, key: "softgirl", name: "softgirl", unread: 0, presence: { active: 2 } },
            { id: 3, key: "y2k", name: "y2k", unread: 0, presence: { active: 3 } },
          ],
        },
        subAcc: {
          id: SELF_ID,
          versetype: "aesthetics",
          username: "visual_user",
          profiledata: {
            username: "visual_user",
            name: "Visual User",
            bio: "curates texture",
            pfp: image("AV"),
            banner: image("BAN"),
          },
          acc_settings: { followers_count: 12, following_count: 8 },
        },
      });
    }

    // Activity
    if (path.endsWith("/verses/activity/unread-count")) {
      return record(route, 200, { ok: true, unread: options.unreadCount ?? 3 });
    }
    if (path.endsWith("/verses/activity") && method === "GET") {
      return record(route, 200, { ok: true, items: buildActivity(options.activityMode) });
    }
    if (path.endsWith("/verses/activity/read") && method === "POST") return record(route, 200, { ok: true, updated: 1 });
    if (path.endsWith("/verses/activity/read-all") && method === "POST") return record(route, 200, { ok: true, updated: 3 });
    if (path.endsWith("/verses/activity/unread") && method === "POST") return record(route, 200, { ok: true, updated: 1 });
    if (path.endsWith("/verses/activity/delete") && method === "POST") return record(route, 200, { ok: true, deleted: 1 });
    if (path.endsWith("/verses/users/follow/request/respond") && method === "POST") return record(route, 200, { ok: true });

    // Profile
    const savedMatch = path.match(/\/verses\/users\/subacc\/([^/]+)\/saved$/);
    if (savedMatch && method === "GET") {
      if (savedMatch[1] === PRIVATE_ID) return record(route, 403, { error: "Account is private" });
      return record(route, 200, {
        ok: true,
        savedPosts: buildPosts(options.feedMode === "media-heavy" ? "media-heavy" : "items").slice(0, 4),
      });
    }

    const postsMatch = path.match(/\/verses\/users\/subacc\/([^/]+)\/posts$/);
    if (postsMatch && method === "GET") {
      if (postsMatch[1] === PRIVATE_ID) return record(route, 403, { error: "Account is private" });
      return record(route, 200, { ok: true, posts: buildPosts(options.feedMode === "media-heavy" ? "media-heavy" : "items") });
    }

    const profileMatch = path.match(/\/verses\/users\/subacc\/([^/]+)$/);
    if (profileMatch && method === "GET") {
      const id = profileMatch[1];
      if (id === PRIVATE_ID || options.profileMode === "private") {
        return record(route, 200, {
          me: { id: SELF_ID },
          user: {
            id,
            profiledata: { username: "locked", name: "Locked", pfp: image("LK") },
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

    // DMs
    if (path.endsWith("/verses/dm/thread") && method === "POST") return record(route, 200, { ok: true, thread: { id: "dm-created" } });
    if (path.endsWith("/verses/dm/messages") && method === "GET") {
      if (options.messagesMode === "send-failure") {
        return record(route, 200, { ok: true, messages: [], thread: { id: "dm-created", title: "Aurora", isGroup: false } });
      }
      return record(route, 200, { ok: true, messages: [], thread: { id: "dm-created", title: "Aurora", isGroup: false } });
    }
    if (path.endsWith("/verses/dm/message") && method === "POST") {
      if (options.messagesMode === "send-failure") {
        return record(route, 500, { error: "send failed" });
      }
      return record(route, 200, { ok: true, message: { id: "msg-new", body: "sent" } });
    }
    if (path.endsWith("/verses/dm/read") && method === "POST") return record(route, 200, { ok: true });
    if (path.endsWith("/verses/dm/threads") && method === "GET") {
      return record(route, 200, {
        threads: options.messagesMode === "empty" ? [] : [
          {
            id: "dm-thread-1",
            counterpart: { id: 2002, username: "leahspikes", displayName: "leah spikes", pfp: image("L") },
            unreadCount: 2,
            lastMessage: { body: "ping", createdAt: new Date().toISOString() },
          },
        ],
      });
    }

    // Rooms
    const roomsMatch = path.match(/\/verses\/(\d+)\/rooms$/);
    if (roomsMatch && method === "GET") {
      return record(route, 200, {
        ok: true,
        rooms: [
          { id: 1, key: "main", name: "main", pinned: true, unread: 1, presence: { active: 4 } },
          { id: 2, key: "softgirl", name: "softgirl", unread: 0, presence: { active: 2 } },
          { id: 3, key: "y2k", name: "y2k", unread: 0, presence: { active: 3 } },
        ],
      });
    }
    if (path.endsWith("/chat/messages") && method === "GET") return record(route, 200, { ok: true, messages: [] });
    if (path.endsWith("/chat/send") && method === "POST") return record(route, 200, { ok: true, message: { id: "r-new", body: "sent" } });
    if (path.endsWith("/chat/presence/heartbeat") && method === "POST") return record(route, 200, { ok: true });
    if (path.endsWith("/chat/summary") && method === "GET") return record(route, 200, { ok: true, rooms: [] });
    if (path.endsWith("/chat/active") && method === "GET") return record(route, 200, { ok: true });

    // Boards
    if (path.endsWith("/verses/boards") && method === "GET") {
      return record(route, 200, { ok: true, boards: buildBoards(options.boardsMode) });
    }
    if (path.endsWith("/verses/boards") && method === "POST") {
      return record(route, 201, { ok: true, board: { id: "board-created", name: "Created board", items: [] } });
    }
    if (path.endsWith("/verses/boards/my-saves") && method === "GET") return record(route, 200, { ok: true, savedBoardIds: [] });
    const boardItemsMatch = path.match(/\/verses\/boards\/([^/]+)\/items$/);
    if (boardItemsMatch && method === "POST") return record(route, 200, { ok: true, saved: true });
    if (boardItemsMatch && method === "DELETE") return record(route, 200, { ok: true, saved: false });
    const boardMatch = path.match(/\/verses\/boards\/([^/]+)$/);
    if (boardMatch && method === "GET") {
      const boards = buildBoards(options.boardsMode);
      const board = boards.find((row) => row.id === boardMatch[1]) || boards[0] || null;
      return record(route, 200, { ok: true, board });
    }
    if (boardMatch && method === "PATCH") return record(route, 200, { ok: true, board: { id: boardMatch[1], name: "Edited" } });
    if (boardMatch && method === "DELETE") return record(route, 200, { ok: true });

    // Tracker
    if (path.endsWith("/verses/aesthetic/tracker") && method === "GET") {
      if (options.trackerMode === "error") return record(route, 500, { error: "tracker offline" });
      return record(route, 200, { ok: true, tracker: buildTracker(options.trackerMode) });
    }
    if (path.endsWith("/verses/aesthetic/tracker/refresh") && method === "POST") {
      return record(route, 200, { ok: true, tracker: buildTracker(options.trackerMode) });
    }

    // Settings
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
    if (path.endsWith("/verses/settings") && (method === "PATCH" || method === "PUT")) return record(route, 200, { ok: true, settings: {} });
    if (path.endsWith("/verses/settings/profile-media") && method === "POST") return record(route, 200, { ok: true, kind: "pfp", url: image("UP") });

    // Search/Explore/Discovery
    if (path.endsWith("/verses/search/submit") && method === "POST") {
      return record(route, 200, { ok: true, seed: { id: "seed-1", title: "search seed" } });
    }
    if (path.endsWith("/verses/search/history") && method === "GET") {
      return record(route, 200, { ok: true, items: [{ id: "hist-1", query: "noir" }, { id: "hist-2", query: "gold ribbon" }] });
    }
    const historyMatch = path.match(/\/verses\/search\/history\/([^/]+)$/);
    if (historyMatch && method === "DELETE") return record(route, 200, { ok: true });
    if (path.endsWith("/verses/aesthetic/discovery") && method === "GET") {
      return record(route, 200, {
        ok: true,
        items: [
          { id: "ethereal", title: "Ethereal" },
          { id: "softgirl", title: "Soft Girl" },
          { id: "grunge", title: "Grunge" },
          { id: "y2k", title: "Y2K" },
        ],
      });
    }
    if (path.endsWith("/verses/aesthetics/explore") && method === "GET") {
      return record(route, 200, { ok: true, items: [], trending: [{ tag: "noir" }, { tag: "ribbon" }] });
    }
    if (path.endsWith("/verses/users/search") && method === "GET") {
      return record(route, 200, {
        ok: true,
        users: [
          { id: OTHER_ID, username: "aurora", displayName: "Aurora", pfp: image("AU") },
          { id: "sub-300", username: "grunge", displayName: "grunge", pfp: image("GR") },
        ],
      });
    }

    // Feed/Posts
    if (path.endsWith("/verses/feed/item") && method === "GET") {
      const posts = buildPosts(options.feedMode);
      return record(route, 200, { ok: true, post: posts[0] || null, related: posts.slice(1, 4) });
    }
    if (path.endsWith("/verses/feed") && method === "GET") {
      if (options.feedMode === "error") return record(route, 500, { error: "feed offline" });
      return record(route, 200, { ok: true, items: buildPosts(options.feedMode), nextCursor: null });
    }
    if (path.endsWith("/verses/feed/event") && method === "POST") return record(route, 200, { ok: true });
    if (path.endsWith("/verses/feed/seed-event") && method === "POST") return record(route, 200, { ok: true });
    if (path.endsWith("/verses/feed/seed-item") && method === "GET") return record(route, 200, { ok: true });

    const likeMatch = path.match(/\/verses\/posts\/([^/]+)\/like$/);
    if (likeMatch && method === "POST") return record(route, 200, { ok: true, liked: true, like_count: 13 });
    const commentsMatch = path.match(/\/verses\/posts\/([^/]+)\/comments$/);
    if (commentsMatch && method === "GET") return record(route, 200, { ok: true, comments: [] });
    if (commentsMatch && method === "POST") return record(route, 200, { ok: true, comment: { id: "c-new", body: "ok" } });
    const viewsMatch = path.match(/\/verses\/posts\/([^/]+)\/view$/);
    if (viewsMatch && method === "POST") return record(route, 200, { ok: true });
    const savesMatch = path.match(/\/verses\/posts\/([^/]+)\/saves$/);
    if (savesMatch && method === "GET") return record(route, 200, { ok: true, saves: [] });

    // Composer
    if (path.endsWith("/verses/aesthetic/posts/create") && method === "POST") {
      if (options.composerMode === "upload-failure") {
        return record(route, 500, { error: "upload failed" });
      }
      return record(route, 200, { ok: true, post: { id: "post-new" } });
    }
    if (path.endsWith("/verses/aesthetic/posts/update") && method === "POST") {
      return record(route, 200, { ok: true, post: { id: "post-1" } });
    }
    if (path.endsWith("/verses/aesthetic/posts/get") && method === "GET") {
      return record(route, 200, {
        ok: true,
        post: { id: "post-1", caption: "edit me", media: [{ url: image("E1"), type: "image" }], visibility: "public" },
      });
    }

    // Wildcards: 2xx everywhere else
    if (method === "GET") return record(route, 200, {});
    return record(route, 200, { ok: true });
  });

  return { calls };
}

export async function gotoAestheticPhone(
  page: Page,
  surface = "feed",
  options: Phase7MockOptions = {},
) {
  const mock = await mockAestheticPhonePhase7(page, options);
  await page.goto(`/verse/aesthetics/${surface}`);
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle");
  // Wait explicitly for the runtime root if we're on a phone-width viewport.
  // On desktop / tablet widths the caller asserts the negative — they will
  // skip this wait by passing a non-phone viewport before calling.
  const viewport = page.viewportSize();
  if (viewport && viewport.width < 600) {
    await expect(page.locator(PHONE_ROOT_SELECTOR).first()).toBeVisible({ timeout: 60000 });
    // Stabilize animations so layout reads are deterministic.
    await page.addStyleTag({
      content: `*,*::before,*::after{animation-duration:0ms!important;animation-delay:0ms!important;transition-duration:0ms!important;transition-delay:0ms!important;caret-color:transparent!important;}`,
    });
  }
  return mock;
}

export const PHONE_ROOT_SELECTOR =
  '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

export const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];
