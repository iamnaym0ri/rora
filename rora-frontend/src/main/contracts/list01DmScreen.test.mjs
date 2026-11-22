import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keptBeforeGapPage } from "../messages/lib/threadPaging.js";
import { sharedPostReplyPreview } from "../messages/lib/sharedReplyPreview.js";
import { verseJoinedText } from "../utils/verseJoinedText.js";
import { typingLabel, TYPING_SEND_EVERY_MS, createTypingSendGate } from "../messages/lib/typingSignals.js";
import { isEmptyMessageDraft } from "../../platform/emptyMessageDraft.js";
import { createRecoveryStore } from "../../platform/recoveryStore.js";
import { sourceFunction } from "../../../tests/contracts/cpSourceHarness.mjs";

// Release 2.2.19q, list 01 (the DM screen).
const at = (n) => new Date(Date.UTC(2026, 10, 21, 10, 0, n)).toISOString();
const row = (id) => ({ id, threadId: 7, senderId: 1, body: `m${id}`, createdAt: at(id) });
const rows = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => row(from + i));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const section = read("../messages/MessagesSection.jsx");
const css = read("../main.css");

test("item 2: a gap page is the truth for what it covers and keeps the older rows shown", () => {
  // 120 shown (two Load older pages); 5 new arrived, one edit and one delete inside the newest page.
  const shown = rows(1, 120);
  const page = rows(86, 125).filter((r) => r.id !== 100);
  assert.deepEqual(keptBeforeGapPage(shown, page, true).map((r) => r.id), rows(1, 85).map((r) => r.id));
  // The whole conversation in one page: nothing older is kept (deleted rows go).
  assert.deepEqual(keptBeforeGapPage(shown, rows(110, 125), false), []);
  // More than a page arrived: the page does not reach the rows held, so they would sit above a hole.
  assert.equal(keptBeforeGapPage(rows(1, 40), rows(200, 239), true), null);
  // Nothing shown yet: nothing to keep.
  assert.deepEqual(keptBeforeGapPage([], rows(1, 40), true), []);
});

test("item 2: reopening from memory reads nothing unless a gap happened; a gap is one newest page", () => {
  assert.match(section, /cacheOpenRef\.current = \{ threadId: String\(selectedThreadId\),\s*fresh: memory\.current && !summaryAhead\(summary, remembered\) \};/);
  assert.match(section, /if \(cacheOpen\?\.fresh\) \{\s*mainSyncedAtRef\.current = Date\.now\(\);[\s\S]{0,260}?return undefined;\s*\}/);
  assert.match(section, /silent: quiet, gap: Boolean\(cacheOpen\) \}\)/);
  assert.match(section, /const limit = full && !gap \? fullLoadLimit\(\{ reread, shown: loadedRowsRef\.current \}\) : PAGE_SIZE;/);
  assert.match(section, /if \(full\) \{\s*conversationMemory\.markSynced\(viewerIdRef\.current, threadId\);\s*mainSyncedAtRef\.current = Date\.now\(\);/);
  // The floor poll counts from the last sync, so opening from memory is not a floor tick.
  assert.match(section, /Date\.now\(\) - Math\.max\(lastActivePollAtRef\.current, activeMode === "main" \? mainSyncedAtRef\.current : 0\) < REALTIME_FLOOR_POLL_MS/);
  // The subscription's own resync after a memory open reads nothing.
  assert.match(section, /if \(cacheOpenRef\.current\?\.threadId === threadKey\) return;/);
  // A reopened stream, the app resuming and the floor poll are gaps.
  assert.match(section, /if \(mode === "main" && event\?\.eventType === "RESYNC"\) \{\s*conversationMemory\.markGap\(viewerIdRef\.current\);/);
  assert.match(section, /const resumed = wasHiddenRef\.current && !isHidden;[\s\S]{0,120}?conversationMemory\.markGap\(user\?\.id\);/);
  assert.match(section, /if \(realtimeLive\(\) && realtimeState !== "off"\) \{\s*if \(loadedThreadRef\.current === String\(selectedThreadId\)\) void gapReadOpenConversationRef\.current\?\.\(selectedThreadId, \{ floor: true \}\);/);
  assert.match(section, /await loadThread\(threadId, \{ silent: true, gap: true, floorGap: !posts \}\);/);
  // Closed or left: forgotten.
  assert.match(section, /conversationMemory\.forgetConversation\(user\?\.id, threadId\);/);
  assert.match(section, /conversationMemory\.forgetConversation\(user\?\.id, selectedThreadIdRef\.current\);/);
  // A picture that fails reads its message again, once.
  assert.match(section, /if \(mediaRereadRef\.current\.has\(key\)\) return;\s*mediaRereadRef\.current\.add\(key\);/);
  assert.match(section, /params: \{ limit: 1, \.\.\.\(newer \? \{ before: buildCursor\(newer\.createdAt, newer\.id\) \} : \{\}\) \},/);
});

test("item 3: new messages enter (list 02 A4: the row grows in, the bubble fades and rises; reduced motion fades only)", () => {
  // The motion itself is lib/rowEntry.js (refineList02Android.test.mjs).
  assert.match(section, /enterRow\(el, \{ scroller: chatBodyRef\.current, reduced: prefersReducedMotion\(\) \}\);/);
  assert.match(css, /\.main-chat-enter \{ overflow: clip; box-sizing: border-box; \}/);
  assert.match(section, /markEntering\(optimisticId\);\s*setMessages\(\(prev\) => \[\.\.\.prev, row\]\);/);
  assert.match(section, /if \(!\(shownRowsRef\.current \|\| \[\]\)\.some\(\(row\) => String\(row\.id\) === String\(next\.id\)\)\) markEntering\(next\.id\);/);
  assert.match(section, /const enterReduced = prefersReducedMotion\(\);/);
});

test("item 4: a sent picture keeps its row and box while its server copy crosses in", () => {
  assert.match(section, /rowKeyRef\.current\.set\(serverId, rowKeyRef\.current\.get\(String\(optimisticId\)\) \|\| String\(optimisticId\)\);/);
  assert.match(section, /<div key=\{`wrap-\$\{rowKey\}`\}/);
  const swap = read("../messages/components/MessageMediaSwap.jsx");
  assert.match(swap, /export const MEDIA_SWAP_MS = 200;/);
  assert.match(swap, /if \(rect\?\.width && rect\?\.height\) setBox\(\{ width: rect\.width, height: rect\.height \}\);/);
  assert.match(css, /\.main-chat-media-swap\.is-crossing > \.main-chat-media-swap-server,/);
  // Dimmed with the progress line only while waiting: a GIPHY GIF whose server copy is the same source is just shown.
  assert.match(swap, /const waiting = !quiet && phase === "local" && !failed && \(sending \|\| Boolean\(serverSrc\)\);/);
  assert.match(css, /\.main-chat-media-swap\.is-waiting > \.main-chat-media-swap-local \{ opacity: \.45; \}/);
  assert.match(section, /sending=\{Boolean\(message\.pending\) \|\| mediaView\.loadingOnError\}/);
});

test("item 5: two shared posts in a row are 10 px apart", () => {
  assert.match(css, /\.main-chat-shared-wrap \+ \.main-chat-shared-wrap \{ padding-top: 10px; \}/);
});

test("item 6: the typing topic is its own, and the label names one or two people", () => {
  const adapter = read("../lib/roraRealtimeAdapter.js");
  assert.match(adapter, /messagesTyping: \(threadId\) => \(threadId == null \|\| threadId === "" \? null : `messages\.typing:\$\{threadId\}`\),/);
  assert.match(adapter, /export function subscribeToThreadTyping\(\{ threadId, onTyping, onResync, onStatus \} = \{\}\) \{\s*return bridge\(roraTopics\.messagesTyping\(threadId\),/);
  assert.match(adapter, /if \(payload\?\.event && payload\.event !== "messages\.typing"\) return;/);
  assert.equal(typingLabel([{ displayName: "Ari" }]), "Ari is typing");
  assert.equal(typingLabel([{ displayName: "Ari" }, { displayName: "Bo" }]), "Ari and Bo are typing");
  assert.equal(typingLabel([]), "");
  assert.equal(TYPING_SEND_EVERY_MS, 3000);
  const hook = read("../messages/hooks/useThreadTyping.js");
  assert.match(hook, /if \(!userId \|\| userId === String\(selfId \?\? ""\)\) return;/, "never ourselves");
  assert.match(hook, /\.catch\(\(error\) => sendGate\.refused\(target, error\)\);/, "a refusal is silent (see the correction tests)");
  assert.match(css, /animation: main-chat-typing-wave 1\.2s ease-in-out infinite;/);
});

test("item 7: replies to shared posts show the post, and our own name, never You", () => {
  const card = (extra) => ({ sharedContent: { contentType: "verse_post", access: "member", ...extra } });
  assert.deepEqual(sharedPostReplyPreview(card({ recipeKey: "showcase_wall", recipeContent: { title: "Night  study" }, media: [{ url: "https://x/a.jpg", type: "image" }] })),
    { kind: "showcase", thumb: "https://x/a.jpg", text: "Night study" });
  assert.deepEqual(sharedPostReplyPreview(card({ recipeKey: "reader", recipeContent: { title: "The Long Road" } })),
    { kind: "reader", thumb: null, text: "The Long Road" });
  assert.deepEqual(sharedPostReplyPreview(card({ verseType: "aesthetics", text: "soft light\non water", media: [{ url: "https://x/v.mp4", type: "video" }, { url: "https://x/b.jpg", type: "image" }] })),
    { kind: "aesthetic", thumb: "https://x/b.jpg", text: "soft light on water" });
  assert.equal(sharedPostReplyPreview(card({ access: "locked", recipeKey: "reader", recipeContent: { title: "x" } })), null);
  assert.equal(sharedPostReplyPreview(card({ access: "joinable", recipeKey: "reader", recipeContent: { title: "x" } })), null);
  assert.equal(sharedPostReplyPreview({ sharedContent: { contentType: "profile" } }), null);
  // The preview carries the shared message, so it can check the post is still there first.
  assert.deepEqual(sharedPostReplyPreview(card({ recipeKey: "reader", contentId: 55, recipeContent: { title: "T" } }), { threadId: 7, messageId: 9 }).target,
    { threadId: "7", messageId: "9", contentId: "55" });
  const preview = read("../messages/components/SharedReplyPreview.jsx");
  assert.match(preview, /const status = useSharedPostAvailability\(preview\?\.target\);/);
  assert.match(preview, /status === "gone" \? "This post is no longer available\." : "Shared post"/);
  // List 02 A1: one cached read per account and post, shared with the chat's card.
  const cache = read("../messages/lib/sharedPostCache.js");
  assert.match(cache, /return data\.access === "member" && data\.packet \? "available" : "hidden";/);
  assert.match(cache, /nativeSessionBoundary\.onReset\(\(\) => \{\s*entries\.clear\(\);/);
  assert.match(read("../messages/lib/sharedPostAvailability.js"), /const \{ entry \} = useSharedPost\(valid \? target : null\);/);
  assert.doesNotMatch(section, /const authorName = mine \? "You"/);
  assert.match(section, /const authorName = mine \? viewerDisplayName : /);
});

test("item 8: a Verse joined from a DM says so exactly (list 02 A8d: one source of text)", () => {
  assert.equal(verseJoinedText("Aesthetics"), "You have joined the Aesthetics Verse");
  assert.equal(verseJoinedText("Aesthetic Verse"), "You have joined the Aesthetic Verse");
  assert.match(section, /import \{ confirmVerseJoined \} from "\.\.\/utils\/verseJoinedToast\.js";/);
  assert.doesNotMatch(section, /joinToast|joinedVerseToast/);
  assert.match(section, /if \(alreadyJoined\) confirmRora\('Already joined'\);\s*else confirmVerseJoined\(joinVerseName\(verseKey, sharedContent\)\);/);
  assert.match(section, /if \(res\?\.data\?\.alreadyJoined === true\) confirmRora\('Already joined'\);\s*else confirmVerseJoined\(verseName \|\| joinVerseName\(verseType\)\);/);
});

// ── List 01 correction (#2441) ──────────────────────────────────────────────

const refusal = (status, code) => ({ response: { status, data: code ? { code } : {} } });

test("typing: a 404 with no code is a server without the route, and stops sending everywhere", () => {
  const gate = createTypingSendGate();
  assert.equal(gate.allows("7"), true);
  gate.refused("7", refusal(404));
  assert.equal(gate.routeMissing, true);
  assert.equal(gate.allows("7"), false);
  assert.equal(gate.allows("8"), false);
});

test("typing: a 404 thread_not_found stops pings for that thread only", () => {
  const gate = createTypingSendGate();
  gate.refused("7", refusal(404, "thread_not_found"));
  assert.equal(gate.routeMissing, false);
  assert.equal(gate.allows("7"), false);
  assert.equal(gate.allows(7), false);
  assert.equal(gate.allows("8"), true);
  // Passing failures change nothing.
  gate.refused("8", refusal(429, "rate_limited"));
  gate.refused("8", refusal(500));
  gate.refused("8", new Error("offline"));
  assert.equal(gate.allows("8"), true);
  // Another account's threads are its own.
  gate.resetThreads();
  assert.equal(gate.allows("7"), true);
  const hook = read("../messages/hooks/useThreadTyping.js");
  assert.match(hook, /if \(!client \|\| !target \|\| !sendGate\.allows\(target\)\) return;/);
  assert.match(hook, /\.catch\(\(error\) => sendGate\.refused\(target, error\)\);/);
  assert.match(hook, /nativeSessionBoundary\.onReset\(\(\) => sendGate\.resetThreads\(\)\);/);
});

test("drafts: a DM reply started and cancelled saves nothing, and an empty saved draft is deleted", async () => {
  // The DM composer's own shapes: a cancelled reply, with the caret anywhere.
  const initial = { text: "", reply: null, files: [], selection: 0 };
  assert.equal(isEmptyMessageDraft(initial), true);
  assert.equal(isEmptyMessageDraft({ ...initial, selection: 4, gifHint: false }), true);
  for (const kept of [{ text: "." }, { reply: { mode: "main", messageId: "9" } }, { files: [{ name: "a.png", size: 1 }] }, { gifHint: true }]) {
    assert.equal(isEmptyMessageDraft({ ...initial, ...kept }), false);
  }
  assert.match(section, /useDurableDraft\(draftScope, \{ text: '', reply: null, files: \[\], selection: 0 \},\s*\{ isEmpty: isEmptyMessageDraft \}\);/);

  // Through the real hook: an empty row left by an older build is deleted when its
  // conversation opens; another conversation's draft is kept as it was.
  let disk;
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => true } });
  store.put(28, "draft:message:main:215", { ...initial });
  store.put(28, "draft:message:main:214", { ...initial, text: ".", gifHint: false });
  const effects = [];
  const hook = sourceFunction("platform/useDurableDraft.js", "useDurableDraft", {
    AuthContext: {}, useContext: () => ({ user: { id: 28 } }), identity: (value) => value,
    useRef: (value) => ({ current: value }), useState: (value) => [typeof value === "function" ? value() : value, () => {}],
    useCallback: (fn) => fn, useEffect: (fn) => effects.push(fn), recoveryStore: store, recoveryOwner: () => () => true,
  });
  const [, set] = hook("message:main:215", initial, { isEmpty: isEmptyMessageDraft });
  effects.forEach((fn) => fn()); await store.flush();
  assert.equal(store.get(28, "draft:message:main:215"), null);
  // Start a reply, then cancel it: the reply is kept while it is there, nothing after.
  set((old) => ({ ...old, reply: { mode: "main", messageId: "9" } }));
  assert.equal(store.get(28, "draft:message:main:215").reply.messageId, "9");
  set((old) => ({ ...old, reply: null }));
  assert.equal(store.get(28, "draft:message:main:215"), null);
  assert.equal(store.get(28, "draft:message:main:214").text, ".");
});
