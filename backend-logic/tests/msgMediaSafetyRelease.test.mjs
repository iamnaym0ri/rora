// Media safety (MSG) — no recipient effect while held; one logical delivery on
// release. Injected fakes only. Run: REDIS_URL= node --test tests/msgMediaSafetyRelease.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";

const { recoverDmNotifications, messageHeldFromRecipients } = await import("../pushArch/dmNotificationProducer.js");
const { drainReleaseOutbox, startMediaReleaseDrainer, RELEASE_OUTBOX_RPC, registerReleaseEffect } = await import("../roraArch/services/mediaReleaseDrainer.js");
const { dmEligibility } = await import("../pushArch/pushEligibility.js");
const capabilities = await import("../shared/schemaCapabilities.js");

/** A tiny table-backed PostgREST double: eq/neq/in filters, maybeSingle, rpc. */
function fakeDb(tables, rpcs = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      let rows = [...(tables[table] || [])];
      let single = false;
      const chain = {
        select() { return chain; },
        eq(k, v) { rows = rows.filter((r) => String(r[k]) === String(v)); return chain; },
        neq(k, v) { rows = rows.filter((r) => String(r[k]) !== String(v)); return chain; },
        in(k, vs) { rows = rows.filter((r) => vs.map(String).includes(String(r[k]))); return chain; },
        or() { return chain; },
        order() { return chain; },
        limit() { return chain; },
        maybeSingle() { single = true; return chain; },
        then(resolve, reject) { return Promise.resolve({ data: single ? rows[0] || null : rows, error: null }).then(resolve, reject); },
      };
      return chain;
    },
    async rpc(name, args) {
      calls.push([name, args]);
      const handler = rpcs[name];
      if (!handler) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
      return handler(args);
    },
  };
}

// The database writes its envelope into every held row (MEDIA_SAFETY 04).
const held = { id: 278, thread_id: 2, sender_id: 28, created_at: "2026-10-06T17:00:00.000Z", visible_at: null,
  meta: { mediaAdmission: { admissionId: "a-278", state: "checking" } } };
const released = { ...held, visible_at: "2026-10-06T17:00:09.000Z", meta: { mediaAdmission: { admissionId: "a-278", state: "released" } } };
// A row from before the delivery column (or without the 03 backfill): NULL, no envelope.
const legacy = { id: 270, thread_id: 2, sender_id: 28, created_at: "2026-10-01T09:00:00.000Z", visible_at: null, meta: {} };

function producerDb(message) {
  let job = { message_id: message.id };
  return fakeDb({
    main_messages: [message],
    main_message_threads: [{ id: 2, kind: "dm" }],
    main_message_participants: [{ thread_id: 2, user_id: 28 }, { thread_id: 2, user_id: 30 }],
  }, {
    claim_main_message_notifications_v1: async () => ({ data: job ? [job] : [], error: null }),
    finish_main_message_notification_v1: async () => { job = null; return { data: null, error: null }; },
  });
}

test("lead addendum: a held message produces no inbox event and no push through the producer, whatever the eligibility says", async () => {
  capabilities.__setSchemaCapability(capabilities.CAPABILITY_KEYS.mainVisibleAt, true);
  const emitted = [];
  const result = await recoverDmNotifications({
    messageId: held.id, db: producerDb(held),
    emit: async (event) => { emitted.push(event); },
    eligibility: async () => ({ ok: true }), // an old-shaped path that forgot to check
    visible: async () => true,
  });
  assert.equal(emitted.length, 0);
  assert.deepEqual({ claimed: result.claimed, emitted: result.emitted, held: result.held }, { claimed: 1, emitted: 0, held: 1 });

  // Held by moderation state alone (no visible_at column yet): still nothing.
  capabilities.__setSchemaCapability(capabilities.CAPABILITY_KEYS.mainVisibleAt, false);
  const emittedOld = [];
  const legacy = { id: 279, thread_id: 2, sender_id: 28, created_at: held.created_at };
  await recoverDmNotifications({ messageId: legacy.id, db: producerDb(legacy), emit: async (e) => { emittedOld.push(e); }, eligibility: async () => ({ ok: true }), visible: async () => false });
  assert.equal(emittedOld.length, 0);
  capabilities.__setSchemaCapability(null);
});

test("released: one inbox event per recipient seat, keyed dm:<message>:<seat>, stamped at delivery", async () => {
  capabilities.__setSchemaCapability(capabilities.CAPABILITY_KEYS.mainVisibleAt, true);
  const emitted = [];
  const result = await recoverDmNotifications({
    messageId: released.id, db: producerDb(released),
    emit: async (event) => { emitted.push(event); }, eligibility: async () => ({ ok: true }), visible: async () => true,
  });
  assert.equal(result.emitted, 1);
  assert.equal(emitted[0].idempotencyKey, "dm:278:30");
  assert.equal(emitted[0].userId, 30);
  assert.equal(emitted[0].createdAt, released.visible_at, "the event belongs to the delivery time");
  assert.equal(await messageHeldFromRecipients(released, { visible: async () => true }), false);
  assert.equal(await messageHeldFromRecipients(held, { visible: async () => true }), true);
  assert.equal(await messageHeldFromRecipients(legacy, { visible: async () => true }), false, "NULL without an envelope is a delivered pre-column row");
  capabilities.__setSchemaCapability(null);
});

test("push eligibility measures read and expiry from delivery, and denies a held message", async () => {
  capabilities.__setSchemaCapability(capabilities.CAPABILITY_KEYS.mainVisibleAt, true);
  const tables = (message, seat) => ({
    main_messages: [message],
    main_message_participants: [{ thread_id: 2, user_id: 28, joined_at: "2026-01-01T00:00:00Z" }, { thread_id: 2, user_id: 30, joined_at: "2026-01-01T00:00:00Z", ...seat }],
    user_blocks: [], rora: [], account_deletion_requests: [], moderation_subject_state: [],
  });
  const event = { target_id: 278, user_id: 30, actor_id: 28, nav_target: { threadId: "2" } };
  const now = Date.parse("2026-10-06T17:01:00Z");
  const heldVerdict = await dmEligibility(event, { db: fakeDb(tables(held, { last_read_at: null })), now });
  assert.deepEqual(heldVerdict, { suppress: true, reason: "message_unavailable" });
  // Read at 17:00:05 — after creation, before release: still unread → not "message_read".
  const readBetween = await dmEligibility(event, { db: fakeDb(tables(released, { last_read_at: "2026-10-06T17:00:05.000Z" })), now });
  assert.notEqual(readBetween.reason, "message_read");
  capabilities.__setSchemaCapability(null);
});

// ─── The outbox drainer ──────────────────────────────────────────────────────

// Mirrors MEDIA_SAFETY_2026-10-06_06_release_outbox.sql: claim leases rows,
// record_release_effect marks one effect in `effects`, complete/fail finish.
function outboxDb({ rows, messages = [released], dm = [], threads = [], subaccounts = [], admissions = [] }) {
  const finished = [];
  const store = new Map(rows.map((row) => [row.id, { delivery: "first_delivery", effects: {}, attempts: 0, ...row }]));
  let queue = rows.map((row) => row.id);
  const db = fakeDb({ main_messages: messages, dm_messages: dm, dm_threads: threads, verse_sub_accounts: subaccounts, media_admissions: admissions }, {
    [RELEASE_OUTBOX_RPC.claim]: async ({ p_limit }) => {
      const ids = queue.slice(0, p_limit); queue = queue.slice(p_limit);
      return { data: ids.map((id) => { const row = store.get(id); row.attempts += 1; return structuredClone(row); }), error: null };
    },
    [RELEASE_OUTBOX_RPC.recordEffect]: async ({ p_id, p_effect }) => { store.get(p_id).effects[p_effect] = "t"; return { data: true, error: null }; },
    [RELEASE_OUTBOX_RPC.complete]: async (args) => { finished.push({ ...args, outcome: "complete" }); return { data: true, error: null }; },
    [RELEASE_OUTBOX_RPC.fail]: async (args) => { finished.push({ ...args, outcome: "fail" }); return { data: true, error: null }; },
  });
  return { db, finished, store, requeue: (id) => queue.push(id) };
}

function recordingDeps(overrides = {}) {
  const effects = [];
  const deps = {
    subjectVisible: async () => true,
    reopenAllSeats: async (threadId, options) => { effects.push(["reopen", threadId, options.closedBefore]); },
    deliverReleasedMessage: async ({ threadId, messageId }) => { effects.push(["deliver", threadId, messageId]); },
    directRecipients: async () => [30, 31],
    lookIntoRecipients: async () => [40],
    filterRestrictorsOf: async () => [31],
    signalUnread: async ({ recipientUserIds, source, threadId }) => { effects.push(["signal", source, threadId, recipientUserIds]); },
    signalSources: async () => ({ DIRECT: "direct", LOOK_INTO: "look_into" }),
    touchDmThreadPreview: async (args) => { effects.push(["preview", args.threadId, args.lastMessageAt]); },
    getDmThreadMemberSubAccIds: async () => [500, 501],
    upsertDmMessageActivity: async (args) => { effects.push(["activity", args.recipientSubAccId, args.dedupeKey]); },
    readVerseSettings: async () => null,
    emitLookIntoThreadChanged: ({ threadId }) => { effects.push(["lookIntoDoorbell", threadId]); },
    emitMainThreadChanged: ({ threadId }) => { effects.push(["threadDoorbell", threadId]); },
    emitUpdatedProfile: (userId, fields) => { effects.push(["profile", userId, fields]); },
    ...overrides,
  };
  return { deps, effects };
}
const quietLog = { warn: () => {}, info: () => {}, error: () => {} };

test("M05.1 a released Main DM: seats reopen (closedBefore = send time), one delivery, restrictors silent, row finished", async () => {
  const { db, finished } = outboxDb({ rows: [{ id: 1, admission_id: "a1", subject_type: "main_dm_message", subject_id: "278", attempts: 1 }] });
  const { deps, effects } = recordingDeps();
  const result = await drainReleaseOutbox({ db, deps, owner: "o1", log: quietLog });
  assert.deepEqual(result, { claimed: 1, done: 1, failed: 0, skipped: 0 });
  assert.deepEqual(effects, [
    ["reopen", 2, released.created_at],
    ["deliver", 2, 278],
    ["signal", "direct", 2, [30]],
  ]);
  assert.deepEqual(finished, [{ p_id: 1, p_owner: "o1", outcome: "complete" }]);
});

test("M05.1 idempotent per admission: a failed effect leaves the row for the next lease; finished effects are not repeated", async () => {
  const row = { id: 2, admission_id: "a2", subject_type: "main_dm_message", subject_id: "278" };
  const box = outboxDb({ rows: [row] });
  let failOnce = true;
  const { deps, effects } = recordingDeps({ signalUnread: async () => { if (failOnce) { failOnce = false; throw Object.assign(new Error("db"), { code: "08006" }); } effects.push(["signal-ok"]); } });
  const first = await drainReleaseOutbox({ db: box.db, deps, owner: "o2", log: quietLog });
  assert.deepEqual({ done: first.done, failed: first.failed }, { done: 0, failed: 1 });
  assert.equal(box.finished[0].outcome, "fail");
  assert.equal(box.finished[0].p_error, "08006");
  assert.equal(box.finished[0].p_retry_seconds, 15);
  assert.deepEqual(Object.keys(box.store.get(2).effects), ["reopen_seats", "deliver"]);
  box.requeue(2);
  const second = await drainReleaseOutbox({ db: box.db, deps, owner: "o2b", log: quietLog });
  assert.equal(second.done, 1);
  // The retry resumes at the unfinished effect: seats and delivery ran once.
  assert.equal(effects.filter(([kind]) => kind === "reopen").length, 1);
  assert.equal(effects.filter(([kind]) => kind === "deliver").length, 1);
  assert.equal(effects.filter(([kind]) => kind === "signal-ok").length, 1);
  assert.deepEqual(Object.keys(box.store.get(2).effects), ["reopen_seats", "deliver", "signal_unread"]);
});

test("M05.1 a revision release (an edited, already-delivered message) only rings the thread", async () => {
  const box = outboxDb({ rows: [{ id: 11, subject_type: "main_dm_message", subject_id: "278", delivery: "revision" }] });
  const { deps, effects } = recordingDeps();
  await drainReleaseOutbox({ db: box.db, deps, owner: "o11", log: quietLog });
  assert.deepEqual(effects, [["threadDoorbell", 2]]);
});

test("M05.1 nothing is announced for a subject that is gone or held again", async () => {
  const box = outboxDb({ rows: [
    { id: 3, subject_type: "main_dm_message", subject_id: "999" },
    { id: 4, subject_type: "main_dm_message", subject_id: "278" },
  ], messages: [released] });
  const { deps, effects } = recordingDeps({ subjectVisible: async () => false });
  const result = await drainReleaseOutbox({ db: box.db, deps, owner: "o3", log: quietLog });
  assert.deepEqual(result, { claimed: 2, done: 2, failed: 0, skipped: 2 });
  assert.deepEqual(effects, []);
});

test("M05.1 a released Look Into message: preview moves forward only, activity is keyed, doorbell and signal ring once", async () => {
  const dm = [{ id: "m-1", thread_id: "t-1", sender_subaccount_id: 500, content: "look", created_at: "2026-10-06T17:00:00Z", visible_at: "2026-10-06T17:00:09Z" }];
  const newer = outboxDb({ rows: [{ id: 5, subject_type: "verse_dm_message", subject_id: "m-1" }], dm,
    threads: [{ id: "t-1", verse_type: "aesthetic_club", last_message_at: "2026-10-06T17:05:00Z" }], subaccounts: [{ id: 500, profiledata: { displayName: "Ana" } }] });
  const a = recordingDeps();
  await drainReleaseOutbox({ db: newer.db, deps: a.deps, owner: "o5", log: quietLog });
  assert.equal(a.effects.some(([kind]) => kind === "preview"), false, "a later message keeps the preview");
  assert.deepEqual(a.effects.filter(([kind]) => kind === "activity"), [["activity", 501, "aesthetic_club:dm:t-1:500"]]);
  assert.deepEqual(a.effects.filter(([kind]) => kind !== "activity"), [["lookIntoDoorbell", "t-1"], ["signal", "look_into", "t-1", [40]]]);
  const older = outboxDb({ rows: [{ id: 6, subject_type: "verse_dm_message", subject_id: "m-1" }], dm,
    threads: [{ id: "t-1", verse_type: "aesthetic_club", last_message_at: "2026-10-06T16:00:00Z" }], subaccounts: [] });
  const b = recordingDeps();
  await drainReleaseOutbox({ db: older.db, deps: b.deps, owner: "o6", log: quietLog });
  assert.deepEqual(b.effects[0], ["preview", "t-1", "2026-10-06T17:00:09Z"]);
});

test("M05.1 slots and unknown subject types: profile/group doorbells; an unregistered type is retried, not dropped", async () => {
  const box = outboxDb({ rows: [
    { id: 7, subject_type: "user_profile", subject_id: "28:profile_picture" },
    { id: 8, subject_type: "main_group_avatar", subject_id: "77" },
    { id: 9, subject_type: "verse_chat_message", subject_id: "c-1" },
  ] });
  const { deps, effects } = recordingDeps();
  const result = await drainReleaseOutbox({ db: box.db, deps, owner: "o7", log: quietLog });
  assert.deepEqual(effects, [["profile", 28, ["pfp"]], ["threadDoorbell", "77"]]);
  assert.deepEqual({ done: result.done, failed: result.failed }, { done: 2, failed: 1 });
  assert.deepEqual(box.finished.at(-1), { p_id: 9, p_owner: "o7", p_error: "no_release_handler", p_retry_seconds: 15, outcome: "fail" });
  // Another workstream registers its effect; the retried row then delivers.
  const seen = [];
  registerReleaseEffect("verse_chat_message", async (row) => { seen.push(row.subject_id); });
  const retry = outboxDb({ rows: [{ id: 9, subject_type: "verse_chat_message", subject_id: "c-1" }] });
  // (attempts restart in this fresh fake; the real row keeps counting)
  assert.equal((await drainReleaseOutbox({ db: retry.db, deps, owner: "o8", log: quietLog })).done, 1);
  assert.deepEqual(seen, ["c-1"]);
});

test("M05.1 the loop: an old schema without the outbox backs off quietly; a wake drains immediately", async () => {
  const warnings = [];
  const missing = fakeDb({}, {});
  const loop = startMediaReleaseDrainer({ db: missing, deps: recordingDeps().deps, log: { ...quietLog, warn: (f) => warnings.push(f) }, fastMs: 10_000, slowMs: 10_000 });
  await loop.tick();
  await loop.tick();
  assert.equal(warnings.length, 1, "one warning, then a 5-minute backoff");
  loop.stop();
  const box = outboxDb({ rows: [{ id: 10, subject_type: "main_group_avatar", subject_id: "5" }] });
  const { deps, effects } = recordingDeps();
  const live = startMediaReleaseDrainer({ db: box.db, deps, log: quietLog, fastMs: 60_000, slowMs: 60_000 });
  live.wake();
  await new Promise((r) => setTimeout(r, 30));
  live.stop();
  assert.deepEqual(effects, [["threadDoorbell", "5"]]);
});

test("review: a lost lease (record_release_effect → false) stops the row instead of counting it delivered", async () => {
  const box = outboxDb({ rows: [{ id: 12, subject_type: "main_group_avatar", subject_id: "9" }] });
  const original = box.db.rpc;
  box.db.rpc = async (name, args) => (name === RELEASE_OUTBOX_RPC.recordEffect ? { data: false, error: null } : original(name, args));
  const { deps } = recordingDeps();
  const result = await drainReleaseOutbox({ db: box.db, deps, owner: "o12", log: quietLog });
  assert.deepEqual({ done: result.done, failed: result.failed }, { done: 0, failed: 1 });
  assert.equal(box.finished[0].p_error, "release_lease_lost");
});

test("MOD review: a released Verse DM writes activity by Verse's rules — notifications.dms, Verse's rollup key, actor and intent", async () => {
  const dm = [{ id: "m-2", thread_id: "t-2", sender_subaccount_id: 500, content: "hello there", created_at: "2026-10-06T17:00:00Z", visible_at: "2026-10-06T17:00:09Z" }];
  const box = outboxDb({ rows: [{ id: 13, subject_type: "verse_dm_message", subject_id: "m-2" }], dm,
    threads: [{ id: "t-2", verse_type: "anime", last_message_at: "2026-10-06T16:00:00Z" }],
    subaccounts: [{ id: 500, profiledata: { displayName: "Ana", username: "ana", pfp: "p.png" } }] });
  const written = [];
  const settings = { 501: { notifications: { dms: false } }, 502: { notifications: { dms: true } }, 503: {} };
  const { deps } = recordingDeps({
    getDmThreadMemberSubAccIds: async () => [500, 501, 502, 503, 504],
    readVerseSettings: async ({ subAccId, verseType }) => {
      assert.equal(verseType, "anime");
      if (subAccId === 504) throw new Error("settings unavailable");
      return settings[subAccId] ?? null;
    },
    upsertDmMessageActivity: async (args) => { written.push(args); },
  });
  await drainReleaseOutbox({ db: box.db, deps, owner: "o13", log: quietLog });
  // 501 turned DM notifications off; 503 (unset) and 504 (unreadable) notify, as verseService.shouldNotify does.
  assert.deepEqual(written.map((a) => a.recipientSubAccId), [502, 503, 504]);
  for (const args of written) {
    assert.equal(args.dedupeKey, "anime:dm:t-2:500", "the key verseService.sendDmMessage uses: one row per sender per thread");
    assert.deepEqual(args.intent, { type: "OPEN_DM_THREAD", payload: { threadId: "t-2", label: "Ana" } });
    assert.deepEqual(args.actor, { subAccId: 500, name: "Ana", username: "ana", pfp: "p.png" });
    assert.equal(args.messagePreview, "hello there");
    assert.equal(args.verseType, "anime");
  }
});

test("MOD review: the drainer loads the Verse release effects in its own process before draining", async () => {
  const order = [];
  const box = outboxDb({ rows: [] });
  const loop = startMediaReleaseDrainer({ db: box.db, deps: recordingDeps().deps, log: quietLog, fastMs: 60_000, slowMs: 60_000,
    loadEffects: async () => { order.push("load"); } });
  const origClaim = box.db.rpc;
  box.db.rpc = async (name, args) => { if (name === RELEASE_OUTBOX_RPC.claim) order.push("claim"); return origClaim(name, args); };
  await loop.tick();
  loop.stop();
  assert.deepEqual(order.slice(0, 2), ["load", "claim"]);
  // The real module registers verse_chat_message and the Verse slot types with this drainer.
  const effects = await import("../verseArch/services/mediaReleaseEffects.js");
  assert.ok(effects.VERSE_RELEASE_SUBJECT_TYPES.includes("verse_chat_message"));
});

test("DB round: a profile slot's subject is the user id; the drainer reads the slot from pending_target.column", async () => {
  const box = outboxDb({ rows: [{ id: 14, admission_id: "adm-14", subject_type: "user_profile", subject_id: "28", delivery: "slot" }],
    admissions: [{ id: "adm-14", pending_target: { table: "user_profiles", column: "banner_picture", key: { user_id: 28 }, value: "/media/owned/x" } }] });
  const { deps, effects } = recordingDeps();
  const result = await drainReleaseOutbox({ db: box.db, deps, owner: "o14", log: quietLog });
  assert.equal(result.done, 1);
  assert.deepEqual(effects, [["profile", 28, ["banner"]]]);
});
