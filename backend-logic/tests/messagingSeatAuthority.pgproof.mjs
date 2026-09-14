// MAIN DIRECT MESSAGES: SEATS, BLOCKS AND DELIVERY — isolated current schema with the
// sealed phase, through the real service handlers, PostgREST, the database guards and
// the in-process realtime hub.
//
//   node tests/messagingSeatAuthority.pgproof.mjs --state=/abs/state.json [--evidence=/abs/out.json]
//
// The contract under test (roraArch/services/messagingService.js):
//   * closing a direct message hides it from the closer only;
//   * reopening — the reopen command or "Talk to X" — clears only the caller's seat;
//   * delivering a message reopens every seat, with the whole history;
//   * when the last open seat closes the conversation ends: its media removal is queued
//     and nothing can reopen it or add to it; a new conversation starts a new thread;
//   * a block stops delivery and new text in both directions; restrict does not;
//   * representation-only maintenance never changes who is seated.
// The earlier check "reopening one seat does not reopen the other" closed BOTH seats of
// a two-person thread and then reopened one. Under the ended-conversation rule (media
// lifecycle, 8 September) that state is terminal, so the reopen raised
// `conversation_cleanup_pending`; the assertion described a transition the contract
// forbids. The replacement below tests one-sided reopening where it is allowed.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
if (!path.isAbsolute(opts.state || "")) throw new Error("--state=/absolute/state.json from currentSchemaProofDatabase.mjs is required");
const env = JSON.parse(readFileSync(opts.state, "utf8"));
process.chdir(mkdtempSync(path.join(os.tmpdir(), "rora-messaging-proof-")));
const { generateKeyMaterial, resetKeyringCache } = await import("../shared/protectedData.js");
Object.assign(process.env, {
  NODE_ENV: "test", LOG_LEVEL: process.env.RORA_PROOF_LOG_LEVEL || "silent", RORA_REALTIME_ENABLED: "true",
  SUPABASE_URL: env.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: env.jwt.serviceKey, SUPABASE_ANON_KEY: env.jwt.anonKey,
  DATABASE_URL: `postgres://postgres@${env.host}:5432/${env.databases.sealed}`,
  RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(), RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: generateKeyMaterial(),
  RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: generateKeyMaterial(),
  RORA_PROTECTED_FIELDS: "sealed", RORA_PROTECTED_CONVERSATIONS: "sealed",
  CLOUDFLARE_PURGE_TOKEN: "proof-only", CLOUDFLARE_ZONE_ID: "0123456789abcdef0123456789abcdef", RORA_PUBLIC_MEDIA_ORIGIN: "https://api.rorasocial.com",
});
delete process.env.REDIS_URL;
resetKeyringCache();
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (url.startsWith("https://api.cloudflare.com/")) return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "content-type": "application/json" } });
  if (!url.startsWith(env.supabaseUrl)) throw new Error(`proof egress refused: ${new URL(url).host}`);
  return realFetch(input, init);
};

const messaging = await import("../roraArch/services/messagingService.js");
const messagingModel = await import("../roraArch/models/messagingModel.js");
const blockModel = await import("../roraArch/models/blockModel.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const { TOPIC } = await import("../realtimeArch/realtimeContract.js");
const fields = await import("../roraArch/contracts/protectedFields.js");
const { retireTable, restoreTable } = await import("../scripts/protectedConversationsBackfill.mjs");

const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora_messaging_proof" });
await db.connect();
const sql = async (text, params = []) => (await db.query(text, params)).rows;
const one = async (text, params = []) => (await sql(text, params))[0];
const count = async (text, params = []) => Number((await one(text, params)).n);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const checks = []; const evidence = { observedAt: new Date().toISOString(), environment: "isolated current schema + sealed phase; PostgREST; realtime hub in process; synthetic rows only", checks, observations: {} };
async function check(name, fn) { await fn(); checks.push(name); console.log(`PASS ${name}`); }

// ── People ──────────────────────────────────────────────────────────────────
let nextId = 9_300_001;
async function person(label) {
  const id = nextId++; const email = `${label}-${id}@example.invalid`;
  const row = { id, username: `${label}-${id}`, name: `${label} Proofperson`, password: "x", ...fields.emailColumns({ id, email, mode: "sealed" }), ...fields.birthdayColumns({ id, birthDate: "1990-02-02", mode: "sealed" }) };
  const cols = Object.keys(row);
  await sql(`INSERT INTO rora(${cols.join(",")}) VALUES(${cols.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row));
  await sql(`INSERT INTO rora_main_settings(user_id, settings) VALUES($1, '{"privacy":{"directMessagePolicy":"everyone"}}')`, [id]);
  return id;
}
const A = await person("alice"); const B = await person("bob"); const C = await person("carol");

async function call(handler, user, { body = {}, params = {}, query = {} } = {}) {
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(payload) { this.body = payload; return this; }, set() { return this; } };
  await handler({ user: { id: user }, session: { user: { id: user } }, body, params, query, files: [], headers: {}, ip: "203.0.113.20" }, res);
  return { status: res.statusCode, body: res.body };
}
const seats = async (threadId) => Object.fromEntries((await sql("SELECT user_id, closed_at FROM main_message_participants WHERE thread_id=$1", [threadId])).map((r) => [Number(r.user_id), r.closed_at]));
const cleanupQueued = async (threadId) => (await count("SELECT count(*) n FROM media_removal_steps WHERE kind='main_thread' AND entity_id=$1", [String(threadId)])) > 0;
const inRail = async (user, threadId) => (await call(messaging.getThreads, user)).body?.threads?.some((t) => String(t.id) === String(threadId));

// Realtime: an in-process connection per person, subscribed to their own unread doorbell.
const doorbells = new Map();
for (const user of [A, B, C]) {
  const opened = hub.openConnection({ userId: user, write: () => { doorbells.set(user, (doorbells.get(user) || 0) + 1); return true; }, close: () => {} });
  const sub = await hub.setSubscriptions(opened.connection.id, [TOPIC.MESSAGES_UNREAD]);
  assert.ok(sub.ok !== false, `realtime subscription refused for ${user}`);
}
const rang = (user) => doorbells.get(user) || 0;

async function freshPair(label) {
  const x = await person(`${label}x`); const y = await person(`${label}y`);
  const t = (await call(messaging.createThread, x, { body: { kind: "dm", targetUserId: y } })).body.thread.id;
  assert.equal((await call(messaging.sendMessage, x, { body: { threadId: t, text: "race fixture" } })).status, 201);
  return { x, y, t };
}

// ── 1. Normal conversation ──────────────────────────────────────────────────
const started = await call(messaging.createThread, A, { body: { kind: "dm", targetUserId: B } });
const T = started.body?.thread?.id;
await check("an authorized conversation works: the sealed message is stored, the recipient reads it, the doorbell rings for the recipient only", async () => {
  assert.equal(started.status, 200, JSON.stringify(started.body)); assert.ok(T);
  const before = { A: rang(A), B: rang(B), C: rang(C) };
  const sent = await call(messaging.sendMessage, A, { body: { threadId: T, text: "hello from alice" } });
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  const row = await one("SELECT body, body_enc FROM main_messages WHERE thread_id=$1 ORDER BY id DESC LIMIT 1", [T]);
  assert.ok(row.body_enc); assert.equal(row.body, "");
  const read = await call(messaging.getThread, B, { params: { threadId: T } });
  assert.equal(read.status, 200); assert.ok(read.body.messages.some((m) => (m.body || m.text) === "hello from alice"));
  await sleep(600);
  assert.ok(rang(B) > before.B); assert.equal(rang(A), before.A); assert.equal(rang(C), before.C);
});
await check("an outsider cannot read, send into, reopen or close the conversation", async () => {
  assert.equal((await call(messaging.getThread, C, { params: { threadId: T } })).status, 404);
  assert.equal((await call(messaging.sendMessage, C, { body: { threadId: T, text: "intrusion" } })).status, 403);
  assert.equal((await call(messaging.reopenThread, C, { params: { threadId: T } })).status, 404);
  assert.equal((await call(messaging.closeThread, C, { params: { threadId: T } })).status, 404);
  assert.equal(await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1 AND sender_id=$2", [T, C]), 0);
});

// ── 2. One-sided closing and reopening ─────────────────────────────────────
await check("closing is one-sided; the other person's reopen and 'Talk to X' change only their own seat", async () => {
  assert.equal((await call(messaging.closeThread, B, { params: { threadId: T } })).body.purged, false);
  let s = await seats(T); assert.ok(s[B]); assert.equal(s[A], null);
  assert.equal(await inRail(B, T), false); assert.equal(await inRail(A, T), true);
  assert.equal((await call(messaging.reopenThread, A, { params: { threadId: T } })).status, 200);
  s = await seats(T); assert.ok(s[B], "Alice's reopen must not reopen Bob's seat");
  const talk = await call(messaging.createThread, A, { body: { kind: "dm", targetUserId: B } });
  assert.equal(String(talk.body.thread.id), String(T));
  s = await seats(T); assert.ok(s[B], "Alice's 'Talk to X' must not reopen Bob's seat");
  assert.equal((await call(messaging.reopenThread, B, { params: { threadId: T } })).status, 200);
  s = await seats(T); assert.equal(s[B], null); assert.equal(s[A], null);
});

// ── 3. Delivery, block, restrict ───────────────────────────────────────────
await check("delivery reopens a closed seat with the whole history (the contract's one cross-seat change)", async () => {
  await call(messaging.closeThread, B, { params: { threadId: T } });
  assert.equal((await call(messaging.sendMessage, A, { body: { threadId: T, text: "second from alice" } })).status, 201);
  for (let i = 0; i < 20 && (await seats(T))[B]; i += 1) await sleep(150);
  assert.equal((await seats(T))[B], null);
  assert.ok((await call(messaging.getThread, B, { params: { threadId: T } })).body.messages.length >= 2);
});
await check("a close made right after a message is not undone by that message's late reopen (sender and recipient)", async () => {
  const undone = { sender: 0, recipient: 0 };
  for (let i = 0; i < 6; i += 1) {
    const own = await freshPair(`ls${i}`);   // the sender closes right after sending
    assert.equal((await call(messaging.sendMessage, own.x, { body: { threadId: own.t, text: "then I close" } })).status, 201);
    await call(messaging.closeThread, own.x, { params: { threadId: own.t } });
    const other = await freshPair(`lt${i}`); // the recipient closes right after it arrives
    assert.equal((await call(messaging.sendMessage, other.x, { body: { threadId: other.t, text: "for you" } })).status, 201);
    await call(messaging.closeThread, other.y, { params: { threadId: other.t } });
    await sleep(800);
    if (!(await seats(own.t))[own.x]) undone.sender += 1;
    if (!(await seats(other.t))[other.y]) undone.recipient += 1;
  }
  evidence.observations.lateReopenUndidClose = undone;
  assert.deepEqual(undone, { sender: 0, recipient: 0 });
  // Contrast, deterministic: the reopen as it was (no cutoff) undoes a later close; with the cutoff it does not.
  const pair = await freshPair("lc");
  const sentAt = new Date().toISOString();
  await sleep(20);
  await call(messaging.closeThread, pair.y, { params: { threadId: pair.t } });
  assert.equal(await messagingModel.reopenAllSeats(pair.t, { closedBefore: sentAt }), 0);
  assert.ok((await seats(pair.t))[pair.y]);
  assert.equal(await messagingModel.reopenAllSeats(pair.t), 1);
  assert.equal((await seats(pair.t))[pair.y], null);
});
const [aliceFirst] = await sql("SELECT id FROM main_messages WHERE thread_id=$1 AND sender_id=$2 ORDER BY id LIMIT 1", [T, A]);
await check("a block stops delivery, new text and new threads, and leaves the blocker's closure in place; the stored history is kept", async () => {
  await call(messaging.closeThread, B, { params: { threadId: T } });
  await blockModel.blockUser(B, A);
  const ringsBefore = rang(B); const messagesBefore = await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1", [T]);
  const sent = await call(messaging.sendMessage, A, { body: { threadId: T, text: "after the block" } });
  assert.equal(sent.status, 403); assert.equal(sent.body.code, "blocked_user");
  const edited = await call(messaging.editMessage, A, { params: { messageId: aliceFirst.id }, body: { threadId: T, body: "rewritten after the block" } });
  assert.equal(edited.status, 403, JSON.stringify(edited.body)); assert.equal(edited.body.code, "blocked_user");
  assert.equal((await call(messaging.createThread, A, { body: { kind: "dm", targetUserId: B } })).status, 403);
  assert.ok((await seats(T))[B], "the blocker's closure stays");
  await sleep(600); assert.equal(rang(B), ringsBefore);
  assert.equal(await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1", [T]), messagesBefore);
  const history = await call(messaging.getThread, A, { params: { threadId: T } });
  evidence.observations.blockedSenderHistoryStatus = history.status;
  evidence.observations.blockedSenderVisibleMessages = history.body?.messages?.length ?? null;
});
await check("the database refuses the blocked insert even when the service's own check is skipped (the race window)", async () => {
  await assert.rejects(messagingModel.addMessage({ threadId: T, senderUserId: A, body: "raced past the service check" }), (error) => /blocked_contact/.test(String(error?.message)));
  await assert.rejects(messagingModel.addMessage({ threadId: T, senderUserId: B, body: "the blocker cannot write either" }), (error) => /blocked_contact/.test(String(error?.message)));
  await blockModel.unblockUser(B, A);
  await call(messaging.reopenThread, B, { params: { threadId: T } });
});
await check("restrict does not stop delivery: the message is stored and the seat reopens, but the restrictor's doorbell stays silent", async () => {
  await blockModel.restrictUser(B, A);
  await call(messaging.closeThread, B, { params: { threadId: T } });
  const ringsBefore = rang(B);
  const signalsBefore = await count("SELECT count(*) n FROM message_unread_signals WHERE user_id=$1 AND thread_id=$2", [B, String(T)]);
  assert.equal((await call(messaging.sendMessage, A, { body: { threadId: T, text: "while restricted" } })).status, 201);
  for (let i = 0; i < 20 && (await seats(T))[B]; i += 1) await sleep(150);
  assert.equal((await seats(T))[B], null);
  await sleep(600); assert.equal(rang(B), ringsBefore);
  assert.equal(await count("SELECT count(*) n FROM message_unread_signals WHERE user_id=$1 AND thread_id=$2", [B, String(T)]), signalsBefore);
  await blockModel.unblockUser(B, A, { kind: "restrict" });
});

// ── 4. Lifecycle ───────────────────────────────────────────────────────────
await check("a participant in their deletion window cannot send or edit; nothing reopens for them", async () => {
  const D = await person("dora"); const E = await person("eve");
  const t = (await call(messaging.createThread, E, { body: { kind: "dm", targetUserId: D } })).body.thread.id;
  assert.equal((await call(messaging.sendMessage, D, { body: { threadId: t, text: "before deletion" } })).status, 201);
  const [mine] = await sql("SELECT id FROM main_messages WHERE thread_id=$1 AND sender_id=$2", [t, D]);
  await sql("SELECT * FROM request_account_deletion_v2($1)", [D]);
  const sent = await call(messaging.sendMessage, D, { body: { threadId: t, text: "during deletion window" } });
  assert.equal(sent.status, 403, JSON.stringify(sent.body)); assert.equal(sent.body.code, "account_pending_deletion");
  const edited = await call(messaging.editMessage, D, { params: { messageId: mine.id }, body: { threadId: t, body: "edited in window" } });
  assert.equal(edited.status, 403, JSON.stringify(edited.body));
});

// ── 5. Ended conversations and races ───────────────────────────────────────
await check("when the last seat closes the conversation ends: reopen and send are refused, seats stay closed; 'Talk to X' starts a new thread", async () => {
  const F = await person("finn"); const G = await person("gale");
  const t = (await call(messaging.createThread, F, { body: { kind: "dm", targetUserId: G } })).body.thread.id;
  assert.equal((await call(messaging.sendMessage, F, { body: { threadId: t, text: "last words" } })).status, 201);
  await call(messaging.closeThread, F, { params: { threadId: t } });
  const last = await call(messaging.closeThread, G, { params: { threadId: t } });
  assert.equal(last.status, 200); assert.ok(await cleanupQueued(t));
  const reopen = await call(messaging.reopenThread, F, { params: { threadId: t } });
  if (reopen.status === 404) evidence.observations.endedThreadAlreadyDestroyed = true;
  else { assert.equal(reopen.status, 409, JSON.stringify(reopen.body)); assert.equal(reopen.body.code, "conversation_closed"); }
  const send = await call(messaging.sendMessage, F, { body: { threadId: t, text: "into an ended conversation" } });
  assert.ok([403, 409].includes(send.status), JSON.stringify(send.body));
  const s = await seats(t); assert.ok(Object.values(s).every(Boolean));
  const talk = await call(messaging.createThread, F, { body: { kind: "dm", targetUserId: G } });
  assert.equal(talk.status, 200); assert.notEqual(String(talk.body.thread.id), String(t));
  assert.equal((await call(messaging.sendMessage, F, { body: { threadId: talk.body.thread.id, text: "a new conversation" } })).status, 201);
});

await check("race: one side closes the last open seat while the other reopens — never an ended conversation with an open seat", async () => {
  const outcomes = { reopenedFirst: 0, closedFirst: 0 };
  for (let i = 0; i < 8; i += 1) {
    const { x, y, t } = await freshPair(`rr${i}`);
    await call(messaging.closeThread, y, { params: { threadId: t } });
    const [closed, reopened] = await Promise.all([call(messaging.closeThread, x, { params: { threadId: t } }), call(messaging.reopenThread, y, { params: { threadId: t } })]);
    const queued = await cleanupQueued(t); const s = await seats(t);
    assert.ok(!(queued && Object.values(s).some((v) => !v)), `iteration ${i}: ended with an open seat`);
    if (queued) { assert.ok([409, 404].includes(reopened.status)); outcomes.closedFirst += 1; }
    else { assert.equal(reopened.status, 200); assert.equal(closed.body.purged, false); outcomes.reopenedFirst += 1; }
  }
  evidence.observations.closeReopenRace = outcomes;
});
await check("race: one side closes the last open seat while the closed side sends — a refused send stores nothing, a stored send leaves no open seat in an ended conversation", async () => {
  const outcomes = { sendStored: 0, sendRefused: 0, refusals: {} };
  for (let i = 0; i < 12; i += 1) {
    const { x, y, t } = await freshPair(`rs${i}`);
    await call(messaging.closeThread, y, { params: { threadId: t } });
    const before = await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1", [t]);
    // Stagger the close by 0–110 ms so both orderings occur.
    const [, sent] = await Promise.all([sleep(i * 10).then(() => call(messaging.closeThread, x, { params: { threadId: t } })), call(messaging.sendMessage, y, { body: { threadId: t, text: "racing the close" } })]);
    await sleep(400);
    const after = await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1", [t]);
    const queued = await cleanupQueued(t); const s = await seats(t);
    assert.ok(!(queued && Object.values(s).some((v) => !v)), `iteration ${i}: ended with an open seat`);
    if (sent.status === 201) { assert.equal(after, before + 1); outcomes.sendStored += 1; }
    else {
      assert.equal(sent.status, 409, JSON.stringify(sent.body)); assert.equal(sent.body.code, "conversation_closed"); assert.equal(after, before);
      outcomes.sendRefused += 1; outcomes.refusals[sent.body.code] = (outcomes.refusals[sent.body.code] || 0) + 1;
    }
  }
  evidence.observations.closeSendRace = outcomes;
  assert.ok(outcomes.sendStored > 0 && outcomes.sendRefused > 0, `both orderings must occur: ${JSON.stringify(outcomes)}`);
});
await check("a send whose conversation ends between storing the message and the sender's read marker reports the stored message (201), never a refusal", async () => {
  const { x, y, t } = await freshPair("ri");
  await call(messaging.closeThread, y, { params: { threadId: t } });
  const before = await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1", [t]);
  // Test-only, this thread only: the other participant's close commits together with the insert,
  // so the conversation has ended before the handler writes the sender's read marker. This is the
  // interleaving the timed race above reached once (409 with the message stored) before the fix.
  await sql(`CREATE FUNCTION proof_close_on_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN UPDATE main_message_participants SET closed_at=now() WHERE thread_id=NEW.thread_id AND user_id=${Number(x)}; RETURN NEW; END $$`);
  await sql(`CREATE TRIGGER proof_close_on_insert AFTER INSERT ON main_messages FOR EACH ROW WHEN (NEW.thread_id = ${Number(t)}) EXECUTE FUNCTION proof_close_on_insert()`);
  let sent;
  try { sent = await call(messaging.sendMessage, y, { body: { threadId: t, text: "stored as the conversation ends" } }); }
  finally { await sql("DROP TRIGGER IF EXISTS proof_close_on_insert ON main_messages"); await sql("DROP FUNCTION IF EXISTS proof_close_on_insert()"); }
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  assert.equal(await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1", [t]), before + 1);
  assert.ok(await cleanupQueued(t)); assert.ok(Object.values(await seats(t)).every(Boolean));
  // The interleaving really happened: the sender's seat now refuses the read marker.
  await assert.rejects(messagingModel.markThreadRead({ threadId: t, userId: y }), (err) => /conversation_cleanup_pending/.test(String(err?.message)));
  evidence.observations.storedThenEnded = { status: sent.status, stored: true, readMarker: "refused: conversation_cleanup_pending" };
});
await check("race: a block committed while a send is in flight — the database answer is final and nothing reaches the blocker after it", async () => {
  const outcomes = { storedBeforeBlock: 0, refused: 0 };
  for (let i = 0; i < 12; i += 1) {
    const { x, y, t } = await freshPair(`rb${i}`);
    const before = await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1", [t]);
    const [, sent] = await Promise.all([sleep(i * 10).then(() => blockModel.blockUser(y, x)), call(messaging.sendMessage, x, { body: { threadId: t, text: "racing the block" } })]);
    const after = await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1", [t]);
    if (sent.status === 201) { assert.equal(after, before + 1); outcomes.storedBeforeBlock += 1; }
    else { assert.equal(sent.status, 403); assert.equal(after, before); outcomes.refused += 1; }
    const late = await call(messaging.sendMessage, x, { body: { threadId: t, text: "after the block settled" } });
    assert.equal(late.status, 403);
  }
  evidence.observations.blockSendRace = outcomes;
});

// ── 6. Representation-only maintenance ────────────────────────────────────
await check("retiring and restoring readable copies (the rollout's maintenance) leaves every seat as it was, in open, closed and ended conversations", async () => {
  const { x, y, t } = await freshPair("mt");
  await call(messaging.closeThread, y, { params: { threadId: t } });
  const ended = await freshPair("me");
  await call(messaging.closeThread, ended.x, { params: { threadId: ended.t } }); await call(messaging.closeThread, ended.y, { params: { threadId: ended.t } });
  process.env.RORA_PROTECTED_CONVERSATIONS = "dual";
  assert.equal((await call(messaging.sendMessage, x, { body: { threadId: t, text: "written in dual mode" } })).status, 201);
  await blockModel.blockUser(y, x);
  assert.equal((await call(messaging.sendMessage, x, { body: { threadId: t, text: "blocked in dual mode" } })).status, 403);
  await blockModel.unblockUser(y, x);
  process.env.RORA_PROTECTED_CONVERSATIONS = "sealed";
  const before = { open: await seats(t), ended: await seats(ended.t), rings: rang(y) };
  const retired = await retireTable(db, "main_messages");
  const restored = await restoreTable(db, "main_messages");
  const retiredAgain = await retireTable(db, "main_messages");
  evidence.observations.maintenance = { retired: retired.retired, restored: restored.restored, retiredAgain: retiredAgain.retired, failed: retired.failed + restored.failed + retiredAgain.failed };
  assert.equal(retired.failed + restored.failed + retiredAgain.failed, 0);
  assert.deepEqual(await seats(t), before.open); assert.deepEqual(await seats(ended.t), before.ended);
  assert.equal(rang(y), before.rings);
  assert.equal(await count("SELECT count(*) n FROM main_messages WHERE thread_id=$1 AND body<>'' AND body_enc IS NOT NULL", [t]), 0);
  const read = await call(messaging.getThread, x, { params: { threadId: t } });
  assert.ok(read.body.messages.some((m) => (m.body || m.text) === "written in dual mode"));
});

if (opts.evidence) writeFileSync(opts.evidence, JSON.stringify({ ...evidence, completedAt: new Date().toISOString() }, null, 2) + "\n");
await db.end();
console.log(`${checks.length} messaging authority checks passed`);
process.exit(0);
