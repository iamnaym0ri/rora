import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fullLoadLimit, MAX_PAGE_SIZE, olderBeyondReread, olderCursorAfter, PAGE_SIZE, pagingAfter } from "../messages/lib/threadPaging.js";

/**
 * "Load older" in an open conversation (threadPaging.js, MessagesSection's
 * loadThread). The server found "Load older" gone after any since load: the
 * since answer's `hasMore` (about NEWER messages) overwrote the full answer's
 * (about older history). Every opened conversation makes one, through our own
 * read's echo. These cases use the server's real answer shapes
 * (messagingModel.js getThreadFromDb: full `{ hasMore, nextBefore, limit }`,
 * since `{ hasMore, nextSince, limit }`).
 *
 * Run: node --test src/main/contracts/threadPaging.test.mjs
 */

const opened = { hasMore: true, nextBefore: "2026-10-05T10:00:00.000Z", nextSince: null, limit: 40 };
// The way loadThread merged every answer before this fix.
const oldMerge = (prev, answer) => ({ ...prev, ...answer });

test("a since answer with fewer new rows leaves older history and its cursor alone", () => {
  const sinceAnswer = { hasMore: false, nextSince: "2026-10-05T11:00:00.000Z|501", limit: 40 };
  const next = pagingAfter(opened, sinceAnswer, "since");
  assert.equal(next.hasMore, true);
  assert.equal(next.nextBefore, opened.nextBefore);
  assert.equal(next.nextSince, sinceAnswer.nextSince);
  // Negative control: the old merge hid "Load older" in exactly this case.
  assert.equal(oldMerge(opened, sinceAnswer).hasMore, false);
});

test("an empty since answer changes nothing", () => {
  const empty = { hasMore: false, nextSince: null, limit: 40 };
  assert.equal(pagingAfter(opened, empty, "since"), opened);
  assert.equal(oldMerge(opened, empty).hasMore, false, "negative control");
});

test("a since answer that says more newer rows wait does not invent older history either", () => {
  const atEnd = { ...opened, hasMore: false, nextBefore: null };
  const next = pagingAfter(atEnd, { hasMore: true, nextSince: "c|9", limit: 40 }, "since");
  assert.equal(next.hasMore, false);
  assert.equal(next.nextBefore, null);
});

test("full and older answers own older history", () => {
  const full = pagingAfter(opened, { hasMore: false, nextBefore: null, limit: 120 }, "full");
  assert.deepEqual([full.hasMore, full.nextBefore, full.limit], [false, null, 120]);
  const older = pagingAfter(opened, { hasMore: true, nextBefore: "2026-10-01T00:00:00.000Z", limit: 40 }, "older");
  assert.deepEqual([older.hasMore, older.nextBefore], [true, "2026-10-01T00:00:00.000Z"]);
  assert.equal(pagingAfter(opened, null, "full").hasMore, false, "no pagination in the answer: nothing older is known");
});

test("where Load older asks from", () => {
  assert.equal(olderCursorAfter({ hasMore: true, nextBefore: "t" }), "t");
  assert.equal(olderCursorAfter({ hasMore: false, nextBefore: "t" }), null);
  assert.equal(olderCursorAfter(null), null);
});

test("an opening load is one page; a reread covers what the view shows, up to the server's cap", () => {
  assert.equal(fullLoadLimit({ reread: false, shown: 120 }), PAGE_SIZE);
  assert.equal(fullLoadLimit({ reread: true, shown: 12 }), PAGE_SIZE);
  assert.equal(fullLoadLimit({ reread: true, shown: 85 }), 85);
  assert.equal(fullLoadLimit({ reread: true, shown: 999 }), MAX_PAGE_SIZE);
  assert.equal(MAX_PAGE_SIZE, 200);
});

// The wiring lives inside the component; these stop a later edit quietly
// undoing it.
const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const start = section.indexOf("const loadThread = useCallback(async (");
const loadThread = section.slice(start, section.indexOf("}, []);", start));

// Rows as loadThread holds them (toMainMessage), server (created_at, id) order.
const row = (id, at) => ({ id, createdAt: `2026-10-05T10:${String(at).padStart(2, "0")}:00.000Z` });

test("a reread that cannot reach back keeps the older rows shown, oldest first", () => {
  // 260 rows loaded (oldest 1); the reread returns the newest 200 (61..260).
  const shown = Array.from({ length: 260 }, (_, i) => row(i + 1, Math.floor((i + 1) / 5)));
  const snapshot = shown.slice(60);
  const kept = olderBeyondReread(shown, snapshot);
  assert.deepEqual(kept.map((r) => r.id), Array.from({ length: 60 }, (_, i) => i + 1));
  // Negative control: before this, the full merge kept none of them (the page jumped).
  assert.equal(kept.length > 0, true);
});

test("a reread that covers everything keeps nothing extra; one row on an equal instant is ordered by id", () => {
  const shown = [row(1, 1), row(2, 2), row(3, 3)];
  assert.deepEqual(olderBeyondReread(shown, shown), []);
  const sameInstant = [{ id: 7, createdAt: "2026-10-05T10:00:00.000Z" }, { id: 8, createdAt: "2026-10-05T10:00:00.000Z" }];
  assert.deepEqual(olderBeyondReread(sameInstant, [sameInstant[1]]).map((r) => r.id), [7]);
  assert.deepEqual(olderBeyondReread(shown, []), [], "an empty answer keeps nothing extra (it is authoritative)");
});

test("loadThread merges paging through pagingAfter only, and keeps the older state when it kept older rows", () => {
  assert.match(loadThread, /setPagination\(\(prev\) => \(keptOlder\.length > 0 \? prev : pagingAfter\(prev, nextPagination, since \? "since" : appendOlder \? "older" : "full"\)\)\);/);
  assert.equal((loadThread.match(/setPagination\(/g) || []).length, 1);
  assert.doesNotMatch(loadThread, /\.\.\.prev, \.\.\.nextPagination/);
});

test("a full load asks for fullLoadLimit; an older page that lost its cursor is dropped; a reread keeps older rows", () => {
  assert.match(loadThread, /const reread = full && loadedThreadRef\.current === String\(threadId\);/);
  assert.match(loadThread, /fullLoadLimit\(\{ reread, shown: loadedRowsRef\.current \}\)/);
  assert.match(loadThread, /if \(appendOlder && before !== olderCursorRef\.current\) return \[\];/);
  assert.match(loadThread, /if \(!since && keptOlder\.length === 0\) olderCursorRef\.current = olderCursorAfter\(nextPagination\);/);
  assert.match(loadThread, /\.\.\.keptOlder,\s*\.\.\.nextMessages,/);
});
