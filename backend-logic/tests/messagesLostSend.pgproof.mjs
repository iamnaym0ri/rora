/**
 * A sent message whose answer is lost (Android round 3, owner window A, step 2:
 * "the conversation showed the cue twice for about 2.2 s").
 *
 * The server commits the message and answers 201; the answer never reaches the
 * phone (a reset connection). The message's own doorbell makes the open
 * conversation reread, and the reread brings the server's copy while the
 * phone still shows its pending copy: two rows for one message, until the
 * send's retry -- 1.5 s later (reliableSendPolicy.js SEND_RETRY_DELAYS_MS) --
 * checks the operation and settles the pending row into the server's.
 *
 * Driven end to end: the real routes and realtime stream over the production
 * schema (helpers/messagesProofStack.mjs), the installed client's modules
 * (helpers/sharedClient.mjs) and MessagesSection's send and load paths
 * (helpers/mainConversationHarness.mjs). Measured: how long the view holds both
 * copies, and that the server holds exactly one. Three clients:
 *   installed           as shipped (9324bdf2);
 *   check-on-own-row    proposed, client only: a load that brings an own
 *                       message while a send's outcome is unknown runs that
 *                       send's operation check at once (exact: by operation id);
 *   operation-key       proposed, server additive + client: the caller's own
 *                       rows carry `clientOperationId` (main_messages already
 *                       stores it) and the load that brings the copy folds the
 *                       pending row of that operation.
 *
 *   sg docker -c "RORA_PROOF_STATE=/abs/state.json node --experimental-test-module-mocks --test tests/messagesLostSend.pgproof.mjs"
 */
import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { startMessagesProofStack } from "./helpers/messagesProofStack.mjs";
import { mockRequireAuth, proofEnvironment, proofPeople, proofProvenance, startMessagesApp } from "./helpers/messagesProofApp.mjs";
import { loadSharedClient, forgetDevices } from "./helpers/sharedClient.mjs";
import { openMainConversation } from "./helpers/mainConversationHarness.mjs";

const STATE = process.env.RORA_PROOF_STATE;
const EVIDENCE = process.env.RORA_PROOF_EVIDENCE || "";
const CLIENT_COMMIT = process.env.RORA_SHARED_CLIENT || "9324bdf2";
if (!STATE || !path.isAbsolute(STATE)) throw new Error("RORA_PROOF_STATE=/absolute/state.json (current-schema proof environment) is required");

const COMMIT_ORDER = "TRACK_B_2026-10-03_message_commit_order.sql";
const MIGRATIONS = process.env.RORA_PROOF_MIGRATIONS !== "none" && existsSync(new URL(`../scripts/sql/${COMMIT_ORDER}`, import.meta.url)) ? [COMMIT_ORDER] : [];
const evidence = { client: CLIENT_COMMIT, cases: [] };
Object.assign(evidence, proofProvenance());
let stack, app, client, people;
let deviceCount = 0;
// The proposed server half: own rows carry their operation id. Off unless a case turns it on.
let attachOperationKey = false;

before(async () => {
  stack = await startMessagesProofStack({ state: STATE, database: "msg_lost_send", migrations: MIGRATIONS });
  await proofEnvironment(stack);
  mockRequireAuth(mock);
  const realModel = await import(new URL("../roraArch/models/messagingModel.js?proof-real", import.meta.url).href);
  mock.module(new URL("../roraArch/models/messagingModel.js", import.meta.url).href, {
    namedExports: {
      ...realModel,
      getThreadForUser: async (userId, threadId, options) => {
        const payload = await realModel.getThreadForUser(userId, threadId, options);
        if (!attachOperationKey || !payload?.messages?.length) return payload;
        const own = payload.messages.filter((m) => Number(m.senderId) === Number(userId)).map((m) => String(m.id));
        if (!own.length) return payload;
        const keys = new Map((await stack.query("SELECT id::text, client_operation_id::text FROM main_messages WHERE id = ANY($1::bigint[])", [own]))
          .map((row) => [row.id, row.client_operation_id]));
        return { ...payload, messages: payload.messages.map((m) => (keys.get(String(m.id)) ? { ...m, clientOperationId: keys.get(String(m.id)) } : m)) };
      },
    },
  });
  app = await startMessagesApp();
  people = proofPeople(stack, { firstPerson: 9_450_001, firstThread: 9_450_001 });
  client = await loadSharedClient({ commit: CLIENT_COMMIT, label: `${CLIENT_COMMIT}-lost-send` });
  evidence.files = client.files;
  evidence.database = { name: stack.database, applied: stack.applied };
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

/** Send with the answer lost; return how long the view showed the message twice. */
async function lostAnswer(label, fix) {
  const [A, P] = [await people.person(`${label}-a`), await people.person(`${label}-p`)];
  const t = await people.thread("dm", [A, P]);
  const peer = await device(`${label}-p`, P);
  await peer.http.post("/rora/main/messages/send", { threadId: t, text: "hello" }, { headers: { "Idempotency-Key": randomUUID() } });
  const phone = await device(`${label}-a`, A);
  const view = openMainConversation(phone, { threadId: t });
  await view.opened;
  await view.waitFor((e) => e.kind === "status" && e.status === "SUBSCRIBED", "the stream to be open");
  await view.idle();

  const text = `the cue (${label})`;
  const timeline = [];
  const t0 = Date.now();
  const stop = view.observe((rows) => {
    const pending = rows.filter((r) => r.pending && r.body === text).length;
    const delivered = rows.filter((r) => !r.pending && r.body === text).length;
    const last = timeline[timeline.length - 1];
    if (!last || last.pending !== pending || last.delivered !== delivered) timeline.push({ t: Date.now() - t0, pending, delivered });
  });
  phone.hold({ method: "POST", url: /^\/rora\/main\/messages\/send$/, phase: "response", fail: true }).release();
  const sent = view.sendReliably(text, { fix });
  await sent;
  await view.idle();
  stop();
  const twice = [];
  let since = null;
  for (const point of timeline) {
    const both = point.pending > 0 && point.delivered > 0;
    if (both && since == null) since = point.t;
    if (!both && since != null) { twice.push(point.t - since); since = null; }
  }
  const stored = await stack.query("SELECT count(*)::int n FROM main_messages WHERE thread_id = $1 AND body = $2", [t, text]);
  const seen = view.view().filter((m) => m.body === text).length;
  const record = { case: label, fix: fix || "installed", duplicateWindowsMs: twice, storedCopies: stored[0].n, shownAtEnd: seen, timeline, log: view.log.filter((e) => /send|load_land|doorbell/.test(e.kind)) };
  evidence.cases.push(record);
  view.close();
  return record;
}

test("installed: a lost send's answer shows the message twice until the retry's operation check", async () => {
  const r = await lostAnswer("installed", null);
  assert.equal(r.storedCopies, 1, "the server holds one copy");
  assert.equal(r.shownAtEnd, 1, "one copy at the end");
  assert.equal(r.duplicateWindowsMs.length, 1, "the view showed two copies once");
  assert.ok(r.duplicateWindowsMs[0] >= 1000, `two copies for ${r.duplicateWindowsMs[0]} ms (the first retry waits 1.5 s)`);
});

test("proposed, client only: a load that brings an own message runs the unknown send's check at once", async () => {
  const r = await lostAnswer("check-now", "check-on-own-row");
  assert.equal(r.storedCopies, 1);
  assert.equal(r.shownAtEnd, 1);
  assert.ok(r.duplicateWindowsMs.every((ms) => ms < 500), `two copies for ${r.duplicateWindowsMs.join(", ")} ms (one round trip)`);
});

test("proposed, server additive: own rows carry the operation id and the load folds the pending copy", async () => {
  attachOperationKey = true;
  try {
    const r = await lostAnswer("operation-key", "operation-key");
    assert.equal(r.storedCopies, 1);
    assert.equal(r.shownAtEnd, 1);
    assert.deepEqual(r.duplicateWindowsMs, [], "the view never held two copies");
  } finally { attachOperationKey = false; }
});
