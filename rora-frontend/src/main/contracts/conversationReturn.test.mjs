import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSessionBoundary } from "../../platform/sessionBoundary.js";
import {
  attachConversationMemoryBoundary,
  createConversationMemory,
  MEMORY_CONVERSATIONS,
  MEMORY_PAGE_ROWS,
} from "../messages/lib/conversationMemory.js";
import {
  anchoredScrollTop,
  pickReadingAnchor,
  readingAnchorOffset,
  readReadingAnchor,
  restoreReadingAnchor,
} from "../messages/lib/readingAnchor.js";
import { fullLoadLimit, olderBeyondReread, olderCursorAfter } from "../messages/lib/threadPaging.js";

/**
 * Coming back to a DM from a profile opened in it (8B Main closure, iPhone on
 * common B 6397f654; the same shared code runs on Android). With 80 or 120
 * messages loaded ("Load older" twice) and the view parked mid-history, Back
 * from the profile showed only the newest 40, at scrollTop 0. The profile is
 * its own route, so Messages unmounts; its memory kept the newest 40 rows and
 * no paging, the remount's opening load was one page that replaced the list,
 * and the place being read came back as a distance from the bottom of a list
 * 40 rows shorter, clamped to the top.
 *
 * conversationMemory.js now keeps the conversation open last whole (rows,
 * the server's paging answer, the since cursor); readingAnchor.js restores the
 * place as a message and its offset. Rows use the server's real shapes
 * (messagingModel.js getThreadFromDb; `nextBefore` = `<created_at>|<id>`).
 *
 * Run: node --test src/main/contracts/conversationReturn.test.mjs
 */

const at = (minute) => `2026-10-05T${String(9 + Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}:00.000Z`;
// Rows as loadThread holds them (toMainMessage), oldest first.
const row = (id, minute = id) => ({ id, threadId: 7, senderId: id % 2 ? 11 : 12, body: `m${id}`, createdAt: at(minute), meta: {}, attachments: [], pending: false });
const rows = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => row(from + i));
const cursorAt = (r) => `${r.createdAt}|${r.id}`;
const USER = 41;

test("the conversation open last comes back with every loaded page, its paging and its since cursor", () => {
  const memory = createConversationMemory();
  // Opened (ids 81..120), then "Load older" twice: 120 rows, oldest id 1.
  const loaded = rows(1, 120);
  const pagination = { hasMore: true, nextBefore: cursorAt(loaded[0]), nextSince: null, limit: 40 };
  memory.rememberConversation(USER, 7, loaded, { pagination, sinceCursor: cursorAt(loaded[119]) });

  const back = memory.conversation(USER, "7");
  assert.equal(back.rows.length, 120);
  assert.equal(back.rows[0].id, 1, "the oldest loaded message is still there");
  assert.deepEqual(back.paging.pagination, pagination);
  assert.equal(back.paging.sinceCursor, "2026-10-05T11:00:00.000Z|120");
  // "Load older" goes on from exactly the server's opaque cursor.
  assert.equal(olderCursorAfter(back.paging.pagination), "2026-10-05T09:01:00.000Z|1");

  // Negative control: the memory before this fix kept the newest 40 and no
  // paging, which is the 40-at-the-top the iPhone showed.
  const before = loaded.slice(-40);
  assert.equal(before.length, 40);
  assert.equal(before[0].id, 81);
});

test("a legacy timestamp cursor is kept as it came (cursors are opaque here)", () => {
  const memory = createConversationMemory();
  const pagination = { hasMore: true, nextBefore: "2026-10-05T10:00:00.000Z", limit: 40 };
  memory.rememberConversation(USER, 7, rows(1, 40), { pagination, sinceCursor: "2026-10-05T10:40:00.000Z" });
  assert.equal(memory.conversation(USER, 7).paging.pagination.nextBefore, "2026-10-05T10:00:00.000Z");
  assert.equal(memory.conversation(USER, 7).paging.sinceCursor, "2026-10-05T10:40:00.000Z");
});

// Release 2.2.19q (list 01): every conversation keeps all it loaded for the
// app session; it used to be trimmed to its newest page with no paging.
test("opening another conversation leaves the previous one whole: rows, paging and scroll", () => {
  const memory = createConversationMemory();
  memory.rememberConversation(USER, 7, rows(1, 120), { pagination: { hasMore: true, nextBefore: "c|1" }, sinceCursor: "c|120" });
  memory.rememberScroll(USER, 7, { fromBottom: 640, anchor: { messageId: "60", offset: 12 } });
  memory.rememberConversation(USER, 8, rows(201, 240), { pagination: { hasMore: false, nextBefore: null }, sinceCursor: "c|240" });

  const previous = memory.conversation(USER, 7);
  assert.equal(previous.rows.length, 120);
  assert.deepEqual([previous.rows[0].id, previous.rows.at(-1).id], [1, 120]);
  assert.deepEqual(previous.paging, { pagination: { hasMore: true, nextBefore: "c|1" }, sinceCursor: "c|120" });
  assert.deepEqual(previous.scroll, { fromBottom: 640, anchor: { messageId: "60", offset: 12 } });
  assert.equal(memory.conversation(USER, 8).rows.length, 40);
  assert.notEqual(memory.conversation(USER, 8).paging, null);
  assert.ok(MEMORY_PAGE_ROWS > 0);

  // The same conversation remembered again is not demoted by itself.
  memory.rememberConversation(USER, 8, rows(161, 240), { pagination: { hasMore: true, nextBefore: "c|161" }, sinceCursor: "c|240" });
  assert.equal(memory.conversation(USER, 8).rows.length, 80);
});

test("only the server's rows are remembered; two identical messages stay two", () => {
  const memory = createConversationMemory();
  const twin = { ...row(31), body: "same", createdAt: at(30) };
  const shown = [
    ...rows(1, 29),
    { ...row(30), body: "same", createdAt: at(30) },
    twin,
    { ...row(0), id: "tmp_1_ab", pending: true },
    { ...row(0), id: "tmp_2_cd", failed: true },
  ];
  memory.rememberConversation(USER, 7, shown, { pagination: { hasMore: false }, sinceCursor: "c|31" });
  const back = memory.conversation(USER, 7).rows;
  assert.equal(back.length, 31);
  assert.equal(back.some((r) => r.pending || r.failed), false, "a send in flight belongs to its own screen and journal");
  assert.deepEqual(back.slice(-2).map((r) => r.id), [30, 31], "never reconciled by body or time");
});

test("another account never reads it, and remembering for another account forgets the first", () => {
  const memory = createConversationMemory();
  memory.rememberThreads(USER, [{ id: 7 }]);
  memory.rememberConversation(USER, 7, rows(1, 80), { pagination: { hasMore: true, nextBefore: "c|1" }, sinceCursor: "c|80" });
  assert.equal(memory.conversation(99, 7), null);
  assert.equal(memory.threads(99), null);
  assert.equal(memory.conversation(null, 7), null);

  memory.rememberThreads(99, [{ id: 3 }]);
  assert.equal(memory.conversation(USER, 7), null);
  assert.equal(memory.threads(USER), null);
  assert.deepEqual(memory.threads(99), [{ id: 3 }]);
});

test("a session reset (logout, account change, session end) forgets everything", () => {
  for (const [previous, next, reason] of [[String(USER), null, "logout"], [String(USER), "99", "account_change"], [String(USER), null, "session_ended"]]) {
    const boundary = createSessionBoundary();
    boundary.reset(previous, { reason: "session_start" });
    const memory = createConversationMemory();
    attachConversationMemoryBoundary(memory, boundary);
    memory.rememberThreads(USER, [{ id: 7 }]);
    memory.rememberConversation(USER, 7, rows(1, 80), { pagination: { hasMore: true, nextBefore: "c|1" }, sinceCursor: "c|80" });
    boundary.reset(next, { reason });
    assert.equal(memory.conversation(USER, 7), null, reason);
    assert.equal(memory.threads(USER), null, reason);
  }
});

test("memory is bounded: thirty conversations, the least recent out first, each whole", () => {
  const memory = createConversationMemory();
  assert.equal(MEMORY_CONVERSATIONS, 30);
  for (let thread = 1; thread <= MEMORY_CONVERSATIONS + 1; thread += 1) {
    memory.rememberConversation(USER, thread, rows(1, 120), { pagination: { hasMore: true, nextBefore: "c|1" }, sinceCursor: "c|120" });
  }
  assert.equal(memory.conversation(USER, 1), null);
  const whole = Array.from({ length: MEMORY_CONVERSATIONS + 1 }, (_, i) => memory.conversation(USER, i + 1))
    .filter((entry) => entry?.paging && entry.rows.length === 120);
  assert.equal(whole.length, MEMORY_CONVERSATIONS);
});

test("a gap marks every remembered conversation out of sync until it is read again (list 01)", () => {
  const memory = createConversationMemory();
  memory.markSynced(USER, 7);
  memory.rememberConversation(USER, 7, rows(1, 40), { pagination: { hasMore: false }, sinceCursor: "c|40" });
  memory.rememberConversation(USER, 8, rows(41, 80), { pagination: { hasMore: false }, sinceCursor: "c|80" });
  assert.equal(memory.conversation(USER, 7).current, true, "synced by the load that landed before it was remembered");
  assert.equal(memory.conversation(USER, 8).current, false, "never synced");
  memory.markSynced(USER, 8);
  assert.equal(memory.conversation(USER, 8).current, true);
  // Remembering it again (a realtime message landed) keeps it in sync.
  memory.rememberConversation(USER, 8, rows(41, 81), { pagination: { hasMore: false }, sinceCursor: "c|81" });
  assert.equal(memory.conversation(USER, 8).current, true);
  memory.markGap(USER);
  assert.equal(memory.conversation(USER, 7).current, false);
  assert.equal(memory.conversation(USER, 8).current, false);
  memory.markSynced(USER, 7);
  assert.equal(memory.conversation(USER, 7).current, true);
  // Another account cannot mark a gap here.
  memory.markGap(99);
  assert.equal(memory.conversation(USER, 7).current, true);
});

test("closing, deleting or leaving a conversation forgets it (list 01)", () => {
  const memory = createConversationMemory();
  memory.rememberConversation(USER, 7, rows(1, 40), { pagination: { hasMore: false }, sinceCursor: "c|40" });
  memory.forgetConversation(99, 7);
  assert.notEqual(memory.conversation(USER, 7), null, "another account cannot");
  memory.forgetConversation(USER, 7);
  assert.equal(memory.conversation(USER, 7), null);
});

test("the reread after coming back covers what is shown and keeps every page", () => {
  // 120 back from memory; five arrived while the profile was open. The reread
  // asks for 120 and gets 6..125: rows 1..5 are kept, oldest first, so no page
  // is lost, and "Load older" keeps its cursor (loadThread keeps the paging
  // when it kept older rows).
  const shown = rows(1, 120);
  assert.equal(fullLoadLimit({ reread: true, shown: shown.length }), 120);
  const answer = rows(6, 125);
  const kept = olderBeyondReread(shown, answer);
  assert.deepEqual(kept.map((r) => r.id), [1, 2, 3, 4, 5]);
  assert.equal([...kept, ...answer].length, 125);
  // Negative control: an opening load (what the remount did) is one page.
  assert.equal(fullLoadLimit({ reread: false, shown: shown.length }), 40);
});

// ── The reading anchor ───────────────────────────────────────────────────────

test("the anchor is the first message at least partly in view, with its offset", () => {
  const list = [
    { id: "1", top: 10, bottom: 60 },
    { id: "2", top: 60, bottom: 110 },
    { id: "3", top: 110, bottom: 160 },
  ];
  assert.deepEqual(pickReadingAnchor(list, 100), { messageId: "2", offset: -40 });
  // A message ending exactly at the top of the view is not in it.
  assert.deepEqual(pickReadingAnchor(list, 110), { messageId: "3", offset: 0 });
  assert.deepEqual(pickReadingAnchor(list, 0), { messageId: "1", offset: 10 });
  assert.equal(pickReadingAnchor(list, 500), null);
  assert.deepEqual(pickReadingAnchor([{ id: "", top: 0, bottom: 50 }, { id: null, top: 50, bottom: 99 }, { id: "9", top: 99, bottom: 140 }], 0), { messageId: "9", offset: 99 });
  assert.equal(pickReadingAnchor(null, 0), null);
});

test("the scroll offset that puts the anchor back", () => {
  // The anchor sat 12 px above the view's top; after the list came back it is
  // 2388 px below it (40 more rows above): scroll down by the difference.
  assert.equal(anchoredScrollTop({ scrollTop: 0, rowTop: 2488, viewTop: 100, offset: -12 }), 2400);
  assert.equal(anchoredScrollTop({ scrollTop: 500, rowTop: 88, viewTop: 100, offset: -12 }), 500);
  assert.equal(anchoredScrollTop({ scrollTop: 0, rowTop: 50, viewTop: 100, offset: 200 }), 0, "never above the top");
});

// A conversation's list as the browser lays it out: rows of the given heights
// in a view `viewHeight` tall whose top is at `viewTop`, scrolled by
// `scrollTop`, which the browser clamps to what the content allows.
function fakeList(ids, heights, { viewTop = 100, viewHeight = 700, above = 48 } = {}) {
  const starts = [];
  let y = above; // the "Load older" button above the first message
  for (const height of heights) {
    starts.push(y);
    y += height;
  }
  const scrollHeight = y + 16;
  let scrollTop = 0;
  return {
    clientHeight: viewHeight,
    scrollHeight,
    get scrollTop() { return scrollTop; },
    set scrollTop(value) { scrollTop = Math.min(Math.max(0, value), Math.max(0, scrollHeight - viewHeight)); },
    getBoundingClientRect: () => ({ top: viewTop, bottom: viewTop + viewHeight }),
    querySelectorAll: (selector) => {
      assert.equal(selector, "[data-message-id]");
      return ids.map((id, i) => ({
        getAttribute: (name) => (name === "data-message-id" ? String(id) : null),
        getBoundingClientRect: () => ({ top: viewTop + starts[i] - scrollTop, bottom: viewTop + starts[i] + heights[i] - scrollTop }),
      }));
    },
  };
}
const heightsFor = (ids) => ids.map((id) => (id % 7 === 0 ? 180 : 56 + (id % 3) * 18));
const fromBottomOf = (list) => list.scrollHeight - list.scrollTop - list.clientHeight;
const restoreByDistance = (list, fromBottom) => { list.scrollTop = list.scrollHeight - list.clientHeight - fromBottom; };

test("the device defect: 80 loaded, parked at 500, back on the newest 40 lands at the top", () => {
  const ids = rows(1, 80).map((r) => r.id);
  const left = fakeList(ids, heightsFor(ids));
  left.scrollTop = 500;
  const anchor = readReadingAnchor(left);
  const fromBottom = fromBottomOf(left);
  assert.ok(anchor && Number(anchor.messageId) < 40, "the reader is in the older page");

  // What the remount had: the newest 40 only.
  const newest = ids.slice(-40);
  const back = fakeList(newest, heightsFor(newest));
  restoreByDistance(back, fromBottom);
  assert.equal(back.scrollTop, 0, "the distance from the bottom clamps to the top (scrollTop 0 on the iPhone)");
  assert.equal(restoreReadingAnchor(back, anchor), false, "the message being read is not in that list");
});

test("back whole: the anchor puts the message being read exactly where it was", () => {
  const ids = rows(1, 80).map((r) => r.id);
  const left = fakeList(ids, heightsFor(ids));
  left.scrollTop = 500;
  const anchor = readReadingAnchor(left);
  const fromBottom = fromBottomOf(left);

  const back = fakeList(ids, heightsFor(ids));
  restoreByDistance(back, fromBottom);
  assert.equal(restoreReadingAnchor(back, anchor), true);
  assert.equal(back.scrollTop, 500);
  assert.equal(readingAnchorOffset(back, anchor), anchor.offset);
});

test("back whole with messages that arrived meanwhile: the anchor holds, a distance alone does not", () => {
  const ids = rows(1, 120).map((r) => r.id);
  const left = fakeList(ids, heightsFor(ids));
  left.scrollTop = 500;
  const anchor = readReadingAnchor(left);
  const fromBottom = fromBottomOf(left);

  const grown = [...ids, 121, 122, 123];
  const back = fakeList(grown, heightsFor(grown));
  restoreByDistance(back, fromBottom);
  assert.notEqual(back.scrollTop, 500, "negative control: the distance from the bottom moved with the new messages");
  assert.equal(restoreReadingAnchor(back, anchor), true);
  assert.equal(back.scrollTop, 500);
});

test("an anchor message that left the list (unsent meanwhile) restores nothing", () => {
  const ids = rows(1, 80).map((r) => r.id);
  const left = fakeList(ids, heightsFor(ids));
  left.scrollTop = 500;
  const anchor = readReadingAnchor(left);
  const without = ids.filter((id) => String(id) !== anchor.messageId);
  const back = fakeList(without, heightsFor(without));
  assert.equal(restoreReadingAnchor(back, anchor), false);
  assert.equal(readingAnchorOffset(back, anchor), null);
  assert.equal(restoreReadingAnchor(back, null), false);
  assert.equal(readReadingAnchor(null), null);
});

// ── The wiring lives inside the component and the hook; these stop a later
// edit quietly undoing it. ────────────────────────────────────────────────────

const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const hook = readFileSync(new URL("../messages/hooks/useMessageScroll.js", import.meta.url), "utf8");

test("Messages keeps its memory in conversationMemory.js and no copy of its own", () => {
  assert.match(section, /import \{ conversationMemory \} from "\.\/lib\/conversationMemory\.js";/);
  assert.doesNotMatch(section, /messages\.slice\(-CONVERSATION_MEMORY_MESSAGES\)/);
  assert.match(section, /conversationMemory\.rememberConversation\(user\?\.id, selectedThreadId, messages, \{\s*pagination,\s*sinceCursor: mainSinceCursorRef\.current,\s*\}\);/);
  assert.match(section, /\}, \[messages, pagination\]\);/);
});

test("a conversation back whole holds its rows, its older cursor and its since cursor, and its load rereads them", () => {
  const start = section.indexOf("const memory = conversationMemory.conversation(user?.id, selectedThreadId);");
  assert.ok(start > 0);
  const restore = section.slice(start, section.indexOf("}, [activeMode, selectedThreadId]);", start));
  assert.match(restore, /if \(memory\.paging\) \{/);
  assert.match(restore, /loadedThreadRef\.current = String\(selectedThreadId\);/);
  assert.match(restore, /loadedRowsRef\.current = remembered\.length;/);
  assert.match(restore, /shownRowsRef\.current = remembered;/);
  assert.match(restore, /olderCursorRef\.current = olderCursorAfter\(memory\.paging\.pagination\);/);
  assert.match(restore, /mainSinceCursorRef\.current = memory\.paging\.sinceCursor;/);
  // The opening load: quiet for a conversation on screen, and it keeps the
  // older cursor of the one `messages` still holds.
  assert.match(section, /const held = loadedThreadRef\.current === String\(selectedThreadId\);\s*const quiet = held \|\| rememberedThreadRef\.current === String\(selectedThreadId\);/);
  assert.match(section, /if \(!held\) olderCursorRef\.current = null;/);
});

test("the way to a profile carries the reading anchor, and the way back hands it to the scroll", () => {
  assert.match(section, /scrollAnchor: readReadingAnchor\(chatBodyRef\.current\),/);
  assert.match(section, /key: `main:\$\{intent\.threadId\}`,\s*fromBottom: Number\(intent\.scrollFromBottom\) \|\| 0,\s*anchor: intent\.scrollAnchor \|\| null,/);
  assert.match(section, /data-message-id=\{message\.pending \|\| message\.failed \? undefined : String\(message\.id\)\}/);
  assert.match(section, /lastMessageKey: lastActiveMessage \?/);
});

test("the scroll restores by the anchor, holds it while settling, and incoming arrivals respect the current reading position", () => {
  assert.match(hook, /holdAnchorRef\.current = restoreReadingAnchor\(scroller, restore\.anchor\) \? restore\.anchor : null;/);
  assert.match(hook, /previousCountRef\.current = messageCount;\s*const distance/);
  assert.match(hook, /if \(!restoreReadingAnchor\(scroller, holdAnchorRef\.current\)\) settleUntilRef\.current = 0;/);
  assert.match(hook, /\(incoming \|\| \(!arrivalRows && grew && newestChanged && lastMessageMine\)\) && \(atBottomRef\.current \|\| \(!arrivalRows && lastMessageMine\)\)/);
  assert.doesNotMatch(hook, /atBottomRef\.current \|\| lastMessageMine \|\|/);
});

test('Look Into detours retain only the exact account/token and forget on session reset', () => {
  const memory = createConversationMemory();
  const boundary = createSessionBoundary();
  const detach = attachConversationMemoryBoundary(memory, boundary);
  const snapshot = { thread: { verseKey: 'aesthetic_club', threadId: 'work:3452', instanceKey: 'v:303' }, rows: [{ id: 132 }, { id: 'pending', pending: true }, { id: 'failed', failed: true }], selfSubaccountId: 12 };
  memory.rememberLookIntoReturn(28, 'return-a', snapshot);
  assert.deepEqual(memory.lookIntoReturn(28, 'return-a').rows, [{ id: 132 }]);
  assert.equal(memory.lookIntoReturn(30, 'return-a'), null);
  assert.equal(memory.lookIntoReturn(28, 'old-token'), null);
  memory.rememberLookIntoReturn(28, 'return-b', snapshot);
  assert.equal(memory.lookIntoReturn(28, 'return-a'), null);
  boundary.reset(28, { reason: 'session_ended' });
  assert.equal(memory.lookIntoReturn(28, 'return-b'), null);
  memory.rememberLookIntoReturn(28, 'return-c', snapshot);
  memory.rememberThreads(30, []);
  assert.equal(memory.lookIntoReturn(28, 'return-c'), null);
  memory.rememberLookIntoReturn(30, 'return-d', snapshot);
  memory.forgetLookIntoReturn();
  assert.equal(memory.lookIntoReturn(30, 'return-d'), null);
  detach();
});
