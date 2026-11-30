// PS-SAFE-API-011, the iMac's review of fa6070fd (#1168): behavioral proof at
// the route/service boundary. Canary text only; synthetic rows; no database.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/textScreeningReplay.test.mjs
//
// 011-A  (retired 25 Nov 2026: DMs are not screened) the REAL forward service screened the source message's text after the
//        source is authorized and before anything is written (no DM thread,
//        no staged attachment, no message); the staged Look Into send carries
//        the gate before its commit.
// 011-B  every reliable route's REAL registered gate, with its REAL receipt
//        probe over a mocked receipt table:
//          receipt present  -> the handler is reached (it answers committed,
//                              conflict or expired exactly as before);
//          no receipt       -> 422 content_refused, handler not reached;
//          receipt unreadable -> 503, handler not reached (also for ordinary text);
//        and the probe reads only existence, keyed on the user, the kind or
//        Verse, and the operation id.

import { beforeEach, describe, expect, test, vi } from "vitest";
// Owner decision, 25 Nov 2026 (#2834): DMs and invite-only Verses are not screened (textPolicy.js; proven in
// textPolicyScope.test.mjs). This file proves the hold machinery itself on the same routes as before, so every
// surface is screened here and the public spam limits are off.
vi.mock("../moderationArch/textSafety/textPolicy.js", async (importOriginal) => ({ ...(await importOriginal()), resolveTextPolicy: async () => "extreme" }));
vi.mock("../moderationArch/textSafety/textSpamLimits.js", async (importOriginal) => ({ ...(await importOriginal()), checkPublicSpam: async () => null }));

const h = vi.hoisted(() => {
  const state = { receipts: { client_operation_receipts: [], verse_dm_operation_receipts: [], channel_hub_send_receipts: [] },
    receiptError: false, queries: [], writes: [], source: null };
  class Q {
    constructor(table) { this.table = table; this.filters = {}; }
    select() { return this; }
    eq(c, v) { this.filters[c] = v; return this; }
    limit() { return this; }
    async maybeSingle() {
      state.queries.push({ table: this.table, filters: { ...this.filters } });
      if (state.receiptError) return { data: null, error: { message: "relation unavailable" } };
      const rows = (state.receipts[this.table] || []).filter((r) => Object.entries(this.filters).every(([k, v]) => String(r[k]) === String(v)));
      return { data: rows[0] || null, error: null };
    }
  }
  const supabase = { from: (t) => new Q(t), rpc: async () => ({ data: null, error: null }) };
  return { state, supabase };
});

vi.mock("../shared/db.js", () => ({ supabase: h.supabase }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: vi.fn(async () => null), filterLifecycleContent: async (x) => x }));
vi.mock("../roraArch/models/messagingModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  findMessageForParticipant: vi.fn(async () => h.state.source),
  getThreadForUser: vi.fn(async () => { h.state.writes.push("getThreadForUser"); return null; }),
  findOrCreateDirectThread: vi.fn(async () => { h.state.writes.push("findOrCreateDirectThread"); return { id: 77 }; }),
  addMessage: vi.fn(async () => { h.state.writes.push("addMessage"); return { id: 1 }; }),
}));
vi.mock("../moderationArch/moderationHooks.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterMainMessages: vi.fn(async (rows) => rows.map((r) => ({ ...r, _moderation: { viewerVisibility: "full" } }))),
}));
vi.mock("../roraArch/services/mainPostAccess.js", async (importOriginal) => ({
  ...(await importOriginal()),
  sharedPostId: () => null,
  accessiblePostReference: vi.fn(async () => true),
  refreshSharedPostMessages: vi.fn(async (rows) => rows),
}));

const CANARY = "zqxv-canary-refuse";
const KEY = "3f2a1b0c-9d8e-4f7a-8b6c-5d4e3f2a1b0c";
const messaging = await import("../roraArch/services/messagingService.js");
const { clientOperationReceipt, lookIntoOperationReceipt, channelHubActionReceipt } = await import("../middlewares/textScreeningGate.js");
const ROUTERS = {
  main: (await import("../roraArch/mainController.js")).default,
  reader: (await import("../verseArch/recipes/readerRoutes.js")).default,
  showcase: (await import("../verseArch/recipes/showcaseRoutes.js")).default,
  hub: (await import("../verseArch/channelHub/send/reliableSendRoutes.js")).default,
};

function response() {
  return { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; }, set() { return this; } };
}

beforeEach(() => {
  h.state.receipts = { client_operation_receipts: [], verse_dm_operation_receipts: [], channel_hub_send_receipts: [] };
  Object.assign(h.state, { receiptError: false, queries: [], writes: [], source: null });
});

describe("011-A, retired (owner decision 25 Nov 2026, #2834): a forward copies a DM's text unscreened", () => {
  const forward = async (destination) => {
    const res = response();
    await messaging.forwardMessage({ user: { id: 30 }, body: { sourceThreadId: 5, messageId: 9, ...destination }, headers: {}, params: {} }, res);
    return res;
  };
  test("a canary source is NOT refused: the forward proceeds to the destination exactly as an ordinary one", async () => {
    for (const body of [`[sweep-test] ${CANARY}`, "[sweep-test] hello"]) {
      h.state.source = { id: 9, threadId: 5, senderId: 28, body, visibleAt: "2026-10-29T00:00:00Z", attachments: [], meta: {} };
      h.state.writes = [];
      const res = await forward({ targetThreadId: 12 });
      expect(h.state.writes).toEqual(["getThreadForUser"]);
      expect(res.statusCode).toBe(404); // the fixture group does not exist; the point is it got past any screen
      expect(res.body?.code).not.toBe("content_refused");
    }
  });
});

// The real registered gate of each reliable route, run against the mocked receipt table.
const RELIABLE = [
  ["main", "post", "/messages/send", { text: CANARY }, "client_operation_receipts", { user_id: 30, kind: "main_message", operation_id: KEY }],
  ["main", "post", "/messages/send-staged", { text: CANARY }, "client_operation_receipts", { user_id: 30, kind: "main_message", operation_id: KEY }],
  ["main", "post", "/content/:postId/interaction", { text: CANARY }, "client_operation_receipts", { user_id: 30, kind: "main_comment", operation_id: KEY }],
  ["main", "post", "/feed/posts/:postId/interaction", { text: CANARY }, "client_operation_receipts", { user_id: 30, kind: "main_comment", operation_id: KEY }],
  ["main", "patch", "/posts/:postId/interactions/:commentId", { text: CANARY }, "client_operation_receipts", { user_id: 30, kind: "main_comment_edit", operation_id: KEY }],
  ["main", "post", "/verses/:verseId/comments", { body: CANARY }, "client_operation_receipts", { user_id: 30, kind: "profile_verse_comment", operation_id: KEY }],
  ["main", "patch", "/profile/verses/:verseId/comments/:commentId", { body: CANARY }, "client_operation_receipts", { user_id: 30, kind: "profile_verse_comment_edit", operation_id: KEY }],
  ["reader", "post", "/:id/reader/works/:workId/discussion", { text: CANARY, operationId: KEY }, "client_operation_receipts", { user_id: 30, kind: "main_comment", operation_id: KEY }],
  ["showcase", "post", "/:id/showcase/works/:workId/discussion", { text: CANARY, operationId: KEY }, "client_operation_receipts", { user_id: 30, kind: "main_comment", operation_id: KEY }],
  ["main", "post", "/messages/look-into/operations/:operationId/send", { text: CANARY }, "verse_dm_operation_receipts", { user_id: 30, operation_id: KEY }],
  ["hub", "post", null, { actionKey: KEY, target: { verseId: 41, roomId: 1, channelId: 2 }, body: CANARY }, "channel_hub_send_receipts", { actor_user_id: 30, verse_id: 41, action_id: KEY }],
];

function gateOf(routerName, method, path) {
  const layers = ROUTERS[routerName].stack.filter((l) => l.route && l.route.methods[method] && (path === null || l.route.path === path));
  const gate = layers.flatMap((l) => l.route.stack.map((s) => s.handle)).find((fn) => fn.textScreeningSurface);
  expect(gate, `${method} ${path} gate`).toBeTruthy();
  return gate;
}
async function runGate(gate, body) {
  const res = response();
  let reached = false;
  const req = { body, user: { id: 30 }, params: { operationId: KEY }, headers: { "idempotency-key": KEY }, get: (n) => (n.toLowerCase() === "idempotency-key" ? KEY : undefined) };
  await gate(req, res, () => { reached = true; });
  return { res, reached };
}

describe("011-B: reliable routes resolve an existing receipt before screening", () => {
  test.each(RELIABLE)("%s %s %s", async (routerName, method, path, body, table, key) => {
    const gate = gateOf(routerName, method, path);

    // A committed (or conflicting, or expired) operation: the handler answers it.
    h.state.receipts[table] = [{ ...key }];
    let run = await runGate(gate, body);
    expect(run.reached, "an existing receipt goes to the handler").toBe(true);
    expect(h.state.queries.at(-1)).toEqual({ table, filters: key });

    // A new operation with refused text: refused, the handler never runs.
    h.state.receipts[table] = [];
    run = await runGate(gate, body);
    expect(run.reached).toBe(false);
    expect(run.res.statusCode).toBe(422);
    expect(run.res.body.code).toBe("content_refused");

    // A receipt store that can't be read: fail closed, even for ordinary text.
    h.state.receiptError = true;
    const ordinary = Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v === CANARY ? "[sweep-test] hello" : v]));
    run = await runGate(gate, ordinary);
    expect(run.reached).toBe(false);
    expect(run.res.statusCode).toBe(503);
    expect(run.res.body.code).toBe("text_screening_unavailable");
  });

  test("a receipt from another user, kind or Verse is not this operation's: the new write is screened", async () => {
    h.state.receipts.client_operation_receipts = [{ user_id: 28, kind: "main_message", operation_id: KEY }, { user_id: 30, kind: "main_comment", operation_id: KEY }];
    let run = await runGate(gateOf("main", "post", "/messages/send"), { text: CANARY });
    expect(run.res.statusCode).toBe(422);
    h.state.receipts.channel_hub_send_receipts = [{ actor_user_id: 30, verse_id: 99, action_id: KEY }];
    run = await runGate(gateOf("hub", "post", null), { actionKey: KEY, target: { verseId: 41, roomId: 1, channelId: 2 }, body: CANARY });
    expect(run.res.statusCode).toBe(422);
  });

  test("probes read nothing without a well-formed operation id", async () => {
    const req = { user: { id: 30 }, headers: {}, params: { operationId: "nope" }, body: { actionKey: "nope" }, get: () => undefined };
    expect(await clientOperationReceipt("main_message")(req)).toBe(false);
    expect(await lookIntoOperationReceipt()(req)).toBe(false);
    expect(await channelHubActionReceipt()(req)).toBe(false);
    expect(h.state.queries).toEqual([]);
  });
});
