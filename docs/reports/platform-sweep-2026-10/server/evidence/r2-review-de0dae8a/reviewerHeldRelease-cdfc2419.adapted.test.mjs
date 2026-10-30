/** Independent review of cdfc2419, PS-SAFE-API-011. Assertions describe
 * observed defects, NOT acceptance. Real gate/store/dispatcher/current-auth
 * path over memoryTables; synthetic writer models durable commit then lost
 * acknowledgement. No production, network provider, real account or real term.
 * Harness derived from candidate heldTextRelease.test.mjs; additional cases
 * below are reviewer-authored. Copy into candidate backend-logic/tests to run.
 */
import express from "express";
import request from "supertest";
import { z } from "zod";
import { generateKeyMaterial } from "../shared/protectedData.js";
import { beforeEach, describe, expect, test, vi } from "vitest";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const mocks = vi.hoisted(() => ({ memory: null, legalOk: true, lifecycle: null, contained: false, limited: false, handler: "ok", calls: [], noticeFails: false }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../roraArch/services/legalConsentService.js", async (importOriginal) => ({ ...(await importOriginal()), getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: mocks.legalOk })) }));
vi.mock("../roraArch/models/lifecycleVisibility.js", async (importOriginal) => ({ ...(await importOriginal()), getAccountLifecycle: vi.fn(async () => mocks.lifecycle) }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn() } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
// ADAPTED (server, #1301): migration 11's write fence, modelled (the real trigger: tests/heldTexts.pgproof.mjs).
const { heldTextDecisionFence } = await import("./helpers/heldTextFenceModel.mjs");
const { default: requireAuth } = await import("../middlewares/requireAuth.js");
const { validate } = await import("../middlewares/validate.js");
const { screenTextBeforeWrite, clientOperationReceipt } = await import("../middlewares/textScreeningGate.js");
const held = await import("../moderationArch/textSafety/heldTextService.js");
const { dispatchHeldRelease, classifyAnswer } = await import("../moderationArch/textSafety/heldTextRelease.js");
const { invalidateEmergencyCache } = await import("../moderationArch/emergencyMiddleware.js");

const HOLD = "zqxv-canary-hold";
const OP = "11111111-2222-4333-8444-555555555555";
const ACTOR = { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", tier: "admin" };
const notices = [];
const queries = [];

function productionShapedRouter() {
  const r = express.Router();
  // A router-level authority gate, as Verse containment is in verseController.
  r.use((req, res, next) => (mocks.contained ? res.status(423).json({ code: "verse_contained" }) : next()));
  const limit = (req, res, next) => (mocks.limited ? res.status(429).json({ error: "Too many requests" }) : next());
  // Coerces: the release validates the body AS SENT (threadId "2"), as the original request did.
  const sendSchema = z.object({ threadId: z.coerce.number().int().positive(), text: z.string().trim().min(1).max(2000) });
  const editSchema = z.object({ body: z.string().trim().min(1) });
  const record = (kind) => async (req, res) => {
    mocks.calls.push({ kind, userId: req.user?.id, username: req.session?.user?.username, body: req.body, params: { ...req.params }, key: req.get("Idempotency-Key"), baseUrl: req.baseUrl });
    queries.push({ ...req.query });
    mocks.document = req.body.body ?? req.body.content ?? req.body.text;
    // ADAPTED (server, #1301): a keyed Main send writes its receipt in the same transaction (record_client_operation_v1).
    const key = String(req.get("Idempotency-Key") || "").toLowerCase();
    if (kind === "send" && key) mocks.memory.tables.client_operation_receipts.push({ user_id: req.user?.id, kind: "main_message", operation_id: key, result_id: 501, request_hash: null, created_at: new Date().toISOString() });
    if (mocks.handler === "unknown503") return res.status(503).json({ code: "outcome_unknown" });
    if (mocks.handler === "throw") throw new Error("handler raised");
    if (mocks.handler === "hang") return undefined;
    if (mocks.handler === "forbidden") return res.status(403).json({ code: "thread_access_denied" });
    if (mocks.handler === "server_error") return res.status(500).json({ code: "message_send_failed" });
    return res.status(201).json({ ok: true, id: 501 });
  };
  r.post("/messages/send", requireAuth, limit, validate(sendSchema), screenTextBeforeWrite("main_dm", ["text"], { existingOperation: clientOperationReceipt("main_message") }), record("send"));
  r.patch("/messages/:messageId", requireAuth, validate(editSchema), screenTextBeforeWrite("main_dm", ["body"]), record("edit"));
  r.patch("/chat/messages/:messageId", requireAuth, screenTextBeforeWrite("verse_chat", ["content"]), record("verse-edit"));
  return r;
}
const ROUTER = productionShapedRouter();
function app() {
  const a = express();
  a.use(express.json());
  a.use((req, _res, next) => { req.session = { user: { id: 30 } }; next(); });
  a.use("/rora/main", ROUTER);
  a.use("/verses", ROUTER);
  return a;
}
const dispatch = (opts = {}) => (row) => dispatchHeldRelease(row, { mounts: [{ path: "/rora/main", load: async () => ROUTER }, { path: "/verses", load: async () => ROUTER }], ...opts });
const notify = (row, opts) => held.notifySender(row, { ...opts, createEvent: async (event) => { if (mocks.noticeFails) throw new Error("inbox unavailable"); notices.push(event); return event; } });
const release = (heldId, opts = {}, now = Date.now()) => held.releaseHeldText({ heldId, actor: ACTOR, now }, { dispatch: dispatch(opts), notify });
const rowOf = (id) => mocks.memory.tables.held_texts.find((r) => r.id === id);

async function holdOne({ text = `[sweep-test] ${HOLD}`, threadId = "2" } = {}) {
  const res = await request(app()).post("/rora/main/messages/send").set("Idempotency-Key", OP).send({ threadId, text });
  expect(res.status).toBe(202);
  expect(mocks.calls).toHaveLength(0);
  return res.body.heldId;
}

beforeEach(() => {
  Object.assign(mocks, { legalOk: true, lifecycle: null, contained: false, limited: false, handler: "ok", calls: [], noticeFails: false });
  notices.length = 0;
  mocks.memory = createMemoryTables({
    rora: [{ id: 30, username: "sweep_a16", name: "Sweep A16", role: "user", birth_date: "2000-01-01", eligibility_review_required: false, email: "a16@example.test" }],
    user_profiles: [], moderation_subject_state: [], client_operation_receipts: [], held_texts: [],
    platform_emergency_state: [{ id: 1, state: "normal", message: null }],
  }, { beforeUpdate: { held_texts: heldTextDecisionFence } });
  invalidateEmergencyCache();
});


const { getOperationResult } = await import("../roraArch/reliability/operationService.js");
const answer = () => ({ statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, set() { return this; }, json(body) { this.body = body; return this; } });

test("R1: a commit with 503 outcome_unknown goes back to held and may be refused as if nothing was written", async () => {
  const id = await holdOne();
  mocks.handler = "unknown503";
  await expect(release(id)).rejects.toMatchObject({ code: "held_text_release_retry" });
  expect(mocks.document).toBe(`[sweep-test] ${HOLD}`);
  expect(rowOf(id).state).toBe("held");
  expect((await held.refuseHeldText({ heldId: id, actor: ACTOR }, { notify })).state).toBe("refused");
  expect(notices[0].actionPayload.kind).toBe("held_text_refused");
  expect(mocks.document).toBe(`[sweep-test] ${HOLD}`);
});

test("R2: stale takeover replays an unkeyed edit and overwrites a newer edit after an in-doubt commit", async () => {
  const first = await request(app()).patch("/rora/main/messages/339").send({ body: `[sweep-test] ${HOLD}` });
  expect(first.status).toBe(202);
  const id = first.body.heldId;
  expect(rowOf(id).operation_key).toBeNull();
  const t = Date.now();
  mocks.handler = "server_error";
  await expect(release(id, {}, t)).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
  expect(mocks.document).toBe(`[sweep-test] ${HOLD}`);
  mocks.document = "[sweep-test] later user edit";
  mocks.handler = "ok";
  expect((await release(id, {}, t + held.RELEASE_CLAIM_STALE_MS + 1)).state).toBe("released");
  expect(mocks.calls).toHaveLength(2);
  expect(mocks.calls.every(c => !c.key)).toBe(true);
  expect(mocks.document).toBe(`[sweep-test] ${HOLD}`);
});

test("R2: a later auth denial declares release_failed although the earlier in-doubt release wrote", async () => {
  const id = await holdOne();
  const t = Date.now();
  mocks.handler = "server_error";
  await expect(release(id, {}, t)).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
  expect(mocks.document).toBe(`[sweep-test] ${HOLD}`);
  mocks.legalOk = false;
  const result = await release(id, {}, t + held.RELEASE_CLAIM_STALE_MS + 1);
  expect(result).toMatchObject({ state: "release_failed", detail: "legal_acceptance_required" });
  expect(mocks.calls).toHaveLength(1);
  expect(notices[0].actionPayload.kind).toBe("held_text_refused");
  expect(mocks.document).toBe(`[sweep-test] ${HOLD}`);
});

test("R3: authoritative operation GET reports not-found while the same Main DM operation is held", async () => {
  const id = await holdOne();
  const res = answer();
  await getOperationResult({ user: { id: 30 }, params: { kind: "main_message", operationId: OP } }, res);
  expect(rowOf(id).state).toBe("held");
  expect(rowOf(id).operation_key).toBe(OP);
  expect(res.statusCode).toBe(404);
  expect(res.body).toEqual({ code: "operation_not_found" });
  expect((await held.listOwnHeldTexts({ userId: 30 }))[0]).not.toHaveProperty("operationId");
});

test("R4: decision erases Verse context; the final retry and inbox notice cannot locate the edited message", async () => {
  const path = "/verses/chat/messages/77?verseType=custom&verseId=61";
  const body = { content: `[sweep-test] ${HOLD}`, channelKey: "general" };
  const first = await request(app()).patch(path).set("Idempotency-Key", OP).send(body);
  expect(first.status).toBe(202);
  expect(first.body.context).toMatchObject({ verseType: "custom", verseId: "61", channelKey: "general", messageId: "77" });
  expect((await release(first.body.heldId)).state).toBe("released");
  const again = await request(app()).patch(path).set("Idempotency-Key", OP).send(body);
  expect(again.status).toBe(200);
  expect(again.body.code).toBe("held_text_released");
  expect(again.body.context).toEqual({});
  expect(rowOf(first.body.heldId).request).toBeNull();
  expect(notices[0].actionPayload).not.toHaveProperty("context");
  expect(notices[0].navTarget).toEqual({ route: "verse_chat_message", id: "77" });
});
