/**
 * Inbox self-Verse events — LIVE database proof.
 *
 * The vocabulary contract next door is a no-DB test, and a no-DB test is
 * exactly what let the old inbox ship broken: `verse_invite_received` passed
 * every in-memory check and was rejected by a CHECK constraint on every real
 * insert, silently, because the call site was fire-and-forget.
 *
 * So this one writes. Every event type is emitted against the real database,
 * read back, and deleted. Nothing here trusts a mock.
 *
 * Run: node tests/inboxSelfVerseEvents.pgproof.mjs
 */
import "dotenv/config";
import assert from "node:assert/strict";
import dns from "node:dns";

// WSL: every HTTPS connect to Supabase burns ~13.7s failing over from an
// unroutable IPv6 address, past undici's 10s default. It surfaces as a bare
// "TypeError: fetch failed" and reads like a code bug. Pinning the resolver
// to IPv4 takes the same request to ~1.4s.
//
// `dns.setDefaultResultOrder("ipv4first")` does NOT fix this — undici does its
// own lookup — so the lookup itself is wrapped. This must run BEFORE
// shared/db.js is imported, since supabase-js binds globalThis.fetch when the
// client is constructed. Production runs on Railway, where IPv6 routes fine,
// so shared/db.js is deliberately untouched.
const realLookup = dns.lookup;
dns.lookup = (hostname, options, callback) => {
  if (typeof options === "function") return realLookup(hostname, { family: 4 }, options);
  return realLookup(hostname, { ...(options || {}), family: 4 }, callback);
};

import { supabase } from "../shared/db.js";
import * as inboxModel from "../roraArch/models/inboxModel.js";
import * as inbox from "../roraArch/services/inboxService.js";
import { resolveUsernames } from "../roraArch/models/identityModel.js";
import {
  INBOX_EVENT_TYPE_LIST,
  bucketForEvent,
} from "../roraArch/contracts/inboxEventVocabulary.js";

const results = [];
const writtenKeys = new Set();

async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, message: err.message });
  }
}

/** Delete every row this run created, by idempotency key. */
async function cleanup() {
  if (writtenKeys.size === 0) return;
  const { error } = await supabase
    .from("inbox_events").delete().in("idempotency_key", [...writtenKeys]);
  if (error) {
    console.error(`  CLEANUP FAILED — ${writtenKeys.size} rows may remain: ${error.message}`);
    process.exitCode = 1;
  }
}

function key(suffix) {
  const value = `pgproof_${process.pid}_${suffix}`;
  writtenKeys.add(value);
  return value;
}


/**
 * Synthetic ids, scoped to this process.
 *
 * These were fixed constants (999999, 999998, ...). Idempotency keys are built
 * from them, so two concurrent runs of this proof wrote the SAME key and then
 * deleted each other's rows mid-assertion — which read as random failures in
 * whichever test lost the race, and looked like load sensitivity. Deriving the
 * ids from the pid makes concurrent runs disjoint.
 *
 * `inbox_events.target_id` is unconstrained text and these ids reference no
 * real Verse, so any value is safe; only uniqueness matters.
 */
const RUN = process.pid % 100000;
const synthetic = (n) => 900000000 + RUN * 100 + n;

// Two real accounts. The proof needs ids that satisfy the FKs; it never
// mutates them.
//
// The RECIPIENT is picked per-process. Several checks read this user's global
// unread count, so two concurrent runs sharing a recipient each saw the
// other's rows (and the other's cleanup) and reported a correct badge as a
// failure. A per-run recipient makes those counts exact again.
const { data: allUsers, error: usersError } = await supabase
  .from("rora").select("id, username").order("id", { ascending: true }).limit(40);
// Name the transport failure. Supabase over `fetch` from WSL times out
// intermittently, and reporting that as "need two accounts" sends the reader
// looking for missing data instead of re-running.
if (usersError) {
  console.error(`  ABORTED — could not reach the database: ${usersError.message}`);
  process.exit(2);
}
assert.ok(allUsers?.length >= 2, "need two accounts to prove a directed event");
const actor = allUsers[0];
// Never the actor: a self-directed event is suppressed by design, which would
// make half of these checks assert on nothing.
const pool = allUsers.filter((row) => Number(row.id) !== Number(actor.id));
const recipient = pool[RUN % pool.length];

// ── 1. Every event type in the vocabulary is writable ───────────────

await check("every vocabulary event type passes the live CHECK constraint", async () => {
  const rejected = [];
  for (const eventType of INBOX_EVENT_TYPE_LIST) {
    const idempotencyKey = key(`vocab_${eventType}`);
    try {
      const row = await inboxModel.createInboxEvent({
        userId: recipient.id,
        actorId: actor.id,
        eventType,
        message: `pgproof ${eventType}`,
        idempotencyKey,
      });
      assert.ok(row?.id, `${eventType} insert returned no row`);
      assert.equal(row.bucket, bucketForEvent(eventType),
        `${eventType} landed in bucket '${row.bucket}', expected '${bucketForEvent(eventType)}'`);
    } catch (err) {
      rejected.push(`${eventType}: ${err.code || ""} ${err.message}`);
    }
  }
  assert.deepEqual(rejected, [], `the live DB rejected:\n        ${rejected.join("\n        ")}`);
});

await check("the three types the old constraints rejected now write", async () => {
  // These are the exact three that raised 23514 on every attempt before
  // 2026-08-25: two were in NO constraint, one was in only one of two.
  for (const eventType of ["verse_invite_received", "moderation_notice", "content_shared"]) {
    const { data } = await supabase
      .from("inbox_events").select("id, event_type")
      .eq("idempotency_key", `pgproof_${process.pid}_vocab_${eventType}`).maybeSingle();
    assert.ok(data?.id, `${eventType} did not survive the write`);
  }
});

await check("an event type outside the vocabulary is refused locally", async () => {
  await assert.rejects(
    () => inboxModel.createInboxEvent({
      userId: recipient.id, actorId: actor.id,
      eventType: "verse_post_yelled_at", message: "should never reach the DB",
    }),
    /Unknown inbox event type/,
    "an unknown type must fail in the model, not as a swallowed 23514"
  );
});

// ── 2. Buckets route to the filter tabs that read them ──────────────

await check("a Verse post like is readable through the Content filter", async () => {
  const idempotencyKey = key("bucket_content");
  await inboxModel.createInboxEvent({
    userId: recipient.id, actorId: actor.id,
    eventType: "verse_post_liked", message: "pgproof content bucket",
    targetType: "verse_post", targetId: "1", idempotencyKey,
  });
  const { events } = await inboxModel.getInboxEvents(recipient.id, { limit: 100, statusFilter: "content" });
  assert.ok(events.some((row) => row.idempotency_key === idempotencyKey),
    "verse_post_liked is not reachable under the Content tab");
});

await check("a join request is readable through the Requests filter", async () => {
  const idempotencyKey = key("bucket_requests");
  await inboxModel.createInboxEvent({
    userId: recipient.id, actorId: actor.id,
    eventType: "verse_join_requested", status: "actionable",
    message: "pgproof requests bucket", idempotencyKey,
  });
  const { events } = await inboxModel.getInboxEvents(recipient.id, { limit: 100, statusFilter: "requests" });
  assert.ok(events.some((row) => row.idempotency_key === idempotencyKey),
    "verse_join_requested is not reachable under the Requests tab");
});

await check("a mention is readable through the Mentions filter", async () => {
  const idempotencyKey = key("bucket_mentions");
  await inboxModel.createInboxEvent({
    userId: recipient.id, actorId: actor.id,
    eventType: "mention", message: "pgproof mentions bucket", idempotencyKey,
  });
  const { events } = await inboxModel.getInboxEvents(recipient.id, { limit: 100, statusFilter: "mentions" });
  assert.ok(events.some((row) => row.idempotency_key === idempotencyKey),
    "mention is not reachable under the Mentions tab");
});

// ── 3. Emitters, end to end ─────────────────────────────────────────

await check("emitVersePostLiked writes, and unliking retracts the same row", async () => {
  const likerId = actor.id;
  const verseId = synthetic(1);
  writtenKeys.add(`verse_like_${likerId}_${verseId}`);

  const row = await inbox.emitVersePostLiked({
    likerId, likerUsername: actor.username,
    verseId, verseSlug: "pgproof-verse", verseName: "PgProof Verse",
    ownerUserId: recipient.id,
  });
  assert.ok(row?.id, "no row written");
  assert.equal(row.bucket, "content");
  assert.ok(row.message.includes("PgProof Verse"), "message must name the Verse post");
  assert.equal(row.nav_target?.route, "profile_verse", "the deep link must resolve to the owner's profile");
  assert.equal(Number(row.nav_target?.userId), Number(recipient.id),
    "without the owner id the deep link falls through to /main/feed");

  await inbox.emitVersePostUnliked({ likerId, verseId });
  const { data: after } = await supabase
    .from("inbox_events").select("status").eq("id", row.id).single();
  assert.equal(after.status, "dismissed", "an unlike must retract its notification");
});

await check("a self-like notifies nobody", async () => {
  const row = await inbox.emitVersePostLiked({
    likerId: recipient.id, likerUsername: recipient.username,
    verseId: synthetic(2), verseSlug: "pgproof-verse", verseName: "PgProof Verse",
    ownerUserId: recipient.id,
  });
  assert.equal(row, null, "liking your own Verse post must not notify you");
});

await check("a comment notifies the owner once, and a reply never double-posts", async () => {
  const verseId = synthetic(3);
  writtenKeys.add(`verse_comment_${actor.id}_${verseId}_${synthetic(11)}`);
  writtenKeys.add(`verse_reply_${actor.id}_${verseId}_${synthetic(12)}`);
  writtenKeys.add(`verse_comment_${actor.id}_${verseId}_${synthetic(12)}`);

  const shared = {
    commenterId: actor.id, commenterUsername: actor.username,
    verseId, verseSlug: "pgproof-verse", verseName: "PgProof Verse",
    ownerUserId: recipient.id,
  };

  const first = await inbox.emitVersePostCommented({
    ...shared, commentId: synthetic(11), commentBody: "a top level comment",
  });
  assert.deepEqual(first.map(Number), [Number(recipient.id)],
    "a top-level comment notifies the Verse owner");

  // Reply to the OWNER's own comment: the reply only, never reply + comment.
  const second = await inbox.emitVersePostCommented({
    ...shared, commentId: synthetic(12), parentCommentId: synthetic(11),
    parentCommentAuthorId: recipient.id, commentBody: "a reply to the owner",
  });
  assert.deepEqual(second.map(Number), [Number(recipient.id)],
    "replying to the owner's comment must post ONE card, not a reply plus a comment");
  const { data: dupes } = await supabase
    .from("inbox_events").select("id")
    .eq("idempotency_key", `verse_comment_${actor.id}_${verseId}_${synthetic(12)}`);
  assert.equal((dupes || []).length, 0, "the duplicate owner card was written anyway");
});

await check("mentions resolve mixed-case handles and skip whoever was already told", async () => {
  // The live proof of the resolver bug: usernames keep their own casing and
  // the previous resolver matched exact lowercase, so these never resolved.
  const { data: mixed } = await supabase.from("rora").select("id, username").limit(60);
  const mixedCase = (mixed || []).find(
    (row) => row.username && row.username !== row.username.toLowerCase()
      && Number(row.id) !== Number(actor.id)
  );
  assert.ok(mixedCase, "no mixed-case account to test against");

  const resolved = await resolveUsernames([mixedCase.username.toLowerCase()]);
  assert.equal(resolved.length, 1, `@${mixedCase.username} did not resolve from a lowercase handle`);
  assert.equal(resolved[0].username, mixedCase.username, "the canonical casing must come back");

  const verseId = synthetic(4);
  writtenKeys.add(`mention_${actor.id}_${mixedCase.id}_verse_${verseId}_${synthetic(13)}`);
  const notified = await inbox.emitMentionsFromText({
    text: `hey @${mixedCase.username.toLowerCase()} look at this`,
    mentionerId: actor.id, mentionerUsername: actor.username,
    verseId, verseSlug: "pgproof-verse", verseName: "PgProof Verse",
    verseOwnerUserId: recipient.id, commentId: synthetic(13),
  });
  assert.deepEqual(notified.map(Number), [Number(mixedCase.id)],
    "the mixed-case mention was not delivered");

  // The same text, with that person already notified by the comment event.
  const skipped = await inbox.emitMentionsFromText({
    text: `hey @${mixedCase.username.toLowerCase()} look at this`,
    mentionerId: actor.id, mentionerUsername: actor.username,
    skipUserIds: [mixedCase.id],
    verseId, verseSlug: "pgproof-verse", verseName: "PgProof Verse",
    verseOwnerUserId: recipient.id, commentId: synthetic(14),
  });
  assert.deepEqual(skipped, [], "a mention must not duplicate a card the same write already sent");
});

await check("a mention of yourself notifies nobody", async () => {
  const notified = await inbox.emitMentionsFromText({
    text: `talking to @${actor.username} again`,
    mentionerId: actor.id, mentionerUsername: actor.username,
    verseId: synthetic(5), verseSlug: "pgproof-verse", verseName: "PgProof Verse",
    verseOwnerUserId: recipient.id, commentId: synthetic(15),
  });
  assert.deepEqual(notified, [], "self-mentions must be dropped");
});

await check("verse_join_requests enforces one open ask per person per Verse", async () => {
  // A DIFFERENT Verse per process. This test asserts the partial unique index
  // on (verse_id, requester_user_id) WHERE status='pending', so two concurrent
  // runs against the same Verse would each see the other's pending row and the
  // loser would fail its own first insert — a real constraint reported as a
  // spurious failure. Spreading runs across Verses keeps them disjoint.
  const { data: candidates } = await supabase
    .from("verses").select("verse_id").eq("status", "active")
    .order("verse_id", { ascending: true }).limit(24);
  assert.ok(candidates?.length, "no active Verse to test against");
  const verse = candidates[RUN % candidates.length];

  const joinRequestModel = await import("../roraArch/models/verseJoinRequestModel.js");
  const first = await joinRequestModel.createJoinRequest({
    verseId: verse.verse_id, requesterUserId: actor.id, message: "pgproof ask",
  });
  let second = null;
  try {
    await assert.rejects(
      () => joinRequestModel.createJoinRequest({
        verseId: verse.verse_id, requesterUserId: actor.id,
      }),
      (err) => String(err.code) === "23505",
      "a second pending ask must be refused by the partial unique index"
    );

    // A decided row frees the slot, so a decline never permanently bars a re-ask.
    const declined = await joinRequestModel.decideRequest(first.id, {
      status: "declined", decidedByUserId: actor.id,
    });
    assert.equal(declined.status, "declined");
    assert.equal(
      await joinRequestModel.decideRequest(first.id, { status: "approved", decidedByUserId: actor.id }),
      null,
      "deciding an already-decided request must return null, not decide it twice"
    );

    second = await joinRequestModel.createJoinRequest({
      verseId: verse.verse_id, requesterUserId: actor.id,
    });
    assert.ok(second?.id, "a re-ask after a decline must be allowed");
  } finally {
    // Assert the cleanup. A silent no-op here is not hypothetical: the table
    // shipped with no DELETE grant, so the first run of this test left its
    // rows behind and said nothing.
    const ids = [first.id, second?.id].filter(Boolean);
    const { data: removed, error: removeError } = await supabase
      .from("verse_join_requests").delete().in("id", ids).select("id");
    if (removeError) throw removeError;
    assert.equal((removed || []).length, ids.length,
      "join-request cleanup removed nothing — check the DELETE grant");
  }
});

await check("the Messages badge matches SQL ground truth for DM and Look Into", async () => {
  // The badge is two independent counters summed. Both are folded in JS from
  // read positions, so both are checked against the same count computed by
  // the database — including the `last_read_at IS NULL` case, where "never
  // read" must mean "every message counts", not "no floor, so zero".
  const messagingModel = await import("../roraArch/models/messagingModel.js");
  const { countUnreadLookInto } = await import("../roraArch/services/lookIntoService.js");

  // ── DM ground truth, folded from main_message_participants + main_messages
  const [{ data: participants }, { data: mainMessages }] = await Promise.all([
    supabase.from("main_message_participants").select("thread_id, user_id, last_read_at"),
    supabase.from("main_messages").select("thread_id, sender_id, created_at"),
  ]);
  const dmExpected = new Map();
  for (const p of participants || []) {
    let count = 0;
    for (const m of mainMessages || []) {
      if (String(m.thread_id) !== String(p.thread_id)) continue;
      if (Number(m.sender_id) === Number(p.user_id)) continue;
      if (p.last_read_at && !(m.created_at > p.last_read_at)) continue;
      count += 1;
    }
    dmExpected.set(Number(p.user_id), (dmExpected.get(Number(p.user_id)) || 0) + count);
  }

  // ── Look Into ground truth, folded from dm_members + dm_messages
  const [{ data: subs }, { data: dmMembers }, { data: verseMessages }] = await Promise.all([
    supabase.from("verse_sub_accounts").select("id, user_id"),
    supabase.from("dm_members").select("thread_id, subaccount_id, last_read_at"),
    supabase.from("dm_messages").select("thread_id, sender_subaccount_id, created_at"),
  ]);
  const userOfSub = new Map((subs || []).map((row) => [Number(row.id), Number(row.user_id)]));
  const lookIntoExpected = new Map();
  for (const membership of dmMembers || []) {
    const owner = userOfSub.get(Number(membership.subaccount_id));
    if (owner == null) continue;
    let count = 0;
    for (const m of verseMessages || []) {
      if (String(m.thread_id) !== String(membership.thread_id)) continue;
      if (Number(m.sender_subaccount_id) === Number(membership.subaccount_id)) continue;
      if (membership.last_read_at && !(m.created_at > membership.last_read_at)) continue;
      count += 1;
    }
    lookIntoExpected.set(owner, (lookIntoExpected.get(owner) || 0) + count);
  }

  // A run against an empty dataset would pass trivially. Require real signal.
  const nonZero = [...dmExpected.values(), ...lookIntoExpected.values()].filter((n) => n > 0);
  assert.ok(nonZero.length > 0, "no unread messages exist to verify against");

  const users = new Set([...dmExpected.keys(), ...lookIntoExpected.keys()]);
  for (const userId of users) {
    assert.equal(
      await messagingModel.countUnreadThreads(userId),
      dmExpected.get(userId) || 0,
      `DM unread mismatch for user ${userId}`
    );
    assert.equal(
      await countUnreadLookInto(userId),
      lookIntoExpected.get(userId) || 0,
      `Look Into unread mismatch for user ${userId}`
    );
  }
});

await check("your OWN messages never count as unread to you", async () => {
  // The rule: a fold that forgets `sender_id !== userId` counts your own
  // messages as unread to you. Normal data cannot expose it — sending
  // auto-marks the sender read, so every unread message happens to be from
  // someone else and the buggy fold is right by luck.
  //
  // This builds its OWN thread to force the condition. The previous version
  // rolled a REAL participant's `last_read_at` back to 2000-01-01 and restored
  // it in `finally` — which does not run if the process is killed, and did
  // not: it left a live user showing a phantom unread badge. A test that
  // points at production must not need its cleanup to be lucky.
  const messagingModel = await import("../roraArch/models/messagingModel.js");

  const { data: thread, error: threadError } = await supabase
    .from("main_message_threads")
    // `kind` is CHECK-constrained to 'dm' | 'group' — not 'direct'.
    .insert({ kind: "dm", title: `pgproof-${process.pid}`, meta: {} })
    .select("id").single();
  if (threadError) throw threadError;

  const cleanup = async () => {
    await supabase.from("main_messages").delete().eq("thread_id", thread.id);
    await supabase.from("main_message_participants").delete().eq("thread_id", thread.id);
    await supabase.from("main_message_threads").delete().eq("id", thread.id);
  };

  try {
    // `last_read_at` is NOT NULL on this table, so "never read" is expressed
    // as an epoch timestamp rather than null — behind everything below.
    const readFloor = "2000-01-01T00:00:00.000Z";
    await supabase.from("main_message_participants").insert([
      { thread_id: thread.id, user_id: recipient.id, last_read_at: readFloor },
      { thread_id: thread.id, user_id: actor.id,     last_read_at: readFloor },
    ]);

    // Two of the recipient's OWN messages, one from the other party.
    await supabase.from("main_messages").insert([
      { thread_id: thread.id, sender_id: recipient.id, body: "mine 1" },
      { thread_id: thread.id, sender_id: recipient.id, body: "mine 2" },
      { thread_id: thread.id, sender_id: actor.id,     body: "theirs" },
    ]);

    // Truth for THIS thread is 1: only the other party's message is unread.
    // A fold missing the sender check would answer 3.
    const before = await messagingModel.countUnreadThreads(recipient.id);
    assert.ok(
      before >= 1,
      "the seeded thread should contribute at least one unread message"
    );

    // Isolate this thread's contribution by marking it fully read and
    // measuring the drop — exact regardless of what else the user has.
    await supabase.from("main_message_participants")
      .update({ last_read_at: new Date(Date.now() + 60_000).toISOString() })
      .eq("thread_id", thread.id).eq("user_id", recipient.id);
    const after = await messagingModel.countUnreadThreads(recipient.id);

    assert.equal(
      before - after, 1,
      `thread contributed ${before - after} unread, expected 1 — `
      + "the recipient's own 2 messages are being counted as unread to them"
    );
  } finally {
    await cleanup();
    // Assert the cleanup, rather than trusting it. This test creates rows in
    // production tables; leaving them behind is the failure mode that bit us.
    const { count } = await supabase
      .from("main_message_threads")
      .select("id", { count: "exact", head: true })
      .eq("id", thread.id);
    assert.equal(count, 0, `pgproof thread ${thread.id} was not cleaned up`);
  }
});

await check("the unread count includes actionable rows", async () => {
  // Asserts the specific row is counted, not a global before/after delta.
  // The delta form was exact only when nothing else wrote to this recipient
  // concurrently — including another copy of this very proof — so it reported
  // a correct badge as a failure.
  const before = await inboxModel.getUnreadCount(recipient.id);
  const idempotencyKey = key("unread_actionable");
  const row = await inboxModel.createInboxEvent({
    userId: recipient.id, actorId: actor.id,
    eventType: "verse_join_requested", status: "actionable",
    message: "pgproof unread", idempotencyKey,
  });

  const after = await inboxModel.getUnreadCount(recipient.id);
  assert.equal(after, before + 1, `badge did not rise by exactly one: ${before} -> ${after}`);

  // "unread" must mean unread OR actionable — an actionable card the user has
  // not answered is exactly what the badge exists to advertise.
  const { events } = await inboxModel.getInboxEvents(recipient.id, {
    limit: 100, statusFilter: "unread",
  });
  assert.ok(
    events.some((event) => Number(event.id) === Number(row.id)),
    "an actionable row must be reachable through the unread filter"
  );
});

// ── Report ──────────────────────────────────────────────────────────

await cleanup();

let failed = 0;
for (const result of results) {
  if (result.ok) console.log(`  PASS  ${result.name}`);
  else { failed += 1; console.log(`  FAIL  ${result.name}\n        ${result.message}`); }
}
console.log(`\n${results.length - failed}/${results.length} live checks passed`);
process.exit(failed > 0 ? 1 : 0);
