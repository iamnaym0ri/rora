/**
 * DM closure, group governance and restrict — LIVE database proof.
 *
 * Every claim here is one a no-DB contract cannot make. The rail filter is a
 * PostgREST `.is("closed_at", null)` on a column that did not exist until this
 * migration; succession is three writes whose ORDER decides whether a group
 * can end up with zero owners; and the purge deletes rows that a FK cascade
 * would otherwise silently handle differently. All of that is invisible to an
 * in-memory harness — which is exactly how "GREEN" phases have shipped live
 * bugs here before.
 *
 * Everything it writes, it deletes.
 *
 * Run: node tests/messagingCloseGroupsRestrict.pgproof.mjs
 */
import "dotenv/config";
import assert from "node:assert/strict";
import dns from "node:dns";

// WSL: undici does its own lookup and burns ~13.7s failing over from an
// unroutable IPv6 address before every Supabase call. Must run BEFORE
// shared/db.js is imported, since supabase-js binds globalThis.fetch at
// construction. Railway routes IPv6 fine, so shared/db.js stays untouched.
const realLookup = dns.lookup;
dns.lookup = (hostname, options, callback) => {
  if (typeof options === "function") return realLookup(hostname, { family: 4 }, options);
  return realLookup(hostname, { ...(options || {}), family: 4 }, callback);
};

import { supabase } from "../shared/db.js";
import * as messagingModel from "../roraArch/models/messagingModel.js";
import * as blockModel from "../roraArch/models/blockModel.js";

const results = [];
const createdThreadIds = new Set();
const createdRelations = [];

async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, message: err.message });
  }
}

async function cleanup() {
  for (const threadId of createdThreadIds) {
    await supabase.from("main_messages").delete().eq("thread_id", threadId);
    await supabase.from("main_message_participants").delete().eq("thread_id", threadId);
    await supabase.from("main_message_threads").delete().eq("id", threadId);
    await supabase.from("message_unread_signals").delete().eq("thread_id", String(threadId));
  }
  for (const [userId, targetId] of createdRelations) {
    await supabase.from("user_blocks").delete().eq("user_id", userId).eq("blocked_user_id", targetId);
  }
  await supabase.from("inbox_events").delete().like("idempotency_key", `grp_owner_%_pgproof${process.pid}`);
}

async function newThread({ kind, userIds, roleByUserId = null }) {
  const thread = await messagingModel.createThreadWithParticipants({
    kind,
    title: kind === "group" ? `pgproof group ${process.pid}` : null,
    meta: {},
    participantUserIds: userIds,
    roleByUserId,
  });
  createdThreadIds.add(thread.id);
  return thread;
}

const listIds = async (userId) =>
  (await messagingModel.listThreadsForUser(userId)).map((row) => String(row.id));

// ── Three real accounts. Read-only; the proof never mutates them. ────
const { data: users, error: usersError } = await supabase
  .from("rora").select("id, username").order("id", { ascending: true }).limit(12);
if (usersError) {
  console.error(`  ABORTED — could not reach the database: ${usersError.message}`);
  process.exit(2);
}
assert.ok(users?.length >= 3, "need three accounts to prove a group hand-off");
const [alice, bob, carol] = users;

// ── 1. Closing a DM is ONE-SIDED ────────────────────────────────────

await check("a closed seat leaves the closer's rail and stays in the other's", async () => {
  const thread = await newThread({ kind: "dm", userIds: [alice.id, bob.id] });

  assert.ok((await listIds(alice.id)).includes(String(thread.id)), "thread should start in Alice's rail");
  assert.ok((await listIds(bob.id)).includes(String(thread.id)), "thread should start in Bob's rail");

  await messagingModel.setSeatClosed({ threadId: thread.id, userId: alice.id, closedAt: new Date().toISOString() });

  assert.ok(!(await listIds(alice.id)).includes(String(thread.id)), "closed thread must leave Alice's rail");
  assert.ok((await listIds(bob.id)).includes(String(thread.id)), "Bob must be untouched by Alice's close");
});

await check("the thread and its history survive a one-sided close", async () => {
  const thread = await newThread({ kind: "dm", userIds: [alice.id, bob.id] });
  await messagingModel.addMessage({ threadId: thread.id, senderUserId: alice.id, body: "before the close" });
  await messagingModel.setSeatClosed({ threadId: thread.id, userId: alice.id, closedAt: new Date().toISOString() });

  const row = await messagingModel.getThreadRow(thread.id);
  assert.ok(row, "thread row must still exist");
  const payload = await messagingModel.getThreadForUser(bob.id, thread.id, { limit: 10 });
  assert.equal(payload.messages.length, 1, "the counterpart must still read the history");
});

await check("a closed thread stops counting toward the dock badge", async () => {
  const thread = await newThread({ kind: "dm", userIds: [alice.id, bob.id] });
  await messagingModel.addMessage({ threadId: thread.id, senderUserId: bob.id, body: "unread for alice" });

  const openList = await messagingModel.listThreadsForUser(alice.id);
  const openRow = openList.find((row) => String(row.id) === String(thread.id));
  assert.ok(Number(openRow?.unreadCount) > 0, "the message should be unread while the thread is open");

  await messagingModel.setSeatClosed({ threadId: thread.id, userId: alice.id, closedAt: new Date().toISOString() });
  const closedList = await messagingModel.listThreadsForUser(alice.id);
  assert.ok(
    !closedList.some((row) => String(row.id) === String(thread.id)),
    "a closed thread must not appear in the rail the badge is derived from"
  );
});

// ── 2. Delivery reopens ─────────────────────────────────────────────

await check("an inbound message reopens a closed seat with the history intact", async () => {
  const thread = await newThread({ kind: "dm", userIds: [alice.id, bob.id] });
  await messagingModel.addMessage({ threadId: thread.id, senderUserId: alice.id, body: "old history" });
  await messagingModel.setSeatClosed({ threadId: thread.id, userId: alice.id, closedAt: new Date().toISOString() });
  assert.ok(!(await listIds(alice.id)).includes(String(thread.id)));

  await messagingModel.addMessage({ threadId: thread.id, senderUserId: bob.id, body: "hey" });
  await messagingModel.reopenAllSeats(thread.id);

  assert.ok((await listIds(alice.id)).includes(String(thread.id)), "the thread must return to Alice's rail");
  const payload = await messagingModel.getThreadForUser(alice.id, thread.id, { limit: 10 });
  assert.equal(payload.messages.length, 2, "the whole history must come back, not just the new message");
});

// Corrected 2026-09-14. The earlier version closed BOTH seats and then reopened one. Since the
// media lifecycle of 8 September, the last seat closing ends the conversation (its media
// removal is queued and the database refuses to reopen it), so that reopen raised
// `conversation_cleanup_pending` — the assertion described a forbidden transition. One-sided
// reopening is tested where the contract allows it; the ended-conversation rule, races and
// blocks are proved in isolation by tests/messagingSeatAuthority.pgproof.mjs.
await check("reopening one seat does not reopen the other", async () => {
  const thread = await newThread({ kind: "dm", userIds: [alice.id, bob.id] });
  await messagingModel.setSeatClosed({ threadId: thread.id, userId: bob.id, closedAt: new Date().toISOString() });
  await messagingModel.setSeatClosed({ threadId: thread.id, userId: alice.id, closedAt: null });

  const seats = await messagingModel.listSeats(thread.id);
  assert.equal(seats.find((s) => Number(s.user_id) === Number(alice.id)).closed_at, null);
  assert.ok(seats.find((s) => Number(s.user_id) === Number(bob.id)).closed_at, "Bob's seat must stay closed");
});

// ── 3. Both sides closed → the thread is destroyed ──────────────────

await check("purging a thread removes its messages, seats and row", async () => {
  const thread = await newThread({ kind: "dm", userIds: [alice.id, bob.id] });
  await messagingModel.addMessage({ threadId: thread.id, senderUserId: alice.id, body: "to be erased" });

  await messagingModel.purgeThread(thread.id);

  assert.equal(await messagingModel.getThreadRow(thread.id), null, "thread row must be gone");
  assert.equal((await messagingModel.listSeats(thread.id)).length, 0, "seats must be gone");
  const { data: messages } = await supabase.from("main_messages").select("id").eq("thread_id", thread.id);
  assert.equal((messages || []).length, 0, "messages must be gone");
});

// ── 4. Group governance ─────────────────────────────────────────────

await check("a group's creator is seated as its owner in one write", async () => {
  const thread = await newThread({
    kind: "group",
    userIds: [alice.id, bob.id, carol.id],
    roleByUserId: { [String(alice.id)]: "owner" },
  });
  const seats = await messagingModel.listSeats(thread.id);
  const owners = seats.filter((s) => s.role === "owner");
  assert.equal(owners.length, 1, "exactly one owner");
  assert.equal(Number(owners[0].user_id), Number(alice.id));
  assert.equal(seats.filter((s) => s.role === "member").length, 2);
});

await check("promotion and demotion move a member between admin and member", async () => {
  const thread = await newThread({
    kind: "group",
    userIds: [alice.id, bob.id, carol.id],
    roleByUserId: { [String(alice.id)]: "owner" },
  });
  await messagingModel.setParticipantRole({ threadId: thread.id, userId: bob.id, role: "admin" });
  assert.equal((await messagingModel.getSeat(thread.id, bob.id)).role, "admin");
  await messagingModel.setParticipantRole({ threadId: thread.id, userId: bob.id, role: "member" });
  assert.equal((await messagingModel.getSeat(thread.id, bob.id)).role, "member");
});

await check("an invited friend is seated with a cleared closure", async () => {
  const thread = await newThread({
    kind: "group",
    userIds: [alice.id, bob.id],
    roleByUserId: { [String(alice.id)]: "owner" },
  });
  // Carol had been in the group before and had closed it.
  await messagingModel.addParticipants(thread.id, [carol.id], { role: "member" });
  await messagingModel.setSeatClosed({ threadId: thread.id, userId: carol.id, closedAt: new Date().toISOString() });
  assert.ok(!(await listIds(carol.id)).includes(String(thread.id)));

  await messagingModel.addParticipants(thread.id, [carol.id], { role: "member" });
  assert.ok(
    (await listIds(carol.id)).includes(String(thread.id)),
    "re-adding someone must clear their old closure, or the seat is invisible"
  );
});

await check("succession leaves exactly one owner, never zero", async () => {
  const thread = await newThread({
    kind: "group",
    userIds: [alice.id, bob.id, carol.id],
    roleByUserId: { [String(alice.id)]: "owner" },
  });
  await messagingModel.setParticipantRole({ threadId: thread.id, userId: carol.id, role: "admin" });

  // Owner walks. The service prefers an admin; here that is Carol.
  const seats = await messagingModel.listSeats(thread.id);
  const others = seats.filter((s) => Number(s.user_id) !== Number(alice.id));
  const successor = others.find((s) => s.role === "admin") || others[0];
  assert.equal(Number(successor.user_id), Number(carol.id), "an admin must be preferred over a plain member");

  await messagingModel.setParticipantRole({ threadId: thread.id, userId: successor.user_id, role: "owner" });
  await messagingModel.removeParticipant({ threadId: thread.id, userId: alice.id });

  const after = await messagingModel.listSeats(thread.id);
  assert.equal(after.filter((s) => s.role === "owner").length, 1, "exactly one owner after succession");
  assert.equal(after.length, 2, "the leaver's seat is gone");
  assert.ok(!(await listIds(alice.id)).includes(String(thread.id)), "the group leaves the leaver's rail");
});

await check("group details round-trip through thread meta", async () => {
  const thread = await newThread({
    kind: "group",
    userIds: [alice.id, bob.id],
    roleByUserId: { [String(alice.id)]: "owner" },
  });
  await messagingModel.updateThread({
    threadId: thread.id,
    title: "renamed by pgproof",
    meta: { description: "a description", avatarUrl: "https://example.test/a.png" },
  });
  const row = await messagingModel.getThreadRow(thread.id);
  assert.equal(row.title, "renamed by pgproof");
  assert.equal(row.meta.description, "a description");
  assert.equal(row.meta.avatarUrl, "https://example.test/a.png");
});

// ── 5. Restrict is silent, and is NOT a block ───────────────────────

await check("a restriction does not read as a block", async () => {
  await blockModel.restrictUser(alice.id, bob.id);
  createdRelations.push([alice.id, bob.id]);

  assert.equal(await blockModel.isBlocked(alice.id, bob.id), false,
    "a restrict must never gate delivery the way a block does");
  assert.equal(await blockModel.hasBlocked(alice.id, bob.id), false);
  assert.ok((await blockModel.getRestrictedUserIds(alice.id)).includes(Number(bob.id)));
});

await check("the restrictor is found from the sender's side, for signal suppression", async () => {
  const restrictors = await blockModel.filterRestrictorsOf(bob.id, [alice.id, carol.id]);
  assert.deepEqual(restrictors.map(Number), [Number(alice.id)],
    "only the account that restricted Bob may be dropped from his fan-out");
});

await check("blocking someone you restricted upgrades the same row", async () => {
  await blockModel.blockUser(alice.id, bob.id);
  const { data } = await supabase
    .from("user_blocks").select("id, kind")
    .eq("user_id", alice.id).eq("blocked_user_id", bob.id);
  assert.equal((data || []).length, 1, "the UNIQUE pair must hold ONE relation, not two");
  assert.equal(data[0].kind, "block");
  assert.equal(await blockModel.isBlocked(alice.id, bob.id), true);
});

await check("the relation read reports outgoing kind but hides an incoming restriction", async () => {
  await blockModel.restrictUser(bob.id, alice.id);
  createdRelations.push([bob.id, alice.id]);

  const fromAlice = await blockModel.getRelationBetween(alice.id, bob.id);
  assert.equal(fromAlice.outgoing, "block");
  assert.equal(fromAlice.incomingBlocked, false, "an incoming RESTRICT must never surface as a block");

  const fromBob = await blockModel.getRelationBetween(bob.id, alice.id);
  assert.equal(fromBob.outgoing, "restrict");
  assert.equal(fromBob.incomingBlocked, true, "an incoming BLOCK is reportable");
});

// ── Report ──────────────────────────────────────────────────────────

await cleanup();

let failed = 0;
for (const r of results) {
  console.log(`  ${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : `\n        ${r.message}`}`);
  if (!r.ok) failed += 1;
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
