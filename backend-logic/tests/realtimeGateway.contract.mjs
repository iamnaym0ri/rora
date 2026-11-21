// RORA REALTIME GATEWAY — CONTRACT
// ============================================================================
// Pure. No database, no network, no Supabase. Every failure is a statement about
// the code rather than about the environment.
//
// The live half is `tests/realtimeGateway.liveproof.mjs`, which drives the real
// SSE routes over real HTTP with the real session middleware and the real domain
// authorities. What is proven there is not repeated here:
//
//   here   the topic grammar, the fan-out safety rules, every bound, the
//          emitters' refusal to throw, and the absence of Supabase from the
//          public contract
//   there  connect, subscribe, refuse, deliver, drop, revoke, reconnect and
//          drain, as they appear on the wire
//
// Two claims carry this phase, and both are tested rather than asserted:
//
//   1. THERE IS NO `subscribe(table, filter)`. A client names a semantic topic
//      whose parameters are identities it already holds.
//   2. A SELF-SCOPED TOPIC IS NEVER BROADCAST. `inbox` is one string shared by
//      every signed-in account, so an inbox event without a named recipient must
//      reach nobody rather than everybody.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");

process.env.SUPABASE_URL = "https://storage.example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
process.env.SESSION_SECRET = "realtime-contract-test-secret";
process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;

const contract = await import("../realtimeArch/realtimeContract.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const topics = await import("../realtimeArch/realtimeTopics.js");
const emit = await import("../realtimeArch/realtimeEmit.js");

const {
  EVENT, FRAME, POST_PUBLICATION_STATE, POST_SURFACE, SUB_ERROR, TOPIC, buildTopic, parseTopic, realtimeEnabled, realtimeLimits,
} = contract;

let passed = 0;
const failures = [];

function check(label, fn) {
  try { fn(); passed += 1; }
  catch (error) { failures.push(`${label} — ${error?.message || error}`); }
}

async function checkAsync(label, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${label} — ${error?.message || error}`); }
}

function source(relative) {
  return readFileSync(resolve(REPO, relative), "utf8");
}

// Source with comments removed.
//
// A "this file must not mention X" assertion has to read CODE, not prose —
// these files explain at length why they do not do the thing, and naming it in
// a comment is the explanation working, not the rule breaking.
function code(relative) {
  return source(relative)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.replace(/(^|\s)\/\/.*$/, "$1"))
    .join("\n");
}

function fakeConnection(userId) {
  const written = [];
  const opened = hub.openConnection({
    userId,
    write: (frame, data) => { written.push([frame, data]); return true; },
    close: () => {},
  });
  return { ...opened, written };
}

// ─────────────────────────────────────────────────────────────────────────────
// §1 Topic grammar
// ─────────────────────────────────────────────────────────────────────────────

check("§1.1 every semantic topic round-trips through build and parse", () => {
  const cases = [
    [TOPIC.INBOX, []],
    [TOPIC.MESSAGES_UNREAD, []],
    [TOPIC.PROFILE_ACTIVITY, []],
    [TOPIC.MESSAGES_THREAD, ["1042"]],
    [TOPIC.LOOKINTO_THREAD, ["3f0c9e1a-0000-4000-8000-000000000000"]],
    [TOPIC.VERSE_CONFIG, ["214"]],
    [TOPIC.VERSE_CHAT, ["214", "room-9"]],
    [TOPIC.VERSE_PRESENCE, ["214", "chan-7"]],
    [TOPIC.POSTS_PUBLICATION, []],
    [TOPIC.VERSE_FEED, ["214"]],
    [TOPIC.MESSAGES_TYPING, ["1042"]],   // List 01 S2
  ];
  for (const [flow, params] of cases) {
    const built = buildTopic(flow, ...params);
    assert.ok(built, `buildTopic(${flow})`);
    const parsed = parseTopic(built);
    assert.equal(parsed.flow, flow);
    assert.deepEqual(parsed.params, params);
  }
});

check("§1.2 a wrong parameter count is refused in both directions", () => {
  assert.equal(buildTopic(TOPIC.MESSAGES_THREAD), null);
  assert.equal(buildTopic(TOPIC.INBOX, "42"), null);
  assert.equal(buildTopic(TOPIC.VERSE_CHAT, "214"), null);
  assert.equal(parseTopic("inbox:42"), null, "a self-scoped topic takes no parameter");
  assert.equal(parseTopic("messages.thread"), null);
  assert.equal(parseTopic("verse.chat:214"), null);
  assert.equal(parseTopic("verse.chat:214:room-9:extra"), null);
  assert.equal(buildTopic(TOPIC.POSTS_PUBLICATION, "42"), null);
  assert.equal(buildTopic(TOPIC.VERSE_FEED), null);
  assert.equal(parseTopic("posts.publication:42"), null, "the poster's topic takes no parameter");
  assert.equal(parseTopic("verse.feed"), null);
  assert.equal(parseTopic("verse.feed:214:room-9"), null);
});

check("§1.3 an unknown flow is refused — the vocabulary is closed", () => {
  for (const value of [
    "main_messages", "public.main_messages", "verse_chat_messages", "inbox_events",
    "*", "", "  ", null, undefined, "unknown.flow", "INBOX",
  ]) {
    assert.equal(parseTopic(value), null, `refused: ${String(value)}`);
  }
});

check("§1.4 a topic cannot smuggle a filter, a path or a payload", () => {
  for (const value of [
    "messages.thread:1 or 1=1",
    "messages.thread:thread_id=eq.5",
    "messages.thread:../../etc/passwd",
    "messages.thread:<script>",
    "messages.thread:a\nb",
    "messages.thread:a b",
    "messages.thread:{\"x\":1}",
    `messages.thread:${"a".repeat(200)}`,
    `${"x".repeat(400)}`,
  ]) {
    assert.equal(parseTopic(value), null, `refused: ${value.slice(0, 40)}`);
  }
});

check("§1.5 the public vocabulary contains no table name and no Supabase identity", () => {
  const src = source("backend-logic/realtimeArch/realtimeContract.js");
  const vocabulary = JSON.stringify({ TOPIC, EVENT, FRAME });
  for (const leak of [
    "main_messages", "dm_messages", "inbox_events", "message_unread_signals",
    "verse_chat_messages", "verse_chat_presence", "friend_activity_events",
    "connector_activity", "user_verse_activity_events",
    "rora_posts", "moderation_subject_state", "post_publication_events", "visibility_state", "decision_state",
    "postgres_changes", "supabase", "anon",
  ]) {
    assert.equal(vocabulary.toLowerCase().includes(leak), false, `vocabulary leaked ${leak}`);
  }
  // The file may DISCUSS Supabase in prose; it must not import or require it.
  assert.equal(/from ["']@supabase/.test(src), false, "the contract must not import Supabase");
});

check("§1.6 self-scoped topics are identified, and parameterized ones are not", () => {
  assert.equal(topics.isSelfScopedTopic("inbox"), true);
  assert.equal(topics.isSelfScopedTopic("messages.unread"), true);
  assert.equal(topics.isSelfScopedTopic("profile.activity"), true);
  assert.equal(topics.isSelfScopedTopic("posts.publication"), true);
  assert.equal(topics.isSelfScopedTopic("verse.feed:214"), false);
  assert.equal(topics.isSelfScopedTopic("messages.thread:5"), false);
  assert.equal(topics.isSelfScopedTopic("verse.chat:1:room-2"), false);
  assert.equal(topics.isSelfScopedTopic("nonsense"), false);
});

check("§1.7 a Verse chat scope key names WHICH coordinate it is", () => {
  assert.equal(topics.verseChatScopeKey({ roomId: 9 }), "room-9");
  assert.equal(topics.verseChatScopeKey({ channelId: 7 }), "chan-7");
  // A channel wins when both are supplied, matching the authority's own
  // `requireChannel` preference — guessing is how a room id gets checked as a
  // channel id.
  assert.equal(topics.verseChatScopeKey({ roomId: 9, channelId: 7 }), "chan-7");
  assert.equal(topics.verseChatScopeKey({}), null);
  assert.equal(topics.__test.parseScopeKey("room-9").roomId, 9);
  assert.equal(topics.__test.parseScopeKey("chan-7").channelId, 7);
  for (const bad of ["9", "room9", "room-", "room-abc", "../room-9", "room-9;drop"]) {
    assert.equal(topics.__test.parseScopeKey(bad), null, bad);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// §2 Fan-out safety
// ─────────────────────────────────────────────────────────────────────────────

await checkAsync("§2.1 a self-scoped event reaches ONLY the named account", async () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  const bob = fakeConnection(2);
  await hub.setSubscriptions(alice.connection.id, ["inbox"]);
  await hub.setSubscriptions(bob.connection.id, ["inbox"]);

  hub.publishLocal({ topic: "inbox", event: EVENT.INBOX_CHANGED, audienceUserId: 1 });

  const aliceEvents = alice.written.filter(([f]) => f === FRAME.EVENT);
  const bobEvents = bob.written.filter(([f]) => f === FRAME.EVENT);
  assert.equal(aliceEvents.length, 1, "the named account received it");
  assert.equal(bobEvents.length, 0, "the other account did NOT");
  hub.__test.reset();
});

await checkAsync("§2.2 a self-scoped event with NO named account reaches nobody", async () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  const bob = fakeConnection(2);
  await hub.setSubscriptions(alice.connection.id, ["inbox"]);
  await hub.setSubscriptions(bob.connection.id, ["inbox"]);

  // The bug this refuses: `inbox` is one string shared by every signed-in
  // account. Broadcasting it would hand everybody everybody else's doorbell.
  const delivered = hub.publishLocal({ topic: "inbox", event: EVENT.INBOX_CHANGED });

  assert.equal(delivered, 0);
  assert.equal(alice.written.filter(([f]) => f === FRAME.EVENT).length, 0);
  assert.equal(bob.written.filter(([f]) => f === FRAME.EVENT).length, 0);
  hub.__test.reset();
});

await checkAsync("§2.3 a shared topic reaches every subscriber, and only subscribers", async () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  const bob = fakeConnection(2);
  const carol = fakeConnection(3);
  // The authorizer is bypassed here on purpose: this case is about fan-out, and
  // authorization is proven live against real domain authorities.
  await hub.setSubscriptions(alice.connection.id, []);
  alice.connection.topics.add("verse.chat:1:room-2");
  hub.__test.byTopic.set("verse.chat:1:room-2", new Set([alice.connection.id, bob.connection.id]));
  bob.connection.topics.add("verse.chat:1:room-2");

  const delivered = hub.publishLocal({ topic: "verse.chat:1:room-2", event: EVENT.VERSE_CHAT_CHANGED });
  assert.equal(delivered, 2);
  assert.equal(carol.written.filter(([f]) => f === FRAME.EVENT).length, 0);
  hub.__test.reset();
});

await checkAsync("§2.4 a poster's publication event reaches ONLY the poster, and never without one", async () => {
  hub.__test.reset();
  const poster = fakeConnection(28);
  const other = fakeConnection(30);
  await hub.setSubscriptions(poster.connection.id, ["posts.publication"]);
  await hub.setSubscriptions(other.connection.id, ["posts.publication"]);
  assert.equal(poster.connection.topics.has("posts.publication"), true, "any signed-in account may hold its own topic");

  emit.emitPostPublicationChanged({ userId: 28, postId: 9001, verseId: 214, surface: POST_SURFACE.SHOWCASE_WORK, state: POST_PUBLICATION_STATE.PUBLISHED });
  assert.equal(poster.written.filter(([f]) => f === FRAME.EVENT).length, 1);
  assert.equal(other.written.filter(([f]) => f === FRAME.EVENT).length, 0, "another account never hears of the post");

  assert.equal(hub.publishLocal({ topic: "posts.publication", event: EVENT.POSTS_PUBLICATION_CHANGED }), 0,
    "a self-scoped publication event with no audience is refused, not broadcast");
  hub.__test.reset();
});

// ─────────────────────────────────────────────────────────────────────────────
// §3 Bounds — an abandoned or hostile client costs a fixed amount
// ─────────────────────────────────────────────────────────────────────────────

check("§3.1 every bound exists and is clamped into a sane range", () => {
  const limits = realtimeLimits();
  for (const key of [
    "maxTopicsPerConnection", "maxConnectionsPerUser", "maxConnections",
    "maxQueuedFrames", "heartbeatSeconds", "maxConnectionSeconds",
  ]) {
    assert.ok(Number.isFinite(limits[key]) && limits[key] > 0, `${key} is bounded`);
  }
  const saved = process.env.RORA_REALTIME_MAX_TOPICS;
  process.env.RORA_REALTIME_MAX_TOPICS = "999999";
  assert.ok(realtimeLimits().maxTopicsPerConnection <= 512, "an absurd override is clamped");
  process.env.RORA_REALTIME_MAX_TOPICS = "-5";
  assert.ok(realtimeLimits().maxTopicsPerConnection >= 4, "a nonsense override is clamped");
  if (saved === undefined) delete process.env.RORA_REALTIME_MAX_TOPICS;
  else process.env.RORA_REALTIME_MAX_TOPICS = saved;
});

await checkAsync("§3.2 a subscription flood is refused rather than absorbed", async () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  const limits = realtimeLimits();
  const flood = Array.from({ length: limits.maxTopicsPerConnection + 1 }, (_, i) => `messages.thread:${i}`);
  const result = await hub.setSubscriptions(alice.connection.id, flood);
  assert.equal(result.ok, false);
  assert.equal(result.code, SUB_ERROR.LIMIT_EXCEEDED);
  assert.equal(alice.connection.topics.size, 0, "nothing was partially applied");
  hub.__test.reset();
});

check("§3.3 a slow client's backlog is DROPPED and replaced by one resync", () => {
  hub.__test.reset();
  const limits = realtimeLimits();
  // A connection whose socket never accepts a write is exactly a stalled reader.
  const opened = hub.openConnection({ userId: 1, write: () => false, close: () => {} });
  opened.connection.topics.add("verse.chat:1:room-2");
  hub.__test.byTopic.set("verse.chat:1:room-2", new Set([opened.connection.id]));

  for (let i = 0; i < limits.maxQueuedFrames + 50; i += 1) {
    hub.publishLocal({ topic: "verse.chat:1:room-2", event: EVENT.VERSE_CHAT_CHANGED });
  }

  // The queue never grows past the bound, and what survives is the instruction
  // to reread — which is correct precisely because this flow is a doorbell.
  assert.ok(opened.connection.queue.length <= limits.maxQueuedFrames + 1,
    `queue grew to ${opened.connection.queue.length}`);
  assert.ok(hub.__test.counters.eventsDropped > 0, "drops were counted, not hidden");
  assert.ok(hub.__test.counters.resyncsSent > 0, "and a resync was queued in their place");
  hub.__test.reset();
});

await checkAsync("§3.4 a ninth stream for one account displaces the oldest, not the newest", async () => {
  hub.__test.reset();
  const limits = realtimeLimits();
  const first = fakeConnection(1);
  for (let i = 1; i < limits.maxConnectionsPerUser; i += 1) fakeConnection(1);
  assert.equal(hub.__test.byUser.get(1).size, limits.maxConnectionsPerUser);

  fakeConnection(1);
  assert.equal(hub.__test.byUser.get(1).size, limits.maxConnectionsPerUser, "the cap holds");
  assert.equal(hub.getConnection(first.connection.id), null, "the abandoned tab lost it");
  hub.__test.reset();
});

await checkAsync("§3.5 closing a connection releases every index it appears in", async () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  alice.connection.topics.add("verse.chat:1:room-2");
  hub.__test.byTopic.set("verse.chat:1:room-2", new Set([alice.connection.id]));

  hub.closeConnection(alice.connection.id, "test");
  assert.equal(hub.__test.connections.size, 0);
  assert.equal(hub.__test.byUser.size, 0);
  assert.equal(hub.__test.byTopic.size, 0, "no orphaned subscription survives");
  hub.__test.reset();
});

await checkAsync("§3.6 dropping a topic from the set actually stops its delivery", async () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  await hub.setSubscriptions(alice.connection.id, ["inbox", "messages.unread"]);
  assert.equal(alice.connection.topics.size, 2);

  await hub.setSubscriptions(alice.connection.id, ["inbox"]);
  assert.equal(alice.connection.topics.has("messages.unread"), false);
  assert.equal(hub.__test.byTopic.has("messages.unread"), false);
  hub.__test.reset();
});

// ─────────────────────────────────────────────────────────────────────────────
// §4 Emitters
// ─────────────────────────────────────────────────────────────────────────────

check("§4.1 no emitter throws, whatever it is handed", () => {
  hub.__test.reset();
  const calls = [
    () => emit.emitInboxChanged(null),
    () => emit.emitInboxChanged(undefined),
    () => emit.emitMessagesUnreadChanged(null),
    () => emit.emitMessagesUnreadChanged([null, undefined, 0]),
    () => emit.emitMainThreadMessage({}),
    () => emit.emitMainThreadMessage({ threadId: "1", row: null }),
    () => emit.emitMainThreadMessage({ threadId: "../x", row: {} }),
    () => emit.emitLookIntoThreadChanged({}),
    () => emit.emitVerseConfigInvalidated({}),
    () => emit.emitVerseChatChanged({ verseId: 1 }),
    () => emit.emitVersePresenceChanged({}),
    () => emit.emitProfileActivityChanged(null),
    () => emit.emitPostPublicationChanged({}),
    () => emit.emitPostPublicationChanged({ userId: 1, postId: "1 or 1=1", surface: "main_post", state: "published" }),
    () => emit.emitPostPublicationChanged({ userId: 1, postId: 1, surface: "nonsense", state: "published" }),
    () => emit.emitPostPublicationChanged({ userId: 1, postId: 1, surface: "main_post", state: "approved" }),
    () => emit.emitVerseFeedChanged({}),
    () => emit.emitVerseFeedChanged({ verseId: "../x", postId: 1 }),
  ];
  for (const call of calls) assert.doesNotThrow(call);
  hub.__test.reset();
});

check("§4.2 an emitter is inert when the gateway is switched off", () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  alice.connection.topics.add("inbox");
  hub.__test.byTopic.set("inbox", new Set([alice.connection.id]));

  process.env.RORA_REALTIME_ENABLED = "0";
  assert.equal(realtimeEnabled(), false);
  assert.equal(emit.emitInboxChanged(1), 0, "nothing is delivered while disabled");
  process.env.RORA_REALTIME_ENABLED = "1";
  assert.equal(emit.emitInboxChanged(1), 1, "and delivery resumes when enabled");
  hub.__test.reset();
});

check("§4.3 the message contract carries no column name and no table name", () => {
  const shaped = emit.shapeThreadMessage({
    id: 7,
    thread_id: "t1",
    sender_id: 42,
    body: "hello",
    meta: { attachments: [{ url: "https://images.pexels.com/a.jpg" }] },
    attachments: null,
    created_at: "2026-08-30T00:00:00.000Z",
    edited_at: null,
  });
  assert.deepEqual(Object.keys(shaped).sort(),
    ["attachments", "body", "createdAt", "editedAt", "id", "meta", "senderId", "threadId"]);
  assert.equal(shaped.senderId, 42, "main_messages spells it sender_id");
  const serialized = JSON.stringify(shaped);
  for (const leak of ["sender_id", "thread_id", "created_at", "main_messages"]) {
    assert.equal(serialized.includes(leak), false, `leaked ${leak}`);
  }
  // A provider URL is left exactly as it was, by the media projection.
  assert.equal(shaped.meta.attachments[0].url, "https://images.pexels.com/a.jpg");
});

check("§4.4 config invalidation carries a revision and nothing else", () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  alice.connection.topics.add("verse.config:214");
  hub.__test.byTopic.set("verse.config:214", new Set([alice.connection.id]));

  emit.emitVerseConfigInvalidated({ verseId: 214, configRevision: 9 });
  const [, frame] = alice.written.find(([f]) => f === FRAME.EVENT);
  assert.deepEqual(Object.keys(frame.data), ["configRevision"]);
  assert.equal(frame.data.configRevision, 9);
  assert.equal(frame.event, EVENT.VERSE_CONFIG_INVALIDATED);
  hub.__test.reset();
});

check("§4.5 a content emit with an unusable row degrades to a doorbell", () => {
  hub.__test.reset();
  const alice = fakeConnection(1);
  alice.connection.topics.add("messages.thread:5");
  hub.__test.byTopic.set("messages.thread:5", new Set([alice.connection.id]));

  emit.emitMainThreadMessage({ threadId: "5", row: { body: "no id" } });
  const [, frame] = alice.written.find(([f]) => f === FRAME.EVENT);
  // Half a message would be misrendered; a doorbell is always correct.
  assert.equal(frame.event, EVENT.MESSAGES_THREAD_CHANGED);
  assert.equal(frame.data, undefined);
  hub.__test.reset();
});

check("§4.6 posts.publication.changed carries exactly the contract's fields (S5), ids as strings", () => {
  hub.__test.reset();
  const poster = fakeConnection(28);
  poster.connection.topics.add("posts.publication");
  hub.__test.byTopic.set("posts.publication", new Set([poster.connection.id]));

  emit.emitPostPublicationChanged({ userId: 28, postId: 9001, verseId: 214, surface: POST_SURFACE.READER_WORK, state: POST_PUBLICATION_STATE.REMOVED });
  emit.emitPostPublicationChanged({ userId: "28", postId: "9002", verseId: null, surface: POST_SURFACE.MAIN_POST, state: POST_PUBLICATION_STATE.HELD });
  const frames = poster.written.filter(([f]) => f === FRAME.EVENT).map(([, frame]) => frame);
  assert.equal(frames.length, 2);
  for (const frame of frames) {
    assert.equal(frame.topic, "posts.publication");
    assert.equal(frame.event, EVENT.POSTS_PUBLICATION_CHANGED);
    assert.deepEqual(Object.keys(frame.data).sort(), ["postId", "state", "surface", "verseId"]);
  }
  assert.deepEqual(frames[0].data, { postId: "9001", verseId: "214", surface: "reader_work", state: "removed" });
  assert.deepEqual(frames[1].data, { postId: "9002", verseId: null, surface: "main_post", state: "held" });

  // Refused, not guessed: an unknown state or surface, a malformed id, no poster.
  for (const bad of [
    { userId: 28, postId: 9003, surface: "main_post", state: "approved" },
    { userId: 28, postId: 9003, surface: "feed", state: "published" },
    { userId: 28, postId: "9003;", surface: "main_post", state: "published" },
    { userId: null, postId: 9003, surface: "main_post", state: "published" },
  ]) assert.equal(emit.emitPostPublicationChanged(bad), 0, JSON.stringify(bad));
  assert.equal(poster.written.filter(([f]) => f === FRAME.EVENT).length, 2);
  assert.deepEqual(Object.values(POST_SURFACE).sort(), ["main_post", "reader_work", "showcase_work", "verse_post"]);
  assert.deepEqual(Object.values(POST_PUBLICATION_STATE).sort(), ["held", "published", "removed"]);
  hub.__test.reset();
});

check("§4.7 verse.feed.changed is a published-only doorbell on the Verse's own topic", () => {
  hub.__test.reset();
  const member = fakeConnection(30);
  const elsewhere = fakeConnection(31);
  member.connection.topics.add("verse.feed:214");
  hub.__test.byTopic.set("verse.feed:214", new Set([member.connection.id]));
  elsewhere.connection.topics.add("verse.feed:215");
  hub.__test.byTopic.set("verse.feed:215", new Set([elsewhere.connection.id]));

  assert.equal(emit.emitVerseFeedChanged({ verseId: 214, postId: 9001 }), 1);
  const [, frame] = member.written.find(([f]) => f === FRAME.EVENT);
  assert.equal(frame.topic, "verse.feed:214");
  assert.equal(frame.event, EVENT.VERSE_FEED_CHANGED);
  assert.deepEqual(frame.data, { verseId: "214", postId: "9001", state: "published" });
  assert.equal(elsewhere.written.filter(([f]) => f === FRAME.EVENT).length, 0, "another Verse's members hear nothing");
  hub.__test.reset();
});

// ─────────────────────────────────────────────────────────────────────────────
// §5 Layering and posture
// ─────────────────────────────────────────────────────────────────────────────

check("§5.1 the transport holds no business authority of its own", () => {
  const hubCode = code("backend-logic/realtimeArch/realtimeHub.js");
  for (const token of ["membership", "canView", "isOwner", "verse_memberships", "requireOwner", "supabase"]) {
    assert.equal(hubCode.includes(token), false, `the hub must not reference ${token}`);
  }
  // It imports no domain module at all — it delegates.
  assert.equal(/from ["']\.\.\/(verseArch|roraArch|moderationArch)/.test(hubCode), false,
    "the hub must not import a domain module");
  assert.match(hubCode, /authorizeTopic\(/);
});

check("§5.2 authorization is re-run for the life of the connection", () => {
  const hubSrc = source("backend-logic/realtimeArch/realtimeHub.js");
  assert.match(hubSrc, /export async function sweepAuthority/);
  assert.match(hubSrc, /subscriptionsRevoked/);
  // An outage must not be read as a revocation, or a database blip becomes a
  // mass unsubscribe.
  assert.match(hubSrc, /verdict\.code === SUB_ERROR\.UNAVAILABLE\) continue/);
});

check("§5.3 every authorizer delegates to a domain authority", () => {
  const src = source("backend-logic/realtimeArch/realtimeTopics.js");
  for (const authority of [
    "getThreadForUser",                   // main_message_participants
    "getDmThreadMemberSubAccIds",         // dm_members
    "getInvalidationCapability",          // owner + capability + flag
    "createChannelHubChatAuthority",      // the chat chokepoint
    "fetchActiveMembership",              // verse.feed: the chokepoint's Verse-level membership test
    "normalizeChannelHubRole",
  ]) {
    assert.ok(src.includes(authority), `missing delegation to ${authority}`);
  }
  // Every flow in the vocabulary has an authorizer; none is left implicitly open.
  for (const flow of Object.values(TOPIC)) {
    assert.ok(topics.__test.AUTHORIZERS[flow], `no authorizer for ${flow}`);
  }
});

check("§5.4 the browser contract needs no Supabase credential or hostname", () => {
  for (const file of [
    "backend-logic/realtimeArch/realtimeContract.js",
    "backend-logic/realtimeArch/realtimeRoutes.js",
    "rora-frontend/src/main/lib/roraRealtimeClient.js",
    "rora-frontend/src/main/lib/roraRealtimeAdapter.js",
  ]) {
    const src = source(file);
    for (const leak of ["VITE_SUPABASE", "anon_key", "ANON_KEY", "supabase.co", "SUPABASE_JWT_SECRET"]) {
      assert.equal(src.includes(leak), false, `${file} references ${leak}`);
    }
  }
});

check("§5.5 the transport is SSE on ordinary routes, so the middleware stack applies", () => {
  const routes = source("backend-logic/realtimeArch/realtimeRoutes.js");
  assert.match(routes, /text\/event-stream/);
  assert.match(routes, /requireAuth/, "the session is the credential");
  // A WebSocket upgrade would have bypassed helmet, CORS, CSRF, sessionTimeout
  // and emergency containment. Nothing here does.
  const server = code("backend-logic/server.js");
  assert.equal(/\.on\(\s*["']upgrade["']/.test(server), false, "no upgrade handler exists");
  assert.equal(code("backend-logic/realtimeArch/realtimeRoutes.js").includes("WebSocket"), false);
  // Proxies buffer responses by default; both opt-outs must be present or the
  // stream is silently swallowed.
  assert.match(routes, /X-Accel-Buffering/);
  assert.match(routes, /no-transform/);
});

check("§5.6 a deploy drains the streams, because server.close() cannot", () => {
  const server = source("backend-logic/server.js");
  assert.match(server, /drainRealtime\(/);
  const hubSrc = source("backend-logic/realtimeArch/realtimeHub.js");
  assert.match(hubSrc, /export function drainAll/);
  // Clients are told to reread on the way out rather than silently losing the gap.
  const drain = hubSrc.slice(hubSrc.indexOf("export function drainAll"));
  assert.match(drain, /FRAME\.RESYNC/);
});

check("§5.7 the bus degrades to single-instance rather than failing", () => {
  const bus = code("backend-logic/realtimeArch/realtimeBus.js");
  // Local delivery must not depend on Redis being up.
  const emitFn = bus.slice(bus.indexOf("export function emit("));
  assert.ok(emitFn.indexOf("publishLocal(") < emitFn.indexOf("publisher"),
    "local delivery happens before, and independently of, the cross-instance hop");
  assert.match(bus, /multiInstance/, "health reports which mode it is in");
  // It must not borrow the rate limiter's client: a SUBSCRIBEd ioredis
  // connection can no longer serve INCR/EXPIRE.
  assert.equal(bus.includes("from \"../shared/rateLimit.js\""), false);
});

check("§5.8 the emitters are fire-and-forget at every call site", () => {
  // A write path must never fail because a notification could not be delivered.
  for (const [file, fn] of [
    ["backend-logic/roraArch/models/inboxModel.js", "emitInboxChanged"],
    ["backend-logic/roraArch/models/messageSignalModel.js", "emitMessagesUnreadChanged"],
    ["backend-logic/roraArch/models/messagingModel.js", "emitMainThreadMessage"],
    ["backend-logic/verseArch/verseModel.js", "emitLookIntoThreadChanged"],
    ["backend-logic/verseArch/configCore/invalidationBroadcast.js", "emitVerseConfigInvalidated"],
    ["backend-logic/verseArch/channelHub/send/reliableSendService.js", "emitVerseChatChanged"],
    ["backend-logic/roraArch/services/postPublicationEvents.js", "emitPostPublicationChanged"],
    ["backend-logic/roraArch/services/postPublicationEvents.js", "emitVerseFeedChanged"],
    ["backend-logic/roraArch/services/messageTypingService.js", "emitMainThreadTyping"],   // List 01 S2
  ]) {
    const src = code(file);
    assert.ok(src.includes(fn), `${file} does not emit`);
    assert.equal(new RegExp(`await\\s+${fn}\\(`).test(src), false, `${file} awaits ${fn}`);
  }
});

check("§5.9 the publication events drainer runs in the API and is the only emitter of the two events (S5)", () => {
  const server = code("backend-logic/server.js");
  assert.match(server, /import \{ startPostPublicationEvents \} from "\.\/roraArch\/services\/postPublicationEvents\.js"/);
  assert.match(server, /startPostPublicationEvents\(\);/);
  const drainer = code("backend-logic/roraArch/services/postPublicationEvents.js");
  // Leased rows (FOR UPDATE SKIP LOCKED lives in the claim function), so several instances may drain.
  assert.match(drainer, /claim_post_publication_events_v1/);
  assert.match(drainer, /complete_post_publication_events_v1/);
  assert.match(drainer, /isMissingSchemaObject\(error\)/, "a schema without migration 63 backs off rather than failing");
});

// ─────────────────────────────────────────────────────────────────────────────

const total = passed + failures.length;
console.log(`\nRora Realtime Gateway contract — ${passed}/${total} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `\n  ✗ ${f}`).join(""));
  process.exit(1);
}
