import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

// 8B Main closure (iPhone on common B 6397f654; the same shared code runs on
// Android): with 120 messages loaded (two older pages) and the view parked
// mid-history, the participant's profile and Back from it showed only the
// newest 40, at scrollTop 0. The profile is its own route, so Messages
// unmounts; coming back, every loaded page, the older history still to load
// and the message being read must be where they were, with no "Loading" in
// between.
//
// Older pages load by themselves as the reader nears the top (owner,
// 2026-10-05: no "Load older" button; useMessageScroll, olderHistory.js). Run
// it in WebKit too (--browser=webkit): WebKit has no scroll anchoring, so a
// page landing above the reader moves them unless the app puts the message
// being read back.
//
// The thread answers like the server (messagingModel.js getThreadFromDb):
// newest page first, `nextBefore` = `<created_at>|<id>` while older history
// remains, `since` returning what is newer than a composite cursor.

const THREAD = "thread-main-1";
const SELF = 1001;
const PEER = 2002;
const FIRST_ID = 5001;
const TOTAL = 200;
const LOADED = 120;

type Row = {
  id: number;
  threadId: string;
  senderId: number;
  body: string;
  attachments: never[];
  meta: Record<string, unknown>;
  createdAt: string;
};
type ThreadServer = {
  rows: Row[];
  requests: Array<{ limit: number; before: string | null; since: string | null }>;
  // Older pages answer this much later (to look at the list while one loads),
  // and the next `failOlder` of them fail.
  olderDelayMs: number;
  failOlder: number;
};

function row(index: number, senderId: number): Row {
  const id = FIRST_ID + index;
  // Bodies of different lengths, so rows differ in height.
  const words = Array.from({ length: 3 + ((index * 7) % 23) }, (_, word) => `word${word}`).join(" ");
  return {
    id,
    threadId: THREAD,
    senderId,
    body: `msg ${id} ${words}`,
    attachments: [],
    meta: {},
    createdAt: new Date(Date.UTC(2026, 9, 5, 6, 0, 0) + index * 60_000).toISOString(),
  };
}

const cursorOf = (r: Row) => `${r.createdAt}|${r.id}`;
function parseCursor(cursor: string) {
  const bar = cursor.lastIndexOf("|");
  return bar < 0 ? { at: Date.parse(cursor), id: null } : { at: Date.parse(cursor.slice(0, bar)), id: Number(cursor.slice(bar + 1)) };
}
function olderThan(r: Row, cursor: { at: number; id: number | null }) {
  const at = Date.parse(r.createdAt);
  return at < cursor.at || (at === cursor.at && cursor.id != null && r.id < cursor.id);
}
function newerThan(r: Row, cursor: { at: number; id: number | null }) {
  const at = Date.parse(r.createdAt);
  return at > cursor.at || (at === cursor.at && cursor.id != null && r.id > cursor.id);
}

async function mockLongThread(page: Page, { newestMine, sharedPost = false }: { newestMine: boolean; sharedPost?: boolean }): Promise<ThreadServer> {
  const server: ThreadServer = {
    rows: Array.from({ length: TOTAL }, (_, index) => row(index, index === TOTAL - 1 ? (newestMine ? SELF : PEER) : (index % 3 === 0 ? SELF : PEER))),
    requests: [],
    olderDelayMs: 0,
    failOlder: 0,
  };
  if (sharedPost) server.rows[110].meta = { type: "shared_content", sharedContent: {
    contentType: "post", contentId: "1380", verseType: "aesthetics", verseId: 501,
    caption: "[8B test] shared navigation", ownerName: "Fixture", media: [],
  } };
  await page.route("**/rora/realtime/**", (route) => route.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
  await page.route(`**/rora/main/messages/threads/${THREAD}?**`, async (route) => {
    const url = new URL(route.request().url());
    const limit = Math.max(1, Math.min(Number(url.searchParams.get("limit")) || 60, 200));
    const before = url.searchParams.get("before");
    const since = url.searchParams.get("since");
    server.requests.push({ limit, before, since });
    const fulfill = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (since) {
      const newer = server.rows.filter((r) => newerThan(r, parseCursor(since)));
      const pageRows = newer.slice(0, limit);
      const newest = pageRows[pageRows.length - 1];
      return fulfill({ messages: pageRows, pagination: { hasMore: newer.length > limit, nextSince: newest ? cursorOf(newest) : null, limit } });
    }
    if (before && server.olderDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, server.olderDelayMs));
    if (before && server.failOlder > 0) {
      server.failOlder -= 1;
      return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "temporarily unavailable" }) });
    }
    const pool = before ? server.rows.filter((r) => olderThan(r, parseCursor(before))) : server.rows;
    const newestFirst = [...pool].reverse();
    const hasMore = newestFirst.length > limit;
    const pageRows = newestFirst.slice(0, limit);
    const oldest = pageRows[pageRows.length - 1];
    return fulfill({ messages: pageRows.reverse(), pagination: { hasMore, nextBefore: hasMore && oldest ? cursorOf(oldest) : null, limit } });
  });
  return server;
}

async function mockPeerProfile(page: Page) {
  await page.route("**/rora/main/pullUser", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ fUser: { id: PEER, username: "leahspikes", name: "leah spikes", canOpenProfile: true } }),
  }));
  await page.route("**/rora/main/profile/resolve/leahspikes", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ userId: PEER, canonicalUsername: "leahspikes", isPrivate: false }),
  }));
  await page.route(`**/rora/main/profile/${PEER}**`, (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      core: { userId: PEER, id: PEER, username: "leahspikes", name: "leah spikes", profileVisibility: "public" },
      banner: {},
      content: { items: [], hasMore: false, nextCursor: null },
      savedContent: { items: [], hasMore: false, nextCursor: null },
      verses: [],
      socialCounts: { followers: 0, following: 0, friends: 0 },
    }),
  }));
}

// What is on screen, read the same way before and after (and on code from
// before the fix): rows, the first loaded message, the scroll offset, and the
// first message in view with where its top sits.
async function readView(page: Page) {
  return page.evaluate(() => {
    const scroller = document.querySelector(".main-chat-body") as HTMLElement;
    const top = scroller.getBoundingClientRect().top;
    const rows = [...scroller.querySelectorAll("article.main-chat-row")];
    const idOf = (node: Element | undefined) => (node?.querySelector(".main-chat-text")?.textContent || "").match(/msg (\d+)/)?.[1] || null;
    const inView = rows.find((node) => node.getBoundingClientRect().bottom > top);
    return {
      count: rows.length,
      firstId: idOf(rows[0]),
      lastId: idOf(rows[rows.length - 1]),
      scrollTop: Math.round(scroller.scrollTop),
      anchorId: idOf(inView),
      anchorOffset: inView ? Math.round(inView.getBoundingClientRect().top - top) : null,
      older: scroller.querySelector(".main-chat-older")?.getAttribute("data-older") ?? null,
      loadOlderButton: Boolean([...scroller.querySelectorAll("button")].find((node) => /load older/i.test(node.textContent || ""))),
    };
  });
}

async function openLongConversation(page: Page, newestMine: boolean, sharedPost = false) {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  await mockPeerProfile(page);
  const server = await mockLongThread(page, { newestMine, sharedPost });
  await page.goto("/main/messages");
  await waitForAppReady(page, ".main-messages-section.is-phone-messages");
  await page.locator(".main-thread-list .main-thread-row").first().click();
  await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
  const rows = page.locator(".main-chat-body article.main-chat-row");
  await expect(rows).toHaveCount(40);
  await scrollToTop(page);
  await expect(rows).toHaveCount(80);
  await scrollToTop(page);
  await expect(rows).toHaveCount(LOADED);
  // Parked mid-history, more than a screen below the top, where nothing older
  // is asked for.
  await scrollConversation(page, PARKED);
  await page.waitForTimeout(400);
  await expect(rows).toHaveCount(LOADED);
  return server;
}

const PARKED = 2000;

// The reader scrolling (or flinging) to the top of the list.
async function scrollToTop(page: Page) {
  await scrollConversation(page, 0);
}

async function scrollConversation(page: Page, top: number) {
  const scroller = page.locator(".main-chat-body");
  await scroller.hover();
  const current = await scroller.evaluate((node) => node.scrollTop);
  // A real wheel gesture cancels the opening smooth scroll, as a finger
  // does. Assigning scrollTop alone never told the hook the reader took over.
  await page.mouse.wheel(0, top - current);
}

async function profileRoundTrip(page: Page, server: ThreadServer, { arriveMeanwhile = 0 } = {}) {
  await page.locator(".main-chat-head-profile-link").click();
  await expect(page).toHaveURL(/\/profile\/leahspikes/);
  for (let index = 0; index < arriveMeanwhile; index += 1) server.rows.push(row(server.rows.length, PEER));
  const requestsBefore = server.requests.length;
  // Any "Loading" in the conversation from here on is recorded.
  await page.evaluate(() => {
    const flag = window as unknown as { __threadLoadingSeen: boolean };
    flag.__threadLoadingSeen = false;
    new MutationObserver(() => {
      if (document.querySelector(".main-chat-body .main-empty-state")) flag.__threadLoadingSeen = true;
    }).observe(document.body, { subtree: true, childList: true });
  });
  await page.getByRole("button", { name: "Back from profile" }).click();
  await expect(page).toHaveURL(/\/main\/messages/);
  await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
  // The quiet reread lands and the 2 s settle window passes.
  await page.waitForTimeout(2600);
  return {
    view: await readView(page),
    loadingSeen: await page.evaluate(() => (window as unknown as { __threadLoadingSeen: boolean }).__threadLoadingSeen),
    rereads: server.requests.slice(requestsBefore).filter((request) => !request.before && !request.since),
  };
}

test.describe("Back from a DM participant's profile keeps the conversation", () => {
  for (const newestMine of [false, true]) {
    test(`all ${LOADED} loaded messages, the older history still to load and the place being read come back (newest message ${newestMine ? "mine" : "theirs"})`, async ({ page }) => {
      const server = await openLongConversation(page, newestMine);
      const left = await readView(page);
      expect(left.count).toBe(LOADED);
      expect(left.scrollTop).toBe(PARKED);

      const back = await profileRoundTrip(page, server);
      expect.soft(back.view.count, "every loaded page is back").toBe(LOADED);
      expect.soft(back.view.firstId, "the oldest loaded message is back").toBe(left.firstId);
      expect.soft(back.view.anchorId, "the message being read is in view").toBe(left.anchorId);
      expect.soft(Math.abs(Number(back.view.anchorOffset) - Number(left.anchorOffset)), "where it sat").toBeLessThanOrEqual(1);
      expect.soft(Math.abs(back.view.scrollTop - left.scrollTop), `scrollTop ${left.scrollTop} -> ${back.view.scrollTop}`).toBeLessThanOrEqual(1);
      expect.soft(back.view.older, "older history is still there to load").toBe("more");
      expect.soft(back.view.loadOlderButton, "no Load older button").toBe(false);
      expect.soft(back.loadingSeen, "no Loading for a conversation just seen").toBe(false);
      expect.soft(back.rereads.map((request) => request.limit), "the refresh rereads everything shown").toEqual([LOADED]);
      expect(test.info().errors).toHaveLength(0);

      // Older history goes on from where the loaded history ended, with the
      // server's own cursor.
      const oldestLoaded = server.rows.find((r) => String(r.id) === left.firstId) as Row;
      await scrollToTop(page);
      await expect(page.locator(".main-chat-body article.main-chat-row")).toHaveCount(LOADED + 40);
      expect(server.requests.filter((request) => request.before).at(-1)?.before).toBe(cursorOf(oldestLoaded));
    });
  }

  test("messages that arrived while the profile was open join below without moving the reader", async ({ page }) => {
    const server = await openLongConversation(page, false);
    const left = await readView(page);
    const back = await profileRoundTrip(page, server, { arriveMeanwhile: 3 });
    expect.soft(back.view.count).toBe(LOADED + 3);
    expect.soft(back.view.firstId).toBe(left.firstId);
    expect.soft(back.view.lastId).toBe(String(FIRST_ID + TOTAL + 2));
    expect.soft(back.view.anchorId).toBe(left.anchorId);
    expect.soft(Math.abs(Number(back.view.anchorOffset) - Number(left.anchorOffset))).toBeLessThanOrEqual(1);
    expect.soft(back.loadingSeen).toBe(false);
    expect(test.info().errors).toHaveLength(0);
  });
});

// Opens the long conversation on its newest 40, at the bottom.
async function openNewest(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  await mockPeerProfile(page);
  const server = await mockLongThread(page, { newestMine: false });
  await page.goto("/main/messages");
  await waitForAppReady(page, ".main-messages-section.is-phone-messages");
  await page.locator(".main-thread-list .main-thread-row").first().click();
  await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
  await expect(page.locator(".main-chat-body article.main-chat-row")).toHaveCount(40);
  return server;
}

const olderRequests = (server: ThreadServer) => server.requests.filter((request) => request.before);

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`automatic latest scrolling follows arrivals but preserves an older reader (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    const server = await openNewest(page);
    const body = page.locator('.main-chat-body');
    const distance = () => body.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight);
    await expect.poll(distance, { timeout: 2000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    const latest = row(server.rows.length, PEER);
    server.rows.push(latest);
    await expect(page.locator(`[data-message-id="${latest.id}"]`)).toBeAttached({ timeout: 10000 });
    await expect.poll(distance, { timeout: 2000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    // Late dimensions after arrival must keep the latest message in view.
    await page.locator(`[data-message-id="${latest.id}"]`).evaluate(el => {
      const media = document.createElement('div'); media.style.height = '180px'; el.appendChild(media);
    });
    await expect.poll(distance, { timeout: 1000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    await body.hover(); await page.mouse.wheel(0, -450);
    await expect.poll(distance).toBeGreaterThan(300);
    await page.waitForTimeout(250);
    const older = await readView(page);
    const next = row(server.rows.length, PEER); server.rows.push(next);
    await expect(page.locator(`[data-message-id="${next.id}"]`)).toBeAttached({ timeout: 10000 });
    const after = await readView(page);
    expect(after.anchorId).toBe(older.anchorId);
    expect(Math.abs(Number(after.anchorOffset) - Number(older.anchorOffset))).toBeLessThanOrEqual(1);
    expect(Math.abs(after.scrollTop - older.scrollTop)).toBeLessThanOrEqual(1);
  });
}

test("a shared Verse post and browser Back keep the same reading position", async ({ page }) => {
  await openLongConversation(page, false, true);
  const card = page.locator('[data-message-id="5111"] .shared-post-card');
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const before = await readView(page);
  const index = await page.evaluate(() => history.state.idx);
  expect(Number.isFinite(index)).toBe(true);
  await card.click();
  await page.getByRole("button", { name: "Open post", exact: true }).click();
  // Wait for canonicalization before Back, as in the early-Jump case below.
  // The entry route alone can match before the destination replaces it.
  await expect(page).toHaveURL(/\/verse\/aesthetics\/feed\/item\?postId=1380/);
  await expect(page.getByRole("button", { name: "Close post", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/main\/messages/);
  await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
  await page.waitForTimeout(2600);
  const after = await readView(page);
  expect(after.count).toBe(before.count);
  expect(after.anchorId).toBe(before.anchorId);
  expect(Math.abs(Number(after.anchorOffset) - Number(before.anchorOffset))).toBeLessThanOrEqual(1);
  expect(Math.abs(after.scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
});

test("Back keeps a partially visible reading row while its media height settles", async ({ page }) => {
  await openLongConversation(page, false, true);
  // Model the native case: a partially visible media row loses its decoded
  // height on remount, then regains 126px as its content becomes ready.
  const grow = () => {
    const body = document.querySelector('.main-chat-body') as HTMLElement;
    const row = body.querySelector('[data-message-id="5110"] .main-chat-row-body') as HTMLElement;
    const placeholder = document.createElement('div');
    placeholder.style.height = '126px';
    placeholder.dataset.testMediaHeight = 'true';
    row.appendChild(placeholder);
  };
  await page.evaluate(grow);
  await page.evaluate(() => {
    const body = document.querySelector('.main-chat-body') as HTMLElement;
    const row = body.querySelector('[data-message-id="5110"]') as HTMLElement;
    // Without its media, this row is entirely above the view on remount.
    // Chrome then anchors to the following row until the media height returns.
    const hiddenOffset = row.getBoundingClientRect().height - 126 + 60;
    body.scrollTop += row.getBoundingClientRect().top - body.getBoundingClientRect().top + hiddenOffset;
  });
  await page.waitForTimeout(500);
  const before = await readView(page);
  expect(before.anchorId).toBe('5110');
  await page.locator('[data-message-id="5111"] .shared-post-card').click();
  await page.getByRole('button', { name: 'Open post', exact: true }).click();
  await expect(page).toHaveURL(/\/verse\/aesthetics/);
  await page.waitForTimeout(700);
  // Schedule from the actual remount, rather than from test-driver polling:
  // the resize must happen inside the app's bounded two-second settle window.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const row = document.querySelector('[data-message-id="5110"] .main-chat-row-body');
      if (!row) return;
      observer.disconnect();
      window.setTimeout(() => {
        const placeholder = document.createElement('div');
        placeholder.style.height = '126px';
        placeholder.dataset.testMediaHeight = 'true';
        row.appendChild(placeholder);
      }, 250);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/main\/messages/);
  await expect(page.locator('.main-messaging-core')).toHaveAttribute('data-phone-view', 'thread', { timeout: 15000 });
  await expect(page.locator('[data-message-id="5110"]')).toBeAttached();
  await expect(page.locator('[data-test-media-height]')).toHaveCount(1);
  await page.waitForTimeout(700);
  const after = await readView(page);
  expect(after.count).toBe(before.count);
  expect(after.anchorId).toBe(before.anchorId);
  expect(Math.abs(Number(after.anchorOffset) - Number(before.anchorOffset))).toBeLessThanOrEqual(1);
  await page.locator('.main-chat-body').hover();
  await page.mouse.wheel(0, 180);
  await page.waitForTimeout(250);
  const moved = await readView(page);
  expect(moved.scrollTop).toBeGreaterThan(after.scrollTop + 100);
  await page.waitForTimeout(1200);
  expect(Math.abs((await readView(page)).scrollTop - moved.scrollTop)).toBeLessThanOrEqual(1);
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`early Jump to latest releases the restored anchor (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await openLongConversation(page, false, true);
    const card = page.locator('[data-message-id="5111"] .shared-post-card');
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await card.click();
    await page.getByRole('button', { name: 'Open post', exact: true }).click();
    // The shared-link entry URL first resolves to the post route. Back from
    // that mounted destination, then jump immediately on the restored thread.
    await expect(page).toHaveURL(/\/verse\/aesthetics\/feed\/item\?postId=1380/);
    await expect(page.getByRole('button', { name: 'Close post', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.locator('.main-messaging-core')).toHaveAttribute('data-phone-view', 'thread');
    await page.getByRole('button', { name: 'Jump to the latest message' }).click();
    const distance = () => page.locator('.main-chat-body').evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight);
    // Keep observing through the hook's 1.5 s completion fallback. The default
    // backoff can stop around 1.1 s when its next interval exceeds this bound.
    await expect.poll(distance, { timeout: 2000, intervals: [50, 100, 200] }).toBeLessThanOrEqual(2);
    // Beyond the restoration hold, the explicit choice must still win.
    await page.waitForTimeout(2100);
    expect(await distance()).toBeLessThanOrEqual(2);
  });
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`explicit Jump follows post-load row growth until user takeover (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await openLongConversation(page, false, true);
    const card = page.locator('[data-message-id="5111"] .shared-post-card');
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.getByRole('button', { name: 'Open post', exact: true }).click();
    await expect(page).toHaveURL(/\/verse\/aesthetics\/feed\/item\?postId=1380/);
    await expect(page.getByRole('button', { name: 'Close post', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.locator('.main-messaging-core')).toHaveAttribute('data-phone-view', 'thread');
    await page.getByRole('button', { name: 'Jump to the latest message' }).click();
    const distance = () => page.locator('.main-chat-body').evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight);
    await expect.poll(distance, { timeout: 2000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    // Protected media can finish its load handler before React changes the
    // row's layout. A load listener alone sees the old scrollHeight.
    const grow = () => {
      const row = [...document.querySelectorAll('.main-chat-body [data-message-id]')].at(-1)!;
      row.dispatchEvent(new Event('load'));
      return new Promise<void>(resolve => requestAnimationFrame(() => {
        const media = document.createElement('div');
        media.style.height = '126px';
        media.dataset.lateJumpMedia = 'true';
        row.appendChild(media);
        resolve();
      }));
    };
    await page.evaluate(grow);
    await expect.poll(distance, { timeout: 1000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    // Slow media may settle after the original restore interval has ended.
    await page.waitForTimeout(2100);
    await page.evaluate(grow);
    await expect.poll(distance, { timeout: 1000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    await page.locator('.main-chat-body').hover();
    await page.mouse.wheel(0, -220);
    await page.waitForTimeout(250);
    const top = await page.locator('.main-chat-body').evaluate(el => el.scrollTop);
    expect(await distance()).toBeGreaterThan(100);
    await page.evaluate(grow);
    await page.waitForTimeout(250);
    expect(Math.abs(await page.locator('.main-chat-body').evaluate(el => el.scrollTop) - top)).toBeLessThanOrEqual(1);
  });
}

test("editing a history message keeps the jump button off its action buttons", async ({ page }) => {
  await openLongConversation(page, false);
  const ownRow = page.locator('[data-message-id="5109"] .main-chat-row');
  await ownRow.scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Jump to the latest message' })).toBeVisible();
  await ownRow.locator('.main-chat-text').click();
  await ownRow.locator('details.rora-msg-actions > summary').click();
  await ownRow.getByRole('menuitem', { name: 'Edit message', exact: true }).click();
  const form = page.locator('.main-chat-inline-edit');
  await expect(form.getByRole('textbox', { name: 'Edit message' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 450 });
  await expect(page.getByRole('button', { name: 'Jump to the latest message' })).toHaveCount(0);
  await form.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Jump to the latest message' })).toBeVisible();
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`manual return to latest resumes following incoming late layout (${reducedMotion})`, async ({ page }) => {
    // IOS-REVIEW-LATEST-REENTRY, supplied independently at iOS352ac10f.
    // Keep its real-wheel preconditions and original two-second/two-pixel bound.
    await page.emulateMedia({ reducedMotion });
    const server = await openNewest(page);
    const body = page.locator('.main-chat-body');
    const distance = () => body.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight);
    await expect.poll(distance, { timeout: 2000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    await page.waitForTimeout(2100);
    await body.hover();
    await page.mouse.wheel(0, -450);
    await expect.poll(distance).toBeGreaterThan(300);
    await page.mouse.wheel(0, 10000);
    await expect.poll(distance, { timeout: 2000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    const latest = row(server.rows.length, PEER);
    server.rows.push(latest);
    const latestRow = page.locator(`[data-message-id="${latest.id}"]`);
    await expect(latestRow).toBeAttached({ timeout: 10000 });
    await expect.poll(distance, { timeout: 2000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    await page.waitForTimeout(2100);
    const grow = () => latestRow.evaluate(el => {
      const media = document.createElement('div'); media.style.height = '180px'; el.appendChild(media);
    });
    await grow();
    await expect.poll(distance, { timeout: 2000, intervals: [25, 50] }).toBeLessThanOrEqual(2);
    await page.waitForTimeout(1200);
    expect(await distance()).toBeLessThanOrEqual(2);
    // Resuming latest must not override a later deliberate older-reading gesture.
    await body.hover();
    await page.mouse.wheel(0, -450);
    await expect.poll(distance).toBeGreaterThan(300);
    await page.waitForTimeout(250);
    const top = await body.evaluate(el => el.scrollTop);
    await grow();
    await page.waitForTimeout(250);
    expect(Math.abs(await body.evaluate(el => el.scrollTop) - top)).toBeLessThanOrEqual(2);
  });
}

test("Android inline editor reveal cooperates with history ownership and composer focus", async ({ page }) => {
  // Only the native reports guard is forced for this desktop fixture. The
  // actual keyboard module, React consumer, CSS and scrolling hook all run.
  // Every application/API response still uses the local authenticated mocks.
  await page.route('**/src/platform/nativeKeyboard.js', async route => {
    const response = await route.fetch();
    const body = await response.text();
    const guard = /const reports = [^;]+;/;
    expect(body).toMatch(guard);
    await route.fulfill({ response, body: body.replace(guard, 'const reports = true;') });
  });
  await openLongConversation(page, false);
  const ownRow = page.locator('[data-message-id="5109"] .main-chat-row');
  const original = await ownRow.locator('.main-chat-text').textContent();
  await ownRow.scrollIntoViewIfNeeded();
  await ownRow.locator('.main-chat-text').click();
  await ownRow.locator('details.rora-msg-actions > summary').click();
  await ownRow.getByRole('menuitem', { name: 'Edit message', exact: true }).click();
  const form = page.locator('.main-chat-inline-edit');
  await expect(form.getByRole('textbox', { name: 'Edit message' })).toBeFocused();
  const keyboard = async (cover: number) => page.evaluate(cover => {
    window.dispatchEvent(new CustomEvent('rora:keyboard', { detail: { cover } }));
  }, cover);
  await keyboard(358);
  const visible = () => form.evaluate(el => {
    const body = document.querySelector('.main-chat-body')!;
    const r = el.getBoundingClientRect(), br = body.getBoundingClientRect();
    const buttons = [...el.querySelectorAll('button')];
    return r.top >= br.top && r.bottom <= Math.min(br.bottom, innerHeight - 358) && buttons.every(button => {
      const b = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    });
  });
  await expect.poll(visible, { timeout: 2000 }).toBe(true);
  await expect(page.getByRole('button', { name: 'Jump to the latest message' })).toHaveCount(0);
  const body = page.locator('.main-chat-body');
  // Visibility can become true before nativeKeyboard's smooth reveal ends.
  // Establish the post-reveal position before testing ownership during a
  // separate late layout. Keep the original two-pixel ownership bound below.
  let previousRevealTop = await body.evaluate(el => el.scrollTop);
  let stableRevealSamples = 0;
  await expect.poll(async () => {
    const top = await body.evaluate(el => el.scrollTop);
    stableRevealSamples = Math.abs(top - previousRevealTop) <= 0.1 ? stableRevealSamples + 1 : 0;
    previousRevealTop = top;
    return stableRevealSamples;
  }, { timeout: 2000, intervals: [50] }).toBeGreaterThanOrEqual(3);
  const afterReveal = await body.evaluate(el => el.scrollTop);
  // Touch ownership from entering Edit must keep the latest-follow observer
  // from pulling this older editor to the bottom during later row layout.
  await page.locator('[data-message-id="5199"]').evaluate(el => { (el as HTMLElement).style.minHeight = '900px'; });
  await page.waitForTimeout(700);
  expect(Math.abs(await body.evaluate(el => el.scrollTop) - afterReveal)).toBeLessThanOrEqual(2);
  expect(await visible()).toBe(true);
  await form.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(ownRow.locator('.main-chat-text')).toHaveText(original!);
  await page.locator('.main-chat-compose textarea').click();
  await expect(page.locator('.main-chat-compose textarea')).toBeFocused();
  await keyboard(0);
  await expect.poll(() => body.evaluate(el => el.style.paddingBottom)).toBe('');
});

test.describe("Older messages load by themselves near the top", () => {
  test("no button; nearing the top loads the next page, and the message being read stays where it was", async ({ page }) => {
    const server = await openNewest(page);
    const rows = page.locator(".main-chat-body article.main-chat-row");
    await expect(page.getByRole("button", { name: /load older/i })).toHaveCount(0);
    server.olderDelayMs = 700;
    // Within a screen of the top, not at it: the page is asked for before the
    // reader gets there.
    await scrollConversation(page, 300);
    await expect(page.locator(".main-chat-older")).toHaveAttribute("data-older", "loading");
    await expect(page.locator(".main-chat-older")).toContainText("Loading older messages");
    const before = await readView(page);
    expect(before.count).toBe(40);
    await expect(rows).toHaveCount(80);
    const after = await readView(page);
    expect(after.anchorId, "the same message is in view").toBe(before.anchorId);
    expect(Math.abs(Number(after.anchorOffset) - Number(before.anchorOffset)), `it sat at ${before.anchorOffset}, now ${after.anchorOffset}`).toBeLessThanOrEqual(1);
    expect(after.scrollTop, "the view moved down by the page's height").toBeGreaterThan(before.scrollTop + 1000);
    expect(olderRequests(server)).toHaveLength(1);
  });

  test("opening a conversation asks for nothing older until the reader scrolls", async ({ page }) => {
    const server = await openNewest(page);
    await page.waitForTimeout(2600);
    expect(olderRequests(server)).toHaveLength(0);
    const view = await readView(page);
    expect(view.older).toBe("more");
  });

  test("page by page to the start of the conversation, then nothing more is asked", async ({ page }) => {
    const server = await openNewest(page);
    const rows = page.locator(".main-chat-body article.main-chat-row");
    for (const count of [80, 120, 160, TOTAL]) {
      await scrollToTop(page);
      await expect(rows).toHaveCount(count);
    }
    const asked = olderRequests(server).length;
    expect(asked).toBe(4);
    // Each page from exactly where the loaded history ended.
    expect(olderRequests(server).map((request) => request.before)).toEqual([160, 120, 80, 40].map((n) => cursorOf(server.rows[n])));
    await scrollToTop(page);
    await page.waitForTimeout(600);
    expect(olderRequests(server)).toHaveLength(asked);
    await expect(page.locator(".main-chat-older")).toHaveCount(0);
    const view = await readView(page);
    expect(view.firstId).toBe(String(FIRST_ID));
  });

  test("a page that fails leaves the conversation on screen and offers Try again", async ({ page }) => {
    const server = await openNewest(page);
    const rows = page.locator(".main-chat-body article.main-chat-row");
    server.failOlder = 1;
    await scrollToTop(page);
    await expect(page.locator(".main-chat-older")).toHaveAttribute("data-older", "failed");
    await expect(page.locator(".main-chat-older")).toContainText("Couldn’t load older messages.");
    await expect(rows).toHaveCount(40);
    await expect(page.locator(".main-chat-body .main-empty-state")).toHaveCount(0);
    // Not asked again by scrolling alone after a failure.
    await scrollConversation(page, 200);
    await scrollToTop(page);
    await page.waitForTimeout(600);
    expect(olderRequests(server)).toHaveLength(1);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(rows).toHaveCount(80);
    expect(olderRequests(server)).toHaveLength(2);
    await expect(page.locator(".main-chat-older")).toHaveAttribute("data-older", "more");
  });
});
