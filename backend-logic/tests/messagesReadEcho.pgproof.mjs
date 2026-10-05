/**
 * The echo fold of an open Main conversation, end to end (Phase 8B follow-up).
 *
 * Android asked the server to return the read answer's `changed` so the
 * installed client (Android head 9324bdf2, installed b56eb442; iPhone 8d23fc8b
 * and e2a67c00 -- the same blobs for every file below) keeps the "echo fold":
 * after its own read, the next content-free doorbell is fetched with a since
 * load instead of a full reread. A doorbell has no kind --
 * a new message, an edit, a delete and a read mark all ring the same frame --
 * so the fold is only safe if `changed: true` really means "the next doorbell is
 * this read's echo". This proof drives every interleaving the coordinator
 * listed through:
 *   - the real server: the Main router (send, edit, delete, read, thread), the
 *     realtime router (SSE stream, subscriptions), the in-process hub, the
 *     messaging model and PostgREST v14 over a fresh clone of the production
 *     schema at production's state (helpers/messagesProofStack.mjs);
 *   - the real installed client modules, one copy per simulated device, taken
 *     from git (helpers/sharedClient.mjs): roraRealtimeClient.js,
 *     roraRealtimeAdapter.js, ownReadEcho.js, coalescedRuns.js,
 *     threadLoadOrder.js, with MessagesSection's glue mirrored line by line
 *     (helpers/mainConversationHarness.mjs).
 * Barriers are deterministic: a device's request or its answer can be parked,
 * its SSE frames held and released in a chosen order or discarded, its stream
 * dropped, the app sent to the background and back.
 *
 * Every case asserts the property that matters -- once nothing is in flight,
 * the open conversation shows exactly what the server holds (bodies, edits,
 * deletions) -- never the order of internal calls. So the same file runs:
 *   RORA_READ_ECHO_SERVER=deployed  the read answer as deployed (no `changed`):
 *                                   every case passes
 *   RORA_READ_ECHO_SERVER=changed   the read answer plus `changed` (Android's ask):
 *                                   CE1-CE3 fail -- an edit is never shown
 *   RORA_READ_ECHO_SERVER=ring      the proposed protocol (helpers/readEchoVariants.mjs)
 *   RORA_SHARED_CLIENT_VARIANT=installed|proposed   (proposed + ring: every case passes)
 *
 *   sg docker -c "RORA_PROOF_STATE=/abs/state.json node --experimental-test-module-mocks --test tests/messagesReadEcho.pgproof.mjs"
 *   RORA_PROOF_EVIDENCE=/abs/out.json writes one record per case (traces, counts).
 */
import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { existsSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { startMessagesProofStack } from "./helpers/messagesProofStack.mjs";
import { mockRequireAuth, proofEnvironment, proofPeople, proofProvenance, startMessagesApp } from "./helpers/messagesProofApp.mjs";
import { loadSharedClient, forgetDevices } from "./helpers/sharedClient.mjs";
import { openMainConversation, INSTALLED_GLUE } from "./helpers/mainConversationHarness.mjs";

const STATE = process.env.RORA_PROOF_STATE;
const SERVER = process.env.RORA_READ_ECHO_SERVER || "deployed";
const CLIENT_COMMIT = process.env.RORA_SHARED_CLIENT || "9324bdf2";
const CLIENT_VARIANT = process.env.RORA_SHARED_CLIENT_VARIANT || "installed";
const EVIDENCE = process.env.RORA_PROOF_EVIDENCE || "";
if (!STATE || !path.isAbsolute(STATE)) throw new Error("RORA_PROOF_STATE=/absolute/state.json (current-schema proof environment) is required");
if (!["deployed", "changed", "ring"].includes(SERVER)) throw new Error("RORA_READ_ECHO_SERVER is deployed|changed|ring");

// The schema as it will be once the commit-order migration is applied, when the
// tree has it (RORA_PROOF_MIGRATIONS=none runs on production's schema as it is).
const COMMIT_ORDER = "TRACK_B_2026-10-03_message_commit_order.sql";
const MIGRATIONS = process.env.RORA_PROOF_MIGRATIONS !== "none" && existsSync(new URL(`../scripts/sql/${COMMIT_ORDER}`, import.meta.url)) ? [COMMIT_ORDER] : [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const evidence = { server: SERVER, client: { commit: CLIENT_COMMIT, variant: CLIENT_VARIANT }, cases: [] };
Object.assign(evidence, proofProvenance());
let stack, app, base, client, oracle, hubModule, variant, people;
const readStore = new AsyncLocalStorage();

before(async () => {
  stack = await startMessagesProofStack({ state: STATE, database: `msg_echo_${SERVER}_${CLIENT_VARIANT}`.slice(0, 44), migrations: MIGRATIONS });
  await proofEnvironment(stack);
  mockRequireAuth(mock);
  // The proposed protocol's server half replaces the emitter before anything
  // imports it (the model below included).
  variant = await import("./helpers/readEchoVariants.mjs");
  if (SERVER === "ring") await variant.installRingServer({ mock, readStore });
  // The model, unchanged, observed: the read's marker is kept for the answer
  // scaffold below. `?proof-real` is the real module under another URL.
  const realModel = await import(new URL("../roraArch/models/messagingModel.js?proof-real", import.meta.url).href);
  mock.module(new URL("../roraArch/models/messagingModel.js", import.meta.url).href, {
    namedExports: {
      ...realModel,
      markThreadRead: async (args) => {
        const marker = await realModel.markThreadRead(args);
        const store = readStore.getStore();
        if (store && args?.announce !== false) store.marker = marker;
        return marker;
      },
    },
  });
  app = await startMessagesApp({
    // The read answer, as the variant under test returns it. "deployed" passes
    // the real answer through untouched.
    beforeRouters: (express) => express.post(["/rora/main/messages/threads/:threadId/read", "/rora/main/messages/read"], (req, res, next) => {
      readStore.run({ echo: typeof req.body?.echo === "string" ? req.body.echo : null }, () => {
        const json = res.json.bind(res);
        res.json = (body) => {
          const store = readStore.getStore();
          if (SERVER === "changed" && res.statusCode === 200 && store?.marker && body && typeof body === "object") {
            body = { ...body, changed: store.marker.changed === true };
          }
          return json(body);
        };
        next();
      });
    }),
  });
  base = app.base;
  hubModule = await import("../realtimeArch/realtimeHub.js");
  people = proofPeople(stack, { firstPerson: 9_410_001, firstThread: 9_410_001 });

  const overrides = CLIENT_VARIANT === "proposed" ? variant.proposedClientOverrides() : {};
  client = await loadSharedClient({ commit: CLIENT_COMMIT, overrides, label: `${CLIENT_COMMIT}-${CLIENT_VARIANT}` });
  evidence.client.files = client.files;
  evidence.database = { name: stack.database, applied: stack.applied };
});

after(async () => {
  forgetDevices();
  app?.close();
  await stack?.stop();
  if (client?.dir) rmSync(client.dir, { recursive: true, force: true });
  if (EVIDENCE) writeFileSync(EVIDENCE, `${JSON.stringify(evidence, null, 1)}\n`);
});

// ─── People, threads and devices ─────────────────────────────────────────────

let deviceCount = 0;
const person = (label) => people.person(label);
const thread = (kind, members) => people.thread(kind, members);
async function phone(label, userId) {
  deviceCount += 1;
  const device = await client.device(`${label}${deviceCount}`, { base, userId });
  await device.login();
  return device;
}
/** A person acting through the API only (no conversation open). */
function actor(device) {
  const http = device.http;
  return {
    device,
    async send(threadId, text) {
      const res = await http.post("/rora/main/messages/send", { threadId, text }, { headers: { "Idempotency-Key": randomUUID() } });
      assert.equal(res.status, 201);
      return String(res.data.payload.id);
    },
    async edit(threadId, messageId, body) {
      const res = await http.patch(`/rora/main/messages/${messageId}`, { threadId, body });
      assert.equal(res.status, 200);
    },
    async remove(threadId, messageId) {
      const res = await http.delete(`/rora/main/messages/${messageId}`, { data: { threadId } });
      assert.equal(res.status, 200);
    },
    async read(threadId) { return (await http.post(`/rora/main/messages/threads/${threadId}/read`)).data; },
  };
}
async function truth(userId, threadId) {
  oracle ??= new Map();
  if (!oracle.has(userId)) oracle.set(userId, await phone("oracle", userId));
  const res = await oracle.get(userId).http.get(`/rora/main/messages/threads/${threadId}`, { params: { limit: 200 } });
  return res.data.messages.map((m) => ({ id: String(m.id), body: m.body, editedAt: m.editedAt || null }))
    .sort((a, b) => Number(a.id) - Number(b.id));
}
const glue = () => (CLIENT_VARIANT === "proposed" ? variant.proposedGlue() : INSTALLED_GLUE);
async function open(device, threadId, options = {}) {
  const view = openMainConversation(device, { threadId, glue: glue(), ...options });
  await view.opened;
  await view.waitFor((e) => e.kind === "status" && e.status === "SUBSCRIBED", "the stream to be open");
  await view.idle();
  return view;
}
/** A DM between A (the account under test, on phone A1) and P, with P's first message credited on A1. */
async function dmScene(name) {
  const A = await person(`${name}-a`); const P = await person(`${name}-p`);
  const t = await thread("dm", [A, P]);
  const peer = actor(await phone(`${name}-P`, P));
  const m1 = await peer.send(t, "first from P");
  const a1 = await open(await phone(`${name}-A`, A), t);
  await a1.waitFor((e) => e.kind === "read_answer", "the opening credit");
  await a1.idle();
  return { A, P, t, peer, m1, a1 };
}

/** The case's verdict: once nothing moves, the open conversation equals the server. */
async function converged(name, view, userId, threadId, extra = {}) {
  // Nothing stays parked: unclaimed gates go, held frames are delivered.
  view.device.releaseAll();
  view.device.passFrames();
  await view.idle();
  const seen = view.view();
  const server = await truth(userId, threadId);
  const record = { case: name, server: SERVER, client: CLIENT_VARIANT, converged: JSON.stringify(seen) === JSON.stringify(server),
    seen, truth: server, loads: view.loadCounts(), log: view.log, ...extra };
  evidence.cases.push(record);
  assert.deepEqual(seen, server, `${name}: the open conversation is stale`);
  return record;
}
const fullLoad = /^\/rora\/main\/messages\/threads\/\d+\?limit=40$/;
const sinceLoad = /^\/rora\/main\/messages\/threads\/\d+\?limit=40&since=/;
const readPost = /^\/rora\/main\/messages\/threads\/\d+\/read$/;
const heldCount = (device, n, what) => waitUntil(() => device.heldFrames().length >= n, what);
/** A step that only one client variant takes: true if it happened within `ms`. */
const maybe = (promise, ms = 600) => Promise.race([promise.then(() => true), sleep(ms).then(() => false)]);
async function waitUntil(check, what, timeoutMs = 10_000) {
  const until = Date.now() + timeoutMs;
  while (!check()) { if (Date.now() > until) throw new Error(`timed out waiting for ${what}`); await sleep(10); }
}

// ─── The cases ───────────────────────────────────────────────────────────────

test("smoke: an incoming message reaches the open conversation and is credited", async () => {
  const { t, peer, a1, A } = await dmScene("smoke");
  const mark = a1.log.length;
  await peer.send(t, "second from P");
  await a1.waitAfter(mark, (e) => e.kind === "read_answer", "the credit of the second message");
  await converged("smoke", a1, A, t);
});

/**
 * Arm the fold: P's next message reaches A1 (doorbell, reread) and A1 credits
 * it -- a credit past an earlier one, so the fold expects its echo. The read is
 * parked before it is sent; `answer` parks its answer too.
 */
async function armedRead({ a1, peer, t }, text = "second from P") {
  const dev = a1.device;
  const request = dev.hold({ method: "POST", url: readPost, phase: "request" });
  const answer = dev.hold({ method: "POST", url: readPost, phase: "response" });
  const mark = a1.log.length;
  const id = await peer.send(t, text);
  await request.entered;
  await a1.waitAfter(mark, (e) => e.kind === "expect", "the fold to be armed");
  return { id, request, answer };
}
const change = {
  insert: (s) => s.peer.send(s.t, "a new message from P"),
  edit: (s) => s.peer.edit(s.t, s.m1, "first from P, edited"),
  delete: (s) => s.peer.remove(s.t, s.m1),
};

for (const kind of ["insert", "edit", "delete"]) {
  for (const answered of ["before", "after"]) {
    for (const order of ["change first", "echo first"]) {
      const name = `${kind} rings ${answered === "before" ? "before" : "after"} the read's answer, ${order}`;
      test(name, async () => {
        const s = await dmScene(`${kind}-${answered}-${order.split(" ")[0]}`);
        const dev = s.a1.device;
        const read = await armedRead(s);
        dev.holdFrames();
        await change[kind](s);
        await heldCount(dev, 1, `the ${kind}'s doorbell`);
        read.request.release();                                  // the read moves the mark and rings
        await read.answer.entered;
        await heldCount(dev, 2, "the read's echo");
        const [first, second] = dev.heldFrames();                 // [change, echo] in emission order
        if (answered === "after") {
          const mark = s.a1.log.length;
          read.answer.release();
          await s.a1.waitAfter(mark, (e) => e.kind === "read_answer", "the read's answer");
        }
        dev.releaseFrames((held) => (order === "change first" ? [first, second] : [second, first]).filter((f) => held.includes(f)));
        if (answered === "before") read.answer.release();
        dev.passFrames();
        await converged(name, s.a1, s.A, s.t);
      });
    }
  }
}

test("coalesced bells: an edit, a delete, a new message and the echo in one burst", async () => {
  const s = await dmScene("burst");
  const dev = s.a1.device;
  const extra = await s.peer.send(s.t, "to be deleted");
  await s.a1.idle();
  const read = await armedRead(s, "fourth from P");
  dev.holdFrames();
  await s.peer.edit(s.t, s.m1, "first from P, edited");
  await s.peer.remove(s.t, extra);
  await s.peer.send(s.t, "fifth from P");
  read.request.release();
  await read.answer.entered;
  await heldCount(dev, 4, "four doorbells");
  read.answer.release();
  dev.passFrames();
  await converged("coalesced bells", s.a1, s.A, s.t);
});

test("two rapid incoming messages, both reads' answers delayed and returned in reverse order", async () => {
  const s = await dmScene("rapid");
  const dev = s.a1.device;
  const answers = [dev.hold({ method: "POST", url: readPost, phase: "response" }), dev.hold({ method: "POST", url: readPost, phase: "response" })];
  await s.peer.send(s.t, "rapid one");
  await answers[0].entered;                 // the first read has run on the server; its answer waits
  await s.peer.send(s.t, "rapid two");
  await answers[1].entered;                 // the second read too
  await s.peer.edit(s.t, s.m1, "first from P, edited");
  answers[1].release(); answers[0].release();
  await converged("two rapid messages, reverse answers", s.a1, s.A, s.t);
});

test("the stream drops while the read is on its way, and reconnects", async () => {
  const s = await dmScene("drop");
  const dev = s.a1.device;
  const read = await armedRead(s);
  dev.dropStream();
  read.request.release();
  read.answer.release();
  const mark = s.a1.log.length;
  await s.a1.waitAfter(mark, (e) => e.kind === "doorbell" && e.eventType === "RESYNC", "the reconnect's resync", 15_000);
  await s.peer.edit(s.t, s.m1, "first from P, edited");
  await converged("stream drop and reconnect", s.a1, s.A, s.t);
});

test("hidden to visible: changes while the app is in the background are reread when it is back", async () => {
  const s = await dmScene("hidden");
  s.a1.setVisible(false);
  await s.a1.idle();
  await s.peer.send(s.t, "while away");
  await s.peer.edit(s.t, s.m1, "first from P, edited");
  await s.a1.idle();
  s.a1.setVisible(true);
  await converged("hidden to visible", s.a1, s.A, s.t);
});

test("hidden right after an armed read, a change while hidden, then visible", async () => {
  const s = await dmScene("hidden-armed");
  const read = await armedRead(s);
  s.a1.setVisible(false);
  await s.peer.edit(s.t, s.m1, "first from P, edited");
  read.request.release(); read.answer.release();
  await s.a1.idle();
  s.a1.setVisible(true);
  await converged("hidden after an armed read", s.a1, s.A, s.t);
});

test("the account's other device reads at the same time, and P edits", async () => {
  const s = await dmScene("other-read");
  const a2 = await open(await phone("other-read-A2-", s.A), s.t);
  await a2.idle();
  const mark = s.a1.log.length;
  await s.peer.send(s.t, "for both devices");
  await s.a1.waitAfter(mark, (e) => e.kind === "read_post", "A1's credit");
  await s.peer.edit(s.t, s.m1, "first from P, edited");
  await converged("other device reads (A1)", s.a1, s.A, s.t);
  await converged("other device reads (A2)", a2, s.A, s.t);
});

test("the account's other device sends while A1's read is armed", async () => {
  const s = await dmScene("other-send");
  const a2 = actor(await phone("other-send-A2-", s.A));
  const read = await armedRead(s);
  await a2.send(s.t, "from my other phone");
  read.request.release(); read.answer.release();
  await s.peer.edit(s.t, s.m1, "first from P, edited");
  await converged("other device sends", s.a1, s.A, s.t);
});

// ─── The interleavings that separate the variants ───────────────────────────

test("CE1: delayed answers and a coalesced reread let one read's confirmation cover another read's fold", async () => {
  const s = await dmScene("ce1");
  const { a1, peer, t, m1 } = s;
  const dev = a1.device;
  // M2 rings; the reread it asks for (F0) has its answer parked.
  const f0 = dev.hold({ method: "GET", url: fullLoad, phase: "response" });
  await peer.send(t, "second from P");
  await f0.entered;
  // M3 rings while F0 is still on its way: one trailing full load F after it.
  const f = dev.hold({ method: "GET", url: fullLoad, phase: "response" });
  const r = dev.hold({ method: "POST", url: readPost, phase: "request" });
  const rAnswer = dev.hold({ method: "POST", url: readPost, phase: "response" });
  let mark = a1.log.length;
  await peer.send(t, "third from P");
  await a1.waitAfter(mark, (e) => e.kind === "doorbell", "M3's doorbell");
  dev.holdFrames();
  // F0 lands with M2: the fold is armed for read r, parked before it is sent. F goes out; its answer is parked.
  f0.release();
  await r.entered; await f.entered;
  // P edits M1: the first frame after the fold was armed.
  const sLoad = dev.hold({ method: "GET", url: sinceLoad, phase: "response" });
  await peer.edit(t, m1, "first from P, edited");
  await heldCount(dev, 1, "the edit's doorbell");
  mark = a1.log.length;
  dev.releaseFrames();
  await a1.waitAfter(mark, (e) => e.kind === "doorbell", "the edit's doorbell to be classified");
  // The installed fold fetches the folded doorbell with a since load; a client that rereads does not.
  await maybe(sLoad.entered);
  // r reaches the server now: M3 is stored, so r moves the mark and rings. Its echo and its answer wait.
  r.release();
  await rAnswer.entered;
  await heldCount(dev, 1, "r's echo");
  // The since load lands with M3: the fold is armed again, for read r', which the server answers unchanged.
  const r2Answer = dev.hold({ method: "POST", url: readPost, phase: "response" });
  sLoad.release();
  await maybe(r2Answer.entered);
  // r's echo, then r's answer, then r''s answer, then F's snapshot (older than the edit).
  mark = a1.log.length;
  dev.releaseFrames();
  await a1.waitAfter(mark, (e) => e.kind === "doorbell", "r's echo to be classified");
  rAnswer.release();
  await maybe(a1.waitAfter(mark, (e) => e.kind === "read_answer", "r's answer", 600).catch(() => {}));
  r2Answer.release();
  f.release();
  dev.passFrames();
  await converged("CE1 one read's confirmation covers another read's fold", a1, s.A, t);
});

test("CE2: the app goes to the background and back inside the fold's window; the echo rang while it was away", async () => {
  const s = await dmScene("ce2");
  const { a1, peer, t, m1 } = s;
  const dev = a1.device;
  const read = await armedRead(s);
  a1.setVisible(false);
  dev.modules.adapter.suspendRealtime();
  await waitUntil(() => !hubModule.__test.byUser.get(Number(s.A))?.size, "the server to drop A1's stream");
  let mark = a1.log.length;
  read.request.release(); read.answer.release();
  await a1.waitAfter(mark, (e) => e.kind === "read_answer", "the read's answer");
  mark = a1.log.length;
  dev.modules.adapter.resumeRealtime();
  a1.setVisible(true);
  await a1.waitAfter(mark, (e) => e.kind === "load_land" && e.as === "full", "the resync's reread");
  mark = a1.log.length;
  await peer.edit(t, m1, "first from P, edited");
  await a1.waitAfter(mark, (e) => e.kind === "doorbell", "the edit's doorbell");
  await converged("CE2 background and back inside the window", a1, s.A, t);
});

test("CE3: the hub drops a slow client's backlog (echo included) and resyncs; a later edit rings inside the window", async () => {
  const s = await dmScene("ce3");
  const { a1, peer, t, m1 } = s;
  const dev = a1.device;
  const read = await armedRead(s);
  dev.holdFrames();
  let mark = a1.log.length;
  read.request.release(); read.answer.release();
  await heldCount(dev, 1, "the read's echo");
  await a1.waitAfter(mark, (e) => e.kind === "read_answer", "the read's answer");
  // What realtimeHub.deliver does for a slow client: the backlog goes, one resync replaces it.
  dev.discardFrames();
  dev.passFrames();
  mark = a1.log.length;
  dev.inject("resync", { topic: null, reason: "slow_client" });
  await a1.waitAfter(mark, (e) => e.kind === "load_land" && e.as === "full", "the resync's reread");
  mark = a1.log.length;
  await peer.edit(t, m1, "first from P, edited");
  await a1.waitAfter(mark, (e) => e.kind === "doorbell", "the edit's doorbell");
  await converged("CE3 slow-client resync inside the window", a1, s.A, t);
});
