/**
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
// Owner decision, 25 Nov 2026 (#2834): DMs and invite-only Verses are not screened (textPolicy.js; proven in
// textPolicyScope.test.mjs). This file proves the hold machinery itself on the same routes as before, so every
// surface is screened here and the public spam limits are off.
vi.mock("../moderationArch/textSafety/textPolicy.js", async (importOriginal) => ({ ...(await importOriginal()), resolveTextPolicy: async () => "extreme" }));
vi.mock("../moderationArch/textSafety/textSpamLimits.js", async (importOriginal) => ({ ...(await importOriginal()), checkPublicSpam: async () => null }));
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const mocks = vi.hoisted(() => ({ memory: null, legalOk: true, mode: "ok", calls: [], docs: {}, sends: [], late: null, nextId: 500 }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../roraArch/services/legalConsentService.js", async (importOriginal) => ({ ...(await importOriginal()), getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: mocks.legalOk })) }));
vi.mock("../roraArch/models/lifecycleVisibility.js", async (importOriginal) => ({ ...(await importOriginal()), getAccountLifecycle: vi.fn(async () => null) }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn() } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { heldTextDecisionFence, heldTextReceiptFence } = await import("./helpers/heldTextFenceModel.mjs");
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
/**
 * One durable step: the message and its receipt together (the receipt
 * trigger), behind migration 11's receipt fence (modelled): once the
 * operation's held copy was decided as not written, the whole write is
 * refused (RMS11) and nothing is kept. Returns the id, or null when refused.
 */
function commitSend(key, text, kind = "main_message") {
  const id = mocks.nextId++;
  const receipt = key ? { user_id: 30, kind, operation_id: key, result_id: id, request_hash: null, created_at: new Date().toISOString() } : null;
  if (receipt && heldTextReceiptFence("client_operation")(receipt, t())) { mocks.refusedWrites.push({ key, kind }); return null; }
  mocks.sends.push({ id, text, key: key || null, kind });
  if (receipt) t().client_operation_receipts.push(receipt);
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
    // RMS11 is definite (the write rolled back): the route's generic failure.
    if (commitSend(key, req.body.text) === null) return res.status(500).json({ code: "message_send_failed" });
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
  // A keyed Main comment edit (mutate_owned_rora_comment_v2): the update and its main_comment_edit receipt in one step.
  r.patch("/content/:postId/interactions/:commentId", requireAuth, screenTextBeforeWrite("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment_edit") }), async (req, res) => {
    const key = req.get("Idempotency-Key")?.toLowerCase() || null;
    mocks.calls.push({ kind: "comment_edit", key, legal: mocks.legalOk });
    if (key && t().client_operation_receipts.some((r) => r.kind === "main_comment_edit" && r.operation_id === key)) return res.status(200).json({ ok: true, replayed: true });
    if (mocks.mode === "forbidden") return res.status(403).json({ code: "comment_access_denied" });
    if (commitSend(key, req.body.text, "main_comment_edit") === null) return res.status(500).json({ code: "comment_edit_failed" });
    mocks.docs[`comment:${req.params.commentId}`] = req.body.text;
    return res.status(200).json({ ok: true });
  });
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
  Object.assign(mocks, { legalOk: true, mode: "ok", calls: [], docs: {}, sends: [], refusedWrites: [], late: null, nextId: 500, noticeFails: false, duringDecision: null });
  notices.length = 0;
  mocks.memory = createMemoryTables({
    rora: [{ id: 30, username: "sweep_a16", name: "Sweep A16", role: "user", birth_date: "2000-01-01", eligibility_review_required: false, email: "a16@example.test" },
      { id: 31, username: "other", name: "Other", role: "user", birth_date: "2000-01-01", eligibility_review_required: false, email: "o@example.test" }],
    user_profiles: [], moderation_subject_state: [], held_texts: [], client_operation_receipts: [], client_operation_tombstones: [], main_messages: [],
    platform_emergency_state: [{ id: 1, state: "normal", message: null }],
  }, {
    // Migration 11's write fence on held_texts (modelled; the real trigger is proven in heldTexts.pgproof.mjs).
    // `mocks.duringDecision`: a normal write of that operation lands while the decision waits for the operation's lock.
    beforeUpdate: { held_texts: (row, next, tables) => {
      if (mocks.duringDecision && row.operation_key === mocks.duringDecision.key) {
        const { key, kind } = mocks.duringDecision; mocks.duringDecision = null; commitSend(key, "[sweep-test] normal write landing during the decision", kind);
      }
      return heldTextDecisionFence(row, next, tables);
    } },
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

describe("R1: typed release outcomes", () => {
  test("only answers typed as pre-write are retried; a 503 outcome_unknown, any other 5xx and a coded 429 are in doubt", () => {
    expect(classifyAnswer(503, { code: "outcome_unknown" }).kind).toBe("in_doubt");
    expect(classifyAnswer(503, { code: "operation_receipt_unavailable" }).kind).toBe("in_doubt");
    expect(classifyAnswer(503, {}).kind).toBe("in_doubt");
    expect(classifyAnswer(429, { code: "dm_rate_limited" }).kind).toBe("in_doubt");
    for (const code of ["account_status_unavailable", "writes_disabled", "platform_lockdown", "text_screening_unavailable", "reliable_operation_unavailable"]) {
      expect(classifyAnswer(503, { code }).kind).toBe("retry");
    }
    expect(classifyAnswer(429, { error: "Too many requests" })).toEqual({ kind: "retry", status: 429, code: "rate_limited" });
    expect(classifyAnswer(403, { code: "thread_access_denied" }).kind).toBe("refused");
  });

  test("a write that commits and answers 503 outcome_unknown stays in doubt: never refused, never withdrawn or expired as unwritten; its receipt decides it (released, no second write)", async () => {
    const heldId = await holdDm();
    mocks.mode = "commit_then_503";
    const t0 = Date.now();
    await expect(release(heldId, { now: t0 })).rejects.toMatchObject({ code: "held_text_release_in_doubt", replayable: true });
    expect(mocks.sends).toHaveLength(1);
    expect(rowOf(heldId)).toMatchObject({ state: "releasing", decision_detail: "outcome_unknown" });
    await expect(held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_release_in_progress" });
    // The sender's cancel: the fence answers committed, so the answer is committed (never cancelled).
    const cancel = await request(app()).post(`/held-text/${heldId}/withdraw`);
    expect(cancel.body).toMatchObject({ state: "committed", committed: true, heldId });
    expect(rowOf(heldId).state).toBe("releasing");
    // Expiry closes it from the receipt: released, the sender told it was sent.
    await maintain(t0 + 15 * DAY);
    expect(rowOf(heldId)).toMatchObject({ state: "released", decision_detail: "released", request: null });
    expect(notices.map((n) => n.actionPayload.kind)).toEqual(["held_text_released"]);
    expect(mocks.calls).toHaveLength(1);
    expect(mocks.sends).toHaveLength(1);
  });

  test("Release again after an in-doubt commit reads the receipt first: released with no second dispatch", async () => {
    const heldId = await holdDm();
    mocks.mode = "commit_then_500";
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
    mocks.mode = "ok";
    expect(await release(heldId)).toMatchObject({ state: "released", notice: "sent" });
    expect(mocks.calls).toHaveLength(1);
    expect(mocks.sends).toHaveLength(1);
  });
});

describe("R1: one truthful cancellation (#1293)", () => {
  test("commit DURING cancel (the fence answers committed): the reliable cancel answers committed, the held copy is closed, GET agrees", async () => {
    await holdDm();
    const rpc = mocks.memory.client.rpc;
    mocks.memory.client.rpc = async (name, args) => { if (name === "cancel_client_operation_v1") commitSend(OP, "normal write"); return rpc(name, args); };
    const cancel = await request(app()).post(`/actions/main_message/${OP}/cancel`);
    expect(cancel.status).toBe(200);
    expect(cancel.body).toMatchObject({ state: "committed", committed: true, operationId: OP });
    expect(t().held_texts[0]).toMatchObject({ state: "released", decision_detail: "operation_committed", request: null });
    expect(notices).toHaveLength(0);
    expect((await request(app()).get(`/actions/main_message/${OP}`)).body).toMatchObject({ code: "operation_committed_unavailable", committed: true });
  });

  test("commit BEFORE cancel (the held copy's operation already has a receipt): committed, and the held copy is closed", async () => {
    await holdDm();
    commitSend(OP, "normal write");
    const cancel = await request(app()).post(`/actions/main_message/${OP}/cancel`);
    expect(cancel.body).toMatchObject({ state: "committed", committed: true });
    expect(t().held_texts[0]).toMatchObject({ state: "released", decision_detail: "operation_committed" });
    // And a moderator can no longer refuse it.
    await expect(held.refuseHeldText({ heldId: t().held_texts[0].id, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_already_decided" });
  });

  test("a lost fence response changes nothing it cannot prove: 503, the record stays held; the retry converges (a tombstone written before the loss answers cancelled)", async () => {
    const heldId = await holdDm();
    mocks.fenceFails = "before";
    let res = await request(app()).post(`/actions/main_message/${OP}/cancel`);
    expect([res.status, res.body.code]).toEqual([503, "temporarily_unavailable"]);
    expect(rowOf(heldId).state).toBe("held");
    mocks.fenceFails = "after";
    res = await request(app()).post(`/held-text/${heldId}/withdraw`);
    expect([res.status, res.body.code]).toEqual([503, "held_text_unavailable"]);
    expect(rowOf(heldId).state).toBe("held");
    expect(tombstoned(OP)).toBe(true);
    mocks.fenceFails = null;
    res = await request(app()).post(`/actions/main_message/${OP}/cancel`);
    expect(res.body).toMatchObject({ state: "cancelled", heldId });
    expect(rowOf(heldId)).toMatchObject({ state: "withdrawn", request: null });
    // The operation can never commit now.
    mocks.mode = "ok";
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_already_decided" });
  });

  test("the direct withdrawal honours a committed fence answer too", async () => {
    const heldId = await holdDm();
    const response = { statusCode: 200, status(s) { this.statusCode = s; return this; }, set() { return this; }, json(body) { this.body = body; return this; } };
    await held.heldTextWithdrawHandler({ user: { id: 30 }, params: { heldId } }, response, { tombstone: async () => ({ state: "committed", resultId: "501" }) });
    expect(response.body).toMatchObject({ ok: true, state: "committed", committed: true, heldId });
    expect(rowOf(heldId)).toMatchObject({ state: "released", decision_detail: "operation_committed" });
    const failed = { ...response, statusCode: 200 };
    const other = await holdDm({ key: OP2 });
    await held.heldTextWithdrawHandler({ user: { id: 30 }, params: { heldId: other } }, failed, { tombstone: async () => { throw new Error("fence unavailable"); } });
    expect([failed.statusCode, failed.body.code]).toEqual([503, "held_text_unavailable"]);
    expect(rowOf(other).state).toBe("held");
  });

  test("a cancel while a release runs: the fence wins, the release's write is refused by the guard and recorded as the sender's withdrawal (no notice)", async () => {
    const heldId = await holdDm();
    let cancel;
    const racing = async (row) => { cancel = await request(app()).post(`/actions/main_message/${OP}/cancel`); return dispatchHeldRelease(row, { mounts }); };
    const out = await held.releaseHeldText({ heldId, actor: ACTOR }, { dispatch: racing, notify });
    expect(cancel.body).toMatchObject({ state: "cancelled", heldId });
    expect(out).toMatchObject({ state: "withdrawn", detail: "sender_withdrawn", notice: "none" });
    expect(mocks.sends).toHaveLength(0);
    expect(notices).toHaveLength(0);
    expect((await request(app()).get(`/actions/main_message/${OP}`)).body).toMatchObject({ code: "operation_cancelled" });
  });

  test("cancelling an in-doubt release that did not write: the fence proves no write, so it is withdrawn at once", async () => {
    const heldId = await holdDm();
    mocks.mode = "fail_no_write";
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
    const res = await request(app()).post(`/held-text/${heldId}/withdraw`);
    expect(res.body).toMatchObject({ state: "cancelled" });
    expect(rowOf(heldId)).toMatchObject({ state: "withdrawn", decision_detail: "sender_withdrawn" });
    expect(rowOf(heldId).release_in_doubt_at).toBeTruthy();
  });

  test("no fence and no receipt (a route-keyed native edit): a release in doubt cannot be cancelled (409); a held one can", async () => {
    const path = "/verses/61/reader/works/5/discussion/88";
    const first = await request(app()).patch(path).set("Idempotency-Key", OP).send({ text: HOLD });
    mocks.mode = "commit_then_500";
    await expect(release(first.body.heldId)).rejects.toMatchObject({ code: "held_text_release_in_doubt", replayable: false });
    const res = await request(app()).post(`/held-text/${first.body.heldId}/withdraw`);
    expect([res.status, res.body.code]).toEqual([409, "held_text_release_in_progress"]);
    const second = await request(app()).patch("/verses/61/reader/works/5/discussion/89").set("Idempotency-Key", OP2).send({ text: HOLD });
    expect((await request(app()).post(`/held-text/${second.body.heldId}/withdraw`)).body).toMatchObject({ state: "cancelled" });
  });
});

describe("R2: durable reconciliation before any replay or final refusal", () => {
  test("an unkeyed edit in doubt is never replayed over a later edit; it closes unresolved at expiry and the sender is told to check", async () => {
    const first = await request(app()).patch("/rora/main/messages/339").send({ body: HOLD });
    const heldId = first.body.heldId;
    mocks.mode = "commit_then_500";
    const t0 = Date.now();
    await expect(release(heldId, { now: t0 })).rejects.toMatchObject({ code: "held_text_release_in_doubt", replayable: false });
    mocks.docs["main_message:339"] = "[sweep-test] later user edit";
    mocks.mode = "ok";
    await expect(release(heldId, { now: t0 + 1000 })).rejects.toMatchObject({ code: "held_text_release_in_doubt", detail: "no_durable_receipt" });
    await expect(release(heldId, { now: t0 + held.RELEASE_CLAIM_STALE_MS + 1 })).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
    expect(mocks.calls).toHaveLength(1);
    expect(mocks.docs["main_message:339"]).toBe("[sweep-test] later user edit");
    expect((await held.listHeldQueue({ now: t0 + 2000 }))[0]).toMatchObject({ releaseInDoubt: true, replayable: false, durability: "none" });
    await maintain(t0 + 15 * DAY);
    expect(rowOf(heldId)).toMatchObject({ state: "unresolved", decision_detail: "outcome_unknown", request: null });
    expect(notices[0]).toMatchObject({ navTarget: { route: "main_message", id: "339", context: { messageId: "339" } },
      actionPayload: { kind: "held_text_unresolved", reason: "outcome_unknown", target: { type: "main_message", id: "339" }, context: { messageId: "339" } } });
    expect((await request(app()).get(`/held-text/${heldId}`)).body.item).toMatchObject({ state: "unresolved", text: null, reason: "outcome_unknown" });
  });

  test("a later authorization denial never declares an earlier committed write unwritten: the receipt decides (released)", async () => {
    const heldId = await holdDm();
    mocks.mode = "commit_then_500";
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
    mocks.legalOk = false;
    expect(await release(heldId)).toMatchObject({ state: "released" });
    expect(mocks.calls).toHaveLength(1);
    expect(notices[0].actionPayload.kind).toBe("held_text_released");
  });

  test("an in-doubt attempt that did NOT write, then a denial on replay: release_failed through the database's write fence, which then refuses every later write (#1301)", async () => {
    const heldId = await holdDm();
    mocks.mode = "fail_no_write";
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
    mocks.mode = "forbidden";
    expect(await release(heldId)).toMatchObject({ state: "release_failed", detail: "thread_access_denied" });
    // No reliable-layer tombstone (a tombstone reads "cancelled" on GET /actions): the held record is the fence.
    expect(t().client_operation_tombstones).toEqual([]);
    expect(mocks.sends).toHaveLength(0);
    // The fence holds: a retry is answered from the record, and a write still in flight is refused by the database.
    mocks.mode = "ok";
    expect((await request(app()).post("/rora/main/messages/send").set("Idempotency-Key", OP).send({ threadId: "2", text: HOLD })).status).toBe(422);
    expect(commitSend(OP, "in-flight normal write")).toBeNull();
    expect(mocks.sends).toHaveLength(0);
    expect((await request(app()).get(`/actions/main_message/${OP}`)).body).toMatchObject({ code: "content_refused", state: "release_failed", committed: false });
  });

  test("a receiptless create in doubt is never replayed (no duplicate)", async () => {
    const heldId = await holdDm({ key: null });
    mocks.mode = "commit_then_500";
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_release_in_doubt", replayable: false });
    mocks.mode = "ok";
    await expect(release(heldId)).rejects.toMatchObject({ detail: "no_durable_receipt" });
    expect(mocks.sends).toHaveLength(1);
  });

  test("a crash after the commit, before the outcome is recorded: the claim stays fresh (409), then a stale takeover reconciles from the receipt with no second write; receiptless closes unresolved", async () => {
    const heldId = await holdDm();
    const t0 = Date.now();
    Object.assign(rowOf(heldId), { state: "releasing", release_claimed_at: new Date(t0).toISOString(), release_claimed_by: ACTOR.id });
    await dispatchHeldRelease(rowOf(heldId), { mounts });
    expect(mocks.sends).toHaveLength(1);
    await expect(release(heldId, { now: t0 + 1000 })).rejects.toMatchObject({ code: "held_text_release_in_progress" });
    expect(await release(heldId, { now: t0 + held.RELEASE_CLAIM_STALE_MS + 1 })).toMatchObject({ state: "released" });
    expect(mocks.calls).toHaveLength(1);

    const edit = await request(app()).patch("/rora/main/messages/340").send({ body: HOLD });
    Object.assign(rowOf(edit.body.heldId), { state: "releasing", release_claimed_at: new Date(t0).toISOString() });
    await maintain(t0 + 15 * DAY);
    expect(rowOf(edit.body.heldId).state).toBe("unresolved");
    expect(mocks.calls).toHaveLength(1);
  });

  test("concurrent stale workers: exactly one takes the claim over", async () => {
    const heldId = await holdDm();
    const t0 = Date.now();
    Object.assign(rowOf(heldId), { state: "releasing", release_claimed_at: new Date(t0).toISOString() });
    const later = t0 + held.RELEASE_CLAIM_STALE_MS + 1;
    const results = await Promise.allSettled([release(heldId, { now: later }), release(heldId, { now: later })]);
    expect(results.filter((r) => r.status === "fulfilled").map((r) => r.value.state)).toEqual(["released"]);
    expect(results.filter((r) => r.status === "rejected").map((r) => r.reason.code)).toEqual(["held_text_release_in_progress"]);
    expect(mocks.sends).toHaveLength(1);
  });

  test("a late handler answer after the timeout records nothing; the receipt decides the next release (no duplicate)", async () => {
    const heldId = await holdDm();
    let open;
    mocks.late = { promise: new Promise((r) => { open = r; }) };
    mocks.mode = "late";
    await expect(release(heldId, { timeoutMs: 30 })).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
    open();
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.sends).toHaveLength(1);
    expect(rowOf(heldId).state).toBe("releasing");
    mocks.mode = "ok";
    expect(await release(heldId)).toMatchObject({ state: "released" });
    expect(mocks.sends).toHaveLength(1);
  });

  test("a held keyed copy whose operation committed by the sender's own write is never refused or expired as unsent", async () => {
    const a = await holdDm();
    commitSend(OP, "normal write");
    await expect(held.refuseHeldText({ heldId: a, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_operation_committed" });
    expect(rowOf(a)).toMatchObject({ state: "released", decision_detail: "operation_committed" });
    const b = await holdDm({ key: OP2 });
    t().client_operation_receipts.push({ user_id: 30, kind: "main_message", operation_id: OP2, result_id: 9, request_hash: null, created_at: new Date().toISOString() });
    await maintain(Date.now() + 15 * DAY);
    expect(rowOf(b)).toMatchObject({ state: "released", decision_detail: "operation_committed" });
    expect(notices).toHaveLength(0);
  });
});

describe("R3: exact lookups and one field receipt", () => {
  test("a native keyed edit whose 202 (and heldId) was lost: the exact lookup by scope and id finds its FINAL outcome, without a POST", async () => {
    const first = await request(app()).patch("/verses/61/reader/works/5/discussion/88").set("Idempotency-Key", OP).send({ text: HOLD });
    expect(first.body.operation).toEqual({ scope: "route:reader_comment PATCH /:id/reader/works/:workId/discussion/:commentId", id: OP });
    await held.refuseHeldText({ heldId: first.body.heldId, actor: ACTOR }, { notify });
    const scope = first.body.operation.scope;
    const exact = await request(app()).get("/held-text/operation").query({ scope, operationId: OP });
    expect(exact.body.item).toMatchObject({ heldId: first.body.heldId, state: "refused", text: null, target: { type: "reader_comment", id: "88" }, context: { verseId: "61", workId: "5", commentId: "88" } });
    expect((await request(app()).get("/held-text").query({ operationId: OP })).body.items.map((i) => i.state)).toEqual(["refused"]);
    expect((await request(app()).get("/held-text/operation").query({ scope: "route:reader_comment POST /:id/reader/works/:workId/discussion", operationId: OP })).status).toBe(404);
    expect((await request(app(31)).get("/held-text/operation").query({ scope, operationId: OP })).status).toBe(404);
    expect((await request(app()).get("/held-text/operation").query({ operationId: OP })).status).toBe(400);
    expect(mocks.calls).toHaveLength(0);
  });

  test("a profile save answers the same field receipt first, on retry, on read and after the decision", async () => {
    const body = { user: { id: 30 }, bio: HOLD, pfpUrl: "https://example.test/p.png" };
    const first = await request(app()).post("/rora/main/updateProfile").set("Idempotency-Key", OP).send(body);
    const retry = await request(app()).post("/rora/main/updateProfile").set("Idempotency-Key", OP).send(body);
    const fields = { heldFields: ["bio"], notApplied: ["pfpUrl"] };
    expect(first.body).toMatchObject(fields);
    expect(retry.body).toMatchObject({ code: "content_held", heldId: first.body.heldId, ...fields });
    expect((await request(app()).get(`/held-text/${first.body.heldId}`)).body.item).toMatchObject(fields);
    await held.refuseHeldText({ heldId: first.body.heldId, actor: ACTOR }, { notify });
    expect((await request(app()).post("/rora/main/updateProfile").set("Idempotency-Key", OP).send(body)).body).toMatchObject({ code: "content_refused", ...fields });
    expect(notices[0].actionPayload).toMatchObject(fields);
  });

  test("deliberate clears are applied and reported; a Reader avatar is never held (not applied)", async () => {
    const res = await request(app()).patch("/verses/61/reader/profiles/me").send({ displayName: HOLD, bio: "", links: [], avatar: { mediaId: "m1" } });
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ heldFields: ["displayName", "bio", "links"], notApplied: ["avatar"] });
    expect(rowOf(res.body.heldId).request.body).toEqual({ displayName: HOLD, bio: "", links: [] });
    expect((await release(res.body.heldId)).state).toBe("released");
    expect(mocks.docs.reader_profile).toEqual({ displayName: HOLD, bio: "", links: [] });
  });

  test("the sender's list filters by context and is complete by cursor (a page never splits one instant)", async () => {
    const ids = [];
    for (const [thread, key] of [["2", null], ["3", null], ["2", null], ["2", null]]) {
      const res = await request(app()).post("/rora/main/messages/send").send({ threadId: thread, text: HOLD });
      ids.push(res.body.heldId);
    }
    const stamps = ["2026-10-30T01:00:00.000Z", "2026-10-30T02:00:00.000Z", "2026-10-30T03:00:00.000Z", "2026-10-30T03:00:00.000Z"];
    ids.forEach((id, i) => { rowOf(id).created_at = stamps[i]; });
    const thread2 = await request(app()).get("/held-text").query({ threadId: "2" });
    expect(thread2.body.items.map((i) => i.heldId).sort()).toEqual([ids[0], ids[2], ids[3]].sort());
    const seen = [];
    let cursor = null, pages = 0;
    do {
      const page = await request(app()).get("/held-text").query({ limit: "1", ...(cursor ? { cursor } : {}) });
      seen.push(...page.body.items.map((i) => i.heldId));
      cursor = page.body.nextCursor; pages++;
    } while (cursor && pages < 10);
    expect(seen.sort()).toEqual([...ids].sort());
    expect(new Set(seen).size).toBe(4);
    expect((await request(app()).get("/held-text").query({ cursor: "not a cursor!" })).status).toBe(400);
  });
});

describe("R4: the place survives the decision", () => {
  test("a Verse chat edit with query-only Verse context keeps target and context through release, retry and notice; the text is cleared", async () => {
    const path = "/verses/chat/messages/77?verseType=custom&verseId=61";
    const body = { content: HOLD, channelKey: "general" };
    const first = await request(app()).patch(path).set("Idempotency-Key", OP).send(body);
    const context = { verseType: "custom", verseId: "61", channelKey: "general", messageId: "77" };
    expect(first.body.context).toEqual(context);
    expect((await release(first.body.heldId)).state).toBe("released");
    const again = await request(app()).patch(path).set("Idempotency-Key", OP).send(body);
    expect(again.body).toMatchObject({ code: "held_text_released", context, target: { type: "verse_chat_message", id: "77" } });
    expect(rowOf(first.body.heldId)).toMatchObject({ request: null, target_context: context });
    expect(notices[0]).toMatchObject({ navTarget: { route: "verse_chat_message", id: "77", context }, actionPayload: { context, target: { type: "verse_chat_message", id: "77" } } });
  });

  test("overlapping identity spaces (Main message 77, Verse chat message 77) stay distinct through refusal and a delayed notice", async () => {
    const main = await request(app()).patch("/rora/main/messages/77").send({ body: HOLD });
    const verse = await request(app()).patch("/verses/chat/messages/77?verseId=61").send({ content: HOLD, channelKey: "general" });
    mocks.noticeFails = true;
    for (const r of [main, verse]) expect((await held.refuseHeldText({ heldId: r.body.heldId, actor: ACTOR }, { notify })).notice).toBe("pending");
    mocks.noticeFails = false;
    await maintain(Date.now());
    const byHeld = Object.fromEntries(notices.map((n) => [n.targetId, n.actionPayload]));
    expect(byHeld[main.body.heldId]).toMatchObject({ kind: "held_text_refused", target: { type: "main_message", id: "77" }, context: { messageId: "77" } });
    expect(byHeld[verse.body.heldId]).toMatchObject({ kind: "held_text_refused", target: { type: "verse_chat_message", id: "77" }, context: { verseId: "61", channelKey: "general", messageId: "77" } });
  });
});

describe("#1301 R2: one terminal-outcome class (first release, refusal, expiry, cancellation), decided by the write fence", () => {
  const held3 = async (key = OP) => holdDm({ key });
  const editPath = "/rora/main/content/7/interactions/88";
  const holdEdit = async (key = OP) => {
    const res = await request(app()).patch(editPath).set("Idempotency-Key", key).send({ text: HOLD });
    expect([res.status, res.body.operation]).toEqual([202, { scope: "client_operation:main_comment_edit", id: key }]);
    return res.body.heldId;
  };
  const commitEdit = (key) => commitSend(key, "[sweep-test] the sender's own edit", "main_comment_edit");

  test("first release of a held copy whose operation already committed (the reviewer's fixture): no dispatch and no refusal even with authorization now denied; released / operation_committed, no notice", async () => {
    const heldId = await held3();
    commitSend(OP, "[sweep-test] the sender's own write");
    mocks.legalOk = false;
    const out = await release(heldId);
    expect(out).toMatchObject({ state: "released", detail: "operation_committed", notice: "none" });
    expect(mocks.calls).toHaveLength(0);
    expect(notices).toHaveLength(0);
    expect(mocks.sends).toHaveLength(1);
  });

  test("first release: the sender's write commits while the release's own attempt is refused (403): the fence records released / operation_committed, no refusal notice", async () => {
    const heldId = await held3();
    const racing = async () => { commitSend(OP, "[sweep-test] the sender's own write"); return { kind: "refused", status: 403, code: "legal_acceptance_required" }; };
    const out = await held.releaseHeldText({ heldId, actor: ACTOR }, { dispatch: racing, notify });
    expect(out).toMatchObject({ state: "released", detail: "operation_committed", notice: "none" });
    expect(out.status).toBeUndefined();
    expect(notices).toHaveLength(0);
  });

  test("first release refused with no write: release_failed and its notice; a normal write still in flight afterwards is refused by the database", async () => {
    const heldId = await held3();
    mocks.mode = "forbidden";
    expect(await release(heldId)).toMatchObject({ state: "release_failed", detail: "thread_access_denied", notice: "sent" });
    expect(commitSend(OP, "[sweep-test] late normal write")).toBeNull();
    expect(mocks.sends).toHaveLength(0);
  });

  test.each([
    ["before", (key) => commitSend(key, "[sweep-test] the sender's own write")],
    ["during", (key) => { mocks.duringDecision = { key, kind: "main_message" }; }],
  ])("moderator refusal, the sender's write commits %s the decision: 409 held_text_operation_committed, released / operation_committed, no notice", async (_when, arrange) => {
    const heldId = await held3();
    arrange(OP);
    await expect(held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_operation_committed", status: 409 });
    expect(rowOf(heldId)).toMatchObject({ state: "released", decision_detail: "operation_committed", request: null });
    expect(notices).toHaveLength(0);
    expect(mocks.sends).toHaveLength(1);
  });

  test("moderator refusal with nothing written: refused and its notice; a write arriving after the decision is refused by the database (no message)", async () => {
    const heldId = await held3();
    expect(await held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).toMatchObject({ state: "refused", notice: "sent" });
    expect(commitSend(OP, "[sweep-test] late normal write")).toBeNull();
    expect(mocks.sends).toHaveLength(0);
    expect(mocks.refusedWrites).toEqual([{ key: OP, kind: "main_message" }]);
  });

  test("the reviewer's refusal interleaving (a commit right after a receipt read returned absent) cannot produce refused: the decision reads nothing first, the fence decides", async () => {
    const heldId = await held3();
    let reads = 0;
    const from = mocks.memory.client.from;
    mocks.memory.client.from = (table) => { if (table === "client_operation_receipts") reads++; return from(table); };
    mocks.duringDecision = { key: OP, kind: "main_message" };
    await expect(held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_operation_committed" });
    mocks.memory.client.from = from;
    expect(reads).toBe(0);
    expect(notices).toHaveLength(0);
  });

  test.each([
    ["before", (key) => commitSend(key, "[sweep-test] the sender's own write")],
    ["during", (key) => { mocks.duringDecision = { key, kind: "main_message" }; }],
  ])("expiry, the sender's write commits %s the decision: released / operation_committed, no notice", async (_when, arrange) => {
    const heldId = await held3();
    arrange(OP);
    await maintain(Date.now() + 15 * DAY);
    expect(rowOf(heldId)).toMatchObject({ state: "released", decision_detail: "operation_committed", request: null });
    expect(notices).toHaveLength(0);
  });

  test("expiry with nothing written: expired and its notice; a later write is refused by the database", async () => {
    const heldId = await held3();
    await maintain(Date.now() + 15 * DAY);
    expect(rowOf(heldId)).toMatchObject({ state: "expired" });
    expect(notices.map((n) => n.actionPayload.kind)).toEqual(["held_text_refused"]);
    expect(commitSend(OP, "[sweep-test] late normal write")).toBeNull();
  });

  test("a stuck release in a receipt namespace is decided at expiry by the fence, never left unresolved: no write → release_failed, and a late write of the earlier attempt is refused", async () => {
    const heldId = await held3();
    mocks.mode = "fail_no_write";
    const t0 = Date.now();
    await expect(release(heldId, { now: t0 })).rejects.toMatchObject({ code: "held_text_release_in_doubt" });
    await maintain(t0 + 15 * DAY);
    expect(rowOf(heldId)).toMatchObject({ state: "release_failed", decision_detail: "release_not_completed" });
    expect(commitSend(OP, "[sweep-test] the earlier attempt, landing late")).toBeNull();
  });

  test.each([
    ["before", (key) => commitEdit(key)],
    ["during", (key) => { mocks.duringDecision = { key, kind: "main_comment_edit" }; }],
  ])("cancellation in a receipt namespace with no reliable-layer tombstone (main_comment_edit), the sender's edit commits %s: committed, never cancelled", async (_when, arrange) => {
    const heldId = await holdEdit();
    arrange(OP);
    const res = await request(app()).post(`/held-text/${heldId}/withdraw`);
    expect(res.body).toMatchObject({ state: "committed", committed: true, heldId });
    expect(rowOf(heldId)).toMatchObject({ state: "released", decision_detail: "operation_committed" });
  });

  test("cancellation in that namespace with nothing written: cancelled, and the edit still in flight is refused by the database; refusal and expiry of edits follow the same fence", async () => {
    const a = await holdEdit(OP);
    expect((await request(app()).post(`/held-text/${a}/withdraw`)).body).toMatchObject({ state: "cancelled" });
    expect(commitEdit(OP)).toBeNull();
    const b = await holdEdit(OP2);
    commitEdit(OP2);
    await expect(held.refuseHeldText({ heldId: b, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_operation_committed" });
    expect(mocks.docs).toEqual({});
  });

  test("a superseded copy reads COMMITTED on every recovery path: retry, GET /actions, exact lookup, item and list (#1301 R2/R3)", async () => {
    const heldId = await held3();
    commitSend(OP, "[sweep-test] the sender's own write");
    await expect(held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_operation_committed" });
    const want = { heldId, state: "released", committed: true, reason: "operation_committed", target: { type: "main_thread", id: "2" } };
    expect((await request(app()).get("/held-text/operation").query({ scope: "client_operation:main_message", operationId: OP })).body.item).toMatchObject(want);
    expect((await request(app()).get(`/held-text/${heldId}`)).body.item).toMatchObject(want);
    expect((await request(app()).get("/held-text").query({ states: "all" })).body.items).toEqual([expect.objectContaining(want)]);
    expect((await request(app()).get(`/actions/main_message/${OP}`)).body).toMatchObject({ committed: true });
    // The retry answers from the receipt (the normal write), unscreened.
    const retry = await request(app()).post("/rora/main/messages/send").set("Idempotency-Key", OP).send({ threadId: "2", text: HOLD });
    expect(retry.body).toMatchObject({ ok: true, replayed: true });
    // Past the receipt's retention, the held record answers committed too (never content_refused).
    t().client_operation_receipts.length = 0;
    expect((await held.heldOperationStatus({ userId: 30, kind: "main_message", operationId: OP })).body).toMatchObject({ code: "operation_committed_unavailable", committed: true, reason: "operation_committed" });
    const late = await request(app()).post("/rora/main/messages/send").set("Idempotency-Key", OP).send({ threadId: "2", text: HOLD });
    expect([late.status, late.body.code, late.body.committed, late.body.reason]).toEqual([200, "held_text_released", true, "operation_committed"]);
  });

  test("every decided projection carries committed: false for refused / release_failed / expired / cancelled, null while held or unresolved", async () => {
    const heldId = await held3();
    expect((await request(app()).get(`/held-text/${heldId}`)).body.item).toMatchObject({ state: "held", committed: null });
    await held.refuseHeldText({ heldId, actor: ACTOR }, { notify });
    expect((await request(app()).get(`/held-text/${heldId}`)).body.item).toMatchObject({ state: "refused", committed: false, reason: null });
    expect((await request(app()).get(`/actions/main_message/${OP}`)).body).toMatchObject({ code: "content_refused", committed: false });
  });
});
