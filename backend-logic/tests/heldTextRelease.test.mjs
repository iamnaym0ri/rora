/**
 * PS-SAFE-API-011 hold path, part 2: a held write is released as the ORIGINAL
 * write, refused, or expires. Real code over in-memory tables: the text gate
 * and term lists, validate, requireAuth with its REAL session guard, the REAL
 * emergency middleware, the REAL store and dispatcher, in a production-shaped
 * router (a router-level gate like Verse containment, the route's own
 * middleware) mounted at /rora/main. Only the nonsense canary is used as text.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/heldTextRelease.test.mjs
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

const mocks = vi.hoisted(() => ({ memory: null, legalOk: true, lifecycle: null, contained: false, limited: false, handler: "ok", calls: [], noticeFails: false }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../roraArch/services/legalConsentService.js", async (importOriginal) => ({ ...(await importOriginal()), getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: mocks.legalOk })) }));
vi.mock("../roraArch/models/lifecycleVisibility.js", async (importOriginal) => ({ ...(await importOriginal()), getAccountLifecycle: vi.fn(async () => mocks.lifecycle) }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn() } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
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
    if (mocks.handler === "throw") throw new Error("handler raised");
    if (mocks.handler === "hang") return undefined;
    if (mocks.handler === "forbidden") return res.status(403).json({ code: "thread_access_denied" });
    if (mocks.handler === "server_error") return res.status(500).json({ code: "message_send_failed" });
    return res.status(201).json({ ok: true, id: 501 });
  };
  r.post("/messages/send", requireAuth, limit, validate(sendSchema), screenTextBeforeWrite("main_dm", ["text"], { existingOperation: clientOperationReceipt("main_message") }), record("send"));
  r.patch("/messages/:messageId", requireAuth, validate(editSchema), screenTextBeforeWrite("main_dm", ["body"]), record("edit"));
  return r;
}
const ROUTER = productionShapedRouter();
function app() {
  const a = express();
  a.use(express.json());
  a.use((req, _res, next) => { req.session = { user: { id: 30 } }; next(); });
  a.use("/rora/main", ROUTER);
  return a;
}
const dispatch = (opts = {}) => (row) => dispatchHeldRelease(row, { mounts: [{ path: "/rora/main", load: async () => ROUTER }], ...opts });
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
  });
  invalidateEmergencyCache();
});

describe("the held request is kept as sent", () => {
  test("the body before validation, the path, the route and only the operation headers", async () => {
    const heldId = await holdOne();
    const row = rowOf(heldId);
    expect(row.route_path).toBe("/rora/main/messages/send");
    expect(row.request).toMatchObject({ body: { threadId: "2", text: `[sweep-test] ${HOLD}` }, url: "/rora/main/messages/send", baseUrl: "/rora/main", routePath: "/messages/send", headers: { "idempotency-key": OP } });
    expect(Object.keys(row.request.headers)).toEqual(["idempotency-key"]);
  });
});

describe("release performs the original write as the sender", () => {
  test("released: the route runs for real as the sender (session user, body as sent, operation id); the row keeps no text; the sender is told once", async () => {
    const heldId = await holdOne();
    const out = await release(heldId);
    expect(out).toMatchObject({ heldId, state: "released", detail: "released", status: 201, notice: "sent" });
    expect(mocks.calls).toEqual([{ kind: "send", userId: 30, username: "sweep_a16", body: { threadId: 2, text: `[sweep-test] ${HOLD}` }, params: {}, key: OP, baseUrl: "/rora/main" }]);
    const row = rowOf(heldId);
    expect(row).toMatchObject({ state: "released", request: null, decided_by: ACTOR.id, decision_detail: "released", release_claimed_at: null });
    expect(Date.parse(row.retain_until) - Date.parse(row.decided_at)).toBe(held.DECISION_RETENTION_MS);
    expect(row.notified_at).toBeTruthy();
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ userId: 30, eventType: "moderation_notice", targetType: "held_text", targetId: heldId,
      navTarget: { route: "main_thread", id: "2" }, idempotencyKey: `held_text_${heldId}_released`,
      actionPayload: { kind: "held_text_released", heldId, surface: "main_dm", reason: "released", guidelinesPath: null } });
    // Nothing else is unlocked: the same text from the client is held again.
    expect((await request(app()).post("/rora/main/messages/send").set("Idempotency-Key", "22222222-2222-4333-8444-555555555555").send({ threadId: 2, text: HOLD })).status).toBe(202);
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_already_decided", status: 409 });
  });

  test("the release replays the stored query context (verseType, verseId) and nothing else from the query (H3)", async () => {
    const res = await request(app()).patch("/rora/main/messages/339?verseType=custom&verseId=61&cursor=9").send({ body: `[sweep-test] ${HOLD}` });
    expect(res.status).toBe(202);
    queries.length = 0;
    expect((await release(res.body.heldId)).state).toBe("released");
    expect(queries).toEqual([{ verseType: "custom", verseId: "61" }]);
  });

  test("an edit is released with its route params", async () => {
    const res = await request(app()).patch("/rora/main/messages/339").send({ body: `[sweep-test] ${HOLD}` });
    expect(res.status).toBe(202);
    expect((await release(res.body.heldId)).state).toBe("released");
    expect(mocks.calls[0]).toMatchObject({ kind: "edit", userId: 30, params: { messageId: "339" }, body: { body: `[sweep-test] ${HOLD}` } });
  });

  test.each([
    ["banned since", () => mocks.memory.tables.moderation_subject_state.push({ subject_type: "user_profile", subject_id: "30", visibility_state: "removed", metadata: {}, updated_at: "2026-10-30T00:00:00Z" }), "account_banned"],
    ["suspended since", () => mocks.memory.tables.moderation_subject_state.push({ subject_type: "user_profile", subject_id: "30", visibility_state: "removed", metadata: { ban_type: "suspension", suspended_until: "2099-01-01T00:00:00Z" }, updated_at: "2026-10-30T00:00:00Z" }), "account_suspended"],
    ["scheduled for deletion since", () => { mocks.lifecycle = { status: "pending_deletion", purge_after: "2026-11-30T00:00:00Z" }; }, "account_pending_deletion"],
    ["no longer accepting the current legal documents", () => { mocks.legalOk = false; }, "legal_acceptance_required"],
    ["held for eligibility review since", () => { mocks.memory.tables.rora[0].eligibility_review_required = true; }, "eligibility_review_required"],
    ["in a place whose router-level gate refuses now", () => { mocks.contained = true; }, "verse_contained"],
    ["refused by the handler's own authority check now", () => { mocks.handler = "forbidden"; }, "thread_access_denied"],
  ])("the sender's CURRENT state decides: %s → release_failed, nothing written, the sender told it can't be sent", async (_label, change, code) => {
    const heldId = await holdOne();
    change();
    const out = await release(heldId);
    expect(out).toMatchObject({ state: "release_failed", detail: code });
    expect(mocks.calls.filter((c) => c.kind === "send")).toHaveLength(code === "thread_access_denied" ? 1 : 0);
    expect(rowOf(heldId)).toMatchObject({ state: "release_failed", request: null, decision_detail: code });
    expect(notices[0].actionPayload).toMatchObject({ kind: "held_text_refused", reason: "release_failed", guidelinesPath: "/community-guidelines" });
    expect(notices[0].navTarget).toEqual({});
  });

  test("a deleted sender: release_failed sender_account_missing, nothing written", async () => {
    const heldId = await holdOne();
    mocks.memory.tables.rora.length = 0;
    expect(await release(heldId)).toMatchObject({ state: "release_failed", detail: "sender_account_missing" });
    expect(mocks.calls).toHaveLength(0);
  });

  test("the gate admits exactly the approved text: a changed stored text is refused (409 held_text_mismatch), nothing written", async () => {
    const heldId = await holdOne();
    rowOf(heldId).request.body.text = "[sweep-test] a different text";
    expect(await release(heldId)).toMatchObject({ state: "release_failed", detail: "held_text_mismatch" });
    expect(mocks.calls).toHaveLength(0);
  });

  test("a route that no longer exists (or lost its gate): release_failed held_route_unavailable, nothing written", async () => {
    const heldId = await holdOne();
    rowOf(heldId).request.routePath = "/messages/removed";
    expect(await release(heldId)).toMatchObject({ state: "release_failed", detail: "held_route_unavailable" });
    expect(mocks.calls).toHaveLength(0);
  });
});

describe("retry and in doubt are never recorded as decided", () => {
  test("rate limited (429): back to held, nothing written, 503 held_text_release_retry; a later release succeeds", async () => {
    const heldId = await holdOne();
    mocks.limited = true;
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_release_retry", status: 503 });
    expect(rowOf(heldId)).toMatchObject({ state: "held", release_claimed_at: null });
    expect(rowOf(heldId).request.text).toBe(`[sweep-test] ${HOLD}`);
    expect(notices).toHaveLength(0);
    mocks.limited = false;
    expect((await release(heldId)).state).toBe("released");
  });

  test("writes disabled (the REAL emergency middleware): retry, nothing written", async () => {
    const heldId = await holdOne();
    mocks.memory.tables.platform_emergency_state[0].state = "writes_disabled";
    invalidateEmergencyCache();
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_release_retry" });
    expect(mocks.calls).toHaveLength(0);
    expect(rowOf(heldId).state).toBe("held");
  });

  test.each([["the handler raises", "throw", {}], ["a 500 after the handler ran", "server_error", {}], ["no answer (timeout)", "hang", { timeoutMs: 50 }]])(
    "%s: IN DOUBT (409), the item stays releasing with its text, never refused; Release again reconciles first, then replays the SAME operation id (#1289 R1/R2)",
    async (_label, mode, opts) => {
      const heldId = await holdOne();
      mocks.handler = mode;
      const t0 = Date.now();
      await expect(release(heldId, opts, t0)).rejects.toMatchObject({ code: "held_text_release_in_doubt", status: 409, replayable: true });
      expect(rowOf(heldId)).toMatchObject({ state: "releasing" });
      expect(rowOf(heldId).release_in_doubt_at).toBeTruthy();
      expect(rowOf(heldId).request.text).toBe(`[sweep-test] ${HOLD}`);
      // Nobody can refuse it: the write may have happened.
      await expect(held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_release_in_progress" });
      const queue = await held.listHeldQueue({ now: t0 + 1000 });
      expect(queue[0]).toMatchObject({ heldId, releaseInDoubt: true, releaseRunning: false, replayable: true, durability: "fenced" });
      // Release again: no receipt and no tombstone yet, so the SAME operation id is replayed (its receipt makes it at most one write).
      mocks.handler = "ok";
      const out = await release(heldId, {}, t0 + 1000);
      expect(out.state).toBe("released");
      expect(mocks.calls.at(-1).key).toBe(OP);
    });

  test("fencing: a release whose claim was taken over records nothing (503 held_text_outcome_unrecorded)", async () => {
    const heldId = await holdOne();
    const takeOver = (row) => { rowOf(row.id).release_claimed_at = "2099-01-01T00:00:00.000Z"; return { kind: "released", status: 201 }; };
    await expect(held.releaseHeldText({ heldId, actor: ACTOR }, { dispatch: takeOver, notify })).rejects.toMatchObject({ code: "held_text_outcome_unrecorded" });
    expect(rowOf(heldId)).toMatchObject({ state: "releasing", release_claimed_at: "2099-01-01T00:00:00.000Z" });
    expect(notices).toHaveLength(0);
  });

  test("classification: 2xx released; 429/503 retry; other 3xx/4xx refused; anything else in doubt", () => {
    expect(classifyAnswer(201).kind).toBe("released");
    expect(classifyAnswer(429).kind).toBe("retry");
    expect(classifyAnswer(503, { code: "account_status_unavailable" })).toEqual({ kind: "retry", status: 503, code: "account_status_unavailable" });
    expect(classifyAnswer(404, { code: "x" }).kind).toBe("refused");
    expect(classifyAnswer(500).kind).toBe("in_doubt");
    expect(classifyAnswer(502).kind).toBe("in_doubt");
    expect(classifyAnswer(202, { ok: true, code: "content_held" })).toEqual({ kind: "refused", status: 409, code: "held_again" });
  });
});

describe("refuse", () => {
  test("nothing is written, the text is cleared, the sender is told; a second decision is refused", async () => {
    const heldId = await holdOne();
    expect(await held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).toMatchObject({ heldId, state: "refused", detail: "moderator_refused", notice: "sent" });
    expect(mocks.calls).toHaveLength(0);
    expect(rowOf(heldId)).toMatchObject({ state: "refused", request: null, decided_by: ACTOR.id });
    expect(notices[0].actionPayload).toMatchObject({ kind: "held_text_refused", reason: "moderator" });
    await expect(held.refuseHeldText({ heldId, actor: ACTOR }, { notify })).rejects.toMatchObject({ code: "held_text_already_decided", status: 409 });
    await expect(release(heldId)).rejects.toMatchObject({ code: "held_text_already_decided" });
    await expect(held.refuseHeldText({ heldId: "99999999-9999-4999-8999-999999999999", actor: ACTOR }, { notify })).rejects.toMatchObject({ status: 404 });
  });

  test("the sender's own read keeps listing an item while it is being released, then drops it", async () => {
    const heldId = await holdOne();
    rowOf(heldId).state = "releasing"; rowOf(heldId).release_claimed_at = new Date().toISOString();
    expect((await held.listOwnHeldTexts({ userId: 30 })).map((i) => [i.heldId, i.state])).toEqual([[heldId, "held"]]);
    rowOf(heldId).state = "held"; rowOf(heldId).release_claimed_at = null;
    await held.refuseHeldText({ heldId, actor: ACTOR }, { notify });
    expect(await held.listOwnHeldTexts({ userId: 30 })).toEqual([]);
  });
});

describe("essential.held_texts: expiry, notice retry, retention", () => {
  const row = (over) => ({ id: over.id, user_id: 30, surface: "main_dm", target_type: "main_thread", target_id: "2", kind: "create", request: { text: HOLD }, state: "held",
    created_at: "2026-10-01T00:00:00.000Z", expires_at: "2026-10-15T00:00:00.000Z", decided_at: null, retain_until: null, notified_at: null, ...over });
  const NOW = Date.parse("2026-10-30T00:00:00Z");

  test("undecided past 14 days → expired (text cleared, sender told); not yet due untouched; old decision records deleted; no counts out", async () => {
    mocks.memory.tables.held_texts.push(
      row({ id: "00000000-0000-4000-8000-000000000001" }),
      row({ id: "00000000-0000-4000-8000-000000000002", expires_at: "2026-11-05T00:00:00.000Z" }),
      row({ id: "00000000-0000-4000-8000-000000000003", state: "refused", request: null, decided_at: "2025-10-01T00:00:00.000Z", retain_until: "2026-10-01T00:00:00.000Z", notified_at: "2025-10-01T00:00:00.000Z" }),
    );
    expect(await held.runHeldTextMaintenance({ now: NOW }, { notify })).toEqual({});
    expect(rowOf("00000000-0000-4000-8000-000000000001")).toMatchObject({ state: "expired", request: null, decision_detail: "expired_after_14_days", decided_by: null });
    expect(rowOf("00000000-0000-4000-8000-000000000002").state).toBe("held");
    expect(rowOf("00000000-0000-4000-8000-000000000003")).toBeUndefined();
    expect(notices.map((n) => n.actionPayload.reason)).toEqual(["expired"]);
  });

  test("a notice that failed is sent by the next run (once), and the failing run says so", async () => {
    mocks.memory.tables.held_texts.push(row({ id: "00000000-0000-4000-8000-000000000004" }));
    mocks.noticeFails = true;
    await expect(held.runHeldTextMaintenance({ now: NOW }, { notify })).rejects.toMatchObject({ code: "held_text_maintenance_pending" });
    expect(rowOf("00000000-0000-4000-8000-000000000004")).toMatchObject({ state: "expired", notified_at: null });
    mocks.noticeFails = false;
    expect(await held.runHeldTextMaintenance({ now: NOW }, { notify })).toEqual({});
    expect(rowOf("00000000-0000-4000-8000-000000000004").notified_at).toBeTruthy();
    expect(notices).toHaveLength(1);
    expect(await held.runHeldTextMaintenance({ now: NOW }, { notify })).toEqual({});
    expect(notices).toHaveLength(1);
  });
});
