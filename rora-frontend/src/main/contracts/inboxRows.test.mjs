import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  actionGroups,
  compareInboxRows,
  conversationCopy,
  inboxActor,
  inboxCounts,
  isConversationRow,
  isSnapshotProblem,
  legacyEventId,
  mergeInboxRows,
  messageCountLabel,
  normalizeInboxPage,
  normalizeLegacyPage,
  rowAfterAcknowledge,
  rowAfterRead,
  rowIsUnread,
  shouldAcknowledgeOnOpen,
  SNAPSHOT_KEY,
  sortInboxRows,
  withSnapshot,
} from "../inbox/inboxRows.js";

/**
 * Inbox rows (8B Main acceptance §2A) against the published inbox v2 contract
 * (docs/mobile/main-inbox-v2-contract-2026-10-05.md, server S-next 6b88d0c3).
 *
 * The fixtures are shaped exactly as backend-logic/roraArch/services/
 * inboxConversationService.js `presentRows` builds them (conversation rows:
 * `dm:<threadId>`, `itemKind`, `conversation`, `actor_*`, `identityState`,
 * `senderSummary`, `unreadCount`, `countLabel`, `acknowledged`; event rows: the
 * stored event plus `event:<id>`, numeric `eventId`, `activityId`).
 *
 * Run: node --test src/main/contracts/inboxRows.test.mjs
 */

const dmRow = (over = {}) => ({
  id: "dm:12", itemKind: "conversation", event_type: "direct_message_received", activityId: "5001",
  created_at: "2026-10-05T18:00:00.123456+00:00", status: "unread", bucket: "social", source_domain: "main",
  unreadCount: 10, countLabel: "9+", acknowledged: false, body_preview: null,
  nav_target: { route: "messages", threadId: "12" },
  conversation: { id: "12", kind: "dm", title: "@visible_peer", avatar: "https://api.example/media/v1/o/cGZwLzI4LmpwZw.jpg" },
  actor_id: 28, actor_username: "visible_peer", actor_display_name: "Visible Peer",
  actor_pfp: "https://api.example/media/v1/o/cGZwLzI4LmpwZw.jpg", identityState: "available",
  senderSummary: { senders: [{ id: 28, username: "visible_peer", name: "Visible Peer", avatar: null, state: "available" }], senderCount: 1 },
  message: "@visible_peer · 9+ new messages",
  ...over,
});

const groupRow = (over = {}) => ({
  id: "dm:66", itemKind: "conversation", event_type: "direct_message_received", activityId: "4990",
  created_at: "2026-10-05T17:50:00.000001+00:00", status: "unread", bucket: "social", source_domain: "main",
  unreadCount: 5, countLabel: "5", acknowledged: false, body_preview: null,
  nav_target: { route: "messages", threadId: "66" },
  conversation: { id: "66", kind: "group", title: "Test group", avatar: null },
  actor_id: null, actor_username: null, actor_display_name: "Test group", actor_pfp: null, identityState: "available",
  senderSummary: {
    senders: [{ id: 31, username: "second", name: "Second", avatar: null, state: "available" },
      { id: 28, username: "visible_peer", name: "Visible Peer", avatar: null, state: "available" }],
    senderCount: 2,
  },
  message: "Test group · 5 new messages",
  ...over,
});

const eventRow = (id, over = {}) => ({
  id: `event:${id}`, eventId: id, itemKind: "event", activityId: String(id), user_id: 30,
  event_type: "post_liked", status: "unread", bucket: "content", source_domain: "main",
  created_at: "2026-10-05T17:00:00.000000+00:00", actor_id: 28, actor_username: "visible_peer",
  actor_display_name: "Visible Peer", actor_pfp: null, identityState: "available", message: "liked your post",
  ...over,
});

const v2Answer = (over = {}) => ({
  version: 2, account: 30, events: [dmRow(), groupRow(), eventRow(77)],
  counts: { activity: 1, messages: 15, count: 16 }, hasMore: true, nextCursor: "cursor.sig", snapshotToken: "token.sig",
  ...over,
});

test("a v2 answer for this account becomes rows, counts and the action token", () => {
  const page = normalizeInboxPage(v2Answer(), { account: 30 });
  assert.equal(page.stale, false);
  assert.equal(page.mode, "v2");
  assert.deepEqual(page.rows.map((row) => row.id), ["dm:12", "dm:66", "event:77"]);
  assert.deepEqual(page.counts, { activity: 1, messages: 15, count: 16 });
  assert.deepEqual([page.hasMore, page.nextCursor, page.snapshotToken], [true, "cursor.sig", "token.sig"]);
  assert.equal(page.rows.filter(isConversationRow).length, 2);
});

test("an answer naming another account, or not v2, is dropped (late reply across an account switch)", () => {
  assert.equal(normalizeInboxPage(v2Answer({ account: 28 }), { account: 30 }).stale, true);
  assert.equal(normalizeInboxPage(v2Answer(), { account: null }).stale, true);
  assert.equal(normalizeInboxPage({ events: [eventRow(1)] }, { account: 30 }).stale, true, "a legacy-shaped body is not v2");
  const dropped = normalizeInboxPage(v2Answer({ events: [dmRow(), { id: 5, itemKind: "event" }, null] }), { account: 30 });
  assert.deepEqual(dropped.rows.map((row) => row.id), ["dm:12"], "rows without a stable string id are not rendered");
});

test("counts are the server's (count is activity + messages, never a row count)", () => {
  assert.deepEqual(inboxCounts({ activity: 2, messages: 10, count: 12 }), { activity: 2, messages: 10, count: 12 });
  assert.deepEqual(inboxCounts({ activity: 2, messages: 10 }), { activity: 2, messages: 10, count: 12 });
  assert.deepEqual(inboxCounts({}), { activity: 0, messages: 0, count: 0 });
});

test("1, 2 and 10 messages read as one row with 1, 2 and 9+", () => {
  assert.equal(conversationCopy(dmRow({ unreadCount: 1, countLabel: "1" })).detail, "@visible_peer · 1 new message");
  assert.equal(conversationCopy(dmRow({ unreadCount: 2, countLabel: "2" })).detail, "@visible_peer · 2 new messages");
  assert.deepEqual(conversationCopy(dmRow()), { title: "Visible Peer", detail: "@visible_peer · 9+ new messages" });
  assert.equal(conversationCopy(dmRow({ unreadCount: 0, countLabel: "0", status: "read" })).detail, "@visible_peer · No new messages");
  assert.deepEqual([0, 1, 2, 9, 10, 250].map(messageCountLabel), ["", "1", "2", "9", "9+", "9+"]);
});

test("a direct message names its authorized peer with their picture; no message text anywhere", () => {
  const actor = inboxActor(dmRow());
  assert.deepEqual([actor.name, actor.username, actor.userId, actor.account, actor.available], ["Visible Peer", "visible_peer", 28, true, true]);
  assert.match(actor.avatar, /\/media\/v1\/o\//, "the protected reference, rendered through ProtectedImage");
  const copy = JSON.stringify(conversationCopy(dmRow()));
  assert.doesNotMatch(copy, /body|preview/i);
  // No display name: the handle is the title.
  assert.deepEqual(conversationCopy(dmRow({ actor_display_name: null })), { title: "@visible_peer", detail: "9+ new messages" });
});

test("a group names itself and its authorized senders, never crediting the last sender with every message", () => {
  assert.deepEqual(conversationCopy(groupRow()), { title: "Test group", detail: "@second and @visible_peer · 5 new messages" });
  const many = groupRow({ unreadCount: 12, countLabel: "9+", senderSummary: { senders: groupRow().senderSummary.senders, senderCount: 4 } });
  assert.equal(conversationCopy(many).detail, "@second and 3 others · 9+ new messages");
  const none = groupRow({ senderSummary: { senders: [], senderCount: 0 } });
  assert.deepEqual(conversationCopy(none), { title: "Test group", detail: "5 new messages" }, "unauthorized senders are not guessed");
  assert.equal(inboxActor(groupRow()).group, true);
  assert.equal(conversationCopy(groupRow({ conversation: { id: "66", kind: "group", title: "", avatar: null } })).title, "Group conversation");
});

test("an unavailable identity says so, with the default avatar and no profile to open", () => {
  const gone = dmRow({ actor_id: null, actor_username: null, actor_display_name: "Unavailable account", actor_pfp: null,
    identityState: "unavailable", conversation: { id: "12", kind: "dm", title: "Unavailable account", avatar: null } });
  assert.deepEqual(conversationCopy(gone), { title: "Unavailable account", detail: "9+ new messages" });
  assert.deepEqual([inboxActor(gone).avatar, inboxActor(gone).available, inboxActor(gone).account], [null, false, true]);
  const goneEvent = eventRow(5, { actor_id: null, actor_username: null, actor_display_name: "Unavailable account", identityState: "unavailable" });
  assert.deepEqual([inboxActor(goneEvent).name, inboxActor(goneEvent).account, inboxActor(goneEvent).avatar], ["Unavailable account", true, null]);
  const notice = eventRow(6, { actor_id: null, actor_username: "Rora", actor_display_name: "Rora", identityState: "system" });
  assert.equal(inboxActor(notice).account, false, "Rora's own notices keep their letter");
});

test("the server's order: activity time to the microsecond, then activity id, newest first", () => {
  const a = eventRow(10, { created_at: "2026-10-05T18:00:00.000001+00:00" });
  const b = eventRow(11, { created_at: "2026-10-05T18:00:00.000002+00:00" });
  const c = eventRow(9, { created_at: "2026-10-05T18:00:00.000002+00:00" });
  assert.deepEqual(sortInboxRows([a, c, b]).map((row) => row.id), ["event:11", "event:9", "event:10"]);
  assert.ok(compareInboxRows(b, a) < 0, "a microsecond newer sorts first (a JS Date would tie them)");
  // Offsets are honoured: 13:00-05:00 is 18:00Z.
  const z = eventRow(20, { created_at: "2026-10-05T18:00:00.5+00:00" });
  const offset = eventRow(21, { created_at: "2026-10-05T13:00:00.4-05:00" });
  assert.deepEqual(sortInboxRows([offset, z]).map((row) => row.id), ["event:20", "event:21"]);
});

test("pages and re-reads merge to one row per conversation, the newer answer winning and moving up", () => {
  const page1 = [dmRow({ created_at: "2026-10-05T18:00:00+00:00" }), eventRow(77, { created_at: "2026-10-05T17:59:00+00:00" })];
  const moved = groupRow({ created_at: "2026-10-05T18:05:00+00:00", activityId: "5100", unreadCount: 6, countLabel: "6" });
  const merged = mergeInboxRows(page1, [moved, dmRow({ created_at: "2026-10-05T18:00:00+00:00", unreadCount: 11 })]);
  assert.deepEqual(merged.map((row) => row.id), ["dm:66", "dm:12", "event:77"]);
  assert.equal(merged.filter((row) => row.id === "dm:12").length, 1);
  assert.equal(merged.find((row) => row.id === "dm:12").unreadCount, 11, "the newer answer wins");
});

test("request actions keep the numeric event id; conversations have none", () => {
  assert.equal(legacyEventId(eventRow(345)), 345);
  assert.equal(legacyEventId({ id: "event:346" }), 346);
  assert.equal(legacyEventId(dmRow()), null);
  assert.equal(legacyEventId({ id: 12 }), 12);
});

test("a tap acknowledges: an event is read, a conversation keeps its unread messages", () => {
  assert.equal(shouldAcknowledgeOnOpen(dmRow()), true);
  assert.equal(shouldAcknowledgeOnOpen(dmRow({ acknowledged: true })), false);
  assert.equal(shouldAcknowledgeOnOpen(eventRow(1)), true);
  assert.equal(shouldAcknowledgeOnOpen(eventRow(1, { status: "read" })), false);
  assert.equal(shouldAcknowledgeOnOpen(eventRow(1, { status: "actionable" })), false, "a request stays a request");
  const acked = rowAfterAcknowledge(dmRow());
  assert.deepEqual([acked.acknowledged, acked.unreadCount, rowIsUnread(acked)], [true, 10, true]);
  assert.equal(rowAfterAcknowledge(eventRow(1)).status, "read");
});

test("explicit Mark read reads a conversation (to the message seen) and leaves requests actionable", () => {
  const read = rowAfterRead(dmRow());
  assert.deepEqual([read.unreadCount, read.countLabel, read.status, rowIsUnread(read)], [0, "0", "read", false]);
  assert.equal(rowAfterRead(eventRow(1)).status, "read");
  assert.equal(rowAfterRead(eventRow(1, { status: "actionable" })).status, "actionable");
});

test("an expired or rejected snapshot is recognised; other failures are not", () => {
  const fail = (status, code) => ({ response: { status, data: code ? { code } : {} } });
  assert.equal(isSnapshotProblem(fail(409, "inbox_snapshot_expired")), true);
  assert.equal(isSnapshotProblem(fail(400, "invalid_inbox_token")), true);
  assert.equal(isSnapshotProblem(fail(400, "inbox_cursor_filter_changed")), true);
  assert.equal(isSnapshotProblem(fail(400, "invalid_inbox_items")), true);
  assert.equal(isSnapshotProblem(fail(400, "invalid_inbox_filter")), false);
  assert.equal(isSnapshotProblem(fail(503, "inbox_temporarily_unavailable")), false);
  assert.equal(isSnapshotProblem(new Error("Network Error")), false);
});

test("every row keeps the snapshot it was shown from; an action is sent per snapshot, never under a newer one", () => {
  const first = withSnapshot([dmRow(), eventRow(77)], "tok-A");
  assert.deepEqual(first.map((row) => row[SNAPSHOT_KEY]), ["tok-A", "tok-A"]);
  assert.deepEqual(withSnapshot([eventRow(1)], null)[0][SNAPSHOT_KEY], undefined, "legacy answers carry no token");
  // A row read from a later answer (a fresher window) and one kept below it: two requests, each under its own token.
  const later = withSnapshot([groupRow()], "tok-B");
  const groups = actionGroups([...first, ...later]);
  assert.deepEqual(groups.map((g) => [g.snapshotToken, g.rows.map((row) => row.id)]), [["tok-A", ["dm:12", "event:77"]], ["tok-B", ["dm:66"]]]);
  // The token survives the row's own optimistic changes.
  assert.equal(rowAfterRead(first[0])[SNAPSHOT_KEY], "tok-A");
});

test("server counterexample b864faaa-expiry-review: an expired Mark all read is never resent under a fresh snapshot", () => {
  // Server review (docs/reports/phase8b-product-readiness-server-2026-10-05-evidence/b864faaa-expiry-review.json):
  // on a non-DM section, an old hidden message read elsewhere and a new one arriving keep the counts and the
  // visible rows equal, yet a fresh read-all snapshot covers the new message. The client must not compare and
  // resend at all (contract r2): it re-reads, shows the inbox as it is, and waits for the user.
  const hook = readFileSync(new URL("../inbox/useMainInbox.js", import.meta.url), "utf8");
  const run = hook.slice(hook.indexOf("const runAction"), hook.indexOf("const settleAfter"));
  assert.equal((run.match(/client\.act\(/g) || []).length, 1, "one send per snapshot group, inside one loop");
  assert.doesNotMatch(run, /rereadSection|fetchInbox/, "nothing re-read inside the action, so nothing can be resent with its token");
  assert.match(run, /if \(client\.mode === "v2" && isSnapshotProblem\(err\)\) return \{ ok: false, outOfDate: true \};/);
  assert.match(run, /\? \[\{ snapshotToken: sectionTokenRef\.current, rows: targetRows \}\]\s*: actionGroups\(targetRows\);/);
  assert.doesNotMatch(hook, /canRetryAfterRefresh|TOKEN_FRESH_MS|tokenRef\.current = \{/);
  // The failure re-reads (rows come back as they are now) and says so in place.
  assert.match(hook, /toast\.error\(result\.outOfDate \? OUT_OF_DATE_TEXT\[action\]/);
  // A batch the server did not take stays selected for the user's own retry.
  const overlay = readFileSync(new URL("../components/MainInboxOverlay.jsx", import.meta.url), "utf8");
  assert.match(overlay, /done = Boolean\(await onDismissBatch\?\.\(ids\)\);[\s\S]*?if \(done\) \{\s*setSelectedIds\(new Set\(\)\);\s*setSelectMode\(false\);/);
});

test("a legacy answer (no v2 on the server) keeps the same row ids, event-only", () => {
  const page = normalizeLegacyPage({ events: [{ id: 9, event_type: "post_liked", status: "unread" }], hasMore: true, nextCursor: "2026-10-05T10:00:00.000Z" });
  assert.deepEqual(page.rows.map((row) => [row.id, row.eventId, row.itemKind]), [["event:9", 9, "event"]]);
  assert.deepEqual([page.mode, page.snapshotToken, page.hasMore, page.nextCursor], ["legacy", null, true, "2026-10-05T10:00:00.000Z"]);
});

test("the hook: one account's answers, tokens and counts never reach another; late answers never replace the section shown", () => {
  const hook = readFileSync(new URL("../inbox/useMainInbox.js", import.meta.url), "utf8");
  assert.match(hook, /const lands = \(\) => client === apiRef\.current && selectedFilter === filterRef\.current\s*&& \(reset \? seq === resetSeqRef\.current : cursorRef\.current === startCursor\);/);
  assert.match(hook, /if \(answer\.stale \|\| client !== apiRef\.current\) return null;/);
  assert.match(hook, /if \(!lands\(\)\) \{[\s\S]*?sectionMemoryRef\.current\.set\(selectedFilter,[\s\S]*?return page;\s*\}/);
  assert.match(hook, /if \(seq === resetSeqRef\.current\) setLoading\(false\);/);
  assert.match(hook, /setEvents\(remembered\.events\);[\s\S]*?setLoading\(false\);/);
  assert.match(hook, /sectionMemoryRef\.current = new Map\(\);\s*cursorRef\.current = null;\s*sectionTokenRef\.current = null;\s*countsRef\.current = null;/);
  // Counts come from the server, never decremented by hand per grouped row.
  assert.doesNotMatch(hook, /setUnreadCount\(\(prev\)/);
  // Message activity (read elsewhere, new messages) and coming back to the foreground re-read too.
  assert.match(hook, /subscribeToMessageSignals\(\{ onSignal: ring \}\)/);
  assert.match(hook, /visibilitychange/);
  // Loading never acknowledges or reads: the only action sends are the user's.
  assert.equal((hook.match(/runAction\("(ack|read|read-all|dismiss)"/g) || []).length, 5);
});

test("the shell: a tap acknowledges and navigates; the explicit button reads", () => {
  const shell = readFileSync(new URL("../MainShell.jsx", import.meta.url), "utf8");
  assert.match(shell, /const openInboxEvent = useCallback\(\(event\) => \{[\s\S]*?void acknowledgeInboxEvent\(event\.id\);[\s\S]*?navigateInboxTarget\(event\)/);
  assert.doesNotMatch(shell, /String\(event\?\.status \|\| ""\)\.toLowerCase\(\) === "unread"\) \{\s*markInboxEventRead/);
  const item = readFileSync(new URL("../components/MainInboxItem.jsx", import.meta.url), "utf8");
  assert.match(item, /\{unread && !actionable \? \(/, "Mark read is offered on an unread conversation too");
  assert.match(item, /className="main-inbox-row-avatar-img"/, "a picture that cannot be served falls back to the default avatar");
  assert.doesNotMatch(item, /Someone/);
});
