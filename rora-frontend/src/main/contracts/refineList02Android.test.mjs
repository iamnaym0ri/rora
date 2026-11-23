import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { animateRowHeight, easeOutSine, enterRow, ROW_ENTER_MS } from "../messages/lib/rowEntry.js";
import { knownSize, mediaSize, rememberMediaSize, sizeOf, sizedFrameStyle, sizedImageStyle } from "../messages/lib/mediaSizes.js";
import { createConversationMemory } from "../messages/lib/conversationMemory.js";
import { createResourceCache, cachedGet } from "../../platform/resourceCache.js";
import { createSessionBoundary } from "../../platform/sessionBoundary.js";
import { HUB_KEY, JOINED_LIST_KEY, hubEntryFromResponse } from "../verses/verseHubEntry.js";
import { blockWriteTarget, forgetPersonProfile, installBlockForgetsProfiles } from "../profileLibrary/profileCacheForget.js";

// Refinement list 02, android part.
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const section = read("../messages/MessagesSection.jsx");
const css = read("../main.css");

function memoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    map,
  };
}

test("A4: a row grows from 0 over 220 ms, ease-out, and a list held at its bottom follows every frame", () => {
  assert.equal(ROW_ENTER_MS, 220);
  assert.equal(easeOutSine(0), 0);
  assert.equal(easeOutSine(1), 1);
  // The steepest step is at the start, and stays within π/2 of the average.
  const frames = Math.ceil(ROW_ENTER_MS / (1000 / 60));
  const height = 56;
  let largest = 0;
  for (let i = 1; i <= frames; i += 1) {
    largest = Math.max(largest, height * (easeOutSine(i / frames) - easeOutSine((i - 1) / frames)));
  }
  assert.ok(largest <= 6.8, `largest step ${largest}`);

  const el = { style: {} };
  // Reading scrollHeight lays the list out with the row's height as set (as a browser does).
  const scroller = {
    get scrollHeight() { return 1000 + (el.style.height === "" || el.style.height == null ? height : parseFloat(el.style.height)); },
    scrollTop: 400, clientHeight: 600, addEventListener() {}, removeEventListener() {},
  };
  const queue = [];
  let done = false;
  const heights = [];
  animateRowHeight(el, {
    from: 0, to: height, scroller,
    frame: (fn) => { queue.push(fn); return queue.length; }, cancelFrame: () => {},
    onDone: () => { done = true; },
  });
  assert.equal(el.style.height, "0px");
  for (let t = 0; !done && t <= 400; t += 1000 / 60) {
    const fn = queue.shift();
    if (!fn) break;
    // The scroll is set in the same frame as the row's height.
    fn(t);
    heights.push(el.style.height);
    if (el.style.height !== "") assert.equal(scroller.scrollTop, scroller.scrollHeight, "held at the bottom in the same frame");
  }
  assert.equal(done, true);
  assert.equal(el.style.height, "", "back to its own height");
  assert.ok(heights.length >= 13 && heights.length <= 15, `frames ${heights.length}`);

  // A main thread that stalls 156 ms after the first frame (seen on the A16 at a send)
  // delays the growth; the next frame steps a frame and a half at most.
  const el2 = { style: {} };
  const queue2 = [];
  const seen = [];
  animateRowHeight(el2, { from: 0, to: 300, frame: (fn) => { queue2.push(fn); return queue2.length; }, cancelFrame: () => {} });
  let t2 = 0;
  for (let i = 0; i < 40 && queue2.length; i += 1) {
    queue2.shift()(t2);
    seen.push(el2.style.height === "" ? 300 : parseFloat(el2.style.height));
    t2 += i === 0 ? 156 : 1000 / 60;
  }
  let step = 0;
  for (let i = 1; i < seen.length; i += 1) step = Math.max(step, seen[i] - seen[i - 1]);
  assert.ok(seen[1] < 300 * easeOutSine(25 / ROW_ENTER_MS) + 0.01, `after the stall ${seen[1]}`);
  assert.ok(step <= 300 * easeOutSine(25 / ROW_ENTER_MS) + 0.01, `largest step ${step}`);
});

test("A4: a row held at the bottom glides in on the compositor: new bottom at once, rows slide up from +height", () => {
  const animations = [];
  const box = (top, height) => ({ top, bottom: top + height, height });
  const handle = (entry) => ({ pause() { entry.paused = true; }, play() { entry.paused = false; entry.played = true; }, cancel() {} });
  const child = (top, height) => ({ getBoundingClientRect: () => box(top, height), animate: (frames, options) => { const entry = { top, frames, options }; animations.push(entry); return handle(entry); } });
  const bubble = { animate: (frames, options) => { const entry = { bubble: true, frames, options }; animations.push(entry); return handle(entry); } };
  const frames = [];
  const frame = (fn) => frames.push(fn);
  const el = { querySelector: () => bubble, lastElementChild: bubble, getBoundingClientRect: () => box(0, 60) };
  // 600 px tall list, scrolled to 60 px above its new bottom (the new row's height).
  const scroller = {
    scrollHeight: 2060, scrollTop: 1400, clientHeight: 600,
    getBoundingClientRect: () => box(100, 600),
    children: [child(-400, 80), child(300, 80), child(620, 60), child(700, 60)],
  };
  enterRow(el, { scroller, frame });
  // Its layout bottom (list 03: scrollHeight - clientHeight, never past it).
  assert.equal(scroller.scrollTop, 1460, "the new bottom in the same commit");
  // Held at their first frame until the next frame is drawn, then played together.
  assert.ok(animations.every((a) => a.paused && !a.played));
  frames.shift()();
  assert.ok(animations.every((a) => a.played && !a.paused));
  const moved = animations.filter((a) => !a.bubble);
  assert.deepEqual(moved.map((a) => a.top), [300, 620, 700], "only rows on or near the screen move");
  assert.deepEqual(moved[0].frames, [{ translate: "0 60px" }, { translate: "0 0" }]);
  assert.equal(moved[0].options.duration, 220);
  assert.equal(moved[0].options.composite, undefined, "replace: the compositor can run it");
  assert.equal(moved[0].options.id, "rora-row-entry");
  assert.deepEqual(animations.find((a) => a.bubble).frames, [{ opacity: 0, translate: "0 7px" }, { opacity: 1, translate: "0 0" }]);
  // A row still gliding from an earlier entry (40 px, half done) carries its 20 px left.
  animations.length = 0;
  let cancelled = 0;
  const running = { id: "rora-row-entry", entryOffset: 40, effect: { getComputedTiming: () => ({ progress: 0.5 }) }, cancel() { cancelled += 1; } };
  const gliding = { ...child(620, 60), getAnimations: () => [running] };
  enterRow(el, { scroller: { ...scroller, scrollTop: 1400, children: [gliding] }, frame });
  assert.equal(cancelled, 1);
  assert.deepEqual(animations.find((a) => !a.bubble).frames, [{ translate: "0 80px" }, { translate: "0 0" }]);

  // A reader up in the history: the bubble still fades in, nothing scrolls or slides.
  animations.length = 0;
  const away = { ...scroller, scrollTop: 400 };
  enterRow(el, { scroller: away, frame });
  assert.equal(away.scrollTop, 400);
  assert.equal(animations.filter((a) => !a.bubble).length, 0);
});

test("A4: the row enters once per row key; reduced motion fades only", () => {
  assert.match(section, /if \(!key \|\| enteredRowsRef\.current\.has\(key\)\) return;\s*enteredRowsRef\.current\.add\(key\);/);
  assert.match(section, /ref=\{entering \? enterRowRef : undefined\} data-enter-key=\{entering \? rowKey : undefined\}/);
  const entry = read("../messages/lib/rowEntry.js");
  assert.match(entry, /if \(reduced\) \{\s*bubble\?\.animate\?\.\(\[\{ opacity: 0 \}, \{ opacity: 1 \}\], \{ duration, easing: "ease-out" \}\);\s*if \(pinned\) pinToBottom\(scroller\);/);
});

test("A3: the typing line is the list's last line, 10 px under the last message, no border, a 16 px avatar", () => {
  assert.match(section, /<TypingIndicator key=\{String\(selectedThreadId \|\| ""\)\} typers=\{threadTyping\.typers\}\s*avatarFor=\{typingAvatarFor\} scrollerRef=\{chatBodyRef\} \/> : null\}\s*<div ref=\{bottomRef\} \/>/);
  assert.match(css, /\.main-chat-typing-line \{\s*display: flex;\s*justify-content: center;[\s\S]{0,200}?padding: 10px 16px 4px;/);
  // Exactly 10 px under what shows of the last item, whatever its own margin.
  assert.match(read("../messages/components/TypingIndicator.jsx"), /export const TYPING_GAP_PX = 10;/);
  // List 03 A1: placed when it shows, and again whenever the item above changes.
  assert.match(read("../messages/components/TypingIndicator.jsx"), /phaseRef\.current = "open";\s*wrap\.style\.height = "";[\s\S]{0,200}?place\(wrap, line, \{ instant: !mountedRef\.current \}\);/);
  assert.match(css, /\.main-chat-typing-avatar \{\s*flex: 0 0 auto;\s*width: 16px;\s*height: 16px;\s*border-radius: 50%;/);
  const pill = css.slice(css.indexOf(".main-chat-typing-pill {"), css.indexOf("}", css.indexOf(".main-chat-typing-pill {")));
  assert.doesNotMatch(pill, /border:/);
  const typing = read("../messages/components/TypingIndicator.jsx");
  assert.match(typing, /normalizeImageSource\(avatarFor\?\.\(typers\[0\]\?\.userId\)\) \|\| DEFAULT_PFP_URL/);
});

test("A2 / A8b: a picture's box is drawn at its size before its bytes arrive", () => {
  assert.deepEqual(knownSize(480, 270), { width: 480, height: 270 });
  assert.equal(knownSize(0, 270), null);
  assert.equal(knownSize("x", 2), null);
  rememberMediaSize("https://api.example/media/1", 1080, 720);
  rememberMediaSize("blob:local", 10, 10);
  assert.deepEqual(mediaSize("https://api.example/media/1"), { width: 1080, height: 720 });
  assert.equal(mediaSize("blob:local"), null);
  // The message's own size first (a GIF from the picker), else the remembered one.
  assert.deepEqual(sizeOf({ url: "https://api.example/media/1", width: 200, height: 100 }), { width: 200, height: 100 });
  assert.deepEqual(sizeOf({ url: "https://api.example/media/1" }), { width: 1080, height: 720 });
  // Pixel widths (a percentage resolves against nothing in our own rows' shrink-wrapped grid).
  assert.deepEqual(sizedImageStyle({ width: 200, height: 100 }), { width: "200px", height: "auto", aspectRatio: "200 / 100" });
  assert.deepEqual(sizedFrameStyle({ width: 200, height: 100 }), { width: "210px" });
  assert.deepEqual(sizedFrameStyle({ width: 480, height: 270 }), { width: "480px" });
  assert.match(css, /\.main-chat-attachment-link\.is-image \{[^}]*max-width: min\(100%, 460px\);/);
  assert.equal(sizedImageStyle(null), undefined);
  // The optimistic GIF carries the picker's size; the server's rows keep theirs.
  assert.match(section, /\/\/ The picker's size: the bubble is its final size from its first frame \(list 02 A8b\)\.\s*width: gif\.width,\s*height: gif\.height,/);
  assert.match(read("../messages/lib/messageNormalize.js"), /width: Number\(item\.width\) > 0 \? Number\(item\.width\) : null,/);
});

test("A8c: a GIPHY GIF is never dimmed, sending or crossing to its server copy; a failure still shows", () => {
  assert.match(section, /quiet=\{isGifAttachment\(item\)\}/);
  assert.match(read("../messages/components/MessageMediaSwap.jsx"), /const waiting = !quiet && phase === "local" && !failed && \(sending \|\| Boolean\(serverSrc\)\);/);
  assert.match(section, /sending=\{\(Boolean\(message\.pending\) && !isGifAttachment\(item\)\) \|\| mediaView\.loadingOnError\}\s*failed=\{Boolean\(message\.failed\)\}/);
});

test("A8a: a resume and a reconnect make one gap read; a named newer message always reads", () => {
  assert.match(section, /const GAP_READ_SETTLED_MS = 2000;/);
  assert.match(section, /if \(!must && Date\.now\(\) - mainSyncedAtRef\.current < GAP_READ_SETTLED_MS\) \{/);
  assert.match(section, /void gapReadOpenConversation\(selectedThreadId, \{ resync: true \}\);/);
  assert.match(section, /await gapReadOpenConversationRef\.current\?\.\(threadId, \{ resync: true \}\);/);
  assert.match(section, /if \(!resync\) gapReadMustRef\.current = true;/);
});

test("A8d: one source of the join text; joinToast.js is gone", () => {
  assert.throws(() => read("../messages/lib/joinToast.js"));
  assert.match(section, /confirmVerseJoined\(joinVerseName\(verseKey, sharedContent\)\)/);
});

test("A1: shared posts come from the per-account cache; a gap read revalidates them", () => {
  // (sharedPostCache imports the app's axios, so it is pinned by its source.)
  assert.match(read("../messages/lib/sharedPostAvailability.js"), /if \(entry\.status === "available" \|\| entry\.status === "gone" \|\| entry\.status === "checking"\) return entry\.status;\s*return "hidden";/);
  const cache = read("../messages/lib/sharedPostCache.js");
  assert.match(cache, /export const SHARED_POST_FRESH_MS = 5 \* 60 \* 1000;/);
  assert.match(cache, /const keyOf = \(contentId\) => `\$\{nativeSessionBoundary\.account\(\) \?\? ""\}:\$\{contentId\}`;/);
  assert.match(cache, /return entry\.epoch !== gapEpoch \|\| now - entry\.readAt >= SHARED_POST_FRESH_MS;/);
  // 2.2.19u follow-up: after the floor poll's gap read alone, only the posts due are read again.
  assert.match(section, /if \(gap\) \{ if \(floorGap\) checkSharedPostsDue\(\); else markSharedPostsGap\(\); \}/);
  const card = read("../messages/components/SharedFeedPost.jsx");
  assert.match(card, /const \{ entry, retry \} = useSharedPost\(target, \{ active: visible \}\);/);
  assert.doesNotMatch(card, /axios/);
});

test("A5: a reply to a post shows the chat's own card at half size, still", () => {
  assert.match(section, /<SharedReplyPost preview=\{replyPreview\} sharedContent=\{normalizeMessageMeta\(replyTarget\.meta\)\.sharedContent\}/);
  const still = read("../messages/components/SharedReplyPost.jsx");
  assert.match(still, /className="main-chat-reply-post" inert/);
  assert.match(still, /frame\.addEventListener\("play", stop, true\);/);
  assert.match(css, /\.main-chat-reply-post \{\s*zoom: \.5;\s*margin-top: 8px;\s*pointer-events: none;/);
  // The quote's own text rules never reach into the card.
  assert.match(css, /\.main-chat-reply-preview-copy span:not\(:where\(\.main-chat-reply-post \*\)\) \{/);
  // The composer's reply box is list 01's.
  assert.match(read("../messages/components/MessageComposer.jsx"), /<SharedReplyPreview preview=\{replyContext\.preview\} \/>/);
});

test("A6: a Look Into conversation reopens from memory with no read; a gap reads what is newer", () => {
  const memory = createConversationMemory();
  assert.equal(memory.lookIntoConversation(28, "k"), null);
  memory.rememberLookInto(28, "k", [{ id: 1 }, { id: 2, pending: true }], { sinceCursor: "c1", selfSubaccountId: 5 }, { synced: true });
  assert.deepEqual(memory.lookIntoConversation(28, "k"), { rows: [{ id: 1 }], extras: { sinceCursor: "c1", selfSubaccountId: 5 }, current: true, restored: false });
  // Another account never reads it.
  assert.equal(memory.lookIntoConversation(30, "k"), null);
  memory.markGap(28);
  assert.equal(memory.lookIntoConversation(28, "k").current, false);
  // A later copy that is not a sync keeps the gap; a sync clears it.
  memory.rememberLookInto(28, "k", [{ id: 1 }, { id: 3 }], { sinceCursor: "c3" });
  assert.equal(memory.lookIntoConversation(28, "k").current, false);
  memory.rememberLookInto(28, "k", [{ id: 1 }, { id: 3 }], {}, { synced: true });
  assert.equal(memory.lookIntoConversation(28, "k").current, true);
  assert.equal(memory.lookIntoConversation(28, "k").extras.sinceCursor, "c3");
  memory.forgetLookInto(28, "k");
  assert.equal(memory.lookIntoConversation(28, "k"), null);
  assert.match(section, /if \(kept\?\.current\) \{\s*if \(Number\(lookIntoUnread\(row\) \|\| 0\) > 0\) await markLookIntoRead\(opened\);\s*return;\s*\}/);
  assert.match(section, /&& lookIntoCacheOpenRef\.current && lookIntoCacheOpenRef\.current === lookIntoMemoryKey\(lookIntoThreadRef\.current\)\) return;/);
});

test("A7: the resource cache is per account, persisted, 5-minute stale-while-revalidate, cleared on logout", async () => {
  const storage = memoryStorage();
  const boundary = createSessionBoundary();
  let clock = 1_000_000;
  const cache = createResourceCache({ storage, boundary, now: () => clock });
  boundary.reset("28", { reason: "session_start" });
  assert.equal(cache.peek(28, "verses.hub"), null);
  assert.equal(cache.due(28, "verses.hub"), true);
  cache.put(28, "verses.hub", { joined: [1] }, { etag: 'W/"a"' });
  assert.deepEqual(cache.data(28, "verses.hub"), { joined: [1] });
  assert.equal(cache.data(30, "verses.hub"), null, "another account never reads it");
  assert.equal(cache.due(28, "verses.hub"), false);

  // Persisted: a new cache over the same storage (an app restart) has it.
  const restarted = createResourceCache({ storage, boundary: createSessionBoundary(), now: () => clock });
  assert.deepEqual(restarted.data(28, "verses.hub"), { joined: [1] });

  // Within 5 minutes nothing is read; after, a 304 only marks it checked.
  let reads = 0;
  const load = async ({ etag }) => { reads += 1; return etag === 'W/"a"' ? { status: 304 } : { data: { joined: [2] }, etag: 'W/"b"' }; };
  assert.equal(await cache.revalidate(28, "verses.hub", load), null);
  assert.equal(reads, 0);
  clock += 5 * 60 * 1000;
  assert.equal(cache.due(28, "verses.hub"), true);
  await cache.revalidate(28, "verses.hub", load);
  assert.equal(reads, 1);
  assert.deepEqual(cache.data(28, "verses.hub"), { joined: [1] });
  assert.equal(cache.due(28, "verses.hub"), false);

  // An invalidation makes the prefix due at once; an own change is written at once.
  cache.put(28, "profile:7", { core: { id: 7 } });
  cache.invalidate("verses.", 28);
  assert.equal(cache.due(28, "verses.hub"), true);
  assert.equal(cache.due(28, "profile:7"), false);
  cache.update(28, "profile:7", (old) => ({ ...old, bio: "new" }));
  assert.deepEqual(cache.data(28, "profile:7"), { core: { id: 7 }, bio: "new" });

  // A launch keeps it; a logout clears that account's entries only.
  cache.put(30, "verses.hub", { joined: [3] });
  boundary.reset("28", { reason: "session_start" });
  assert.deepEqual(cache.data(28, "profile:7"), { core: { id: 7 }, bio: "new" });
  boundary.reset(null, { reason: "logout" });
  assert.equal(cache.data(28, "profile:7"), null);
  assert.equal(cache.data(28, "verses.hub"), null);
  assert.deepEqual(cache.data(30, "verses.hub"), { joined: [3] });
});

test("A7: a revalidated GET passes an unchanged answer back as a 304 (list 04 follow-up 1: the WebView cache sends If-None-Match)", async () => {
  const calls = [];
  // What the WebView hands script: its kept body as a 200 after a wire 304, with the same tag.
  const request = { get: async (url, config) => { calls.push({ url, config }); return { status: 200, data: { ok: 1 }, headers: { etag: 'W/"x"' } }; } };
  assert.deepEqual(await cachedGet(request, "/rora/main/verses/hub"), { status: 200, data: { ok: 1 }, etag: 'W/"x"' });
  assert.deepEqual(await cachedGet(request, "/rora/main/verses/hub", { etag: 'W/"x"' }), { status: 304 });
  assert.equal(calls[1].config.headers, undefined, "no validator of its own: it would skip the preflight cache");
  assert.equal(calls[1].config.validateStatus(304), true);
  assert.equal(calls[1].config.validateStatus(404), false);
});

test("A7: the hub and profiles render from the cache and read only when due", () => {
  const hub = read("../sections/VersesSection.jsx");
  assert.match(hub, /if \(!force && hubHydratedRef\.current && cachedHub && !resourceCache\.due\(userId, HUB_KEY\)\) \{/);
  assert.match(hub, /const entry = hubEntryFromResponse\(answer\.data\);/);
  assert.match(hub, /resourceCache\.put\(userId, HUB_KEY, entry, \{ etag: answer\.etag \}\);/);
  assert.match(hub, /window\.addEventListener\(VERSE_HUB_CHANGED, \(\) => resourceCache\.invalidate\("verses\.", nativeSessionBoundary\.account\(\)\)\);/);
  const profile = read("../sections/ProfileSection.jsx");
  // List 03 A4: only our own profile waits until due; anyone else's is checked on every open.
  assert.match(profile, /if \(kept && !silent && ownProfile && !resourceCache\.due\(user\?\.id, cacheKey\)\) \{\s*setLoading\(false\);\s*return;\s*\}/);
  assert.match(profile, /resourceCache\.update\(user\.id, PROFILE_KEY\(shownId\), \(\) => profile\);/);
});

// ── List 02 correction (#2482) ──────────────────────────────────────────────

test("correction 1: MainShell's settings and search reads go through the hub's cache keys", () => {
  const shell = read("../MainShell.jsx");
  assert.equal(JOINED_LIST_KEY, "verses.joinedList");
  assert.equal(HUB_KEY, "verses.hub");
  // The three sources, each shown from the cache and read again only when due or forced.
  assert.match(shell, /if \(kept\?\.data && !force && !resourceCache\.due\(actor, key\)\) return "shown";/);
  assert.match(shell, /const answer = await cachedGet\(axios, url, \{ etag: kept\?\.data \? kept\.etag : null \}\);/);
  assert.match(shell, /if \(await source\(JOINED_LIST_KEY, "\/rora\/main\/verses\/joined-list", fromJoinedList\) !== "missing"\) return;/);
  assert.match(shell, /if \(await source\(JOINED_KEY, "\/rora\/main\/verses\/joined", fromJoined\) !== "missing"\) return;/);
  assert.match(shell, /await source\(HUB_KEY, "\/rora\/main\/verses\/hub", fromHub, hubEntryFromResponse\);/);
  // Own joins and leaves (VERSE_HUB_CHANGED) and own settings changes read at once.
  assert.match(shell, /const refresh = \(\) => \{\s*resourceCache\.invalidate\("verses\.", user\?\.id\);\s*void loadVerseSettings\(\{ silent: true, force: true \}\);/);
  assert.match(shell, /const refreshVersePriorityContext = useCallback\(async \(\) => \{\s*await loadVerseSettings\(\{ silent: true, force: true \}\);/);
  assert.doesNotMatch(shell, /await loadVerseSettings\(\{ silent: true \}\);/);
  // The search's Joined and owned scopes use the same kept copies.
  assert.match(shell, /const key = scope === 'joined' \? HUB_KEY : OWNED_KEY;/);
  assert.doesNotMatch(shell, /axios\.get\(['"]\/rora\/main\/verses\/(hub|joined-list|joined)['"]/);
});

test("correction 1: the hub entry is built one way wherever the hub was read", () => {
  const entry = hubEntryFromResponse({
    joined: [{ verseId: 5, verseType: "aesthetics", isFavourite: true }, { verseId: 5, verseType: "aesthetics" }],
    directory: [],
    settingsContext: { favouriteVerses: ["tech"], favouriteVerseOrder: ["verse:5"] },
  });
  assert.equal(entry.hub.joined.length, 1, "deduplicated");
  assert.deepEqual(entry.favourites.sort(), ["tech", "verse:5"]);
  assert.equal(entry.favouriteOrder[0], "verse:5");
  assert.deepEqual(entry.hub.settingsContext.favouriteVerses, ["tech"]);
});

test("correction 2: a block, restriction or unblock forgets that person's cached profile (unit only, no real block)", () => {
  assert.equal(blockWriteTarget({ method: "post", url: "/rora/main/settings/blocks", data: JSON.stringify({ targetUserId: 30, kind: "block" }) }), 30);
  assert.equal(blockWriteTarget({ method: "post", url: "/rora/main/settings/blocks", data: { targetUserId: 30, kind: "restrict" } }), 30);
  assert.equal(blockWriteTarget({ method: "delete", url: "/rora/main/settings/blocks/30?kind=block" }), 30);
  assert.equal(blockWriteTarget({ method: "delete", url: "https://api.example/rora/main/settings/blocks/30" }), 30);
  assert.equal(blockWriteTarget({ method: "get", url: "/rora/main/settings/blocks/relation/30" }), null);
  assert.equal(blockWriteTarget({ method: "get", url: "/rora/main/settings/blocks" }), null);
  assert.equal(blockWriteTarget({ method: "post", url: "/rora/main/settings/blocks/30" }), null);

  const storage = memoryStorage();
  const boundary = createSessionBoundary();
  const cache = createResourceCache({ storage, boundary });
  boundary.reset("28", { reason: "session_start" });
  cache.put(28, "profile:30", { core: { id: 30 } });
  cache.put(28, "profile:300", { core: { id: 300 } });
  cache.put(28, "profile.resolve:thirty", { userId: 30 });
  cache.put(28, "profile.resolve:other", { userId: 7 });
  cache.put(28, "main.friends", [30, 7]);
  cache.put(29, "profile:30", { core: { id: 30 } });
  assert.equal(forgetPersonProfile(cache, 28, 30), 2);
  assert.equal(cache.data(28, "profile:30"), null, "the header is never shown again");
  assert.equal(cache.data(28, "profile.resolve:thirty"), null);
  assert.deepEqual(cache.data(28, "profile:300"), { core: { id: 300 } }, "nobody else's");
  assert.deepEqual(cache.data(28, "profile.resolve:other"), { userId: 7 });
  assert.equal(cache.due(28, "main.friends"), true, "the friendship ended: read again");
  assert.deepEqual(cache.data(29, "profile:30"), { core: { id: 30 } }, "another account's cache is its own");

  // Wired where every block goes: the app's API client, after the server agreed.
  const handlers = [];
  const client = { interceptors: { response: { use: (fn) => handlers.push(fn) } } };
  cache.put(28, "profile:30", { core: { id: 30 } });
  installBlockForgetsProfiles(client, { cache, account: () => "28" });
  installBlockForgetsProfiles(client, { cache, account: () => "28" });
  assert.equal(handlers.length, 1, "installed once");
  const response = { config: { method: "post", url: "/rora/main/settings/blocks", data: '{"targetUserId":30,"kind":"block"}' } };
  assert.equal(handlers[0](response), response);
  assert.equal(cache.data(28, "profile:30"), null);
  assert.match(read("../MainShell.jsx"), /\ninstallBlockForgetsProfiles\(axios\);\n/);
});

