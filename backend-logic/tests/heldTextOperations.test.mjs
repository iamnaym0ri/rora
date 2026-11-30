/**
 * PS-SAFE-API-011 held-text contract .4 (android #1275/#1281): the held
 * operation through the EXISTING reliable endpoints (GET /actions/:kind/:id,
 * POST /actions/:kind/:id/cancel), the sender's own record (GET
 * /held-text/:heldId) and withdrawal, keyed native edits and lost-response
 * correlation, and the held / not-applied fields of mixed profile saves. The
 * REAL gate, store, operation service and handlers over in-memory tables.
 * Only the nonsense canary is used as text.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/heldTextOperations.test.mjs
 */
import express from "express";
import request from "supertest";
import { generateKeyMaterial } from "../shared/protectedData.js";
import { beforeEach, describe, expect, test, vi } from "vitest";
// Owner decision, 25 Nov 2026 (#2834): DMs and invite-only Verses are not screened (textPolicy.js; proven in
// textPolicyScope.test.mjs). This file proves the hold machinery itself on the same routes as before, so every
// surface is screened here and the public spam limits are off.
vi.mock("../moderationArch/textSafety/textPolicy.js", async (importOriginal) => ({ ...(await importOriginal()), resolveTextPolicy: async () => "extreme" }));
vi.mock("../moderationArch/textSafety/textSpamLimits.js", async (importOriginal) => ({ ...(await importOriginal()), checkPublicSpam: async () => null }));
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const mocks = vi.hoisted(() => ({ memory: null, cancels: [] }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { screenTextBeforeWrite, clientOperationReceipt } = await import("../middlewares/textScreeningGate.js");
const held = await import("../moderationArch/textSafety/heldTextService.js");
const { getOperationResult, cancelOperationRequest } = await import("../roraArch/reliability/operationService.js");

const HOLD = "[sweep-test] zqxv-canary-hold";
const OP = "11111111-2222-4333-8444-555555555555";
const EDIT_OP = "33333333-4444-4555-8666-777777777777";
let calls = [];
const written = (req, res) => { calls.push(req.route.path); return res.status(201).json({ written: true }); };
const unique = (row, t) => (row.operation_key && t.held_texts.filter((x) => x.user_id === row.user_id && x.operation_scope === row.operation_scope && x.operation_key === row.operation_key).length > 1 ? { code: "23505" } : null);

function app(userId = 30) {
  const a = express(); a.use(express.json());
  a.use((req, _r, next) => { req.user = { id: userId }; next(); });
  a.post("/messages/send", screenTextBeforeWrite("main_dm", ["text"], { existingOperation: clientOperationReceipt("main_message") }), written);
  a.post("/content/:postId/interaction", screenTextBeforeWrite("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment") }), written);
  a.patch("/:id/reader/works/:workId/discussion/:commentId", screenTextBeforeWrite("reader_comment", ["text"]), written);
  a.patch("/:id/reader/profiles/me", screenTextBeforeWrite("verse_profile", ["displayName", "bio", "links"]), written);
  a.post("/updateProfile", screenTextBeforeWrite("main_profile", ["bio"]), written);
  a.get("/held-text", (req, res) => held.heldTextReadHandler(req, res));
  a.get("/held-text/:heldId", (req, res) => held.heldTextItemHandler(req, res));
  a.post("/held-text/:heldId/withdraw", (req, res) => held.heldTextWithdrawHandler(req, res));
  a.get("/actions/:kind/:operationId", getOperationResult);
  a.post("/actions/:kind/:operationId/cancel", cancelOperationRequest);
  return a;
}
const rows = () => mocks.memory.tables.held_texts;
const holdDm = (a = app()) => request(a).post("/messages/send").set("Idempotency-Key", OP).send({ threadId: 2, text: HOLD });

beforeEach(() => {
  calls = []; mocks.cancels = [];
  mocks.memory = createMemoryTables({ held_texts: [], client_operation_receipts: [], client_operation_tombstones: [] }, {
    triggers: { held_texts: unique },
    rpc: { cancel_client_operation_v1: (args, t) => { mocks.cancels.push(args); t.client_operation_tombstones.push({ user_id: args.p_user, kind: args.p_kind, operation_id: args.p_operation }); return "cancelled"; } },
  });
});

describe("the held operation through the existing reliable endpoints (#1281)", () => {
  test("GET /actions/main_message/:id: 202 held (heldId, target, context, fields); refused → 422; released without a receipt → 410; withdrawn → 404 cancelled", async () => {
    const first = await holdDm();
    let res = await request(app()).get(`/actions/main_message/${OP}`);
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ code: "content_held", held: true, state: "held", operationId: OP, heldId: first.body.heldId, target: { type: "main_thread", id: "2" }, heldFields: ["text"] });
    for (const [state, status, code] of [["refused", 422, "content_refused"], ["released", 410, "operation_committed_unavailable"], ["withdrawn", 404, "operation_cancelled"]]) {
      Object.assign(rows()[0], { state, request: null, decided_at: "2026-10-30T00:00:00Z", retain_until: "2027-10-30T00:00:00Z" });
      res = await request(app()).get(`/actions/main_message/${OP}`);
      expect([res.status, res.body.code]).toEqual([status, code]);
    }
    expect((await request(app()).get(`/actions/main_message/${EDIT_OP}`)).status).toBe(404);
  });

  test("a committed receipt still answers first; another account's held operation is not visible", async () => {
    await holdDm();
    expect((await request(app(31)).get(`/actions/main_message/${OP}`)).body.code).toBe("operation_not_found");
    // A committed receipt for the same operation (its row since removed): the receipt path answers, not the held record.
    mocks.memory.tables.client_operation_receipts.push({ user_id: 30, kind: "main_message", operation_id: OP, result_id: 501, request_hash: null, created_at: new Date().toISOString() });
    const res = await request(app()).get(`/actions/main_message/${OP}`);
    expect([res.status, res.body.code, res.body.committed]).toEqual([410, "operation_committed_unavailable", true]);
    expect(res.body.heldId).toBeUndefined();
  });

  test("POST /actions/main_message/:id/cancel withdraws the held message and tombstones the operation; a retry of it is then cancelled, never written", async () => {
    const first = await holdDm();
    const res = await request(app()).post(`/actions/main_message/${OP}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ state: "cancelled", held: false, heldId: first.body.heldId, operationId: OP });
    expect(rows()[0]).toMatchObject({ state: "withdrawn", request: null, decision_detail: "sender_withdrawn" });
    expect(rows()[0].notified_at && rows()[0].decided_at && rows()[0].retain_until).toBeTruthy();
    expect(mocks.cancels).toEqual([{ p_user: 30, p_kind: "main_message", p_operation: OP }]);
    const retry = await holdDm();
    expect([retry.status, retry.body.code]).toEqual([404, "operation_cancelled"]);
    expect(calls).toHaveLength(0);
  });

  test("a held Main comment is cancelled through its fence first (main_comment has a tombstone fence: the receipt trigger refuses a fenced insert)", async () => {
    await request(app()).post("/content/77/interaction").set("Idempotency-Key", OP).send({ text: HOLD });
    rows()[0].state = "releasing"; rows()[0].release_claimed_at = new Date().toISOString();
    // A release is running: the fence still decides (no write can commit after it); the running release records the withdrawal itself.
    const running = await request(app()).post(`/actions/main_comment/${OP}/cancel`);
    expect(running.body).toMatchObject({ state: "cancelled", heldId: rows()[0].id });
    expect(mocks.cancels).toEqual([{ p_user: 30, p_kind: "main_comment", p_operation: OP }]);
    expect(rows()[0].state).toBe("releasing");
    rows()[0].state = "held"; rows()[0].release_claimed_at = null;
    const res = await request(app()).post(`/actions/main_comment/${OP}/cancel`);
    expect(res.body.state).toBe("cancelled");
    expect(rows()[0].state).toBe("withdrawn");
    expect((await request(app()).post(`/actions/main_comment/${EDIT_OP}/cancel`)).body.code).toBe("operation_cancel_unsupported");
  });
});

describe("the sender's own record and withdrawal, by held id", () => {
  test("GET /held-text/:heldId: own record in any state (text only while undecided); anyone else's is 404", async () => {
    const first = await holdDm();
    let res = await request(app()).get(`/held-text/${first.body.heldId}`);
    expect(res.body.item).toMatchObject({ heldId: first.body.heldId, state: "held", kind: "create", operationId: OP, text: HOLD, target: { type: "main_thread", id: "2" } });
    expect((await request(app(31)).get(`/held-text/${first.body.heldId}`)).status).toBe(404);
    Object.assign(rows()[0], { state: "release_failed", request: null, decided_at: "2026-10-30T00:00:00Z", retain_until: "2027-10-30T00:00:00Z", decision_detail: "thread_access_denied" });
    res = await request(app()).get(`/held-text/${first.body.heldId}`);
    expect(res.body.item).toMatchObject({ state: "release_failed", text: null, reason: "thread_access_denied" });
  });

  test("POST /held-text/:heldId/withdraw: cancelled; again → 409 with state; someone else's → 404", async () => {
    const first = await holdDm();
    expect((await request(app(31)).post(`/held-text/${first.body.heldId}/withdraw`)).status).toBe(404);
    const res = await request(app()).post(`/held-text/${first.body.heldId}/withdraw`);
    expect(res.body).toEqual({ ok: true, state: "cancelled", held: false, heldId: first.body.heldId, operationId: OP });
    expect(mocks.cancels).toHaveLength(1);
    const again = await request(app()).post(`/held-text/${first.body.heldId}/withdraw`);
    expect([again.status, again.body.code, again.body.state]).toEqual([409, "held_text_already_decided", "cancelled"]);
    expect((await request(app()).get("/held-text")).body.items).toEqual([]);
  });
});

describe("native edits and lost responses (#1275)", () => {
  test("a native edit that sends an Idempotency-Key is bound to it: the same retry returns the same held receipt, GET ?operationId finds it, a changed edit conflicts", async () => {
    const path = "/61/reader/works/5/discussion/88";
    const first = await request(app()).patch(path).set("Idempotency-Key", EDIT_OP).send({ text: HOLD });
    expect(first.status).toBe(202);
    expect(first.body.target).toEqual({ type: "reader_comment", id: "88" });
    expect(first.body.context).toEqual({ verseId: "61", workId: "5", commentId: "88" });
    const lost = await request(app()).patch(path).set("Idempotency-Key", EDIT_OP).send({ text: HOLD });
    expect([lost.status, lost.body.heldId]).toEqual([202, first.body.heldId]);
    const found = await request(app()).get(`/held-text?operationId=${EDIT_OP}`);
    expect(found.body.items.map((i) => [i.heldId, i.kind, i.operationId])).toEqual([[first.body.heldId, "edit", EDIT_OP]]);
    expect((await request(app()).patch(path).set("Idempotency-Key", EDIT_OP).send({ text: `${HOLD} 2` })).status).toBe(409);
    expect(calls).toHaveLength(0);
  });

  test("an unkeyed edit is correlated by its target (the edited comment) and text; each unkeyed held edit is its own record", async () => {
    const path = "/61/reader/works/5/discussion/88";
    await request(app()).patch(path).send({ text: HOLD });
    await request(app()).patch(path).send({ text: `${HOLD} again` });
    const res = await request(app()).get("/held-text?targetType=reader_comment&targetId=88");
    expect(res.body.items.map((i) => [i.kind, i.operationId, i.text]).sort()).toEqual([["edit", null, HOLD], ["edit", null, `${HOLD} again`]]);
  });
});

describe("mixed profile saves: which fields are held, which are never applied", () => {
  test("a Main profile save holds the bio; the image URL fields it carried are reported as not applied", async () => {
    const res = await request(app()).post("/updateProfile").send({ user: { id: 30 }, bio: HOLD, pfpUrl: "https://example.test/p.png", bannerUrl: "", backgroundUrl: "" });
    expect(res.status).toBe(202);
    // Every field the save carried that the release never applies, whatever its value (#1293 R3).
    expect(res.body).toMatchObject({ target: { type: "profile", id: "30" }, heldFields: ["bio"], notApplied: ["pfpUrl", "bannerUrl", "backgroundUrl"] });
    expect(rows()[0].request.body).toEqual({ user: { id: 30 }, bio: HOLD });
  });

  test("a Verse profile patch holds every text field it carries, together (clean ones included); nothing is applied until release", async () => {
    const res = await request(app()).patch("/61/reader/profiles/me").send({ displayName: "[sweep-test] Name", bio: HOLD });
    expect(res.body).toMatchObject({ target: { type: "verse_profile", id: "61" }, heldFields: ["displayName", "bio"], notApplied: [] });
    expect(calls).toHaveLength(0);
  });
});
