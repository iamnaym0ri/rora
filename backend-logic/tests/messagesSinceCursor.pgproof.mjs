/**
 * The "since" cursor of an open conversation, on the production schema
 * (Phase 8B follow-up; Android round 3 report §8.2).
 *
 * A reader that already holds a conversation asks for what is newer than the
 * newest message it has: `GET /rora/main/messages/threads/:id?since=<created_at>|<id>`
 * (Main) and `GET /rora/main/messages/look-into/thread?since=...` (Look Into).
 * The cursor is the server's `nextSince`, or the newest row of a full load
 * (the installed client builds it the same way). The property under test: a
 * reader that follows the cursor protocol, polling at any moments it likes,
 * eventually receives every message the server holds -- including one stamped
 * before another but committed after it, and every row of an instant that a
 * page boundary cuts through -- and never one twice after merging by id.
 *
 * Runs through the real routes, the real messaging model and Look Into service,
 * PostgREST v14 and a fresh clone of the production schema at production's
 * state (helpers/messagesProofStack.mjs). Concurrency is real: a message's
 * insert held at the PostgREST gateway after the API stamped it, and two
 * database transactions whose commits are ordered by the proof.
 *
 * The same file runs before and after the fix. It applies
 * scripts/sql/TRACK_B_2026-10-03_message_commit_order.sql when that file
 * exists (RORA_CURSOR_MIGRATION=off skips it), so the old tree runs it without.
 *
 *   sg docker -c "RORA_PROOF_STATE=/abs/state.json node --experimental-test-module-mocks --test tests/messagesSinceCursor.pgproof.mjs"
 *   RORA_PROOF_EVIDENCE=/abs/out.json writes one record per case.
 */
import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { startMessagesProofStack } from "./helpers/messagesProofStack.mjs";
import { mockRequireAuth, proofEnvironment, proofPeople, proofProvenance, startMessagesApp } from "./helpers/messagesProofApp.mjs";
import { loadSharedClient, forgetDevices } from "./helpers/sharedClient.mjs";
import { openMainConversation } from "./helpers/mainConversationHarness.mjs";

const STATE = process.env.RORA_PROOF_STATE;
const EVIDENCE = process.env.RORA_PROOF_EVIDENCE || "";
const CLIENT_COMMIT = process.env.RORA_SHARED_CLIENT || "9324bdf2";
const MIGRATION = "TRACK_B_2026-10-03_message_commit_order.sql";
const withMigration = process.env.RORA_CURSOR_MIGRATION !== "off"
  && existsSync(new URL(`../scripts/sql/${MIGRATION}`, import.meta.url));
if (!STATE || !path.isAbsolute(STATE)) throw new Error("RORA_PROOF_STATE=/absolute/state.json (current-schema proof environment) is required");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const evidence = { migration: withMigration ? MIGRATION : null, cases: [] };
Object.assign(evidence, proofProvenance());
let stack, app, client, people, dbHost, dbName;
let deviceCount = 0;

before(async () => {
  stack = await startMessagesProofStack({ state: STATE, database: `msg_cursor_${withMigration ? "mig" : "nomig"}`, migrations: withMigration ? [MIGRATION] : [] });
  await proofEnvironment(stack);
  mockRequireAuth(mock);
  app = await startMessagesApp();
  people = proofPeople(stack, { firstPerson: 9_430_001, firstThread: 9_430_001 });
  client = await loadSharedClient({ commit: CLIENT_COMMIT, label: `${CLIENT_COMMIT}-cursor` });
  dbHost = stack.db.host; dbName = stack.database;
  evidence.database = { name: stack.database, applied: stack.applied };
  evidence.client = client.files;
});

after(async () => {
  forgetDevices();
  app?.close();
  await stack?.stop();
  if (client?.dir) rmSync(client.dir, { recursive: true, force: true });
  if (EVIDENCE) writeFileSync(EVIDENCE, `${JSON.stringify(evidence, null, 1)}\n`);
});

async function device(label, userId) {
  deviceCount += 1;
  const d = await client.device(`${label}${deviceCount}`, { base: app.base, userId });
  await d.login();
  return d;
}
function member(d) {
  return {
    d,
    async send(threadId, text) {
      const res = await d.http.post("/rora/main/messages/send", { threadId, text }, { headers: { "Idempotency-Key": randomUUID() } });
      assert.equal(res.status, 201, JSON.stringify(res.data));
      return res.data.payload;
    },
    async thread(threadId, params = {}) {
      return (await d.http.get(`/rora/main/messages/threads/${threadId}`, { params: { limit: 40, ...params } })).data;
    },
    async read(threadId) { return (await d.http.post(`/rora/main/messages/threads/${threadId}/read`)).data; },
    async edit(threadId, id, body) { assert.equal((await d.http.patch(`/rora/main/messages/${id}`, { threadId, body })).status, 200); },
    async remove(threadId, id) { assert.equal((await d.http.delete(`/rora/main/messages/${id}`, { data: { threadId } })).status, 200); },
  };
}
const cursorOf = (row) => `${row.createdAt}|${row.id}`;
const newestOf = (page) => page.messages[page.messages.length - 1];
async function connect() {
  const c = new pg.Client({ host: dbHost, user: "postgres", database: dbName, application_name: "rora_cursor_proof" });
  await c.connect();
  return c;
}
function record(name, data) { evidence.cases.push({ case: name, migration: withMigration, ...data }); }
/** Every since page a reader would fetch from `cursor` until the server has nothing newer. */
async function drain(fetchPage, cursor) {
  const pages = [];
  for (let i = 0; i < 10; i += 1) {
    const page = await fetchPage(cursor);
    pages.push(page);
    const next = page.pagination?.nextSince ?? page.pagination?.nextCursor ?? null;
    if (!next || !page.pagination?.hasMore) break;
    cursor = next;
  }
  return pages;
}

// ─── Main ───────────────────────────────────────────────────────────────────

test("Main: a message stamped first and stored last is delivered by the next since load (two senders; the first insert held at the gateway after the API stamped it)", async () => {
  const [V, P1, P2] = [await people.person("c1-v"), await people.person("c1-p1"), await people.person("c1-p2")];
  const t = await people.thread("group", [V, P1, P2]);
  const [v, p1, p2] = [member(await device("c1-v", V)), member(await device("c1-p1", P1)), member(await device("c1-p2", P2))];
  await p1.send(t, "opening");
  const opened = await v.thread(t);
  const c0 = cursorOf(newestOf(opened));

  const held = stack.hold({ method: "POST", path: "/main_messages", body: "stamped first, stored last", phase: "request" });
  const late = p1.send(t, "stamped first, stored last");
  await held.entered;
  await sleep(5);
  const early = await p2.send(t, "stamped second, stored first");
  const page1 = await v.thread(t, { since: c0 });
  held.release();
  const lateRow = await late;
  const page2 = await v.thread(t, { since: page1.pagination.nextSince || c0 });
  const delivered = new Set([...page1.messages, ...page2.messages].map((m) => String(m.id)));
  const rows = await stack.query("SELECT id::text, body, created_at::text FROM main_messages WHERE thread_id = $1 ORDER BY created_at, id", [t]);
  record("main late commit (gateway hold)", {
    stamps: { lateResponse: lateRow.createdAt, earlyResponse: early.createdAt },
    ids: { late: String(lateRow.id), early: String(early.id), idOrderMatchesCommitOrder: Number(lateRow.id) > Number(early.id) },
    page1: page1.messages.map((m) => m.body), page2: page2.messages.map((m) => m.body), stored: rows,
  });
  // The ids were handed out in request order (allocate_main_message_id_v1), so the
  // late message has the SMALLER id although it committed last: an id cursor would
  // skip it too.
  assert.ok(Number(lateRow.id) < Number(early.id), "the late message's id was allocated first");
  assert.ok(page1.messages.some((m) => String(m.id) === String(early.id)), "the first since load sees the early commit");
  assert.ok(delivered.has(String(lateRow.id)), "the message stored last was skipped by the since cursor");
});

test("Main: two transactions -- the one that commits last is never behind a cursor taken between the commits", async () => {
  const [V, P] = [await people.person("c2-v"), await people.person("c2-p")];
  const t = await people.thread("dm", [V, P]);
  const v = member(await device("c2-v", V)); const p = member(await device("c2-p", P));
  await p.send(t, "opening");
  const c0 = cursorOf(newestOf(await v.thread(t)));
  const [t1, t2] = [await connect(), await connect()];
  try {
    const stamp = Date.now();
    await t2.query("BEGIN");
    await t2.query("INSERT INTO main_messages(thread_id, sender_id, body, created_at) VALUES ($1, $2, 'stamped second, committed first', $3)", [t, P, new Date(stamp).toISOString()]);
    await t1.query("BEGIN");
    // T1 was stamped earlier; its insert waits for T2's conversation lock.
    let t1Inserted = false;
    const t1Insert = t1.query("INSERT INTO main_messages(thread_id, sender_id, body, created_at) VALUES ($1, $2, 'stamped first, committed last', $3)", [t, P, new Date(stamp - 50).toISOString()])
      .then(() => { t1Inserted = true; });
    await sleep(300);
    const waited = !t1Inserted;
    await t2.query("COMMIT");
    await t1Insert;
    const page1 = await v.thread(t, { since: c0 });
    await t1.query("COMMIT");
    const page2 = await v.thread(t, { since: page1.pagination.nextSince || c0 });
    const stored = await stack.query("SELECT body, created_at::text FROM main_messages WHERE thread_id = $1 ORDER BY created_at, id", [t]);
    const bodies = [...page1.messages, ...page2.messages].map((m) => m.body);
    record("main concurrent transactions", { t1WaitedForT2: waited, page1: page1.messages.map((m) => m.body), page2: page2.messages.map((m) => m.body), stored });
    assert.ok(waited, "the second writer waits for the conversation's lock");
    assert.deepEqual(page1.messages.map((m) => m.body), ["stamped second, committed first"]);
    assert.ok(bodies.includes("stamped first, committed last"), "the transaction that committed last was skipped by the since cursor");
  } finally {
    await t1.query("ROLLBACK").catch(() => {}); await t2.query("ROLLBACK").catch(() => {});
    await t1.end(); await t2.end();
  }
});

test("Main: a read that saw a later stamp does not mark the late message read (unread badge and rail)", async () => {
  const [V, P1, P2] = [await people.person("c3-v"), await people.person("c3-p1"), await people.person("c3-p2")];
  const t = await people.thread("group", [V, P1, P2]);
  const [v, p1, p2] = [member(await device("c3-v", V)), member(await device("c3-p1", P1)), member(await device("c3-p2", P2))];
  await p1.send(t, "opening");
  await v.read(t);
  const held = stack.hold({ method: "POST", path: "/main_messages", body: "late and unread", phase: "request" });
  const late = p1.send(t, "late and unread");
  await held.entered;
  await sleep(5);
  await p2.send(t, "early and read");
  await v.read(t);                       // the mark moves to the newest it can see
  held.release();
  await late;
  const summary = (await v.d.http.get("/rora/main/messages/unread-summary")).data;
  const rail = (await v.d.http.get("/rora/main/messages/threads")).data.threads.find((row) => String(row.id) === String(t));
  const mark = await stack.query("SELECT last_read_at::text FROM main_message_participants WHERE thread_id = $1 AND user_id = $2", [t, V]);
  const stored = await stack.query("SELECT body, created_at::text FROM main_messages WHERE thread_id = $1 ORDER BY created_at, id", [t]);
  record("main read mark vs late commit", { unreadSummary: summary, railUnread: rail?.unreadCount, readMark: mark[0]?.last_read_at, stored });
  assert.equal(rail?.unreadCount, 1, "the late message counts as unread in the rail");
  assert.equal(summary.direct, 1, "the late message reaches the Messages badge");
});

test("Main: every row of an instant that a since page boundary cuts through is delivered (rows from before the fix share timestamps)", async () => {
  const [V, P] = [await people.person("c4-v"), await people.person("c4-p")];
  const t = await people.thread("dm", [V, P]);
  const v = member(await device("c4-v", V));
  const c = await connect();
  try {
    // Historical rows: the API stamped in milliseconds, so one conversation can
    // hold several rows at one instant. Seeded as they exist (the ordering
    // trigger, if present, is not what wrote them).
    await c.query("BEGIN");
    if (withMigration) await c.query("ALTER TABLE main_messages DISABLE TRIGGER thread_commit_order");
    await c.query(`INSERT INTO main_messages(thread_id, sender_id, body, created_at) VALUES
      ($1, $2, 'before the instant', '2026-10-01T10:00:00.000Z'),
      ($1, $2, 'same instant 1', '2026-10-01T10:00:01.000Z'), ($1, $2, 'same instant 2', '2026-10-01T10:00:01.000Z'),
      ($1, $2, 'same instant 3', '2026-10-01T10:00:01.000Z'), ($1, $2, 'after the instant', '2026-10-01T10:00:02.000Z')`, [t, P]);
    if (withMigration) await c.query("ALTER TABLE main_messages ENABLE TRIGGER thread_commit_order");
    await c.query("COMMIT");
  } finally { await c.end(); }
  const first = (await v.thread(t, { limit: 40 })).messages.find((m) => m.body === "before the instant");
  const pages = await drain((cursor) => v.thread(t, { since: cursor, limit: 2 }), cursorOf(first));
  const bodies = pages.flatMap((page) => page.messages.map((m) => m.body));
  record("main page boundary inside one instant", { pages: pages.map((page) => ({ bodies: page.messages.map((m) => m.body), pagination: page.pagination })) });
  assert.deepEqual([...bodies].sort(), ["after the instant", "same instant 1", "same instant 2", "same instant 3"], "a row at the boundary instant was skipped");
  assert.equal(new Set(bodies).size, bodies.length, "no row is delivered twice");
});

test("Main: overlapping since loads and the sender's own copy merge to one row each", async () => {
  const [V, P] = [await people.person("c5-v"), await people.person("c5-p")];
  const t = await people.thread("dm", [V, P]);
  const v = member(await device("c5-v", V)); const p = member(await device("c5-p", P));
  await p.send(t, "opening");
  const c0 = cursorOf(newestOf(await v.thread(t)));
  const own = await v.send(t, "my own");
  await p.send(t, "theirs");
  const [a, b] = await Promise.all([v.thread(t, { since: c0 }), v.thread(t, { since: c0 })]);
  assert.deepEqual(a.messages.map((m) => m.id), b.messages.map((m) => m.id), "the same cursor answers the same rows");
  const merged = new Map();
  for (const row of [own, ...a.messages, ...b.messages]) merged.set(String(row.id), row);
  const truth = (await v.thread(t)).messages.map((m) => String(m.id));
  record("main dedup", { since: a.messages.map((m) => m.body), merged: [...merged.keys()], truth });
  assert.deepEqual([...merged.keys()].sort(), truth.filter((id) => !truth.slice(0, 1).includes(id)).sort());
});

test("Main: an edit keeps its message's place; a message after a deleted newest one is still delivered", async () => {
  const [V, P] = [await people.person("c6-v"), await people.person("c6-p")];
  const t = await people.thread("dm", [V, P]);
  const v = member(await device("c6-v", V)); const p = member(await device("c6-p", P));
  const m1 = await p.send(t, "first");
  const m2 = await p.send(t, "second");
  const cursor = cursorOf(newestOf(await v.thread(t)));
  const before = await stack.query("SELECT created_at::text FROM main_messages WHERE id = $1", [m1.id]);
  await p.edit(t, m1.id, "first, edited");
  const after = await stack.query("SELECT created_at::text, edited_at::text FROM main_messages WHERE id = $1", [m1.id]);
  await p.remove(t, m2.id);
  const m3 = await p.send(t, "third");
  const since = await v.thread(t, { since: cursor });
  const full = await v.thread(t);
  record("main edit and delete", { createdBefore: before[0].created_at, createdAfter: after[0].created_at, since: since.messages.map((m) => m.body), full: full.messages.map((m) => m.body) });
  assert.equal(String(after[0].created_at), String(before[0].created_at), "an edit moved the message");
  assert.ok(after[0].edited_at, "the edit is recorded");
  assert.deepEqual(since.messages.map((m) => String(m.id)), [String(m3.id)], "the message after the deleted newest one is delivered past its cursor");
  assert.deepEqual(full.messages.map((m) => m.body), ["first, edited", "third"], "the full read refreshes the edit and the deletion");
});

test("The installed client on its polling fallback shows a message stamped first and stored last", async () => {
  const [V, P1, P2] = [await people.person("c9-v"), await people.person("c9-p1"), await people.person("c9-p2")];
  const t = await people.thread("group", [V, P1, P2]);
  const [p1, p2] = [member(await device("c9-p1", P1)), member(await device("c9-p2", P2))];
  await p1.send(t, "opening");
  const phone = await device("c9-v", V);
  const view = openMainConversation(phone, { threadId: t });
  await view.opened;
  await view.idle();
  // The realtime stream is down: every doorbell is lost, and the conversation
  // keeps itself current with the 4.5 s since poll (MessagesSection 1396-1414).
  phone.holdFrames();
  const held = stack.hold({ method: "POST", path: "/main_messages", body: "stamped first, stored last", phase: "request" });
  const late = p1.send(t, "stamped first, stored last");
  await held.entered;
  await sleep(5);
  await p2.send(t, "stamped second, stored first");
  await view.poll();
  held.release();
  await late;
  await view.poll();
  await view.poll();
  phone.discardFrames();
  await view.idle();
  const seen = view.view().map((m) => m.body);
  const truth = (await member(phone).thread(t)).messages.map((m) => m.body);
  record("installed client polling fallback", { seen, truth, order: view.order(), log: view.log });
  view.close();
  assert.deepEqual([...seen].sort(), [...truth].sort(), "the open conversation never shows the late message");
});

// ─── Look Into (Verse direct messages) ──────────────────────────────────────

async function lookIntoScene(label) {
  const [V, P] = [await people.person(`${label}-v`), await people.person(`${label}-p`)];
  const [sv, sp] = [V * 10, P * 10];
  for (const [id, user] of [[sv, V], [sp, P]]) {
    await stack.query("INSERT INTO verse_sub_accounts(id, user_id, versetype, profiledata, acc_settings) VALUES ($1, $2, 'tech', $3, '{}')",
      [id, user, JSON.stringify({ displayName: `${label} persona ${user}`, username: `${label}-${user}` })]);
  }
  const thread = randomUUID();
  await stack.query("INSERT INTO dm_threads(id, verse_type, is_group, created_by_subaccount_id) VALUES ($1, 'tech', false, $2)", [thread, sp]);
  await stack.query("INSERT INTO dm_members(thread_id, subaccount_id) VALUES ($1, $2), ($1, $3)", [thread, sv, sp]);
  const v = await device(`${label}-v`, V);
  const page = async (params) => (await v.http.get("/rora/main/messages/look-into/thread", { params: { verseKey: "tech", threadId: thread, limit: 50, ...params } })).data;
  return { V, P, sv, sp, thread, page };
}

test("Look Into: two transactions -- the one that commits last is never behind a cursor taken between the commits", async () => {
  const s = await lookIntoScene("c7");
  await stack.query("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content) VALUES ($1, $2, 'opening')", [s.thread, s.sp]);
  const opened = await s.page({});
  const c0 = opened.pagination.nextCursor;
  const [t1, t2] = [await connect(), await connect()];
  try {
    // T1 starts first (its now() is earlier), T2 inserts and commits first.
    await t1.query("BEGIN"); await t1.query("SELECT now()");
    await sleep(20);
    await t2.query("BEGIN");
    await t2.query("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content) VALUES ($1, $2, 'started second, committed first')", [s.thread, s.sp]);
    await t2.query("COMMIT");
    const page1 = await s.page({ since: c0 });
    await t1.query("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content) VALUES ($1, $2, 'started first, committed last')", [s.thread, s.sp]);
    await t1.query("COMMIT");
    const page2 = await s.page({ since: page1.pagination.nextCursor || c0 });
    const stored = await stack.query("SELECT content, created_at::text FROM dm_messages WHERE thread_id = $1 ORDER BY created_at, id", [s.thread]);
    const texts = [...page1.messages, ...page2.messages].map((m) => m.text);
    record("look into concurrent transactions", { page1: page1.messages.map((m) => m.text), page2: page2.messages.map((m) => m.text), stored });
    assert.deepEqual(page1.messages.map((m) => m.text), ["started second, committed first"]);
    assert.ok(texts.includes("started first, committed last"), "the transaction that committed last was skipped by the since cursor");
  } finally {
    await t1.query("ROLLBACK").catch(() => {}); await t2.query("ROLLBACK").catch(() => {});
    await t1.end(); await t2.end();
  }
});

test("Look Into: every row of an instant that a since page boundary cuts through is delivered", async () => {
  const s = await lookIntoScene("c8");
  const c = await connect();
  try {
    await c.query("BEGIN");
    if (withMigration) await c.query("ALTER TABLE dm_messages DISABLE TRIGGER a_thread_commit_order");
    await c.query(`INSERT INTO dm_messages(thread_id, sender_subaccount_id, content, created_at) VALUES
      ($1, $2, 'before the instant', '2026-10-01T10:00:00.000Z'),
      ($1, $2, 'same instant 1', '2026-10-01T10:00:01.000Z'), ($1, $2, 'same instant 2', '2026-10-01T10:00:01.000Z'),
      ($1, $2, 'same instant 3', '2026-10-01T10:00:01.000Z'), ($1, $2, 'after the instant', '2026-10-01T10:00:02.000Z')`, [s.thread, s.sp]);
    if (withMigration) await c.query("ALTER TABLE dm_messages ENABLE TRIGGER a_thread_commit_order");
    await c.query("COMMIT");
  } finally { await c.end(); }
  const first = (await s.page({ limit: 1 })).messages[0];
  assert.equal(first.text, "before the instant");
  const pages = await drain((cursor) => s.page({ since: cursor, limit: 2 }), `${first.createdAt}|${first.messageId}`);
  const texts = pages.flatMap((page) => page.messages.map((m) => m.text));
  record("look into page boundary inside one instant", { pages: pages.map((page) => ({ texts: page.messages.map((m) => m.text), pagination: page.pagination })) });
  assert.deepEqual([...texts].sort(), ["after the instant", "same instant 1", "same instant 2", "same instant 3"], "a row at the boundary instant was skipped");
  assert.equal(new Set(texts).size, texts.length, "no row is delivered twice");
});
