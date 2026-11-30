/**
 * PS-SAFE-API-011 hold tier, part 1: holding and the sender's read. The REAL
 * gate (screenTextBeforeWrite) over the REAL term lists, in a real Express app,
 * with the REAL held-text store over in-memory tables (the delegating db
 * mock). Only the nonsense canaries are used as text (owner testing rule).
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/heldTextHold.test.mjs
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

const mocks = vi.hoisted(() => ({ memory: null, failInsert: false }));
vi.mock("../shared/db.js", () => ({ supabase: {
  from: (...a) => { const q = mocks.memory.client.from(...a); if (mocks.failInsert) q.insert = () => ({ select: () => ({ single: async () => ({ data: null, error: { code: "57014" } }) }) }); return q; },
  rpc: (...a) => mocks.memory.client.rpc(...a),
} }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { screenTextBeforeWrite } = await import("../middlewares/textScreeningGate.js");
const held = await import("../moderationArch/textSafety/heldTextService.js");

const HOLD = "zqxv-canary-hold", REFUSE = "zqxv-canary-refuse";
const OP = "11111111-2222-4333-8444-555555555555";
function app({ userId = 30, surface = "main_dm", fields = ["text"], withFile = false } = {}) {
  const a = express(); a.use(express.json());
  const handler = vi.fn((req, res) => res.status(201).json({ written: true }));
  const auth = (req, _res, next) => { req.user = { id: userId }; if (withFile) req.files = [{ originalname: "x.png" }]; next(); };
  a.post("/messages/send", auth, screenTextBeforeWrite(surface, fields), handler);
  a.patch("/messages/:messageId", auth, screenTextBeforeWrite(surface, ["body"]), handler);
  a.post("/content/:postId/interaction", auth, screenTextBeforeWrite("main_comment", ["text"]), handler);
  a.get("/held-text", auth, (req, res) => held.heldTextReadHandler(req, res));
  return { a, handler };
}
beforeEach(() => { mocks.failInsert = false; mocks.memory = createMemoryTables({ held_texts: [] }); });

describe("submit", () => {
  test("hold-tier text: 202 content_held with a held id and target; the handler never runs; the row keeps the text only while held", async () => {
    const { a, handler } = app();
    const res = await request(a).post("/messages/send").set("Idempotency-Key", OP).send({ threadId: 2, text: `[sweep-test] ${HOLD}` });
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ ok: true, code: "content_held", surface: "main_dm", held: true, target: { type: "main_thread", id: "2" },
      message: "This message can't be sent until it's reviewed.", guidelinesPath: "/community-guidelines" });
    expect(res.body.heldId).toBeTruthy();
    expect(handler).not.toHaveBeenCalled();
    const [row] = mocks.memory.tables.held_texts;
    expect(row).toMatchObject({ user_id: 30, surface: "main_dm", route_method: "POST", route_path: "/messages/send", kind: "create", operation_key: OP, term_ids: ["canary.hold"] });
    expect(row.request.text).toBe(`[sweep-test] ${HOLD}`);
    expect(row.text_digest).toMatch(/^vfy\.v1\.held-text\.k1\./);
    expect(JSON.stringify(row.term_ids)).not.toContain(HOLD);
  });
  test("receipt-first: the same operation key returns the SAME held id (one row)", async () => {
    mocks.memory = createMemoryTables({ held_texts: [] }, { triggers: { held_texts: (row, t) => (t.held_texts.filter((r) => r.user_id === row.user_id && r.surface === row.surface && r.operation_key && r.operation_key === row.operation_key).length > 1 ? { code: "23505", message: "duplicate" } : null) } });
    const { a } = app();
    const first = await request(a).post("/messages/send").set("Idempotency-Key", OP).send({ threadId: 2, text: HOLD });
    const again = await request(a).post("/messages/send").set("Idempotency-Key", OP).send({ threadId: 2, text: HOLD });
    expect(again.status).toBe(202);
    expect(again.body.heldId).toBe(first.body.heldId);
    expect(mocks.memory.tables.held_texts).toHaveLength(1);
  });
  test("refuse-tier wins (422, nothing held); ordinary text reaches the handler; a held edit records kind edit and its target", async () => {
    const { a, handler } = app();
    expect((await request(a).post("/messages/send").send({ text: `${HOLD} ${REFUSE}` })).status).toBe(422);
    expect(mocks.memory.tables.held_texts).toHaveLength(0);
    expect((await request(a).post("/messages/send").send({ text: "[sweep-test] hello" })).status).toBe(201);
    expect(handler).toHaveBeenCalledOnce();
    const edit = await request(a).patch("/messages/339").send({ body: HOLD });
    expect(edit.body).toMatchObject({ code: "content_held", target: { type: "main_message", id: "339" } });
    expect(mocks.memory.tables.held_texts[0]).toMatchObject({ kind: "edit", route_method: "PATCH" });
  });
  test("a request carrying an uploaded file is not holdable: refused 422 (stricter), nothing stored", async () => {
    const { a, handler } = app({ withFile: true });
    expect((await request(a).post("/messages/send").send({ text: HOLD })).status).toBe(422);
    expect(handler).not.toHaveBeenCalled();
    expect(mocks.memory.tables.held_texts).toHaveLength(0);
  });
  test("a store failure fails closed: 503, nothing written by the handler", async () => {
    mocks.failInsert = true;
    const { a, handler } = app();
    const res = await request(a).post("/messages/send").send({ text: HOLD });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("text_screening_unavailable");
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("read", () => {
  test("the caller's OWN items still held, newest first, filterable; another account and decided rows are never listed", async () => {
    const mine = app({ userId: 30 }), theirs = app({ userId: 28 });
    await request(mine.a).post("/messages/send").send({ threadId: 2, text: `first ${HOLD}` });
    await request(mine.a).post("/content/77/interaction").send({ text: `second ${HOLD}` });
    await request(theirs.a).post("/messages/send").send({ threadId: 2, text: `theirs ${HOLD}` });
    mocks.memory.tables.held_texts.push({ id: "decided-1", user_id: 30, surface: "main_dm", state: "refused", request: null, created_at: "2026-10-30T00:00:00Z" });
    let res = await request(mine.a).get("/held-text");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.items.map((i) => i.text).sort()).toEqual([`first ${HOLD}`, `second ${HOLD}`]);
    expect(res.body.items.every((i) => i.state === "held" && i.heldId && i.kind === "create")).toBe(true);
    res = await request(mine.a).get("/held-text?surface=main_comment&targetType=post&targetId=77");
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ surface: "main_comment", target: { type: "post", id: "77" } });
    expect((await request(mine.a).get("/held-text?surface=Bad Value")).status).toBe(400);
  });
});

describe("target mapping", () => {
  test("targets come from the route (method + path), naming the identity the write acts on (H3)", () => {
    const req = (method, path, params = {}, body = {}, query = {}) => ({ method, route: { path }, params, body, query, user: { id: 30 } });
    expect(held.heldTarget("verse_dm", req("PATCH", "/dm/messages/:messageId", { messageId: "9" }, { verseType: "aesthetic", threadId: "t" }))).toEqual({ type: "verse_dm_message", id: "9" });
    expect(held.heldTarget("verse_chat", req("PATCH", "/chat/messages/:messageId", { messageId: "77" }, { verseType: "aesthetic", verseId: 61 }))).toEqual({ type: "verse_chat_message", id: "77" });
    expect(held.heldTarget("verse_chat", req("POST", "/chat/send", {}, { channel_id: 5, channelKey: "general" }))).toEqual({ type: "verse_channel", id: "5" });
    expect(held.heldTarget("verse_card_comment", req("POST", "/profile/verses/:verseId/comments", { verseId: "215" }))).toEqual({ type: "verse_card", id: "215" });
    expect(held.heldTarget("main_profile", req("POST", "/updateProfile"))).toEqual({ type: "profile", id: "30" });
    expect(held.heldTarget("verse_profile", req("POST", "/settings/path", {}, { verseType: "custom", verseId: 61, path: "profile.bio" }))).toEqual({ type: "verse_profile", id: "61" });
    expect(held.heldTarget("verse_profile", req("POST", "/settings/path", {}, { verseType: "aesthetic", path: "profile.bio" }))).toEqual({ type: "verse_profile", id: "predefined:aesthetic" });
    expect(held.heldContext("verse_comment", req("PATCH", "/posts/:postId/comments/:commentId", { postId: "77", commentId: "88" }, { text: "x" }, { verseType: "custom", verseId: "61" })))
      .toEqual({ verseType: "custom", verseId: "61", postId: "77", commentId: "88" });
    expect(held.heldTarget("unknown_surface", req("POST", "/x"))).toEqual({ type: null, id: null });
  });
});
