import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

// 8B Main closure (iPhone on common B 6397f654; the same shared code runs on
// Android): with 120 messages loaded ("Load older" twice) and the view parked
// mid-history, the participant's profile and Back from it showed only the
// newest 40, at scrollTop 0. The profile is its own route, so Messages
// unmounts; coming back, every loaded page, "Load older" and the message being
// read must be where they were, with no "Loading" in between.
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
  meta: Record<string, never>;
  createdAt: string;
};
type ThreadServer = { rows: Row[]; requests: Array<{ limit: number; before: string | null; since: string | null }> };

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

async function mockLongThread(page: Page, { newestMine }: { newestMine: boolean }): Promise<ThreadServer> {
  const server: ThreadServer = {
    rows: Array.from({ length: TOTAL }, (_, index) => row(index, index === TOTAL - 1 ? (newestMine ? SELF : PEER) : (index % 3 === 0 ? SELF : PEER))),
    requests: [],
  };
  await page.route("**/rora/realtime/**", (route) => route.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
  await page.route(`**/rora/main/messages/threads/${THREAD}?**`, (route) => {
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
      loadOlder: Boolean([...scroller.querySelectorAll("button")].find((node) => node.textContent?.includes("Load older"))),
    };
  });
}

async function openLongConversation(page: Page, newestMine: boolean) {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  await mockPeerProfile(page);
  const server = await mockLongThread(page, { newestMine });
  await page.goto("/main/messages");
  await waitForAppReady(page, ".main-messages-section.is-phone-messages");
  await page.locator(".main-thread-list .main-thread-row").first().click();
  await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
  const rows = page.locator(".main-chat-body article.main-chat-row");
  await expect(rows).toHaveCount(40);
  const loadOlder = page.getByRole("button", { name: "Load older messages" });
  await loadOlder.click();
  await expect(rows).toHaveCount(80);
  await loadOlder.click();
  await expect(rows).toHaveCount(LOADED);
  await page.evaluate(() => { (document.querySelector(".main-chat-body") as HTMLElement).scrollTop = 500; });
  await page.waitForTimeout(400);
  return server;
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
    test(`all ${LOADED} loaded messages, "Load older" and the place being read come back (newest message ${newestMine ? "mine" : "theirs"})`, async ({ page }) => {
      const server = await openLongConversation(page, newestMine);
      const left = await readView(page);
      expect(left.count).toBe(LOADED);
      expect(left.scrollTop).toBe(500);

      const back = await profileRoundTrip(page, server);
      expect.soft(back.view.count, "every loaded page is back").toBe(LOADED);
      expect.soft(back.view.firstId, "the oldest loaded message is back").toBe(left.firstId);
      expect.soft(back.view.anchorId, "the message being read is in view").toBe(left.anchorId);
      expect.soft(Math.abs(Number(back.view.anchorOffset) - Number(left.anchorOffset)), "where it sat").toBeLessThanOrEqual(1);
      expect.soft(Math.abs(back.view.scrollTop - left.scrollTop), `scrollTop ${left.scrollTop} -> ${back.view.scrollTop}`).toBeLessThanOrEqual(1);
      expect.soft(back.view.loadOlder, "Load older is still offered").toBe(true);
      expect.soft(back.loadingSeen, "no Loading for a conversation just seen").toBe(false);
      expect.soft(back.rereads.map((request) => request.limit), "the refresh rereads everything shown").toEqual([LOADED]);
      expect(test.info().errors).toHaveLength(0);

      // "Load older" goes on from where the loaded history ended, with the
      // server's own cursor.
      const oldestLoaded = server.rows.find((r) => String(r.id) === left.firstId) as Row;
      await page.getByRole("button", { name: "Load older messages" }).click();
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
