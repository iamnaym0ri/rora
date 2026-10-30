/**
 * PS-SAFE-API-011 hold path, part 2, the portal: the REAL privilege router
 * (its session middleware fed a fixture actor, CSRF as in production), the
 * REAL held-text store over in-memory tables, the REAL correlated audit
 * (auditedChange) into a captured audit service. The dispatcher's outcomes are
 * fixed here; the dispatcher itself is proved in heldTextRelease.test.mjs, and
 * the real routers' gated routes in heldTextRoutes.test.mjs. Canary text only.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/heldTextPortal.test.mjs
 */
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { generateKeyMaterial } from "../shared/protectedData.js";
import { beforeEach, describe, expect, test, vi } from "vitest";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const h = vi.hoisted(() => ({ memory: null, actor: null, audits: [], outcome: null, auditFails: null, notices: [] }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.memory.client.from(...a), rpc: (...a) => h.memory.client.rpc(...a) } }));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async () => ({ allowed: true, remaining: 1, resetAt: Date.now() + 1000 })),
  getRateLimitHealth: vi.fn(async () => ({ backend: "memory", configured: true, ready: true, latencyMs: 1 })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../roraArch/models/lifecycleVisibility.js", async (importOriginal) => ({ ...(await importOriginal()), getAccountLifecycle: vi.fn(async () => null) }));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => ({
  validateSession: vi.fn(async () => ({ account: h.actor, session: { id: "22222222-2222-4222-8222-222222222222" } })),
  isSafetySystemActor: () => false,
}));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => ({
  recordAuditEvent: async () => ({ ok: true }),
  recordAuditEventRequired: async (p) => {
    if (h.auditFails && h.auditFails(p)) throw Object.assign(new Error("Privilege audit unavailable"), { status: 503, code: "privilege_audit_unavailable" });
    h.audits.push({ ...p, statesAtAudit: h.memory.tables.held_texts.map((r) => r.state).join(",") });
    return { ok: true };
  },
}));
vi.mock("../moderationArch/shared/audit.js", () => ({ recordPrivilegedEvent: vi.fn(async () => {}), getSubjectAuditTrail: vi.fn(async () => []) }));
vi.mock("../moderationArch/moderation/policyService.js", () => ({ getActivePolicy: vi.fn(async () => ({ id: 1, policy_config: {} })), invalidatePolicyCache: vi.fn(() => {}) }));
vi.mock("../moderationArch/emergencyMiddleware.js", () => ({ invalidateEmergencyCache: vi.fn(() => {}) }));
vi.mock("../moderationArch/textSafety/heldTextRelease.js", () => ({ dispatchHeldRelease: vi.fn(async () => h.outcome) }));
vi.mock("../roraArch/models/inboxModel.js", () => ({ createInboxEvent: vi.fn(async (e) => { h.notices.push(e); return e; }) }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn() } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { isPrivPortalApiPath } = await import("../moderationArch/privilege/privPortalRouteAllowlist.js");
const { canDo } = await import("../moderationArch/privilege/privilegePolicyGate.js");

const ADMIN = { id: "44444444-4444-4444-8444-444444444444", username: "admin", tier: "admin", status: "active" };
const MOD = { id: "55555555-5555-4555-8555-555555555555", username: "mod", tier: "mod", status: "active" };
const ID = "66666666-6666-4666-8666-666666666666";
function portal(method, path, body) {
  const a = express(); a.use(cookieParser()); a.use(express.json()); a.use("/priv", privilegeRouter);
  const r = request(a)[method](`/priv${path}`).set("Cookie", "priv_csrf=t; priv_session=s").set("x-priv-csrf-token", "t");
  return body ? r.send(body) : r;
}
const heldRow = (over = {}) => ({ id: ID, user_id: 30, surface: "main_dm", route_method: "POST", route_path: "/rora/main/messages/send", kind: "create",
  target_type: "main_thread", target_id: "2", operation_key: null, text_digest: "a".repeat(64), term_ids: ["canary.hold"], list_versions: ["v"],
  request: { text: "[sweep-test] zqxv-canary-hold", body: {}, url: "/rora/main/messages/send", routePath: "/messages/send" }, state: "held",
  created_at: "2026-10-30T00:00:00.000Z", expires_at: "2026-11-13T00:00:00.000Z", decided_at: null, retain_until: null, release_claimed_at: null, notified_at: null, ...over });

beforeEach(() => {
  Object.assign(h, { actor: ADMIN, audits: [], outcome: { kind: "released", status: 201 }, auditFails: null, notices: [] });
  h.memory = createMemoryTables({ held_texts: [heldRow()] });
});

describe("access", () => {
  test("admin and root only (the queue shows DM text); the allowlist admits exactly the three shapes", async () => {
    expect(canDo({ tier: "admin" }, "view_held_texts")).toBe(true);
    expect(canDo({ tier: "root" }, "decide_held_text")).toBe(true);
    expect(canDo({ tier: "mod" }, "view_held_texts")).toBe(false);
    h.actor = MOD;
    expect((await portal("get", "/held-texts")).status).toBe(403);
    expect((await portal("post", `/held-texts/${ID}/release`, {})).status).toBe(403);
    expect(h.memory.tables.held_texts[0].state).toBe("held");
    expect(isPrivPortalApiPath("/held-texts")).toBe(true);
    expect(isPrivPortalApiPath(`/held-texts/${ID}/release`)).toBe(true);
    expect(isPrivPortalApiPath(`/held-texts/${ID}/refuse`)).toBe(true);
    expect(isPrivPortalApiPath(`/held-texts/${ID}`)).toBe(false);
    expect(isPrivPortalApiPath(`/held-texts/${ID}/approve`)).toBe(false);
  });
});

describe("the queue read", () => {
  test("lists undecided items with their text, oldest first, and records the read (a count, never text); no-store", async () => {
    h.memory.tables.held_texts.push(heldRow({ id: "77777777-7777-4777-8777-777777777777", state: "refused", request: null, decided_at: "2026-10-30T01:00:00Z", retain_until: "2027-10-30T01:00:00Z" }));
    const res = await portal("get", "/held-texts");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.items.map((i) => [i.heldId, i.text, i.state])).toEqual([[ID, "[sweep-test] zqxv-canary-hold", "held"]]);
    expect(h.audits).toEqual([expect.objectContaining({ actionType: "held_text_queue_read", targetType: "content", payload: { count: 1 } })]);
    expect(JSON.stringify(h.audits)).not.toContain("zqxv");
  });
  test("an unrecordable read shows nothing (503)", async () => {
    h.auditFails = (p) => p.actionType === "held_text_queue_read";
    const res = await portal("get", "/held-texts");
    expect(res.status).toBe(503);
    expect(res.body.items).toBeUndefined();
  });
});

describe("decisions are truthful, correlated audits", () => {
  const trail = () => h.audits.map((a) => [a.actionType, a.payload.outcome ?? a.payload.code ?? a.payload.action ?? null]);

  test("release → released: attempted (item still held), then held_text_release with outcome released, one correlation id; the sender told", async () => {
    const res = await portal("post", `/held-texts/${ID}/release`, {});
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, heldId: ID, state: "released", notice: "sent" });
    expect(trail()).toEqual([["privileged_change_attempted", "held_text_release"], ["held_text_release", "released"]]);
    expect(h.audits[0].statesAtAudit).toBe("held");
    expect(h.audits[1].statesAtAudit).toBe("released");
    expect(h.audits[1]).toMatchObject({ targetType: "content", targetId: ID, correlationId: h.audits[0].correlationId, payload: { completedSteps: ["release_as_sender"] } });
    expect(h.notices).toHaveLength(1);
  });

  test("release refused by the route now → completed with outcome release_failed and the route's code (never 'released')", async () => {
    h.outcome = { kind: "refused", status: 403, code: "account_banned" };
    const res = await portal("post", `/held-texts/${ID}/release`, {});
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ state: "release_failed", detail: "account_banned" });
    expect(trail()).toEqual([["privileged_change_attempted", "held_text_release"], ["held_text_release", "release_failed"]]);
    expect(h.audits[1].payload.detail).toBe("account_banned");
  });

  test.each([
    [{ kind: "retry", status: 429 }, 503, "held_text_release_retry", "held"],
    [{ kind: "in_doubt", code: "release_error" }, 409, "held_text_release_in_doubt", "releasing"],
  ])("release %o → attempted + failed with the code; no completed row; the item stays %s", async (outcome, status, code, state) => {
    h.outcome = outcome;
    const res = await portal("post", `/held-texts/${ID}/release`, {});
    expect(res.status).toBe(status);
    expect(res.body.code).toBe(code);
    expect(trail()).toEqual([["privileged_change_attempted", "held_text_release"], ["privileged_change_failed", code]]);
    expect(h.audits[1].payload).toMatchObject({ action: "held_text_release", failedStep: "release_as_sender", completedSteps: [] });
    expect(h.memory.tables.held_texts[0].state).toBe(state);
    expect(h.notices).toHaveLength(0);
  });

  test("refuse: attempted, then held_text_refusal with outcome refused; a second refusal is attempted + failed (409), never a second completion", async () => {
    expect((await portal("post", `/held-texts/${ID}/refuse`, {})).status).toBe(200);
    expect((await portal("post", `/held-texts/${ID}/refuse`, {})).status).toBe(409);
    expect(trail()).toEqual([
      ["privileged_change_attempted", "held_text_refusal"], ["held_text_refusal", "refused"],
      ["privileged_change_attempted", "held_text_refusal"], ["privileged_change_failed", "held_text_already_decided"],
    ]);
  });

  test("the attempt cannot be recorded → 503 and nothing changes (no claim, no dispatch, no notice)", async () => {
    h.auditFails = (p) => p.actionType === "privileged_change_attempted";
    const res = await portal("post", `/held-texts/${ID}/release`, {});
    expect(res.status).toBe(503);
    expect(h.memory.tables.held_texts[0]).toMatchObject({ state: "held", release_claimed_at: null });
    expect(h.notices).toHaveLength(0);
  });

  test("the completion cannot be recorded → the decision stands and says auditCompletion unrecorded; the attempt reads unresolved", async () => {
    h.auditFails = (p) => p.actionType === "held_text_refusal";
    const res = await portal("post", `/held-texts/${ID}/refuse`, {});
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ state: "refused", auditCompletion: "unrecorded" });
    const { unresolvedPrivilegedAttempts } = await import("../moderationArch/privilege/auditedChange.js");
    expect(unresolvedPrivilegedAttempts(h.audits.map((a) => ({ action_type: a.actionType, correlation_id: a.correlationId })))).toHaveLength(1);
  });

  test("a malformed id is 404 before any audit", async () => {
    expect((await portal("post", "/held-texts/not-a-uuid/release", {})).status).toBe(404);
    expect(h.audits).toEqual([]);
  });
});
