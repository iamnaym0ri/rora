/**
 * PS-SAFE-API-011, the iMac's review of fc6c3cf7: H1 (a held operation is
 * resolved status-first, bound to its exact request in the operation's own
 * namespace), H2 (media in any form is never held) and H3 (canonical target,
 * context and query per route). The REAL gate, term lists, receipt probes and
 * store over in-memory tables with the receipt-first unique index modelled.
 * Only the nonsense canaries are used as text.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/heldTextIdentity.test.mjs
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

const mocks = vi.hoisted(() => ({ memory: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { screenTextBeforeWrite, clientOperationReceipt, channelHubActionReceipt, lookIntoOperationReceipt, profileSettingPathTexts } = await import("../middlewares/textScreeningGate.js");
const held = await import("../moderationArch/textSafety/heldTextService.js");

const HOLD = "[sweep-test] zqxv-canary-hold";
const OP = "11111111-2222-4333-8444-555555555555";
const OP2 = "22222222-3333-4444-8555-666666666666";
let calls = [];
const written = (req, res) => { calls.push({ path: req.route.path, body: req.body, query: { ...req.query } }); return res.status(201).json({ written: true }); };
const unique = (row, t) => (row.operation_key && t.held_texts.filter((x) => x.user_id === row.user_id && x.operation_scope === row.operation_scope && x.operation_key === row.operation_key).length > 1 ? { code: "23505", message: "duplicate key" } : null);

function app(userId = 30, { probe = null } = {}) {
  const a = express(); a.use(express.json());
  a.use((req, _res, next) => { req.user = { id: userId }; next(); });
  const g = (surface, fields, opts) => screenTextBeforeWrite(surface, fields, opts);
  a.post("/messages/send", g("main_dm", ["text"], { existingOperation: probe || clientOperationReceipt("main_message") }), written);
  a.post("/messages/send-staged", g("main_dm", ["text"], { existingOperation: clientOperationReceipt("main_message") }), written);
  a.post("/content/:postId/interaction", g("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment") }), written);
  a.patch("/content/:postId/interactions/:commentId", g("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment_edit") }), written);
  a.post("/:id/channel-hub/messages/send", g("verse_chat", ["body"], { existingOperation: channelHubActionReceipt() }), written);
  a.post("/messages/look-into/operations/:operationId/send", g("verse_dm", ["text"], { existingOperation: lookIntoOperationReceipt() }), written);
  a.patch("/chat/messages/:messageId", g("verse_chat", ["content"]), written);
  a.patch("/posts/:postId/comments/:commentId", g("verse_comment", ["text"]), written);
  a.post("/updateProfile", g("main_profile", ["bio"]), written);
  a.patch("/settings", g("verse_profile", ["patch.profile.displayName", "patch.profile.username", "patch.profile.bio", "patch.profile.links"]), written);
  a.put("/settings", g("verse_profile", ["settings.profile.displayName", "settings.profile.username", "settings.profile.bio", "settings.profile.links"]), written);
  a.post("/settings/path", g("verse_profile", [profileSettingPathTexts]), written);
  a.post("/unmapped/route", g("main_dm", ["text"]), written);
  return a;
}
const rows = () => mocks.memory.tables.held_texts;
const send = (a, body, key = OP) => request(a).post("/messages/send").set("Idempotency-Key", key).send(body);

beforeEach(() => {
  calls = [];
  mocks.memory = createMemoryTables({ held_texts: [], client_operation_receipts: [], channel_hub_send_receipts: [], verse_dm_operation_receipts: [] }, { triggers: { held_texts: unique } });
});

describe("H1: a held operation answers status-first, bound to its exact request", () => {
  test("a different request (text and thread) under the held operation is a stable conflict, never the old receipt; nothing written", async () => {
    const first = await send(app(), { threadId: 2, text: HOLD });
    const changed = await send(app(), { threadId: 999, text: `${HOLD} changed` });
    expect(first.status).toBe(202);
    expect(changed.status).toBe(409);
    expect(changed.body).toMatchObject({ ok: false, code: "idempotency_conflict", heldId: first.body.heldId });
    expect(rows()).toHaveLength(1);
    expect(calls).toHaveLength(0);
  });

  test("the exact held request answers from its held record even when screening would now allow it (a list change); no write", async () => {
    const first = await send(app(), { threadId: 2, text: HOLD });
    const b = express(); b.use(express.json()); b.use((req, _r, n) => { req.user = { id: 30 }; n(); });
    b.post("/messages/send", screenTextBeforeWrite("main_dm", ["text"], { screen: () => ({ decision: "allow" }), existingOperation: clientOperationReceipt("main_message") }), written);
    const again = await send(b, { threadId: 2, text: HOLD });
    expect(again.status).toBe(202);
    expect(again.body.heldId).toBe(first.body.heldId);
    expect(calls).toHaveLength(0);
  });

  test("ordinary text, or no text at all, under the held operation is a conflict, not a write", async () => {
    await send(app(), { threadId: 2, text: HOLD });
    expect((await send(app(), { threadId: 2, text: "[sweep-test] ordinary" })).status).toBe(409);
    expect((await send(app(), { threadId: 2 })).status).toBe(409);
    expect(calls).toHaveLength(0);
    // A new operation id is a new operation.
    expect((await send(app(), { threadId: 2, text: "[sweep-test] ordinary" }, OP2)).status).toBe(201);
  });

  test("namespaces follow the underlying operation: create and edit kinds are separate; Channel Hub is per Verse; accounts are separate", async () => {
    expect((await request(app()).post("/content/77/interaction").set("Idempotency-Key", OP).send({ text: HOLD })).status).toBe(202);
    expect((await request(app()).patch("/content/77/interactions/88").set("Idempotency-Key", OP).send({ text: HOLD })).status).toBe(202);
    const hub = (verseId, body = HOLD) => request(app()).post(`/${verseId}/channel-hub/messages/send`).send({ actionKey: OP, target: { verseId, roomId: 3, channelId: 4 }, body, attachments: [] });
    expect((await hub(61)).status).toBe(202);
    expect((await hub(62)).status).toBe(202);
    expect((await hub(61, `${HOLD} edited`)).status).toBe(409);
    expect((await send(app(31), { threadId: 2, text: HOLD })).status).toBe(202);
    expect(rows().map((r) => r.operation_scope).sort()).toEqual(["channel_hub:61", "channel_hub:62", "client_operation:main_comment", "client_operation:main_comment_edit", "client_operation:main_message"]);
  });

  test("concurrent holds of the same request: one record, one held id", async () => {
    const [a, b] = await Promise.all([send(app(), { threadId: 2, text: HOLD }), send(app(), { threadId: 2, text: HOLD })]);
    expect([a.status, b.status]).toEqual([202, 202]);
    expect(a.body.heldId).toBe(b.body.heldId);
    expect(rows()).toHaveLength(1);
  });

  test("a committed normal receipt still answers first, exactly as before (the handler resolves it)", async () => {
    mocks.memory.tables.client_operation_receipts.push({ user_id: 30, kind: "main_message", operation_id: OP, result_id: 1 });
    expect((await send(app(), { threadId: 2, text: HOLD })).status).toBe(201);
    expect(rows()).toHaveLength(0);
  });

  test("a normal write of the same operation that commits while it is held: the held copy is closed as COMMITTED (released / operation_committed, no notice; #1301) and the receipt answers", async () => {
    let n = 0;
    const racing = Object.assign(async () => (n++ > 0), { receiptName: "client_operation_receipts:main_message" });
    const res = await send(app(30, { probe: racing }), { threadId: 2, text: HOLD });
    expect(res.status).toBe(201);
    expect(rows()[0]).toMatchObject({ state: "released", request: null, decision_detail: "operation_committed" });
    expect(rows()[0].decided_at && rows()[0].retain_until && rows()[0].notified_at).toBeTruthy();
  });

  test.each([
    ["refused", 422, "content_refused"], ["release_failed", 422, "content_refused"], ["expired", 422, "content_refused"], ["released", 200, "held_text_released"],
  ])("a decided operation (%s) answers its outcome to a retry of the same request", async (state, status, code) => {
    const first = await send(app(), { threadId: 2, text: HOLD });
    Object.assign(rows()[0], { state, request: null, decided_at: "2026-10-30T00:00:00Z", retain_until: "2027-10-30T00:00:00Z" });
    const again = await send(app(), { threadId: 2, text: HOLD });
    expect(again.status).toBe(status);
    expect(again.body).toMatchObject({ code, heldId: first.body.heldId, state });
    expect(calls).toHaveLength(0);
  });

  test("the held record cannot be read → 503, nothing written", async () => {
    await send(app(), { threadId: 2, text: HOLD });
    const res = await screenTextBeforeWrite("main_dm", ["text"], { existingOperation: clientOperationReceipt("main_message"), resolveHeld: async () => { throw new Error("down"); } });
    const out = { statusCode: 0, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    let nexted = false;
    await res({ user: { id: 30 }, method: "POST", route: { path: "/messages/send" }, params: {}, body: { threadId: 2, text: "[sweep-test] ordinary" }, headers: { "idempotency-key": OP }, get(n) { return this.headers[n.toLowerCase()]; } }, out, () => { nexted = true; });
    expect(out.statusCode).toBe(503);
    expect(nexted).toBe(false);
  });
});

describe("H2: media in any form is never held (refused with the reason; nothing stored; the draft keeps its media)", () => {
  test.each([
    ["staged attachments (send-staged)", "/messages/send-staged", { threadId: 2, text: HOLD, stagedAttachments: [{ slot: 0, source: { name: "shapes.png", type: "image/png", size: 123, sha256: "a".repeat(64) } }] }],
    ["message attachments", "/messages/send", { threadId: 2, text: HOLD, attachments: [{ id: "x" }] }],
    ["a GIF", "/messages/send", { threadId: 2, text: HOLD, gif: { url: "https://example.test/g.gif" } }],
    ["a staged Look Into operation", `/messages/look-into/operations/${OP}/send`, { verseKey: "aesthetic", threadId: OP2, text: HOLD, stagedAttachments: [{ slot: 0 }] }],
  ])("%s → 422 hold_with_attachments", async (_label, path, body) => {
    const res = await request(app()).post(path).set("Idempotency-Key", OP).send(body);
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: "content_refused", reason: "hold_with_attachments" });
    expect(rows()).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  test("Channel Hub attachments and Verse chat media URLs → 422", async () => {
    expect((await request(app()).post("/61/channel-hub/messages/send").send({ actionKey: OP, target: { verseId: 61, roomId: 3, channelId: 4 }, body: HOLD, attachments: [{ slot: 0 }] })).body.reason).toBe("hold_with_attachments");
    expect((await request(app()).patch("/chat/messages/77").send({ verseType: "aesthetic", content: HOLD, mediaUrl: "https://example.test/x.png" })).body.reason).toBe("hold_with_attachments");
    expect(rows()).toHaveLength(0);
  });

  test("the reviewer's unit form: holdable() is false for a staged attachment", () => {
    expect(held.holdable({ body: { text: HOLD, stagedAttachments: [{ slot: 0 }] } })).toBe(false);
    expect(held.holdable({ body: { text: HOLD } })).toBe(true);
  });

  test("a profile save keeps only the bio; the image URLs it always resends are not part of the held write", async () => {
    const res = await request(app()).post("/updateProfile").send({ user: { id: 30 }, bio: HOLD, pfpUrl: "https://example.test/p.png", bannerUrl: "", backgroundUrl: "" });
    expect(res.status).toBe(202);
    expect(rows()[0].request.body).toEqual({ user: { id: 30 }, bio: HOLD });
  });

  test("settings: a full replacement and a patch with other changes are refused; a profile-text-only patch is held", async () => {
    expect((await request(app()).put("/settings").send({ verseType: "aesthetic", settings: { profile: { bio: HOLD }, theme: "dark" } })).body.reason).toBe("hold_full_replace");
    expect((await request(app()).patch("/settings").send({ verseType: "aesthetic", patch: { profile: { bio: HOLD }, theme: "dark" } })).body.reason).toBe("hold_with_other_changes");
    const ok = await request(app()).patch("/settings").send({ verseType: "aesthetic", patch: { profile: { bio: HOLD } } });
    expect(ok.status).toBe(202);
    expect(ok.body.target).toEqual({ type: "verse_profile", id: "predefined:aesthetic" });
  });

  test("a gated route without a held mapping is never held", async () => {
    expect((await request(app()).post("/unmapped/route").send({ text: HOLD })).body.reason).toBe("hold_route_unmapped");
  });
});

describe("H3: canonical target, context and query per route; the sender's read restores the place", () => {
  test("a Verse chat edit names the edited message and keeps its Verse and lane", async () => {
    const res = await request(app()).patch("/chat/messages/77?verseType=aesthetic&verseId=61").send({ verseType: "aesthetic", verseId: 61, content: HOLD, channelKey: "general" });
    expect(res.status).toBe(202);
    expect(res.body.target).toEqual({ type: "verse_chat_message", id: "77" });
    expect(res.body.context).toEqual({ verseType: "aesthetic", verseId: "61", channelKey: "general", messageId: "77" });
  });

  test("a Verse comment edit keeps its query-only Verse context, in the stored request and in the read", async () => {
    const res = await request(app()).patch("/posts/77/comments/88?verseType=custom&verseId=61").send({ text: HOLD });
    expect(res.status).toBe(202);
    expect(res.body.target).toEqual({ type: "verse_comment", id: "88" });
    expect(rows()[0].request.query).toEqual({ verseType: "custom", verseId: "61" });
    const [item] = await held.listOwnHeldTexts({ userId: 30 });
    expect(item).toMatchObject({ target: { type: "verse_comment", id: "88" }, context: { verseType: "custom", verseId: "61", postId: "77", commentId: "88" }, kind: "edit" });
  });

  test("only the runtime's query fields are kept; no other query value or header is stored", async () => {
    await request(app()).patch("/posts/77/comments/88?verseType=custom&verseId=61&token=secret-value").set("Authorization", "Bearer x").send({ text: HOLD });
    expect(rows()[0].request.query).toEqual({ verseType: "custom", verseId: "61" });
    expect(JSON.stringify(rows()[0])).not.toContain("secret-value");
    expect(rows()[0].request.headers).toEqual({});
  });

  test("a predefined Verse profile has a target (its type), a self-created one its id", async () => {
    expect((await request(app()).post("/settings/path").send({ verseType: "aesthetic", path: "profile.bio", value: HOLD })).body.target).toEqual({ type: "verse_profile", id: "predefined:aesthetic" });
    expect((await request(app()).post("/settings/path").set("Idempotency-Key", OP2).send({ verseType: "custom", verseId: 61, path: "profile.bio", value: HOLD })).body.target).toEqual({ type: "verse_profile", id: "61" });
  });
});
