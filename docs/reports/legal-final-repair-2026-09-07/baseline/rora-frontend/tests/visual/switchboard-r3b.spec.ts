import { test, expect, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const SWITCHBOARD_KEY = "channel_hub_switchboard_v2";
const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "./test-results/recipe-era/self-verse-variant-layer/phase-04a-channel-hub-r3b-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

type ChannelOptions = {
  name?: string;
  postingState?: "enabled" | "read_only" | "disabled";
  unreadCount?: number;
  presenceCount?: number;
  topic?: string;
};

function channel(id: number, options: ChannelOptions = {}) {
  const presenceCount = options.presenceCount ?? 0;
  return {
    access: "readable",
    id,
    roomId: 501,
    slug: options.name || `channel-${id}`,
    name: options.name || `channel-${id}`,
    kind: "talk",
    topic: options.topic || `Purpose for ${options.name || `channel-${id}`}.`,
    readPolicy: "members",
    postingState: options.postingState || "enabled",
    latest: {
      messageId: `11111111-1111-4111-8111-${String(id).padStart(12, "0").slice(-12)}`,
      createdAt: "2026-07-22T15:58:00.000Z",
      safeText: `Latest safe line for ${options.name || `channel-${id}`}.`,
      author: { subaccountId: 7002, displayName: "Fixture Member" },
    },
    unreadCount: options.unreadCount ?? 0,
    presence: {
      activeCount: presenceCount,
      ...(presenceCount > 0
        ? {
            members: Array.from({ length: Math.min(4, presenceCount) }, (_, index) => ({
              subaccountId: 7100 + index,
              displayName: `Here ${index + 1}`,
            })),
            expiresAt: "2099-07-22T17:00:00.000Z",
          }
        : {}),
    },
    activityAt: "2026-07-22T15:58:00.000Z",
  };
}

function wallPage(channels: ReturnType<typeof channel>[], options: { nextCursor?: string | null; generatedAt?: string } = {}) {
  return {
    version: 1,
    kind: "wall",
    verseId: 41,
    generatedAt: options.generatedAt || "2026-07-22T16:00:00.000Z",
    cursor: null,
    nextCursor: options.nextCursor ?? null,
    rooms: channels.length ? [{ id: 501, name: "Workshop", channels }] : [],
  };
}

function messagePayload(channelId: number) {
  return {
    messages: [
      {
        id: 8101 + channelId,
        room_id: 501,
        channel_id: channelId,
        sender_subaccount_id: 7002,
        content: `Live selected-stage message for channel ${channelId}.`,
        created_at: "2026-07-22T15:59:00.000Z",
        sender: {
          id: 7002,
          verse_id: 41,
          profiledata: { username: "fixture-member", name: "Fixture Member" },
        },
      },
    ],
  };
}

async function mockLiveApi(page: Page, options: {
  head?: ReturnType<typeof wallPage>;
  heads?: ReturnType<typeof wallPage>[];
  pages?: Record<string, ReturnType<typeof wallPage>>;
  wallStatus?: number;
  malformed?: boolean;
} = {}) {
  const requests: string[] = [];
  let headIndex = 0;
  await page.route("**/verses/41/channel-hub/wall-summary**", async (route) => {
    requests.push(route.request().url());
    if (options.wallStatus) {
      await route.fulfill({ status: options.wallStatus, contentType: "application/json", body: JSON.stringify({ code: "TEST_TYPED_ERROR" }) });
      return;
    }
    const url = new URL(route.request().url());
    const cursor = url.searchParams.get("cursor");
    const payload = cursor
      ? options.pages?.[cursor]
      : options.heads?.length
        ? options.heads[Math.min(headIndex++, options.heads.length - 1)]
        : (options.head || wallPage([
            channel(9001, { name: "general", unreadCount: 4, presenceCount: 2 }),
            channel(9002, { name: "questions", unreadCount: 1 }),
          ]));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(options.malformed ? { ...payload, runtime_flags: { leak: true } } : payload),
    });
  });
  await page.route("**/verses/chat/messages**", async (route) => {
    requests.push(route.request().url());
    const url = new URL(route.request().url());
    const channelId = Number(url.searchParams.get("channel_id") || 0);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(messagePayload(channelId)) });
  });
  return requests;
}

function harnessUrl({
  presentation = SWITCHBOARD_KEY,
  presentationStatus = "ready",
  target = null,
  role = "owner",
  legacyPayloadId = false,
}: {
  presentation?: string | null;
  presentationStatus?: string;
  target?: { roomId: number; channelId: number } | null;
  role?: "owner" | "member";
  legacyPayloadId?: boolean;
} = {}) {
  const params = new URLSearchParams();
  if (presentation != null) params.set("presentation", presentation);
  params.set("presentationStatus", presentationStatus);
  if (role === "member") params.set("role", role);
  if (legacyPayloadId) params.set("legacyPayloadId", "1");
  if (target) {
    params.set("room", String(target.roomId));
    params.set("channel", String(target.channelId));
  }
  return `/switchboard-integration-harness.html?${params.toString()}`;
}

async function waitForReady(page: Page) {
  await page.locator(".sbw-shell").waitFor({ state: "visible" });
  await page.locator(".sbw-skeleton").waitFor({ state: "detached" });
}

test.describe("R3B production branch and owner bridges", () => {
  test("legacy slug payload defers to the canonical runtime Verse ID", async ({ page }) => {
    const requests = await mockLiveApi(page);
    await page.goto(harnessUrl({ legacyPayloadId: true }));
    await waitForReady(page);

    await expect(page.locator("[data-channel-hub-presentation='switchboard']")).toHaveCount(1);
    await expect(page.locator(".sbw-shell")).toHaveCount(1);
    const wallRequest = requests.find((url) => url.includes("channel-hub/wall-summary"));
    expect(wallRequest).toBeTruthy();
    expect(new URL(wallRequest!).pathname).toContain("/verses/41/");
  });

  test("exact key mounts Switchboard, one aggregate wall owner, and exact existing stage coordinates", async ({ page }) => {
    const requests = await mockLiveApi(page);
    await page.goto(harnessUrl());
    await waitForReady(page);
    await expect(page.locator("[data-channel-hub-presentation='switchboard']")).toHaveCount(1);
    await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
    expect(requests.filter((url) => url.includes("channel-hub/wall-summary"))).toHaveLength(1);
    expect(requests.filter((url) => /\/(rooms|channels|active|summary)(?:\?|$)/.test(new URL(url).pathname))).toHaveLength(0);
    const wallUrl = new URL(requests.find((url) => url.includes("channel-hub/wall-summary"))!);
    expect(wallUrl.searchParams.get("limit")).toBe("30");
    expect(wallUrl.searchParams.has("cursor")).toBe(false);

    await page.locator(".sbw-node[data-channel-id='9001']").click();
    await expect(page).toHaveURL(/\/messages\?room=501&channel=9001$/);
    await expect(page.locator(".sbw-msg-text")).toHaveText("Live selected-stage message for channel 9001.");
    const stageRequest = requests.find((url) => url.includes("/verses/chat/messages"));
    expect(stageRequest).toBeTruthy();
    const stageUrl = new URL(stageRequest!);
    expect(stageUrl.searchParams.get("verseId")).toBe("41");
    expect(stageUrl.searchParams.get("room_id")).toBe("501");
    expect(stageUrl.searchParams.get("channel_id")).toBe("9001");
  });

  test("missing or malformed public values render unavailable, never either Channel Hub renderer", async ({ page }) => {
    for (const value of [null, "channel_hub_legacy", "switchboard_v2", "unknown"] as const) {
      const requests = await mockLiveApi(page);
      await page.goto(harnessUrl({ presentation: value }));
      await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
      await expect(page.locator(".sbw-shell")).toHaveCount(0);
      await expect(page.locator("[data-channel-hub-presentation-state='unavailable']")).toHaveCount(1);
      await expect(page.getByText("No historical interface has been loaded.")).toHaveCount(1);
      expect(requests.filter((url) => url.includes("channel-hub/wall-summary"))).toHaveLength(0);
    }
  });

  test("delayed recipe state shows loading truth with zero historical flash, then mounts Switchboard once", async ({ page }) => {
    await mockLiveApi(page);
    await page.goto(harnessUrl({ presentation: null, presentationStatus: "loading" }));
    await expect(page.locator("[data-channel-hub-presentation-state='loading']")).toHaveCount(1);
    await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
    await expect(page.locator(".sbw-shell")).toHaveCount(0);

    await page.evaluate((key) => {
      (window as typeof window & { __R3B_SET_PRESENTATION__: (value: string) => void })
        .__R3B_SET_PRESENTATION__(key);
    }, SWITCHBOARD_KEY);
    await waitForReady(page);
    await expect(page.locator("[data-channel-hub-presentation='switchboard']")).toHaveCount(1);
    await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
    await expect(page.locator("[data-channel-hub-presentation-state]")).toHaveCount(0);
  });

  test("the global self-verse launcher is the only Command entry and reaches its owner intent once", async ({ page }) => {
    // The launcher idles with a continuous drift animation, which never
    // satisfies Playwright's "stable" actionability gate. Reduced motion pins
    // it (the component honors prefers-reduced-motion) so this stays a real,
    // hit-tested click rather than a forced one.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mockLiveApi(page);
    await page.goto(harnessUrl());
    await waitForReady(page);
    // The recipe owns neither affordance; the shell-level launcher owns both
    // (Exit Verse lives inside the Command Panel it opens).
    await expect(page.locator("[data-sbw-command='true']")).toHaveCount(0);
    await expect(page.locator("[data-sbw-exit='true']")).toHaveCount(0);
    const launcher = page.locator("[data-role='verse-command-launcher']");
    await expect(launcher).toHaveCount(1);
    await launcher.click();
    const log = await page.evaluate(() => (window as typeof window & { __R3B_INTENTS__: Array<{ type: string }> }).__R3B_INTENTS__);
    expect(log.filter((entry) => entry.type === "OPEN_COMMAND_PANEL")).toHaveLength(1);
    expect(log.filter((entry) => entry.type === "EXIT_VERSE")).toHaveLength(0);
  });

  test("authorized off-page deep link resolves through opaque R2 pagination and keeps wall page one", async ({ page }) => {
    const requests = await mockLiveApi(page, {
      head: wallPage([channel(9001, { name: "general" })], { nextCursor: "opaque-a" }),
      pages: {
        "opaque-a": wallPage([channel(9099, { name: "off-page" })]),
      },
    });
    await page.goto(harnessUrl({ target: { roomId: 501, channelId: 9099 } }));
    await waitForReady(page);
    await expect(page.locator(".sbw-stage-mast-name")).toHaveText("off-page");
    await expect(page.locator(".sbw-node[data-channel-id='9099']")).toHaveCount(0);
    await expect(page.locator(".sbw-msg-text")).toContainText("9099");
    const wallRequests = requests.filter((url) => url.includes("channel-hub/wall-summary"));
    expect(wallRequests).toHaveLength(2);
    expect(new URL(wallRequests[1]).searchParams.get("cursor")).toBe("opaque-a");
  });

  test("foreign/private/invalid target falls to content-free Floor without a stage request", async ({ page }) => {
    const requests = await mockLiveApi(page, {
      head: wallPage([channel(9001, { name: "general" })]),
    });
    await page.goto(harnessUrl({ target: { roomId: 999, channelId: 9999 } }));
    await waitForReady(page);
    await expect(page.locator(".sbw-shell")).toHaveAttribute("data-phone-view", "floor");
    await expect(page.locator(".sbw-status-title")).toContainText(/unavailable/i);
    await expect(page.getByText("private-secret-channel")).toHaveCount(0);
    expect(requests.filter((url) => url.includes("/verses/chat/messages"))).toHaveLength(0);
  });

  test("Back/Forward reproduces Floor → channel 1 → channel 2 without a loop", async ({ page }) => {
    await mockLiveApi(page);
    await page.goto(harnessUrl());
    await waitForReady(page);
    await page.locator(".sbw-node[data-channel-id='9001']").click();
    await expect(page).toHaveURL(/channel=9001$/);
    await page.locator(".sbw-node[data-channel-id='9002']").click();
    await expect(page).toHaveURL(/channel=9002$/);

    await page.evaluate(() => window.history.back());
    await expect(page).toHaveURL(/channel=9001$/);
    await expect(page.locator(".sbw-stage-mast-name")).toHaveText("general");
    await page.evaluate(() => window.history.back());
    await expect(page).toHaveURL(/\/messages$/);
    await expect(page.locator(".sbw-shell")).toHaveAttribute("data-phone-view", "floor");
    await page.evaluate(() => window.history.forward());
    await expect(page).toHaveURL(/channel=9001$/);
    await page.evaluate(() => window.history.forward());
    await expect(page).toHaveURL(/channel=9002$/);
  });

  test("malformed R2 payload is an honest wall-level unavailable state with no legacy/card fallback", async ({ page }) => {
    const requests = await mockLiveApi(page, { malformed: true });
    await page.goto(harnessUrl());
    await expect(page.locator(".sbw-status-title")).toContainText(/unavailable|refresh/i);
    await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
    expect(requests.filter((url) => /\/(active|summary)(?:\?|$)/.test(new URL(url).pathname))).toHaveLength(0);
  });

  test("403 clears actor wall truth and does not retry", async ({ page }) => {
    const requests = await mockLiveApi(page, { wallStatus: 403 });
    await page.goto(harnessUrl());
    await expect(page.locator(".sbw-status-title")).toHaveText("Not available to you");
    expect(requests.filter((url) => url.includes("channel-hub/wall-summary"))).toHaveLength(1);
    await expect(page.locator(".sbw-node")).toHaveCount(0);
  });

  test("an in-flight Switchboard request is isolated when public presentation authority becomes invalid", async ({ page }) => {
    let markStarted!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    const released = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/verses/41/channel-hub/wall-summary**", async (route) => {
      markStarted();
      await released;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(wallPage([channel(9001, { name: "must-not-flash" })])),
      }).catch(() => {});
    });
    await page.goto(harnessUrl());
    await started;
    await page.evaluate(() => {
      (window as typeof window & { __R3B_SET_PRESENTATION__: (value: string) => void })
        .__R3B_SET_PRESENTATION__("channel_hub_legacy");
    });
    await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
    await expect(page.locator("[data-channel-hub-presentation-state='unavailable']")).toHaveCount(1);
    await expect(page.locator(".sbw-shell")).toHaveCount(0);
    release();
    await expect(page.getByText("must-not-flash")).toHaveCount(0);
  });

  test("account switch aborts old actor truth and only the new actor wall may render", async ({ page }) => {
    let firstRelease!: () => void;
    const firstReleased = new Promise<void>((resolve) => { firstRelease = resolve; });
    let calls = 0;
    await page.route("**/verses/41/channel-hub/wall-summary**", async (route) => {
      calls += 1;
      if (calls === 1) {
        await firstReleased;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(wallPage([channel(9001, { name: "account-a-private" })])),
        }).catch(() => {});
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(wallPage([channel(9002, { name: "account-b-wall" })])),
      });
    });
    await page.goto(harnessUrl());
    await expect.poll(() => calls).toBe(1);
    await page.evaluate(() => {
      (window as typeof window & { __R3B_SET_ACTOR__: (value: number) => void })
        .__R3B_SET_ACTOR__(8);
    });
    await expect.poll(() => calls).toBe(2);
    await expect(page.locator(".sbw-node-name", { hasText: "account-b-wall" })).toBeVisible();
    firstRelease();
    await expect(page.getByText("account-a-private", { exact: true })).toHaveCount(0);
  });

  test("background refresh preserves stable wall focus", async ({ page }) => {
    const requests = await mockLiveApi(page, {
      heads: [
        wallPage([channel(9001, { name: "general" }), channel(9002, { name: "questions" })]),
        wallPage([channel(9001, { name: "general" }), channel(9002, { name: "questions" })], {
          generatedAt: "2026-07-22T16:01:00.000Z",
        }),
      ],
    });
    await page.goto(harnessUrl());
    await waitForReady(page);
    const node = page.locator(".sbw-node[data-channel-id='9002']");
    await node.focus();
    await page.evaluate(() => {
      window.dispatchEvent(new Event("offline"));
      window.dispatchEvent(new Event("online"));
    });
    await expect.poll(() => requests.filter((url) => url.includes("channel-hub/wall-summary")).length).toBe(2);
    await expect(node).toBeFocused();
  });

  test("selected channel removal falls to Floor and recovers focus deterministically", async ({ page }) => {
    const requests = await mockLiveApi(page, {
      heads: [
        wallPage([channel(9001, { name: "general" }), channel(9002, { name: "questions" })]),
        wallPage([channel(9002, { name: "questions" })], { generatedAt: "2026-07-22T16:02:00.000Z" }),
      ],
    });
    await page.goto(harnessUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitForReady(page);
    await page.locator(".sbw-stage-channel").evaluate((element) => {
      element.setAttribute("tabindex", "-1");
      (element as HTMLElement).focus();
    });
    await page.evaluate(() => {
      window.dispatchEvent(new Event("offline"));
      window.dispatchEvent(new Event("online"));
    });
    await expect.poll(() => requests.filter((url) => url.includes("channel-hub/wall-summary")).length).toBe(2);
    await expect(page).toHaveURL(/\/messages$/);
    await expect(page.locator(".sbw-shell")).toHaveAttribute("data-phone-view", "floor");
    await expect.poll(() => page.evaluate(() => ({
      className: (document.activeElement as HTMLElement | null)?.className || "",
      channelId: (document.activeElement as HTMLElement | null)?.dataset?.channelId || "",
    }))).toEqual({ className: "sbw-node", channelId: "9002" });
  });

  test("loading state never flashes unauthorized wall or stage content", async ({ page }) => {
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/verses/41/channel-hub/wall-summary**", async (route) => {
      await released;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(wallPage([channel(9001, { name: "authorized-after-validation" })])),
      });
    });
    await page.goto(harnessUrl());
    await expect(page.locator(".sbw-skeleton")).toBeVisible();
    await expect(page.getByText("authorized-after-validation", { exact: true })).toHaveCount(0);
    await expect(page.locator(".sbw-stage-channel")).toHaveCount(0);
    release();
    await waitForReady(page);
    await expect(page.locator(".sbw-node-name", { hasText: "authorized-after-validation" })).toBeVisible();
  });

  test("R4B composer intact; R5B mounts the context systems lazily; R7 dock stays absent", async ({ page }) => {
    // R4B keeps the reliable composer: Send is disabled only for an empty draft
    // and becomes a real control once text is entered. R5B ENDS the R3B context
    // dormancy — the three context toggles are now mounted in the channel stage,
    // but lazily (no context request fires until a toggle is opened). The R7 dock
    // remains absent.
    const requests = await mockLiveApi(page);
    await page.goto(harnessUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitForReady(page);
    await expect(page.locator(".sbw-composer-send")).toBeDisabled(); // empty draft
    await page.locator(".sbw-composer-input").fill("a real draft");
    await expect(page.locator(".sbw-composer-send")).toBeEnabled(); // controller control truth
    await expect(page.locator(".sbw-composer-note")).toHaveCount(0); // no dormancy placeholder
    await expect(page.locator(".sbw-ctxtoggle")).toHaveCount(3); // R5B mounted
    expect(requests.filter((url) => url.includes("channel-hub/context"))).toHaveLength(0); // lazy: none on mount
    await expect(page.locator(".sbw-dock, [data-sbw-dock]")).toHaveCount(0);
  });

  test("the global Command launcher remains keyboard reachable", async ({ page }) => {
    await mockLiveApi(page);
    await page.goto(harnessUrl());
    await waitForReady(page);
    await page.locator("[data-role='verse-command-launcher']").focus();
    await page.keyboard.press("Enter");
    const log = await page.evaluate(() => (window as typeof window & { __R3B_INTENTS__: Array<{ type: string }> }).__R3B_INTENTS__);
    expect(log.filter((entry) => entry.type === "OPEN_COMMAND_PANEL")).toHaveLength(1);
  });
});

test.describe("R3B responsive integration evidence", () => {
  const frames: Array<[string, { width: number; height: number }, "floor" | "stage", "normal" | "dense" | "empty" | "disabled"]> = [
    ["01-live-owner-1440", { width: 1440, height: 900 }, "stage", "normal"],
    ["02-live-dense-1440", { width: 1440, height: 900 }, "stage", "dense"],
    ["03-live-empty-1440", { width: 1440, height: 900 }, "floor", "empty"],
    ["04-live-posting-disabled-1440", { width: 1440, height: 900 }, "stage", "disabled"],
    ["05-live-1280", { width: 1280, height: 860 }, "stage", "normal"],
    ["06-live-1024", { width: 1024, height: 800 }, "stage", "normal"],
    ["07-live-ribbon-768", { width: 768, height: 900 }, "stage", "normal"],
    ["08-live-phone-floor-390", { width: 390, height: 844 }, "floor", "normal"],
    ["09-live-phone-stage-390", { width: 390, height: 844 }, "stage", "normal"],
    ["10-live-small-phone-320", { width: 320, height: 568 }, "floor", "normal"],
    ["11-live-zoom200-equivalent", { width: 640, height: 900 }, "floor", "normal"],
  ];

  for (const [name, viewport, view, scenario] of frames) {
    test(`evidence ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const channels = scenario === "dense"
        ? Array.from({ length: 30 }, (_, index) => channel(9001 + index, {
            name: `dense-${String(index + 1).padStart(2, "0")}`,
            unreadCount: index % 4 === 0 ? index + 1 : 0,
            presenceCount: index % 5 === 0 ? 3 : 0,
          }))
        : scenario === "empty"
          ? []
          : [
              channel(9001, {
                name: "general",
                unreadCount: 14,
                presenceCount: 3,
                postingState: scenario === "disabled" ? "disabled" : "enabled",
              }),
              channel(9002, { name: "questions", unreadCount: 2 }),
            ];
      await mockLiveApi(page, { head: wallPage(channels) });
      await page.goto(harnessUrl({
        target: view === "stage" && channels.length ? { roomId: 501, channelId: channels[0].id } : null,
      }));
      await waitForReady(page);
      // One global launcher at every breakpoint; zero recipe-owned copies.
      await expect(page.locator("[data-role='verse-command-launcher']:visible")).toHaveCount(1);
      await expect(page.locator("[data-sbw-command='true'], [data-sbw-exit='true']")).toHaveCount(0);
      const overflow = await page.locator(".sbw-shell").evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`), fullPage: false });
    });
  }

  test("evidence 12-live-private-omission-1440", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockLiveApi(page, { head: wallPage([channel(9001, { name: "general" })]) });
    await page.goto(harnessUrl());
    await waitForReady(page);
    await expect(page.getByText("private-secret-channel")).toHaveCount(0);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "12-live-private-omission-1440.png") });
  });

  test("evidence 13-live-typed-503-1440", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockLiveApi(page, { wallStatus: 503 });
    await page.goto(harnessUrl());
    await expect(page.locator(".sbw-status-title")).toContainText(/unavailable|refresh/i);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "13-live-typed-503-1440.png") });
  });

  test("evidence 14-live-member-busy-1440", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockLiveApi(page, {
      head: wallPage(Array.from({ length: 12 }, (_, index) => channel(9001 + index, {
        name: `busy-${String(index + 1).padStart(2, "0")}`,
        unreadCount: index % 2 === 0 ? index + 1 : 0,
        presenceCount: index % 3 === 0 ? 4 : 0,
      }))),
    });
    await page.goto(harnessUrl({ role: "member", target: { roomId: 501, channelId: 9001 } }));
    await waitForReady(page);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "14-live-member-busy-1440.png") });
  });

  test("evidence 15-live-stale-offline-1440", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockLiveApi(page);
    await page.goto(harnessUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitForReady(page);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.locator(".sbw-shell")).toHaveAttribute("data-network", "offline");
    await expect(page.locator(".sbw-status")).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "15-live-stale-offline-1440.png") });
  });

  test("evidence 16-live-member-sparse-1440", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockLiveApi(page, { head: wallPage([channel(9001, { name: "member-lounge" })]) });
    await page.goto(harnessUrl({ role: "member" }));
    await waitForReady(page);
    await expect(page.locator(".sbw-shell")).toHaveAttribute("data-phone-view", "floor");
    await page.screenshot({ path: path.join(EVIDENCE_DIR, "16-live-member-sparse-1440.png") });
  });
});
