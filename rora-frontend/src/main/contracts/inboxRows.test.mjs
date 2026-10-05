import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  batchDismissRequest,
  conversationCopy,
  dismissRequestFor,
  GROUPED_REQUEST,
  inboxActor,
  isConversationRow,
  isGroupedResponse,
  mergeInboxRows,
  messageCountLabel,
  normalizeInboxRows,
  sortInboxRows,
} from "../inbox/inboxRows.js";

/**
 * Inbox rows (8B Main acceptance §2A): the one place the client spells the
 * server's inbox shape.
 *
 * Two kinds of fixture here:
 * - TODAY's rows, copied from what the server writes (inboxModel.createInboxEvent,
 *   pushArch/dmNotificationProducer.js): these are the real contract.
 * - PROPOSAL FIXTURES, NOT THE SERVER CONTRACT: the grouped answer proposed to
 *   the coordinator (scratchpad inbox-contract-proposal.md). They change when
 *   the server publishes its contract, together with inboxRows.js.
 *
 * Run: node --test src/main/contracts/inboxRows.test.mjs
 */

// TODAY: a direct message's carrier row as the DM producer writes it: the
// sender's id, no identity, one row per message, status "read".
const todayDmCarrier = (id, at) => ({
  id, user_id: 30, actor_id: 28, event_type: "direct_message_received", status: "read",
  message: "You have a new message.", target_type: "main_message", target_id: String(900 + id),
  nav_target: { route: "messages", threadId: "2" }, actor_username: null, actor_pfp: null,
  actor_display_name: null, bucket: "social", source_domain: "main", group_key: null, created_at: at,
});

// PROPOSAL FIXTURES, NOT THE SERVER CONTRACT.
const proposalDm = {
  id: "conv:2", row_kind: "conversation", event_type: "direct_message_received", bucket: "social", status: "read",
  thread_id: "2", thread_kind: "dm", activity_at: "2026-10-05T17:30:00.000Z", created_at: "2026-10-05T17:30:00.000Z",
  message_count: 10, peer: { user_id: 28, username: "peer.one", display_name: "Peer One", pfp: "/media/v1/o/x.y.jpg", available: true },
  conversation: null, senders: null, sender_count: null, nav_target: { route: "messages", threadId: "2" },
};
const proposalGroup = {
  id: "conv:66", row_kind: "conversation", event_type: "direct_message_received", bucket: "social", status: "read",
  thread_id: "66", thread_kind: "group", activity_at: "2026-10-05T17:20:00.000Z", message_count: 5, peer: null,
  conversation: { title: "Test group", avatar: null, member_count: 3 },
  senders: [{ user_id: 31, username: "second" }, { user_id: 28, username: "peer.one" }], sender_count: 2,
  nav_target: { route: "messages", threadId: "66" },
};

test("today's answer passes through untouched, one row per event, with no claimed name", () => {
  const today = { events: [todayDmCarrier(11, "2026-10-05T17:30:00Z"), todayDmCarrier(10, "2026-10-05T17:29:00Z")], hasMore: false };
  const rows = normalizeInboxRows(today);
  assert.equal(isGroupedResponse(today), false);
  assert.deepEqual(rows, today.events);
  assert.equal(rows.some(isConversationRow), false);
  // The DM producer sends the sender's id but no identity: no "Someone", a person's default avatar.
  const actor = inboxActor(rows[0]);
  assert.equal(actor.name, null);
  assert.equal(actor.account, true);
  assert.equal(actor.userId, 28);
});

test("today's request is unchanged until the server publishes the grouped one", () => {
  assert.equal(GROUPED_REQUEST, null);
  const hook = readFileSync(new URL("../inbox/useMainInbox.js", import.meta.url), "utf8");
  assert.match(hook, /\.\.\.\(GROUPED_REQUEST \|\| \{\}\)/);
  assert.match(hook, /normalizeInboxRows\(res\.data\)/);
});

test("a late answer never replaces the section on screen, and the newest re-read ends the loading rows", () => {
  const hook = readFileSync(new URL("../inbox/useMainInbox.js", import.meta.url), "utf8");
  // Swiping A → B → C quickly: B's answer arriving while C is shown only refreshes B's memory.
  assert.match(hook, /const lands = \(\) => selectedFilter === filterRef\.current\s*&& \(reset \? seq === resetSeqRef\.current : cursorRef\.current === startCursor\);/);
  assert.match(hook, /if \(!lands\(\)\) \{[\s\S]*?sectionMemoryRef\.current\.set\(selectedFilter,[\s\S]*?return;\s*\}/);
  // A background re-read that superseded a first load must still end the skeleton.
  assert.match(hook, /if \(seq === resetSeqRef\.current\) setLoading\(false\);/);
  assert.doesNotMatch(hook, /if \(!silent && seq === resetSeqRef\.current\) setLoading\(false\)/);
  // A section seen before shows at once.
  assert.match(hook, /setEvents\(remembered\.events\);[\s\S]*?setLoading\(false\);/);
  // Another account's rows never stay.
  assert.match(hook, /sectionMemoryRef\.current = new Map\(\);\s*cursorRef\.current = null;\s*setEvents\(\[\]\);/);
});

test("conversation rows are only read from an answer that says it is grouped", () => {
  // A row that looks like a conversation in an ungrouped answer stays an event.
  assert.equal(normalizeInboxRows({ events: [proposalDm] }).some(isConversationRow), false);
  const rows = normalizeInboxRows({ grouping: { conversations: true, version: 1 }, events: [proposalDm, proposalGroup] });
  assert.equal(rows.every(isConversationRow), true);
  assert.equal(rows[0].conversation.unreadCount, 10, "the exact count is kept");
  assert.deepEqual(rows[0].nav_target, { route: "messages", threadId: "2" });
});

test("counts read exactly up to 9, then 9+", () => {
  assert.deepEqual([0, 1, 2, 9, 10, 250].map(messageCountLabel), ["", "1", "2", "9", "9+", "9+"]);
});

test("a direct message names its peer and how many messages, never a body", () => {
  const [dm] = normalizeInboxRows({ grouping: { conversations: true }, events: [proposalDm] });
  assert.deepEqual(conversationCopy(dm), { title: "Peer One", detail: "@peer.one · 9+ new messages" });
  const one = normalizeInboxRows({ grouping: { conversations: true }, events: [{ ...proposalDm, message_count: 1 }] })[0];
  assert.equal(conversationCopy(one).detail, "@peer.one · 1 new message");
  const read = normalizeInboxRows({ grouping: { conversations: true }, events: [{ ...proposalDm, message_count: 0 }] })[0];
  assert.equal(conversationCopy(read).detail, "@peer.one · No new messages");
  const actor = inboxActor(dm);
  assert.deepEqual([actor.name, actor.username, actor.userId, actor.account], ["Peer One", "peer.one", 28, true]);
});

test("a group names itself and its senders, not the last sender for every message", () => {
  const [group] = normalizeInboxRows({ grouping: { conversations: true }, events: [proposalGroup] });
  assert.deepEqual(conversationCopy(group), { title: "Test group", detail: "@second and @peer.one · 5 new messages" });
  const many = normalizeInboxRows({ grouping: { conversations: true }, events: [{ ...proposalGroup, sender_count: 4 }] })[0];
  assert.equal(conversationCopy(many).detail, "@second and 3 others · 5 new messages");
  assert.equal(inboxActor(group).group, true);
});

test("an unavailable account is said so, with no name or picture", () => {
  const gone = normalizeInboxRows({ grouping: { conversations: true }, events: [{ ...proposalDm, peer: { user_id: null, available: false } }] })[0];
  assert.deepEqual(conversationCopy(gone), { title: "Unavailable account", detail: "9+ new messages" });
  assert.deepEqual([inboxActor(gone).avatar, inboxActor(gone).available], [null, false]);
});

test("pages merge to one row per id in a stable order (Load more, re-reads)", () => {
  const page1 = normalizeInboxRows({ grouping: { conversations: true }, events: [proposalDm, { id: 7, event_type: "mention", created_at: "2026-10-05T17:25:00Z" }] });
  // The conversation moved (a new message) before page 2 came back with it again.
  const moved = { ...proposalDm, activity_at: "2026-10-05T17:40:00.000Z", message_count: 11 };
  const page2 = normalizeInboxRows({ grouping: { conversations: true }, events: [moved, proposalGroup] });
  const merged = mergeInboxRows(page1, page2);
  assert.deepEqual(merged.map((row) => String(row.id)), ["conv:2", "7", "conv:66"]);
  assert.equal(merged.filter((row) => row.id === "conv:2").length, 1);
  assert.equal(merged[0].conversation.unreadCount, 11, "the newer answer wins");
  // Today's events keep the server's order (created_at, then id, newest first).
  const events = sortInboxRows([{ id: 3, created_at: "2026-10-05T10:00:00Z" }, { id: 5, created_at: "2026-10-05T10:00:00Z" }, { id: 4, created_at: "2026-10-05T11:00:00Z" }]);
  assert.deepEqual(events.map((row) => row.id), [4, 5, 3]);
});

test("dismissing keeps today's request for events and names a conversation by its group id", () => {
  assert.deepEqual(dismissRequestFor(todayDmCarrier(12, "2026-10-05T17:00:00Z")), { eventId: 12 });
  const [dm] = normalizeInboxRows({ grouping: { conversations: true }, events: [proposalDm] });
  assert.deepEqual(dismissRequestFor(dm), { groupId: "conv:2" });
  assert.deepEqual(batchDismissRequest([{ id: 3 }, { id: "4" }]), { eventIds: [3, 4] }, "today's batch is unchanged");
  assert.deepEqual(batchDismissRequest([{ id: 3 }, dm]), { eventIds: [3], groupIds: ["conv:2"] });
});
