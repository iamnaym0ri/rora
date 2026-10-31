/**
 * Reviewer harness derived from exact f8835044 candidate tests.
 * New assertions below reproduce defects; passing is NOT acceptance.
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


const ACTOR = { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", tier: "admin" };

test("R3 fields: identical held profile retry loses heldFields and notApplied", async () => {
  const body = { user: { id: 30 }, bio: HOLD, pfpUrl: "https://example.test/p.png" };
  const first = await request(app()).post("/updateProfile").set("Idempotency-Key", OP).send(body);
  const retry = await request(app()).post("/updateProfile").set("Idempotency-Key", OP).send(body);
  expect(first.body).toMatchObject({ heldFields: ["bio"], notApplied: ["pfpUrl"] });
  expect(retry.body).toMatchObject({ code: "content_held", heldId: first.body.heldId, heldFields: [], notApplied: [] });
  expect(rows()[0].request.fields).toEqual({ held: ["bio"], notApplied: ["pfpUrl"] });
});

test("R3 native recovery: operation lookup loses a decision when the initial heldId response was lost", async () => {
  const first = await request(app()).patch("/61/reader/works/5/discussion/88")
    .set("Idempotency-Key", EDIT_OP).send({ text: HOLD });
  expect(first.status).toBe(202);
  await held.refuseHeldText({ heldId: first.body.heldId, actor: ACTOR }, { notify: async () => "sent" });
  expect((await request(app()).get(`/held-text?operationId=${EDIT_OP}`)).body.items).toEqual([]);
  expect(rows()[0].state).toBe("refused");
  expect((await request(app()).get(`/held-text/${first.body.heldId}`)).body.item.state).toBe("refused");
});

test("R3 fields: clearing a clean profile field will apply but is omitted from heldFields", async () => {
  const res = await request(app()).patch("/61/reader/profiles/me").send({ displayName: HOLD, bio: "", links: [] });
  expect(res.status).toBe(202);
  expect(res.body.heldFields).toEqual(["displayName"]);
  expect(rows()[0].request.body).toEqual({ displayName: HOLD, bio: "", links: [] });
});

test("R1 cancellation: reliable cancel discards a database committed result and reports cancelled", async () => {
  await holdDm();
  const rpc = mocks.memory.client.rpc;
  mocks.memory.client.rpc = async (name, args) => {
    if (name !== "cancel_client_operation_v1") return rpc(name, args);
    mocks.cancels.push(args);
    mocks.memory.tables.client_operation_receipts.push({ user_id: 30, kind: "main_message", operation_id: OP, result_id: 501, request_hash: null, created_at: new Date().toISOString() });
    return { data: { state: "committed", result_id: 501 }, error: null };
  };
  const cancel = await request(app()).post(`/actions/main_message/${OP}/cancel`);
  expect(cancel.status).toBe(200);
  expect(cancel.body.state).toBe("cancelled");
  expect(mocks.cancels).toHaveLength(1);
  expect(rows()[0].state).toBe("withdrawn");
  const status = await request(app()).get(`/actions/main_message/${OP}`);
  expect(status.body).toMatchObject({ code: "operation_committed_unavailable", committed: true });
});

test("R1 cancellation: direct withdrawal discards a committed tombstone result too", async () => {
  const first = await holdDm();
  const response = { statusCode: 200, status(s) { this.statusCode = s; return this; }, json(body) { this.body = body; return this; } };
  let checked = 0;
  await held.heldTextWithdrawHandler({ user: { id: 30 }, params: { heldId: first.body.heldId } }, response,
    { tombstone: async () => { checked++; return { state: "committed", resultId: "501" }; } });
  expect(checked).toBe(1);
  expect(response.statusCode).toBe(200);
  expect(response.body.state).toBe("cancelled");
  expect(rows()[0].state).toBe("withdrawn");
});
