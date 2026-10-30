/**
 * Reviewer boundary cases. Assertions below describe observed defects, not acceptance.
 * Derived from exact candidate reconciliation harness.
 * PS-SAFE-API-011 held-text contract .5: the iMac's reviews #1289 (cdfc2419)
 * and #1293 (f8835044), R1-R4, as classes:
 *   R1 typed release outcomes (a 503 outcome_unknown is in doubt) and ONE
 *      truthful cancellation across the receipt, the fence and the held record;
 *   R2 durable reconciliation before any replay or final refusal (receiptless
 *      writes are never replayed; keyed ones answer from their receipt);
 *   R3 the exact namespace-bound operation lookup, paginated context reads and
 *      one field receipt for every answer (clears included);
 *   R4 the place (target and context) kept with the decision record.
 * The REAL gate, store, release dispatcher, requireAuth, operation service and
 * handlers over memoryTables. The writer below is synthetic but models the
 * database contract of the real routes: a keyed Main send writes its message
 * and its client_operation_receipts row in ONE step, refuses a tombstoned
 * operation (the a_client_operation_guard trigger: 409 operation_cancelled)
 * and answers a repeat from its receipt; cancel_client_operation_v1 is
 * modelled from its SQL (committed when the receipt exists, otherwise a
 * tombstone). Edits and unkeyed sends have no receipt. Only the nonsense
 * canary is used as text.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/heldTextReconcile.test.mjs
 */
import express from "express";
import request from "supertest";
import { z } from "zod";
import { generateKeyMaterial } from "../shared/protectedData.js";
import { beforeEach, describe, expect, test, vi } from "vitest";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const mocks = vi.hoisted(() => ({ memory: null, legalOk: true, mode: "ok", calls: [], docs: {}, sends: [], late: null, nextId: 500 }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../roraArch/services/legalConsentService.js", async (importOriginal) => ({ ...(await importOriginal()), getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: mocks.legalOk })) }));
vi.mock("../roraArch/models/lifecycleVisibility.js", async (importOriginal) => ({ ...(await importOriginal()), getAccountLifecycle: vi.fn(async () => null) }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn() } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
// ADAPTED (server, #1301 fix): migration 11's write fence, modelled (the real trigger: tests/heldTexts.pgproof.mjs).
const { heldTextDecisionFence } = await import("./helpers/heldTextFenceModel.mjs");
const { default: requireAuth } = await import("../middlewares/requireAuth.js");
const { validate } = await import("../middlewares/validate.js");
const { screenTextBeforeWrite, clientOperationReceipt } = await import("../middlewares/textScreeningGate.js");
const held = await import("../moderationArch/textSafety/heldTextService.js");
const { dispatchHeldRelease, classifyAnswer } = await import("../moderationArch/textSafety/heldTextRelease.js");
const { invalidateEmergencyCache } = await import("../moderationArch/emergencyMiddleware.js");
const { getOperationResult, cancelOperationRequest } = await import("../roraArch/reliability/operationService.js");

const HOLD = "[sweep-test] zqxv-canary-hold";
const OP = "11111111-2222-4333-8444-555555555555";
const OP2 = "33333333-4444-4555-8666-777777777777";
const ACTOR = { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", tier: "admin" };
const notices = [];
const t = () => mocks.memory.tables;
const rowOf = (id) => t().held_texts.find((r) => r.id === id);

const tombstoned = (key) => t().client_operation_tombstones.some((r) => r.user_id === 30 && r.kind === "main_message" && r.operation_id === key);
const receiptOf = (key) => t().client_operation_receipts.find((r) => r.user_id === 30 && r.kind === "main_message" && r.operation_id === key);
/** One durable step: the message and its receipt together (the receipt trigger). */
function commitSend(key, text) {
  const id = mocks.nextId++;
  mocks.sends.push({ id, text, key: key || null });
  if (key) t().client_operation_receipts.push({ user_id: 30, kind: "main_message", operation_id: key, result_id: id, request_hash: null, created_at: new Date().toISOString() });
  return id;
}

function router() {
  const r = express.Router();
  const sendSchema = z.object({ threadId: z.coerce.number().int().positive(), text: z.string().trim().min(1).max(2000) });
  const send = async (req, res) => {
    const key = req.get("Idempotency-Key")?.toLowerCase() || null;
    mocks.calls.push({ kind: "send", key, legal: mocks.legalOk });
    if (key && tombstoned(key)) return res.status(409).json({ code: "operation_cancelled" });
    if (key && receiptOf(key)) return res.status(201).json({ ok: true, id: receiptOf(key).result_id, replayed: true });
    const mode = mocks.mode;
    if (mode === "forbidden") return res.status(403).json({ code: "thread_access_denied" });
    if (mode === "fail_no_write") return res.status(500).json({ code: "message_send_failed" });
    if (mode === "late") {
      await mocks.late.promise;
      commitSend(key, req.body.text);
      return res.status(201).json({ ok: true });
    }
    commitSend(key, req.body.text);
    if (mode === "commit_then_503") return res.status(503).json({ code: "outcome_unknown" });
    if (mode === "commit_then_500") return res.status(500).json({ code: "message_send_failed" });
    return res.status(201).json({ ok: true });
  };
  const edit = (kind) => async (req, res) => {
    mocks.calls.push({ kind, id: req.params.messageId || req.params.commentId, legal: mocks.legalOk });
    const text = req.body.body ?? req.body.content ?? req.body.text;
    if (mocks.mode === "forbidden") return res.status(403).json({ code: "thread_access_denied" });
    if (mocks.mode === "fail_no_write") return res.status(500).json({ code: "edit_failed" });
    mocks.docs[`${kind}:${req.params.messageId || req.params.commentId}`] = text;
    if (mocks.mode === "commit_then_500") return res.status(500).json({ code: "edit_failed" });
    return res.status(200).json({ ok: true });
  };
  const profile = (kind) => async (req, res) => { mocks.calls.push({ kind, body: req.body }); mocks.docs[kind] = req.body; return res.json({ ok: true }); };
  r.post("/messages/send", requireAuth, validate(sendSchema), screenTextBeforeWrite("main_dm", ["text"], { existingOperation: clientOperationReceipt("main_message") }), send);
  r.patch("/messages/:messageId", requireAuth, screenTextBeforeWrite("main_dm", ["body"]), edit("main_message"));
  r.patch("/chat/messages/:messageId", requireAuth, screenTextBeforeWrite("verse_chat", ["content"]), edit("verse_chat_message"));
  r.patch("/:id/reader/works/:workId/discussion/:commentId", requireAuth, screenTextBeforeWrite("reader_comment", ["text"]), edit("reader_comment"));
  r.patch("/:id/reader/profiles/me", requireAuth, screenTextBeforeWrite("verse_profile", ["displayName", "bio", "links"]), profile("reader_profile"));
  r.post("/updateProfile", requireAuth, screenTextBeforeWrite("main_profile", ["bio"]), profile("main_profile"));
  return r;
}
const ROUTER = router();
function app(userId = 30) {
  const a = express();
  a.use(express.json());
  a.use((req, _res, next) => { req.session = { user: { id: userId } }; req.user = { id: userId }; next(); });
  a.use("/rora/main", ROUTER);
  a.use("/verses", ROUTER);
  a.get("/held-text", (req, res) => held.heldTextReadHandler(req, res));
  a.get("/held-text/operation", (req, res) => held.heldTextOperationHandler(req, res));
  a.get("/held-text/:heldId", (req, res) => held.heldTextItemHandler(req, res));
  a.post("/held-text/:heldId/withdraw", (req, res) => held.heldTextWithdrawHandler(req, res));
  a.get("/actions/:kind/:operationId", getOperationResult);
  a.post("/actions/:kind/:operationId/cancel", cancelOperationRequest);
  return a;
}
const mounts = [{ path: "/rora/main", load: async () => ROUTER }, { path: "/verses", load: async () => ROUTER }];
const dispatch = (opts = {}) => (row) => dispatchHeldRelease(row, { mounts, ...opts });
const notify = (row, opts) => held.notifySender(row, { ...opts, createEvent: async (event) => { if (mocks.noticeFails) throw new Error("inbox unavailable"); notices.push(event); return event; } });
const release = (heldId, { now = Date.now(), ...opts } = {}) => held.releaseHeldText({ heldId, actor: ACTOR, now }, { dispatch: dispatch(opts), notify });
const maintain = (now) => held.runHeldTextMaintenance({ now }, { notify });
const DAY = 24 * 3600 * 1000;

async function holdDm({ key = OP, text = HOLD } = {}) {
  const req = request(app()).post("/rora/main/messages/send");
  if (key) req.set("Idempotency-Key", key);
  const res = await req.send({ threadId: "2", text });
  expect(res.status).toBe(202);
  return res.body.heldId;
}

beforeEach(() => {
  Object.assign(mocks, { legalOk: true, mode: "ok", calls: [], docs: {}, sends: [], late: null, nextId: 500, noticeFails: false });
  notices.length = 0;
  mocks.memory = createMemoryTables({
    rora: [{ id: 30, username: "sweep_a16", name: "Sweep A16", role: "user", birth_date: "2000-01-01", eligibility_review_required: false, email: "a16@example.test" },
      { id: 31, username: "other", name: "Other", role: "user", birth_date: "2000-01-01", eligibility_review_required: false, email: "o@example.test" }],
    user_profiles: [], moderation_subject_state: [], held_texts: [], client_operation_receipts: [], client_operation_tombstones: [], main_messages: [],
    platform_emergency_state: [{ id: 1, state: "normal", message: null }],
  }, {
    beforeUpdate: { held_texts: heldTextDecisionFence },
    // The unique operation index, and migration 11's column default for expires_at (memoryTables applies none).
    triggers: { held_texts: (row, tables) => {
      if (row.operation_key && tables.held_texts.filter((x) => x.user_id === row.user_id && x.operation_scope === row.operation_scope && x.operation_key === row.operation_key).length > 1) return { code: "23505" };
      row.expires_at ??= new Date(Date.parse(row.created_at) + 14 * DAY).toISOString();
      return null;
    } },
    rpc: {
      // cancel_client_operation_v1, from its SQL: the receipt wins; otherwise a tombstone (ON CONFLICT DO NOTHING).
      cancel_client_operation_v1: (args, tables) => {
        if (mocks.fenceFails === "before") throw Object.assign(new Error("connection reset"), { code: "08006" });
        const receipt = tables.client_operation_receipts.find((r) => r.user_id === args.p_user && r.kind === args.p_kind && r.operation_id === args.p_operation);
        if (receipt) return [{ state: "committed", result_id: receipt.result_id }];
        if (!tables.client_operation_tombstones.some((r) => r.user_id === args.p_user && r.kind === args.p_kind && r.operation_id === args.p_operation)) {
          tables.client_operation_tombstones.push({ user_id: args.p_user, kind: args.p_kind, operation_id: args.p_operation, reason: args.p_reason ?? "client_cancelled", cancelled_at: new Date().toISOString() });
        }
        if (mocks.fenceFails === "after") throw Object.assign(new Error("response lost"), { code: "08006" });
        return [{ state: "cancelled", result_id: null }];
      },
    },
  });
  mocks.fenceFails = null;
  invalidateEmergencyCache();
});

test("R2 first release: a committed operation followed by an auth denial is still recorded as unsent", async () => {
  const heldId = await holdDm();
  commitSend(OP, "[sweep-test] normal writer committed");
  mocks.legalOk = false;
  const result = await release(heldId);
  expect(result).toMatchObject({ state: "release_failed", detail: "legal_acceptance_required", notice: "sent" });
  expect(receiptOf(OP)).toBeTruthy();
  expect(mocks.sends).toHaveLength(1);
  expect(notices[0].actionPayload.kind).toBe("held_text_refused");
  expect(mocks.calls).toHaveLength(0);
});

test("R2 superseded receipt: exact held lookup and retry classify an operation_committed copy as refused", async () => {
  const heldId = await holdDm();
  commitSend(OP, "[sweep-test] normal writer committed");
  await expect(held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_operation_committed" });
  const row = rowOf(heldId);
  expect(row).toMatchObject({ state: "release_failed", decision_detail: "operation_committed" });
  const item = await request(app()).get("/held-text/operation").query({ scope: row.operation_scope, operationId: OP });
  expect(item.body.item).toMatchObject({ state: "release_failed", reason: "operation_committed" });
  // The held status API itself declares refusal, although the ordinary receipt read wins when used.
  const status = await held.heldOperationStatus({ userId: 30, kind: "main_message", operationId: OP });
  expect(status).toMatchObject({ status: 422, body: { code: "content_refused", state: "release_failed" } });
  expect((await request(app()).get(`/actions/main_message/${OP}`)).body).toMatchObject({ code: "operation_committed_unavailable", committed: true });
});
