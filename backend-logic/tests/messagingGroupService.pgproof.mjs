/**
 * Group governance + DM closure at the SERVICE layer — LIVE database proof.
 *
 * The model proof next door shows the writes land correctly. This one calls
 * the actual route handlers, because that is where the parts a model test
 * cannot see live: who is refused, what status code they get, and whether a
 * hand-off leaves the group runnable.
 *
 * Handlers are Express handlers, so `req`/`res` are stubbed to the shape they
 * actually read — `req.user.id`, `req.params`, `req.body`, `req.files` — and
 * `res.status().json()` is captured.
 *
 * Everything it writes, it deletes.
 *
 * Run: node tests/messagingGroupService.pgproof.mjs
 */
import "dotenv/config";
import assert from "node:assert/strict";
import dns from "node:dns";

// WSL: undici resolves IPv6 first and burns ~13.7s per call failing over.
// Must run before shared/db.js binds globalThis.fetch.
const realLookup = dns.lookup;
dns.lookup = (hostname, options, callback) => {
  if (typeof options === "function") return realLookup(hostname, { family: 4 }, options);
  return realLookup(hostname, { ...(options || {}), family: 4 }, callback);
};

import { supabase } from "../shared/db.js";
import * as messaging from "../roraArch/services/messagingService.js";
import * as messagingModel from "../roraArch/models/messagingModel.js";

const results = [];
const createdThreadIds = new Set();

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
  }
  await supabase.from("inbox_events").delete().like("idempotency_key", "grp_owner_%");
}

/** Call a handler and return { status, body }. */
async function call(handler, { userId, params = {}, body = {}, query = {}, file = null }) {
  let status = 200;
  let body_ = null;
  const res = {
    status(code) { status = code; return this; },
    json(payload) { body_ = payload; return this; },
  };
  await handler({ user: { id: userId }, params, body, query, file, headers: {}, get: () => "localhost" }, res);
  return { status, body: body_ };
}

const { data: users, error: usersError } = await supabase
  .from("rora").select("id, username").order("id", { ascending: true }).limit(12);
if (usersError) {
  console.error(`  ABORTED — could not reach the database: ${usersError.message}`);
  process.exit(2);
}
assert.ok(users?.length >= 4, "need four accounts");
const [alice, bob, carol, dave] = users;

/** Seat a group directly, bypassing the friendship gate the create route enforces. */
async function seedGroup(seats) {
  const thread = await messagingModel.createThreadWithParticipants({
    kind: "group",
    title: "pgproof service group",
    meta: {},
    participantUserIds: seats.map((s) => s.id),
    roleByUserId: Object.fromEntries(seats.map((s) => [String(s.id), s.role])),
  });
  createdThreadIds.add(thread.id);
  return thread;
}

/**
 * Two accounts with no DM between them.
 *
 * Needed because `findOrCreateDirectThread` is a per-PAIR resolver: any test
 * that goes through it has to start from a pair it can safely create the
 * canonical thread for, or it will resolve a real conversation between two
 * real accounts.
 */
async function findPairWithoutDm() {
  const { data: dmThreads } = await supabase
    .from("main_message_threads").select("id").eq("kind", "dm");
  const dmIds = new Set((dmThreads || []).map((t) => String(t.id)));

  const { data: seats } = await supabase
    .from("main_message_participants").select("thread_id, user_id");
  const byThread = new Map();
  for (const seat of seats || []) {
    const key = String(seat.thread_id);
    if (!dmIds.has(key)) continue;
    if (!byThread.has(key)) byThread.set(key, []);
    byThread.get(key).push(Number(seat.user_id));
  }
  const paired = new Set();
  for (const members of byThread.values()) {
    for (const a of members) for (const b of members) if (a !== b) paired.add(`${a}:${b}`);
  }

  for (const a of users) {
    for (const b of users) {
      if (Number(a.id) === Number(b.id)) continue;
      if (paired.has(`${a.id}:${b.id}`)) continue;
      return [a, b];
    }
  }
  return null;
}

async function seedDm(a, b) {
  const thread = await messagingModel.createThreadWithParticipants({
    kind: "dm", title: null, meta: {}, participantUserIds: [a.id, b.id],
  });
  createdThreadIds.add(thread.id);
  return thread;
}

// ── Authorization ───────────────────────────────────────────────────

await check("a non-participant gets 404, not 403 — existence is not confirmed", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }, { id: bob.id, role: "member" }]);
  const res = await call(messaging.getGroupDetail, { userId: carol.id, params: { threadId: String(thread.id) } });
  assert.equal(res.status, 404);
});

await check("a plain member cannot edit the group", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }, { id: bob.id, role: "member" }]);
  const res = await call(messaging.updateGroup, {
    userId: bob.id, params: { threadId: String(thread.id) }, body: { title: "hijacked" },
  });
  assert.equal(res.status, 403);
  assert.equal((await messagingModel.getThreadRow(thread.id)).title, "pgproof service group");
});

await check("an admin CAN edit the group and invite, but cannot change roles", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }, { id: bob.id, role: "admin" }, { id: carol.id, role: "member" }]);

  const edit = await call(messaging.updateGroup, {
    userId: bob.id, params: { threadId: String(thread.id) }, body: { title: "renamed by admin", description: "set by admin" },
  });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.thread.title, "renamed by admin");
  assert.equal(edit.body.thread.description, "set by admin");

  const role = await call(messaging.setGroupMemberRole, {
    userId: bob.id, params: { threadId: String(thread.id), memberId: String(carol.id) }, body: { role: "admin" },
  });
  assert.equal(role.status, 403, "only the owner changes roles");
});

await check("the owner cannot change their own role through the role route", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }, { id: bob.id, role: "member" }]);
  const res = await call(messaging.setGroupMemberRole, {
    userId: alice.id, params: { threadId: String(thread.id), memberId: String(alice.id) }, body: { role: "member" },
  });
  assert.equal(res.status, 400, "that path would leave the group ownerless");
  assert.equal((await messagingModel.getSeat(thread.id, alice.id)).role, "owner");
});

await check("'owner' is refused as a role value — transfer is a separate operation", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }, { id: bob.id, role: "member" }]);
  const res = await call(messaging.setGroupMemberRole, {
    userId: alice.id, params: { threadId: String(thread.id), memberId: String(bob.id) }, body: { role: "owner" },
  });
  assert.equal(res.status, 400);
  assert.equal((await messagingModel.getSeat(thread.id, alice.id)).role, "owner");
});

// ── Ownership ───────────────────────────────────────────────────────

await check("transfer makes the target owner and demotes the caller to admin", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }, { id: bob.id, role: "member" }]);
  const res = await call(messaging.transferGroupOwnership, {
    userId: alice.id, params: { threadId: String(thread.id) }, body: { userId: bob.id },
  });
  assert.equal(res.status, 200);
  assert.equal((await messagingModel.getSeat(thread.id, bob.id)).role, "owner");
  assert.equal((await messagingModel.getSeat(thread.id, alice.id)).role, "admin",
    "the outgoing owner keeps the power to run the group, not nothing");
});

await check("an owner who leaves without naming a successor hands it to an ADMIN", async () => {
  const thread = await seedGroup([
    { id: alice.id, role: "owner" },
    { id: bob.id, role: "member" },
    { id: carol.id, role: "admin" },
    { id: dave.id, role: "member" },
  ]);
  const res = await call(messaging.leaveGroup, { userId: alice.id, params: { threadId: String(thread.id) }, body: {} });
  assert.equal(res.status, 200);
  assert.equal(Number(res.body.inheritedBy), Number(carol.id), "the admin inherits, not a random member");

  const seats = await messagingModel.listSeats(thread.id);
  assert.equal(seats.length, 3);
  assert.equal(seats.filter((s) => s.role === "owner").length, 1);
  assert.equal(Number(seats.find((s) => s.role === "owner").user_id), Number(carol.id));
});

await check("with no admin, succession falls to a member and still leaves one owner", async () => {
  const thread = await seedGroup([
    { id: alice.id, role: "owner" }, { id: bob.id, role: "member" }, { id: carol.id, role: "member" },
  ]);
  const res = await call(messaging.leaveGroup, { userId: alice.id, params: { threadId: String(thread.id) }, body: {} });
  assert.equal(res.status, 200);
  const seats = await messagingModel.listSeats(thread.id);
  assert.equal(seats.filter((s) => s.role === "owner").length, 1);
  assert.ok([Number(bob.id), Number(carol.id)].includes(Number(res.body.inheritedBy)));
});

await check("the new owner is told, via a real inbox row", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }, { id: bob.id, role: "member" }]);
  await call(messaging.leaveGroup, { userId: alice.id, params: { threadId: String(thread.id) }, body: {} });

  const { data } = await supabase
    .from("inbox_events")
    .select("id, user_id, event_type, message, target_id")
    .eq("event_type", "group_ownership_transferred")
    .eq("user_id", bob.id)
    .eq("target_id", String(thread.id));
  assert.ok((data || []).length >= 1, "the inheritor got no notice — the CHECK or the emitter is wrong");
  assert.match(data[0].message, /owner/i);
});

// Since c326823e (2026-09-09) the last seat out does not destroy a conversation
// inside the request: it freezes it and queues media removal, which completes
// only after the CDN has accepted two invalidation passes at least 60 seconds
// apart (mediaArch/mediaInvalidation.js). `purged` reports that completion, so
// the request answers `purged: false, cleanupPending: true`; the earlier
// expectation of an immediate `purged: true` predates that contract. What the
// request can prove is the frozen state. The queue and its completion gate are
// proven in tests/combinedMediaAuthority.pgproof.mjs.
const refusedAsEnded = (err) => /conversation_cleanup_pending/.test(String(err?.message));

await check("the last member out ends the group: frozen at once, destroyed only when media removal completes", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }]);
  const res = await call(messaging.leaveGroup, { userId: alice.id, params: { threadId: String(thread.id) }, body: {} });
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.purged, res.body.cleanupPending], [false, true]);
  await assert.rejects(messagingModel.addMessage({ threadId: thread.id, senderUserId: alice.id, body: "after the end" }), refusedAsEnded);
});

// ── Closure ─────────────────────────────────────────────────────────

await check("closing a DM hides it from the closer and leaves the counterpart untouched", async () => {
  const thread = await seedDm(alice, bob);
  const res = await call(messaging.closeThread, { userId: alice.id, params: { threadId: String(thread.id) } });
  assert.equal(res.status, 200);
  assert.equal(res.body.purged, false);

  const aliceRail = (await messagingModel.listThreadsForUser(alice.id)).map((t) => String(t.id));
  const bobRail = (await messagingModel.listThreadsForUser(bob.id)).map((t) => String(t.id));
  assert.ok(!aliceRail.includes(String(thread.id)));
  assert.ok(bobRail.includes(String(thread.id)));
});

await check("the second close ends the conversation: frozen at once, destroyed only when media removal completes", async () => {
  const thread = await seedDm(alice, bob);
  await messagingModel.addMessage({ threadId: thread.id, senderUserId: alice.id, body: "erase me" });

  await call(messaging.closeThread, { userId: alice.id, params: { threadId: String(thread.id) } });
  const second = await call(messaging.closeThread, { userId: bob.id, params: { threadId: String(thread.id) } });

  assert.equal(second.status, 200);
  assert.deepEqual([second.body.purged, second.body.cleanupPending], [false, true]);
  await assert.rejects(messagingModel.addMessage({ threadId: thread.id, senderUserId: alice.id, body: "after the end" }), refusedAsEnded);
  const reopened = await call(messaging.reopenThread, { userId: alice.id, params: { threadId: String(thread.id) } });
  assert.equal(reopened.status, 409);
  assert.equal(reopened.body.code, "conversation_closed");
});

await check("a group refuses close and points at leave", async () => {
  const thread = await seedGroup([{ id: alice.id, role: "owner" }, { id: bob.id, role: "member" }]);
  const res = await call(messaging.closeThread, { userId: alice.id, params: { threadId: String(thread.id) } });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "use_leave_group");
  assert.ok(await messagingModel.getThreadRow(thread.id), "the group must survive a refused close");
});

await check("reopen clears only the caller's seat", async () => {
  const thread = await seedDm(alice, bob);
  await call(messaging.closeThread, { userId: alice.id, params: { threadId: String(thread.id) } });
  const res = await call(messaging.reopenThread, { userId: alice.id, params: { threadId: String(thread.id) } });
  assert.equal(res.status, 200);

  const seats = await messagingModel.listSeats(thread.id);
  assert.equal(seats.find((s) => Number(s.user_id) === Number(alice.id)).closed_at, null);
});

await check("createThread on a closed DM reopens it — the profile 'Talk To' path", async () => {
  // This one has to go through `findOrCreateDirectThread`, the same resolver
  // the profile button uses. It returns ONE canonical thread per pair, so the
  // pair must be one with no DM already — seeding a second thread between two
  // people who already have one is a state the product cannot produce, and
  // asserting against it tests the seeder rather than the feature.
  const pair = await findPairWithoutDm();
  assert.ok(pair, "no pair of accounts without an existing DM — cannot prove the reopen path");
  const [x, y] = pair;

  const first = await call(messaging.createThread, { userId: x.id, body: { kind: "dm", targetUserId: y.id } });
  assert.equal(first.status, 200);
  const threadId = String(first.body.thread.id);
  createdThreadIds.add(first.body.thread.id);

  await messagingModel.addMessage({ threadId, senderUserId: y.id, body: "history" });
  await call(messaging.closeThread, { userId: x.id, params: { threadId } });
  assert.ok(!(await messagingModel.listThreadsForUser(x.id)).some((t) => String(t.id) === threadId));

  const again = await call(messaging.createThread, { userId: x.id, body: { kind: "dm", targetUserId: y.id } });
  assert.equal(again.status, 200);
  assert.equal(String(again.body.thread.id), threadId, "it must reopen the SAME thread, not mint a new one");

  const rail = (await messagingModel.listThreadsForUser(x.id)).map((t) => String(t.id));
  assert.ok(rail.includes(threadId), "the reopened thread is back in the rail");
  const payload = await messagingModel.getThreadForUser(x.id, threadId, { limit: 10 });
  assert.equal(payload.messages.length, 1, "the history comes back with it");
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
