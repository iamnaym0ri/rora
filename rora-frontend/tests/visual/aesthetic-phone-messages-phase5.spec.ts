// AESTHETIC PHONE — Phase 5 visual coverage for Messages
// (parking3.md §TEST REQUIREMENTS FOR PHASE 5).
//
// Scope:
//   - /verse/aesthetics/messages renders the real phone Messages, not the
//     Phase 1 placeholder
//   - Aesthetic phone shell/topbar/tabbar still render
//   - No Main / tablet chrome leaks into the runtime
//   - Rooms / DMs segmented control
//   - Pinned `main` ✦ + public rooms (softgirl / y2k where fixture supports)
//   - Room unread / live counts where fixture supports them
//   - DM thread rows with online dot, group glyph, unread badge
//   - Opening a room renders the full-screen room chat detail
//   - Opening a DM renders the full-screen DM thread detail
//   - Chat detail hides the tab bar
//   - Room send uses existing /verses/chat/send
//   - DM send uses existing POST /verses/dm/message
//   - Opening a DM fires /verses/dm/read
//   - Send failure preserves draft + shows retry/error
//   - Composer input is 16px minimum
//   - Keyboard inset simulation hides the tab bar
//   - Attachment sheet opens, native file picker exists
//   - Group manage sheet renders for group DMs
//   - Presence heartbeat fires for room chat detail
//   - Back closes sheet → detail → inbox
//   - /verse/aesthetics/compose still works
//   - /verse/aesthetics/feed/item still works
//   - No horizontal overflow at 360/390/430
//   - Tablet/desktop Aesthetic paths do not mount phone Messages
//
// Does NOT touch backend / API / Supabase / recipe / payload contracts.

import { expect, test, Page, Route } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const PHONE_ROOT_SELECTOR =
  '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

const ROOMS_FIXTURE = [
  { id: 1, name: "main", label: "main", description: "Aesthetic main room", sort_index: 0, activeCount: 14, unreadCount: 3 },
  { id: 2, name: "softgirl", label: "softgirl", description: "Soft palette + pastel coquette", sort_index: 1, activeCount: 4, unreadCount: 0 },
  { id: 3, name: "y2k", label: "y2k", description: "Y2K nostalgia", sort_index: 2, activeCount: 7, unreadCount: 1 },
];

const DM_THREADS_FIXTURE = [
  {
    id: "dm-aurora",
    other: {
      id: "sub-200",
      profiledata: { username: "aurora", name: "Aurora", pfp: "" },
      presence: "online",
    },
    isGroup: false,
    lastMessageText: "send the moodboard",
    lastMessageAt: new Date(Date.now() - 60_000).toISOString(),
    unreadCount: 2,
  },
  {
    id: "dm-group-noir",
    title: "Noir collective",
    isGroup: true,
    others: [
      { id: "sub-301", profiledata: { username: "void", name: "Void", pfp: "" } },
      { id: "sub-302", profiledata: { username: "dust", name: "Dust", pfp: "" } },
      { id: "sub-303", profiledata: { username: "rune", name: "Rune", pfp: "" } },
    ],
    members: [
      { id: "sub-301", profiledata: { username: "void", name: "Void", pfp: "" } },
      { id: "sub-302", profiledata: { username: "dust", name: "Dust", pfp: "" } },
      { id: "sub-303", profiledata: { username: "rune", name: "Rune", pfp: "" } },
      { id: "9001", profiledata: { username: "visual_user", name: "Visual User", pfp: "" } },
    ],
    lastMessageText: "[attachment]",
    lastMessageAt: new Date(Date.now() - 600_000).toISOString(),
    unreadCount: 0,
    createdBySubaccountId: "9001",
  },
];

const ROOM_MESSAGES_FIXTURE = [
  {
    id: "rm-1",
    content: "first post in main",
    attachments: [
      {
        name: "midnight-study.svg",
        type: "image/svg+xml",
        url: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#171118"/></svg>')}`,
      },
    ],
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    sender_subaccount_id: "sub-401",
    sender: { profiledata: { username: "noir", name: "Noir", pfp: "" } },
  },
  {
    id: "rm-2",
    content: "second post for the grid",
    createdAt: new Date(Date.now() - 4 * 60_000).toISOString(),
    sender_subaccount_id: "sub-402",
    sender: { profiledata: { username: "ash", name: "Ash", pfp: "" } },
  },
];

const DM_MESSAGES_FIXTURE = [
  {
    id: "dmm-1",
    content: "hey",
    createdAt: new Date(Date.now() - 3 * 60_000).toISOString(),
    sender_subaccount_id: "sub-200",
    sender: { profiledata: { username: "aurora", name: "Aurora", pfp: "" } },
  },
];

type Phase5MockState = {
  rooms?: typeof ROOMS_FIXTURE;
  threads?: typeof DM_THREADS_FIXTURE;
  roomMessages?: typeof ROOM_MESSAGES_FIXTURE;
  dmMessages?: typeof DM_MESSAGES_FIXTURE;
  dmThreadDetail?: Record<string, unknown> | null;
  sendFailures?: number; // first N /chat/send or /dm/message calls fail
  failRoomMessages?: boolean;
};

type Phase5MockResult = {
  calls: Array<{
    method: string;
    path: string;
    body?: unknown;
    query?: Record<string, string>;
    contentType?: string;
  }>;
  state: Required<Phase5MockState>;
};

async function mockPhase5Api(page: Page, options: Phase5MockState = {}): Promise<Phase5MockResult> {
  const state = {
    rooms: options.rooms ?? ROOMS_FIXTURE,
    threads: options.threads ?? DM_THREADS_FIXTURE,
    roomMessages: options.roomMessages ?? ROOM_MESSAGES_FIXTURE,
    dmMessages: options.dmMessages ?? DM_MESSAGES_FIXTURE,
    dmThreadDetail:
      options.dmThreadDetail ??
      ({
        id: "dm-group-noir",
        title: "Noir collective",
        isGroup: true,
        createdBySubaccountId: "9001",
        members: [
          { id: "sub-301", profiledata: { username: "void", name: "Void" } },
          { id: "sub-302", profiledata: { username: "dust", name: "Dust" } },
          { id: "sub-303", profiledata: { username: "rune", name: "Rune" } },
          { id: "9001", profiledata: { username: "visual_user", name: "Visual User" } },
        ],
      } as Record<string, unknown>),
    sendFailures: options.sendFailures ?? 0,
    failRoomMessages: options.failRoomMessages ?? false,
  } satisfies Required<Phase5MockState>;
  const calls: Phase5MockResult["calls"] = [];
  let sendAttempts = 0;

  const recorder = async (route: Route, status: number, body: unknown) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method().toUpperCase();
    const query: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      query[key] = value;
    });
    const contentType = (await request.headerValue("content-type").catch(() => null)) || "";
    let parsedBody: unknown = null;
    try {
      if (contentType.startsWith("multipart/form-data")) {
        parsedBody = request.postData() || null;
      } else {
        parsedBody = request.postDataJSON();
      }
    } catch {
      parsedBody = request.postData() || null;
    }
    calls.push({ method, path, body: parsedBody, query, contentType });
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

    if (path.includes("/verses/resolve/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ verseId: 501 }),
      });
    }

    if (path.includes("/verses/enter/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verse: {
            id: 501,
            key: "aesthetics",
            rooms: state.rooms,
            routes: {
              feed: { id: 501, layout: {}, regions: {}, features: [] },
              messages: { id: 501, layout: {}, regions: {}, features: [] },
            },
          },
          subAcc: {
            id: 9001,
            versetype: "aesthetics",
            username: "visual_user",
            profiledata: { username: "visual_user", name: "Visual User" },
          },
        }),
      });
    }

    if (path.endsWith("/verses/settings")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ settings: {} }),
      });
    }

    if (path.endsWith("/verses/feed")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [], nextCursor: null }),
      });
    }

    if (path.endsWith("/verses/dm/threads") && method === "GET") {
      return recorder(route, 200, { threads: state.threads });
    }

    if (path.endsWith("/verses/dm/messages") && method === "GET") {
      return recorder(route, 200, {
        messages: state.dmMessages,
        thread: state.dmThreadDetail,
      });
    }

    if (path.endsWith("/verses/dm/message") && method === "POST") {
      sendAttempts += 1;
      if (sendAttempts <= (state.sendFailures || 0)) {
        return recorder(route, 500, { error: "send failed" });
      }
      return recorder(route, 200, { ok: true, message: { id: `srv-${sendAttempts}` } });
    }

    if (path.endsWith("/verses/dm/read") && method === "POST") {
      return recorder(route, 200, { ok: true });
    }

    if (path.endsWith("/verses/dm/group/leave") && method === "POST") {
      return recorder(route, 200, { ok: true });
    }

    if (path.endsWith("/verses/dm/thread/delete") && method === "POST") {
      return recorder(route, 200, { ok: true });
    }

    if (path.endsWith("/verses/chat/messages") && method === "GET") {
      if (state.failRoomMessages) {
        return recorder(route, 503, { error: "room refresh unavailable" });
      }
      return recorder(route, 200, { messages: state.roomMessages });
    }

    if (path.endsWith("/verses/chat/send") && method === "POST") {
      sendAttempts += 1;
      if (sendAttempts <= (state.sendFailures || 0)) {
        return recorder(route, 500, { error: "send failed" });
      }
      return recorder(route, 200, { ok: true, message: { id: `srv-${sendAttempts}` } });
    }

    if (path.endsWith("/verses/chat/presence/heartbeat") && method === "POST") {
      return recorder(route, 200, { ok: true });
    }

    if (path.endsWith("/verses/chat/summary") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ summary: { unreadCount: 0, latestMessagePreview: "", latestMessageAt: null } }),
      });
    }

    if (path.endsWith("/verses/chat/active") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ members: [] }),
      });
    }

    // Only short-circuit api-shaped paths. Vite dev source URLs such as
    // `/src/verses/aestheticPhone/AestheticPhoneShell.jsx` also match
    // **/verses/** and must fall through to the real dev server.
    const isApiPath = path.startsWith("/verses/");
    if (!isApiPath) {
      return route.fallback();
    }
    if (method === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
    }
    if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    return route.fallback();
  });

  return { calls, state };
}

async function gotoAestheticPhone(
  page: Page,
  surface = "messages",
  search = "",
  options: Phase5MockState = {}
) {
  await mockAuthenticatedApi(page);
  const mock = await mockPhase5Api(page, options);
  await page.goto(`/verse/aesthetics/${surface}${search}`);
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

test.describe("aesthetic-phone-messages-phase5", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`Messages route renders real inbox at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoAestheticPhone(page, "messages");

      // 4. No Main shell / topbar / dock inside the runtime.
      await expect(page.locator(".main-shell-root")).toHaveCount(0);
      await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
      await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);

      // 5. No tablet dock / tracker rail leak.
      await expect(page.locator(".aest-tablet-bottom-dock")).toHaveCount(0);
      await expect(page.locator(".aest-tablet-tracker-rail")).toHaveCount(0);

      // 3. Aesthetic phone shell/topbar/tabbar still render.
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="topbar"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toBeVisible();

      // 1. Real Messages renders (no Phase 1 placeholder).
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-tab-body"][data-tab="messages"]`)).toHaveCount(0);

      // 6. Rooms / DMs segmented control.
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"]`)).toBeVisible();

      // 47. No horizontal overflow.
      await expectNoHorizontalOverflow(page);
    });
  }

  test("rooms segment renders pinned main with ✦ and public rooms", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    // 7 + 8.
    const rows = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"]`);
    await expect(rows).toHaveCount(3);
    const first = rows.nth(0);
    await expect(first).toHaveAttribute("data-pinned", "true");
    await expect(first).toHaveAttribute("data-room-key", "main");
    await expect(rows.nth(1)).toHaveAttribute("data-room-key", "softgirl");
    await expect(rows.nth(2)).toHaveAttribute("data-room-key", "y2k");
    // 9. Live counts render.
    await expect(rows.nth(0)).toContainText(/live|Pinned/i);
  });

  test("inbox supports swipe switching between DMs and rooms without a private-messages row", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");
    const inbox = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-inbox"]`);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-private-messages"]`)).toHaveCount(0);
    await expect(inbox).toHaveAttribute("data-segment", "dms");

    await inbox.dispatchEvent("touchstart", { touches: [{ identifier: 1, clientX: 320, clientY: 260 }] });
    await inbox.dispatchEvent("touchend", { changedTouches: [{ identifier: 1, clientX: 80, clientY: 264 }] });
    await expect(inbox).toHaveAttribute("data-segment", "rooms");

    await inbox.dispatchEvent("touchstart", { touches: [{ identifier: 2, clientX: 80, clientY: 260 }] });
    await inbox.dispatchEvent("touchend", { changedTouches: [{ identifier: 2, clientX: 320, clientY: 264 }] });
    await expect(inbox).toHaveAttribute("data-segment", "dms");
  });

  test("DMs segment renders thread rows with online dot, group glyph, and unread badges", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="dms"]`).click();

    // 10.
    const dmRows = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-row"]`);
    await expect(dmRows).toHaveCount(2);

    // 11 + 12.
    const aurora = dmRows.first();
    await expect(aurora).toHaveAttribute("data-thread-id", "dm-aurora");
    await expect(aurora).toHaveAttribute("data-online", "true");
    await expect(aurora.locator('[data-role="phone-dm-online"]')).toBeVisible();
    await expect(aurora.locator('[data-role="phone-dm-unread"]')).toBeVisible();

    const group = dmRows.nth(1);
    await expect(group).toHaveAttribute("data-group", "true");
    await expect(group.locator('[data-role="phone-dm-group"]')).toBeVisible();
  });

  test("opening a room mounts full-screen room chat detail and hides tab bar", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    // 13 + 14.
    const detail = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-detail"]`);
    await expect(detail).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "true");

    const roomTextStyles = await detail.locator(".av-phone-chat-msg__text").evaluateAll((nodes) =>
      nodes.map((node) => {
        const style = window.getComputedStyle(node as HTMLElement);
        return {
          background: style.backgroundColor,
          borderWidth: style.borderTopWidth,
          paddingTop: style.paddingTop,
        };
      })
    );
    expect(roomTextStyles.length).toBeGreaterThan(0);
    expect(roomTextStyles.every((row) => row.background === "rgba(0, 0, 0, 0)")).toBeTruthy();
    expect(roomTextStyles.every((row) => row.borderWidth === "0px")).toBeTruthy();
    expect(roomTextStyles.every((row) => row.paddingTop === "0px")).toBeTruthy();

    // 15. Room chat loads via existing /chat/messages.
    await expect.poll(() =>
      mock.calls.some((c) => c.path.endsWith("/verses/chat/messages") && c.method === "GET")
    ).toBeTruthy();

    // 21. Back returns to Messages inbox.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-back"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-detail"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-inbox"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "false");
  });

  test("room send uses existing /chat/send and refreshes list", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    const input = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-input"]`);
    await input.fill("hello from phone");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-send"]`).click();

    // 16.
    await expect.poll(() =>
      mock.calls.some((c) => c.path.endsWith("/verses/chat/send") && c.method === "POST")
    ).toBeTruthy();
    const sendCall = mock.calls.find((c) => c.path.endsWith("/verses/chat/send"));
    const sendBody = typeof sendCall?.body === "string"
      ? sendCall.body
      : JSON.stringify(sendCall?.body ?? "");
    expect(sendBody).toContain("hello from phone");
  });

  test("room send failure preserves draft and shows retry / error state", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "messages", "", { sendFailures: 1 });
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    const input = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-input"]`);
    await input.fill("retry-me");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-send"]`).click();

    // 17.
    const sendError = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-send-error"]`);
    await expect(sendError).toBeVisible();
    await expect(input).toHaveValue("retry-me");

    // Retry succeeds.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-send-retry"]`).click();
    await expect.poll(() =>
      mock.calls.filter((c) => c.path.endsWith("/verses/chat/send")).length
    ).toBeGreaterThanOrEqual(2);
  });

  test("failed message polling backs off and Retry recovers without a request storm", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "messages", "", { failRoomMessages: true });
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    const error = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-error"]`);
    await expect(error).toBeVisible();
    const callsAfterFailure = mock.calls.filter((call) => call.path.endsWith("/verses/chat/messages")).length;
    await page.waitForTimeout(1200);
    expect(mock.calls.filter((call) => call.path.endsWith("/verses/chat/messages")).length).toBe(callsAfterFailure);

    mock.state.failRoomMessages = false;
    await error.getByRole("button", { name: "Retry" }).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-msg"]`)).toHaveCount(2);
    await expect(error).toHaveCount(0);
  });

  test("a background refresh failure keeps the last valid conversation visible", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    const rows = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-msg"]`);
    await expect(rows).toHaveCount(2);
    const successfulCalls = mock.calls.filter((call) => call.path.endsWith("/verses/chat/messages")).length;
    mock.state.failRoomMessages = true;
    await expect.poll(
      () => mock.calls.filter((call) => call.path.endsWith("/verses/chat/messages")).length,
      { timeout: 6000 }
    ).toBeGreaterThan(successfulCalls);

    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("first post in main");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-error"]`)).toHaveCount(0);
  });

  test("DMs detail loads via /dm/messages, opens marks read, and shows back to inbox", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="dms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-row"][data-thread-id="dm-aurora"]`).click();

    // 22 + 23 + 24.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-detail"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "true");
    await expect.poll(() =>
      mock.calls.some((c) => c.path.endsWith("/verses/dm/messages") && c.method === "GET")
    ).toBeTruthy();

    // 26.
    await expect.poll(() =>
      mock.calls.some((c) => c.path.endsWith("/verses/dm/read") && c.method === "POST")
    ).toBeTruthy();

    // 31.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-back"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-detail"]`)).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-inbox"]`)).toBeVisible();
  });

  test("DM send uses existing POST /dm/message and failure preserves draft", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "messages", "", { sendFailures: 1 });
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="dms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-row"][data-thread-id="dm-aurora"]`).click();

    const input = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-input"]`);
    await input.fill("dm draft");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-send"]`).click();

    // 27.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-send-error"]`)).toBeVisible();
    await expect(input).toHaveValue("dm draft");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-send-retry"]`).click();

    // 25.
    await expect.poll(() =>
      mock.calls.filter((c) => c.path.endsWith("/verses/dm/message") && c.method === "POST").length
    ).toBeGreaterThanOrEqual(2);
  });

  test("composer input is 16px minimum", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    // 32.
    const input = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-input"]`);
    const fontSize = await input.evaluate((el) => Number.parseFloat(window.getComputedStyle(el).fontSize || "0"));
    expect(fontSize).toBeGreaterThanOrEqual(16);
  });

  test("keyboard inset simulation: shell flips data-keyboard-open and tabbar stays hidden", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (!root) return;
      root.style.setProperty("--mobile-keyboard-inset", "300px");
      if (window.visualViewport) {
        window.visualViewport.dispatchEvent(new Event("resize"));
      }
      window.dispatchEvent(new Event("resize"));
    }, PHONE_ROOT_SELECTOR);

    const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
    await expect.poll(async () => shell.getAttribute("data-keyboard-open")).toBe("true");
    // 33.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "true");
  });

  test("attachment sheet opens with native file input and back closes sheet before detail", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    // 34.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-attach"]`).click();
    const sheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-attachment-sheet"]`);
    await expect(sheet).toBeVisible();

    // 35.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-native-file"]`)).toHaveCount(1);

    // 41 + 36. Dragging down from the top closes only the sheet, leaving
    // the chat detail intact.
    const grip = sheet.locator('[data-role="sheet-grip"]');
    await grip.dispatchEvent("pointerdown", {
      pointerId: 1,
      pointerType: "touch",
      clientX: 180,
      clientY: 500,
      bubbles: true,
      cancelable: true,
    });
    await grip.dispatchEvent("pointermove", {
      pointerId: 1,
      pointerType: "touch",
      clientX: 180,
      clientY: 610,
      bubbles: true,
      cancelable: true,
    });
    await grip.dispatchEvent("pointerup", {
      pointerId: 1,
      pointerType: "touch",
      clientX: 180,
      clientY: 610,
      bubbles: true,
      cancelable: true,
    });
    await expect(sheet).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-detail"]`)).toBeVisible();

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-attach"]`).click();
    const backdropSheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-attachment-sheet"]`);
    await expect(backdropSheet).toBeVisible();
    await backdropSheet.locator('[data-role="sheet-backdrop"]').click();
    await expect(backdropSheet).toHaveCount(0);
  });

  test("image lightbox owns Escape and keyboard focus, then restores its trigger", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();

    const trigger = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-image"]`).first();
    await trigger.click();
    const lightbox = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-lightbox"]`);
    const close = lightbox.locator('[data-role="phone-chat-lightbox-back"]');
    await expect(lightbox).toBeVisible();
    await expect(close).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(lightbox).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-detail"]`)).toBeVisible();
  });

  test("group manage sheet opens on DM group thread", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="dms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-dm-row"][data-thread-id="dm-group-noir"]`).click();

    // 37.
    const groupBtn = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-group-open"]`);
    await expect(groupBtn).toBeVisible();
    await groupBtn.click();
    const sheet = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-chat-group-sheet"]`);
    await expect(sheet).toBeVisible();

    // 38. Sheet has member list and an owner-only delete entry (fixture
    //     marks 9001 as createdBy).
    await expect(sheet.locator('[data-role="phone-chat-group-members"]')).toBeVisible();
    await expect(sheet.locator('[data-role="phone-chat-group-delete"]')).toBeVisible();
  });

  test("presence heartbeat fires inside a room chat detail", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "messages");
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages-segments"] [data-segment="rooms"]`).click();
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-room-row"][data-room-key="main"]`).click();
    // 39.
    await expect.poll(() =>
      mock.calls.some((c) => c.path.endsWith("/verses/chat/presence/heartbeat") && c.method === "POST")
    ).toBeTruthy();
  });

  test("/verse/aesthetics/compose still works after Messages implementation", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");
    // 43.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-composer"]`)).toBeVisible();
  });

  test("/verse/aesthetics/feed/item?postId still works after Messages implementation", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed/item", "?postId=8201");
    // 44.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-post-focus"]`)).toBeVisible();
  });

  test("desktop and tablet-range Aesthetic paths do not mount phone Messages", async ({ page }) => {
    // 48 + 49.
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockPhase5Api(page);
    await page.goto("/verse/aesthetics/messages");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-messages"]')).toHaveCount(0);

    await page.setViewportSize({ width: 900, height: 1200 });
    await page.goto("/verse/aesthetics/messages");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-messages"]')).toHaveCount(0);
  });
});
