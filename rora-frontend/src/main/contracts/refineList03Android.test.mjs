// Refinement list 03, android part: the typing line (A1), received pictures
// (A2), message entry (A3), and the caching run (A4).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { changeBottom, enterRow, glideScreen, rowEnteringNow, bottomGap } from "../messages/lib/rowEntry.js";
import { createConversationMemory } from "../messages/lib/conversationMemory.js";
import { createPersistedConversations, newestPage, PERSIST_KINDS } from "../messages/lib/persistedConversations.js";
import { createResourceCache } from "../../platform/resourceCache.js";
import { createSessionBoundary } from "../../platform/sessionBoundary.js";
import { applyOwnIdentityChange, changedUrlPairs, ownVisuals, replaceUrls, swapOwnUrl, OWN_IDENTITY_CHANGED } from "../profileLibrary/ownIdentityFreshness.js";
import { FEED_FIRST_PAGE_KEY, keepFeedFirstPage, readFeedFirstPage } from "../sections/feedFirstPage.js";
import { forgetPersonProfile } from "../profileLibrary/profileCacheForget.js";
import { searchTileBackground } from "../verses/searchTileBackground.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const css = read("../main.css");
const section = read("../messages/MessagesSection.jsx");
const typing = read("../messages/components/TypingIndicator.jsx");

// ── A2 ────────────────────────────────────────────────────────────────────
test("A2: the chat media column is no wider than the row (a 1200 px picture no longer overflows it)", () => {
  assert.match(css, /\.main-chat-media \{\s*display: grid;[\s\S]{0,400}?grid-template-columns: minmax\(0, 100%\);/);
});

// ── A1 / A3: one glide for everything at the list's bottom ────────────────
const box = (top, height) => ({ top, bottom: top + height, height });
function list({ scrollHeight = 2000, scrollTop = 1400, clientHeight = 600, rows = [] } = {}) {
  const animations = [];
  const handle = (entry) => ({ entryOffset: 0, pause() { entry.paused = true; }, play() { entry.paused = false; entry.played = true; }, cancel() { entry.cancelled = true; } });
  const child = (top, height) => ({ getBoundingClientRect: () => box(top, height), animate: (frames, options) => { const entry = { top, frames, options }; animations.push(entry); return handle(entry); } });
  const scroller = {
    scrollHeight, scrollTop, clientHeight, getBoundingClientRect: () => box(100, clientHeight),
    children: rows.map(([top, height]) => child(top, height)),
  };
  return { scroller, animations };
}

test("A1: a change at the list's bottom keeps a list held there, and what is on screen glides from where it was", () => {
  const frames = [];
  const { scroller, animations } = list({ rows: [[500, 80], [620, 60]] });
  // The typing line shows: 30 px more at the bottom.
  const pinned = changeBottom(scroller, () => { scroller.scrollHeight += 30; }, { frame: (fn) => frames.push(fn) });
  assert.equal(pinned, true);
  assert.equal(scroller.scrollTop, 1430, "at its new bottom in the same commit");
  assert.deepEqual(animations.map((a) => a.frames[0]), [{ translate: "0 30px" }, { translate: "0 30px" }]);
  assert.ok(animations.every((a) => a.paused), "held until the next frame");
  frames.shift()();
  assert.ok(animations.every((a) => a.played));

  // A reader up in the history: nothing moves, nothing scrolls.
  const away = list({ scrollTop: 600, rows: [[500, 80]] });
  assert.equal(changeBottom(away.scroller, () => { away.scroller.scrollHeight -= 30; }, { frame: () => {} }), false);
  assert.equal(away.scroller.scrollTop, 600);
  assert.equal(away.animations.length, 0);
});

test("A1/A3: the typer's message and their line going in one commit make one glide (row height minus line height)", async () => {
  const frames = [];
  const { scroller, animations } = list({ scrollHeight: 2030, scrollTop: 1430, rows: [[500, 80], [620, 50], [670, 30]] });
  const bubble = { animate: (f) => { const entry = { bubble: true, frames: f }; animations.push(entry); return { pause() { entry.paused = true; }, play() { entry.played = true; }, cancel() {} }; } };
  const row = { querySelector: () => bubble, lastElementChild: bubble, getBoundingClientRect: () => box(620, 50) };
  // The row (50 px) is laid out above the line (30 px).
  scroller.scrollHeight += 50;
  enterRow(row, { scroller, frame: (fn) => frames.push(fn) });
  assert.equal(rowEnteringNow(), true, "the typing line can tell a row entered in this commit");
  assert.equal(scroller.scrollTop, 1480);
  // Then the line goes in the same commit: it joins the glide waiting for the next frame.
  scroller.children = scroller.children.map((child) => ({ ...child, getAnimations: () => animations.filter((a) => !a.bubble && a.top === child.getBoundingClientRect().top && !a.cancelled).map((a) => ({ id: "rora-row-entry", entryOffset: Number.parseFloat(a.frames[0].translate.split(" ")[1]), effect: { getComputedTiming: () => ({ progress: 0 }) }, cancel() { a.cancelled = true; } })) }));
  changeBottom(scroller, () => { scroller.scrollHeight -= 30; }, { frame: (fn) => frames.push(fn) });
  assert.equal(scroller.scrollTop, 1450);
  const live = animations.filter((a) => !a.bubble && !a.cancelled);
  assert.ok(live.length > 0 && live.every((a) => a.frames[0].translate === "0 20px"), JSON.stringify(live.map((a) => a.frames[0])));
  assert.equal(frames.length, 1, "one frame plays it all");
  await Promise.resolve();
  assert.equal(rowEnteringNow(), false, "only for that commit");
});

test("A1: the list's bottom is read from layout, leaving out what translated rows add", () => {
  const previous = globalThis.getComputedStyle;
  globalThis.getComputedStyle = (el) => ({ translate: el.translate || "none", marginBottom: "0px", paddingBottom: "14px" });
  try {
    const last = { translate: "0px 40px", getBoundingClientRect: () => box(700 + 40, 0) };
    const scroller = { lastElementChild: last, clientTop: 0, clientHeight: 600, scrollTop: 1000, scrollHeight: 9999, getBoundingClientRect: () => box(100, 600) };
    // Its layout end is 700 + 14 px padding, the view ends at 700: 14 px more below, not 54.
    assert.equal(bottomGap(scroller), 14);
  } finally {
    globalThis.getComputedStyle = previous;
  }
});

test("A1: the typing line takes no space unless it shows, is measured in layout and again when the row above changes", () => {
  assert.match(typing, /className="main-chat-typing" role="status" aria-live="polite" style=\{\{ height: "0px" \}\}/);
  assert.match(typing, /const end = rect\.bottom - shiftOf\(owner, item, cache\);/);
  // A closed actions menu under one's own message is not drawn: it never counts (it put the line ~180 px down).
  assert.match(typing, /if \(typeof el\.checkVisibility === "function"\) return !el\.checkVisibility\(\);/);
  assert.match(typing, /if \(!node\.textContent\.trim\(\) \|\| undrawn\(node\.parentElement\)\) continue;/);
  assert.match(typing, /const lineTop = line\.getBoundingClientRect\(\)\.top - translateYOf\(wrap\);/);
  assert.match(typing, /if \(line && siblingRef\.current !== wrap\.previousElementSibling\) \{/);
  assert.match(typing, /placed\.observer = new ResizeObserver\(/);
  // Going: its words fade, then its space closes; the typer's message arriving takes its place at once.
  assert.match(typing, /if \(rowEnteringNow\(\) \|\| reduced\(\) \|\| !line\?\.animate\) \{ close\(\); return; \}/);
  assert.match(typing, /wrap\.style\.height = "0px";/);
  // A thread switch starts a new line (no animation across conversations).
  assert.match(section, /<TypingIndicator key=\{String\(selectedThreadId \|\| ""\)\}/);
});

test("A1: a reconnect or resume clears who is typing (a lost 'false' never keeps a line up)", () => {
  const adapter = read("../lib/roraRealtimeAdapter.js");
  assert.match(adapter, /onResync: \(\) => onResync\?\.\(\),/);
  const hook = read("../messages/hooks/useThreadTyping.js");
  assert.match(hook, /onResync: \(\) => \{\s*if \(!typersRef\.current\.size\) return;\s*typersRef\.current = new Map\(\);\s*publish\(\);/);
});

test("A3: a message reaching the open conversation by a since or gap read enters, and ends its sender's typing line", () => {
  assert.match(section, /if \(arrivedRows\.length > 0 && arrivedRows\.length <= 3\) \{\s*arrivedRows\.forEach\(\(row\) => \{ markEntering\(row\.id\); typingArrivedRef\.current\?\.\(row\.senderId\); \}\);/);
  assert.match(section, /Date\.now\(\) - openedAtRef\.current\.at > 1500/);
  assert.match(section, /if \(!wasVisible\) openedAtRef\.current = \{ threadId: threadKey, at: Date\.now\(\) \};/);
});

test("A3: a glide with nothing to move still plays the bubble's fade on the next frame", () => {
  const frames = [];
  let played = false;
  glideScreen(null, 0, { frame: (fn) => frames.push(fn), alsoPlay: [{ pause() {}, play() { played = true; } }] });
  frames.shift()();
  assert.equal(played, true);
});

// ── A4: DM history across restarts ───────────────────────────────────────
function fakeIndexedDB() {
  const stores = new Map();
  const later = (fn) => setTimeout(fn, 0);
  globalThis.IDBKeyRange = globalThis.IDBKeyRange || { bound: (lower, upper) => ({ lower, upper, includes: (key) => key >= lower && key <= upper }) };
  const inRange = (query, key) => (query && typeof query === "object" && "lower" in query ? key >= query.lower && key <= query.upper : key === query);
  const db = {
    objectStoreNames: { contains: (name) => stores.has(name) },
    createObjectStore: (name) => { stores.set(name, new Map()); },
    transaction: (name) => {
      const data = stores.get(name);
      const tx = { oncomplete: null, onerror: null, onabort: null, abort() {} };
      let pending = 0;
      const settle = () => { if (--pending === 0) later(() => tx.oncomplete?.()); };
      const request = (fn) => { pending += 1; const req = {}; later(() => { req.result = fn(); req.onsuccess?.(); settle(); }); return req; };
      tx.objectStore = () => ({
        put: (value) => request(() => { data.set(value.key, structuredClone(value)); }),
        delete: (query) => request(() => { for (const key of [...data.keys()]) if (inRange(query, key)) data.delete(key); }),
        getAll: (query) => request(() => [...data.entries()].filter(([key]) => inRange(query, key)).map(([, value]) => structuredClone(value))),
      });
      pending += 1;
      later(settle);
      return tx;
    },
  };
  return {
    stores,
    open: () => { const req = {}; later(() => { req.result = db; if (!stores.size) req.onupgradeneeded?.(); req.onsuccess?.(); }); return req; },
  };
}
const flushTimers = () => new Promise((resolve) => setTimeout(resolve, 20));

test("A4: the newest page of each conversation (50 rows) is kept, with Load older asking from its oldest row", () => {
  const rows = Array.from({ length: 70 }, (_, i) => ({ id: i + 1, createdAt: `2026-11-22T10:${String(i).padStart(2, "0")}:00Z` }));
  const page = newestPage([...rows, { id: 99, pending: true }], { pagination: { hasMore: false, nextBefore: null }, sinceCursor: "s" });
  assert.equal(page.rows.length, 50);
  assert.equal(page.rows[0].id, 21);
  assert.deepEqual(page.paging.pagination, { hasMore: true, nextBefore: "2026-11-22T10:20:00Z|21" });
  assert.equal(page.paging.sinceCursor, "s");
  assert.ok(!page.rows.some((row) => row.pending), "never a send on its way");
});

test("A4: conversations are kept per account, come back after a restart out of sync, and logout clears them", async () => {
  const idb = fakeIndexedDB();
  const boundary = createSessionBoundary();
  const store = createPersistedConversations({ indexedDB: idb, boundary, delayMs: 5 });
  const memory = createConversationMemory({ persist: store });
  const rows = [{ id: 1, body: "a", createdAt: "2026-11-22T10:00:00Z" }, { id: 2, body: "b", createdAt: "2026-11-22T10:01:00Z" }];
  memory.rememberThreads(28, [{ id: 2 }]);
  memory.rememberConversation(28, 2, rows, { pagination: { hasMore: false }, sinceCursor: "c" });
  memory.rememberLookInto(28, "v:1:9", [{ messageId: 5 }], { sinceCursor: "x" });
  await flushTimers(); await flushTimers();

  // A cold start: a new memory, the same device store.
  const restarted = createConversationMemory({ persist: store });
  const kept = await store.load(28);
  assert.deepEqual(kept.threads, [{ id: 2 }]);
  restarted.hydrate(28, kept);
  const conversation = restarted.conversation(28, 2);
  assert.deepEqual(conversation.rows.map((row) => row.id), [1, 2]);
  assert.equal(conversation.current, false, "out of sync: the opening read is a gap read");
  assert.equal(conversation.restored, true);
  assert.deepEqual(restarted.threads(28), [{ id: 2 }]);
  assert.equal(restarted.lookIntoConversation(28, "v:1:9").restored, true);
  assert.equal(restarted.conversation(30, 2), null, "another account never reads it");
  assert.deepEqual((await store.load(30)).main, []);

  // A conversation this session already holds is never replaced by the device copy.
  const live = createConversationMemory({ persist: null });
  live.rememberConversation(28, 2, [{ id: 3 }], { pagination: null, sinceCursor: null });
  live.hydrate(28, kept);
  assert.deepEqual(live.conversation(28, 2).rows.map((row) => row.id), [3]);

  // Closing a conversation forgets its device copy too.
  restarted.forgetConversation(28, 2);
  await flushTimers();
  assert.equal((await store.load(28)).main.length, 0);

  // Logout clears the account's device copy; a plain session start keeps it.
  boundary.reset("28", { reason: "session_start" });
  await flushTimers();
  assert.equal((await store.load(28)).lookInto.length, 1);
  boundary.reset(null, { reason: "logout" });
  await flushTimers();
  const after = await store.load(28);
  assert.equal(after.threads, null);
  assert.equal(after.lookInto.length, 0);
});

test("A4: past 30 conversations the least recently saved go", async () => {
  const idb = fakeIndexedDB();
  let clock = 0;
  const store = createPersistedConversations({ indexedDB: idb, boundary: null, delayMs: 1, conversations: 3, now: () => ++clock });
  for (const id of [1, 2, 3, 4]) { store.save(28, PERSIST_KINDS.MAIN, id, { rows: [{ id }] }); await flushTimers(); }
  await flushTimers();
  assert.deepEqual((await store.load(28)).main.map((entry) => entry.id).sort(), ["2", "3", "4"]);
});

test("A4: a cold start hydrates the account's kept conversations into memory; MessagesSection opens on them", () => {
  const memorySource = read("../messages/lib/conversationMemory.js");
  assert.match(memorySource, /boundary\.onReset\(\(\{ nextAccount \} = \{\}\) => \{ if \(nextAccount != null\) void warm\(nextAccount\); \}\);/);
  assert.match(memorySource, /if \(!boundary\.current\(generation\) \|\| String\(boundary\.account\(\)\) !== String\(account\)\) return false;/);
  // Look Into: a device copy is read again whole (edits, deletes), not only what is newer.
  assert.match(section, /if \(kept\.restored\) \{\s*await loadLookIntoThread\(opened, \{ since: null, silent: true, restoring: true, markReadOnLoad: true \}\);/);
});

// ── A4: the Joined feed at cold start ─────────────────────────────────────
function memoryStorage() {
  const map = new Map();
  return { get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

test("A4: the Joined feed's first page is kept per account and shown first after a cold start", () => {
  const boundary = createSessionBoundary();
  const storage = memoryStorage();
  const cache = createResourceCache({ storage, boundary });
  keepFeedFirstPage(28, { packets: [{ packetId: "p1" }, { packetId: "p2" }], nextCursor: "n", hasMore: true }, cache);
  const restarted = createResourceCache({ storage, boundary });
  assert.deepEqual(readFeedFirstPage(28, restarted), { packets: [{ packetId: "p1" }, { packetId: "p2" }], nextCursor: "n", hasMore: true });
  assert.equal(readFeedFirstPage(30, restarted), null);
  // A block forgets it (their posts may be in it).
  forgetPersonProfile(restarted, 28, 77);
  assert.equal(readFeedFirstPage(28, restarted), null);
  const feed = read("../sections/FeedSection.jsx");
  assert.match(feed, /const \[keptFeed\] = useState\(\(\) => readFeedFirstPage\(user\?\.id\)\);/);
  assert.match(feed, /const \[packets, setPackets\] = useState\(\(\) => keptFeed\?\.packets \|\| \[\]\);/);
  // The quiet read replaces it whole (a removed post drops) and is kept for next time.
  assert.match(feed, /if \(!append\) keepFeedFirstPage\(user\?\.id, \{ packets: nextPackets, nextCursor: next, hasMore: !!res\.data\?\.hasMore \}\);/);
  assert.equal(FEED_FIRST_PAGE_KEY, "feed.joined.first");
});

// ── A4: freshness ────────────────────────────────────────────────────────
test("A4: an own new picture replaces the old URL in every cache at once; anyone else's profile is checked on open", () => {
  const before = ownVisuals({ core: { profilePicture: "https://api.rora.example/media/u28/pfp-old.jpg", name: "A" }, banner: { bannerPicture: "https://api.rora.example/media/u28/banner-1.jpg" } });
  const after = ownVisuals({ core: { profilePicture: "https://api.rora.example/media/u28/pfp-new.jpg", name: "A" }, banner: { bannerPicture: "https://api.rora.example/media/u28/banner-1.jpg" } });
  assert.deepEqual(changedUrlPairs(before, after), [["https://api.rora.example/media/u28/pfp-old.jpg", "https://api.rora.example/media/u28/pfp-new.jpg"]]);
  // Rora's shared default picture is never rewritten (others have it too).
  assert.deepEqual(changedUrlPairs({ pfp: "/default-pfp.png" }, { pfp: "https://api.rora.example/media/u28/pfp-new.jpg" }), []);
  const untouched = { a: [1, { b: "x" }] };
  assert.equal(replaceUrls(untouched, [["y", "z"]]), untouched, "nothing matched: the same object");

  const boundary = createSessionBoundary();
  const cache = createResourceCache({ storage: memoryStorage(), boundary });
  cache.put(28, "main.friends", { people: [{ id: 30, pfp: "https://api.rora.example/media/u30/p.jpg" }, { id: 28, pfp: before.pfp }] }, { etag: 'W/"f"' });
  keepFeedFirstPage(28, { packets: [{ packetId: "p1", author: { pfp: before.pfp } }] }, cache);
  const memory = createConversationMemory({ persist: null });
  memory.rememberThreads(28, [{ id: 9, members: [{ id: 28, pfp: before.pfp }] }]);
  const events = [];
  const target = { dispatchEvent: (event) => events.push(event) };
  const pairs = applyOwnIdentityChange("28", before, after, { cache, memory, target });
  assert.equal(pairs.length, 1);
  assert.equal(cache.data(28, "main.friends").people[1].pfp, after.pfp);
  assert.equal(cache.data(28, "main.friends").people[0].pfp, "https://api.rora.example/media/u30/p.jpg");
  assert.equal(cache.peek(28, "main.friends").etag, 'W/"f"', "its ETag stays: the server's next answer replaces it");
  assert.equal(readFeedFirstPage(28, cache).packets[0].author.pfp, after.pfp);
  assert.equal(memory.threads(28)[0].members[0].pfp, after.pfp);
  assert.equal(events[0].type, OWN_IDENTITY_CHANGED);

  // Another viewer (30) with our old profile cached: on its next open the read is
  // always made with If-None-Match, and the new tag brings the new picture.
  const profile = read("../sections/ProfileSection.jsx");
  assert.match(profile, /if \(kept && !silent && ownProfile && !resourceCache\.due\(user\?\.id, cacheKey\)\) \{/);
  assert.match(profile, /if \(saved\) applyOwnIdentityChange\(String\(user\.id\), visualsBefore, ownVisuals\(saved\)\);/);
  assert.match(profile, /if \(urls\.length && visualsBefore\) applyOwnIdentityChange\(String\(ownerId\), visualsBefore, ownVisuals\(read\)\);/);
});

test("A4: the signed-in user's picture (the dock) shows our new one at once, even while /me still names the old", () => {
  const before = { pfp: "https://api.rora.example/media/u28/pfp-a.jpg" };
  const middle = { pfp: "https://api.rora.example/media/u28/pfp-b.jpg" };
  const after = { pfp: "https://api.rora.example/media/u28/pfp-c.jpg" };
  const cache = createResourceCache({ storage: memoryStorage(), boundary: createSessionBoundary() });
  const memory = createConversationMemory({ persist: null });
  applyOwnIdentityChange("28", before, middle, { cache, memory, target: null });
  applyOwnIdentityChange("28", middle, after, { cache, memory, target: null });
  assert.equal(swapOwnUrl(before.pfp), after.pfp, "two changes in a row: the newest");
  assert.equal(swapOwnUrl("https://api.rora.example/media/u30/x.jpg"), "https://api.rora.example/media/u30/x.jpg");
  const shell = read("../MainShell.jsx");
  assert.match(shell, /<ProtectedImage className="main-dock-pfp" src=\{normalizeAvatarSource\(swapOwnUrl\(user\?\.pfp\)\)\}/);
  assert.match(shell, /useSyncExternalStore\(subscribeOwnSwaps, ownSwapVersion, ownSwapVersion\);/);
  // The own profile on screen swaps too, so its own write-back keeps the new URL.
  assert.match(read("../sections/ProfileSection.jsx"), /setProfile\(\(previous\) => \(previous \? replaceUrls\(previous, pairs\) : previous\)\);/);
});

test("A4: another viewer's cached copy of a profile takes the new picture on the next open", async () => {
  const cache = createResourceCache({ storage: memoryStorage(), boundary: createSessionBoundary() });
  cache.put(30, "profile:28", { core: { profilePicture: "old" } }, { etag: 'W/"t1"' });
  let asked = null;
  // Checked on open even though not due (ProfileSection's revalidation for someone else).
  const entry = await cache.revalidate(30, "profile:28", async ({ etag }) => { asked = etag; return { data: { core: { profilePicture: "new" } }, etag: 'W/"t2"' }; }, { force: true });
  assert.equal(asked, 'W/"t1"');
  assert.equal(entry.data.core.profilePicture, "new");
  assert.equal(cache.peek(30, "profile:28").etag, 'W/"t2"');
});

test("A4: MainShell's Verse search tiles take their picture from the media loader", () => {
  const shell = read("../MainShell.jsx");
  assert.doesNotMatch(shell, /url\(\$\{row\.previewUrl\}\)/);
  assert.match(shell, /<SearchVerseTile\s+key=/);
  assert.equal(searchTileBackground("https://api.example/v.jpg", { state: "ready", url: "blob:x" }), "blob:x");
  assert.equal(searchTileBackground("https://api.example/v.jpg", { state: "loading" }), "");
  assert.equal(searchTileBackground("https://api.example/v.jpg", { state: "error" }), "https://api.example/v.jpg");
  assert.equal(searchTileBackground("", { state: "ready", url: "blob:x" }), "");
});
