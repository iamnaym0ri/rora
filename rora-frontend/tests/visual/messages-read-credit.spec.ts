import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi } from "./helpers";

// D4/D5 (Phase 8B): a read is credited once per newest message, and only while
// that conversation is on screen. The realtime stream is mocked: every stream
// the client opens answers `ready` (which makes every consumer reread) plus one
// thread-changed doorbell when the thread topic is subscribed, then ends, and
// the client reconnects about a second later. That is the production loop's
// driver: with read posted on every full load, each reread posted /read again.
//
// Needs the dev server started with VITE_RORA_REALTIME=1.

const THREAD = "thread-main-1";
const NEWER_MESSAGE = {
  id: "thread-main-1-msg-3",
  threadId: THREAD,
  senderId: 2002,
  body: "still there?",
  attachments: [],
  meta: {},
  createdAt: "2026-03-10T08:40:00.000Z",
};

type Counters = { reads: number; fullLoads: number; streams: number; withNewer: boolean };

async function mockThreadTraffic(page: Page): Promise<Counters> {
  const counters: Counters = { reads: 0, fullLoads: 0, streams: 0, withNewer: false };

  await page.route("**/rora/realtime/v1/subscriptions", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ topics: [], refused: [] }),
  }));
  await page.route("**/rora/realtime/v1/stream**", (route) => {
    counters.streams += 1;
    const topics = new URL(route.request().url()).searchParams.get("topics") || "";
    let body = `event: ready\ndata: ${JSON.stringify({ connectionId: `c-${counters.streams}` })}\n\n`;
    if (topics.split(",").includes(`messages.thread:${THREAD}`)) {
      body += `event: ev\ndata: ${JSON.stringify({ topic: `messages.thread:${THREAD}`, event: "messages.thread.changed" })}\n\n`;
    }
    return route.fulfill({ status: 200, headers: { "content-type": "text/event-stream", "cache-control": "no-store" }, body });
  });
  await page.route(`**/rora/main/messages/threads/${THREAD}/read`, (route) => {
    counters.reads += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.route(`**/rora/main/messages/threads/${THREAD}?**`, (route) => {
    const url = new URL(route.request().url());
    const since = url.searchParams.get("since");
    const before = url.searchParams.get("before");
    if (!since && !before) counters.fullLoads += 1;
    const base = [
      { id: "thread-main-1-msg-1", threadId: THREAD, senderId: 1001, body: "hii", attachments: [], meta: {}, createdAt: "2026-03-06T18:53:00.000Z" },
      { id: "thread-main-1-msg-2", threadId: THREAD, senderId: 2002, body: "Aint no waay", attachments: [], meta: {}, createdAt: "2026-03-10T08:27:00.000Z" },
    ];
    const all = counters.withNewer ? [...base, NEWER_MESSAGE] : base;
    const messages = since ? all.filter((m) => `${m.createdAt}|${m.id}` > since) : all;
    const newest = all[all.length - 1];
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        messages,
        pagination: { hasMore: false, nextBefore: null, nextSince: `${newest.createdAt}|${newest.id}`, limit: 40 },
      }),
    });
  });
  return counters;
}

async function openMessages(page: Page) {
  await page.goto("/main/verses");
  await page.getByRole("button", { name: "Messages" }).click();
}

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test.describe("messages read credit (D4/D5)", () => {
  test("an open conversation is credited once; its own doorbells reread without re-crediting", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
    const counters = await mockThreadTraffic(page);
    await openMessages(page);
    await page.locator(".main-thread-row").first().click();
    await expect(page.getByText("Aint no waay").first()).toBeVisible();

    // Several reconnects, each a resync plus a doorbell, each a silent full reread.
    await expect.poll(() => counters.fullLoads, { timeout: 15_000 }).toBeGreaterThanOrEqual(4);
    await page.waitForTimeout(1_500);
    expect(counters.streams).toBeGreaterThanOrEqual(3);
    expect(counters.reads, "credited once on open, never again for its own rereads").toBe(1);

    // A genuinely new message, visible in the open conversation: credited once more.
    counters.withNewer = true;
    await expect(page.getByText("still there?").first()).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => counters.reads, { timeout: 5_000 }).toBe(2);
    const loadsAtCredit = counters.fullLoads;
    await expect.poll(() => counters.fullLoads, { timeout: 15_000 }).toBeGreaterThanOrEqual(loadsAtCredit + 3);
    expect(counters.reads, "the new message's own doorbells do not re-credit it").toBe(2);
  });

  test("a hidden page credits nothing until it is visible again", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
    const counters = await mockThreadTraffic(page);
    await openMessages(page);
    await page.locator(".main-thread-row").first().click();
    await expect(page.getByText("Aint no waay").first()).toBeVisible();
    await expect.poll(() => counters.reads, { timeout: 5_000 }).toBe(1);

    await setHidden(page, true);
    counters.withNewer = true;
    const loadsWhenHidden = counters.fullLoads;
    const streamsWhenHidden = counters.streams;
    // C0 records a hidden conversation as stale and defers its full reread
    // until visible. Confirm doorbells arrive without requiring wasteful
    // background fetches; a request already in flight may still finish.
    await expect.poll(() => counters.streams, { timeout: 20_000 }).toBeGreaterThanOrEqual(streamsWhenHidden + 2);
    expect(counters.fullLoads).toBeLessThanOrEqual(loadsWhenHidden + 1);
    expect(counters.reads, "nothing is credited while the page is hidden").toBe(1);

    await setHidden(page, false);
    await expect(page.getByText("still there?").first()).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => counters.reads, { timeout: 5_000 }).toBe(2);
  });

  test("a phone showing only the conversation list credits nothing", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
    const counters = await mockThreadTraffic(page);
    await openMessages(page);
    await expect(page.locator(".main-thread-row").first()).toBeVisible();
    counters.withNewer = true;
    await page.waitForTimeout(8_000);
    expect(counters.reads, "the list alone never marks a conversation read").toBe(0);

    await page.locator(".main-thread-row").first().click();
    await expect(page.getByText("still there?").first()).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => counters.reads, { timeout: 5_000 }).toBe(1);
  });
});
