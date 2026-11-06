// PS-DEL-API-008: the root-only deletion review, through the REAL privilege
// router (supertest) over an in-memory database double. Fixture proof; the
// SQL itself is proved on a disposable Postgres (accountDeletionReview.pgproof.mjs).
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/accountDeletionReview.test.mjs
//
//   - the route patterns are on the portal allowlist, and only those shapes;
//   - root only: an admin is refused before any read;
//   - every mutation needs an action-bound intent; the scope binds the exact
//     decisions (reviewsSha256, built from the same text as the portal's);
//   - the actor comes from the session, never the body;
//   - staff network/session identifiers never reach the screen; the read is
//     audited (required) with strings only, before the response;
//   - decisions go out in batches of 50, with the control the rules give;
//     a stale hash is refused before the database; a failed batch reports
//     how many were already recorded;
//   - the attestation: outcome required; the standing reason only when the
//     inventory is clean; a next review date is required without a verified
//     backup window; the evidence reference names the inventory digest.

import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const ROOT = { id: "11111111-1111-4111-8111-111111111111", username: "root", tier: "root", status: "active" };
  const TASK = "aaaaaaaa-0000-4000-8000-000000000001";
  const state = { actor: { ...ROOT }, tables: {}, rpc: [], audits: [], intents: [], rpcResult: {} };
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.head = false; this.count = false; }
    select(_c, opts) { if (opts?.count) this.count = true; if (opts?.head) this.head = true; return this; }
    eq(c, v) { this.filters.push((r) => String(r[c]) === String(v)); return this; }
    neq(c, v) { this.filters.push((r) => String(r[c]) !== String(v)); return this; }
    gt(c, v) { this.filters.push((r) => String(r[c]) > String(v)); return this; }
    not(c, op, v) { this.filters.push((r) => (r[c] ?? null) !== v); return this; }
    is(c, v) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
    in(c, vs) { const set = new Set(vs.map(String)); this.filters.push((r) => set.has(String(r[c]))); return this; }
    order() { return this; }
    limit() { return this; }
    rows() { return (state.tables[this.table] || []).filter((r) => this.filters.every((f) => f(r))); }
    async maybeSingle() { return { data: this.rows()[0] || null, error: null }; }
    then(resolve, reject) {
      const rows = this.rows();
      return Promise.resolve({ data: this.head ? null : rows, count: this.count ? rows.length : null, error: null }).then(resolve, reject);
    }
  }
  const supabase = {
    from: (t) => new Query(t),
    rpc: async (name, params) => {
      state.rpc.push({ name, params });
      const result = state.rpcResult[name];
      return typeof result === "function" ? result(params) : (result || { data: null, error: null });
    },
  };
  const audit = {
    recordAuditEvent: async () => ({ ok: true }),
    recordAuditEventRequired: async (params) => { state.audits.push(params); return { ok: true }; },
  };
  return { state, ROOT, TASK, supabase, audit };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: vi.fn(async () => null), filterLifecycleContent: async (x) => x }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: true })) }));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async () => ({ allowed: true, remaining: 99, resetAt: Date.now() + 60_000 })),
  getRateLimitHealth: vi.fn(async () => ({ backend: "memory", configured: true, ready: true, latencyMs: 1 })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => ({
  validateSession: vi.fn(async () => ({ account: mocks.state.actor, session: { id: "22222222-2222-4222-8222-222222222222" } })),
  isSafetySystemActor: () => false,
}));
vi.mock("../moderationArch/privilege/executionIntentService.js", () => ({
  issueIntent: vi.fn(),
  consumeIntent: vi.fn(async (args) => {
    mocks.state.intents.push(args);
    if (args.plaintextToken !== "intent-ok") throw Object.assign(new Error("denied"), { status: 403, code: "intent_denied" });
    return { intentId: "intent-1" };
  }),
}));
vi.mock("../moderationArch/shared/audit.js", () => ({ recordPrivilegedEvent: vi.fn(async () => {}), getSubjectAuditTrail: vi.fn(async () => []) }));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => mocks.audit);
vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicy: vi.fn(async () => ({ id: 1, version: "active", policy_config: {} })), invalidatePolicyCache: vi.fn(() => {}),
}));
vi.mock("../moderationArch/emergencyMiddleware.js", () => ({ invalidateEmergencyCache: vi.fn(() => {}) }));

const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { isPrivPortalApiPath } = await import("../moderationArch/privilege/privPortalRouteAllowlist.js");
const service = await import("../moderationArch/privilege/accountDeletionReviewService.js");
const portal = await import("../../rora-admin-portal/src/lib/deletionReview.js");

function app() {
  const a = express();
  a.use(cookieParser());
  a.use(express.json({ limit: "1mb" }));
  a.use("/priv", privilegeRouter);
  return a;
}
const auth = (r) => r.set("Cookie", "priv_csrf=t; priv_session=s").set("x-priv-csrf-token", "t");
const get = (path) => auth(request(app()).get(`/priv${path}`));
const post = (path, body) => auth(request(app()).post(`/priv${path}`)).send(body);

const H = (n) => String(n).repeat(64).slice(0, 64);
const DAY = 86_400_000;
const future = (days) => new Date(Date.now() + days * DAY).toISOString();
const SUBJECT = 77001;

function statusData(items, extra = {}) {
  return {
    request: { id: 3, status: "purging", due: true, purgeAfter: new Date(Date.now() - DAY).toISOString(), attempts: 233, lastErrorCode: "copy_review_required", leaseActive: false },
    copyReview: null,
    records: { total: items.length, pending: items.filter((i) => i.verdict !== "cleared").length, items },
    legacyMediaCount: 0, ready: false, ...extra,
  };
}
const audienceItem = (n) => ({ kind: "audience", key: new Date(Date.now() - n * DAY).toISOString().slice(0, 10), hash: H(n % 10), verdict: "review_required", control: null, record: { day: "d" } });

beforeEach(() => {
  Object.assign(mocks.state, { actor: { ...mocks.ROOT }, rpc: [], audits: [], intents: [], rpcResult: {} });
  mocks.state.tables = {
    account_deletion_requests: [
      { id: 3, status: "purging", cleanup_user_id: SUBJECT, requested_at: "2026-09-23T00:00:00Z", purge_after: "2026-10-23T00:00:00Z", attempts: 233, last_error_code: "copy_review_required", lease_until: null, forced: false, requested_from: "app" },
      { id: 9, status: "purged", cleanup_user_id: 1, purge_after: "2026-01-01T00:00:00Z" },
    ],
    account_copy_reviews: [],
    rora: [{ id: SUBJECT, email: null, email_enc: null }],
    admin_retention_rules: [
      { purpose: "security_accountability", enabled: true, retention_days: 30, review_days: 14 },
      { purpose: "product_measurement", enabled: false, retention_days: null, review_days: null },
    ],
    owned_media_objects: [], safety_media_holds: [], copyright_use_restrictions: [], media_storage_fences: [],
  };
});

describe("routes and authority", () => {
  test("the portal allowlist admits exactly the four route shapes", () => {
    for (const ok of ["/deletion-requests", "/deletion-requests/3/review", "/deletion-requests/3/records", "/deletion-requests/3/copy-review"]) expect(isPrivPortalApiPath(ok)).toBe(true);
    for (const bad of ["/deletion-requests/3", "/deletion-requests/abc/review", "/deletion-requests/3/purge", "/deletion-requests/1234567890123/review"]) expect(isPrivPortalApiPath(bad)).toBe(false);
  });

  test("an admin is refused before anything is read", async () => {
    mocks.state.actor = { ...mocks.ROOT, tier: "admin" };
    const res = await get("/deletion-requests");
    expect(res.status).toBe(403);
    expect(mocks.state.rpc).toEqual([]);
  });

  test("root lists open requests only, with the stop code and copy-review state", async () => {
    mocks.state.tables.account_copy_reviews.push({ request_id: 3, outcome: "copies_outstanding", next_review_at: future(5), inventory_complete: false, copy_actions_complete: false });
    const res = await get("/deletion-requests");
    expect(res.status).toBe(200);
    expect(res.body.requests).toHaveLength(1);
    expect(res.body.requests[0]).toMatchObject({ requestId: 3, userId: String(SUBJECT), status: "purging", due: true, attempts: 233,
      lastErrorCode: "copy_review_required", copyReview: { outcome: "copies_outstanding", current: false } });
  });

  test("opening needs an action-bound intent; the actor is the session's, and the scope is the request", async () => {
    mocks.state.rpcResult.open_account_deletion_review_v1 = { data: { taskId: mocks.TASK, expiresAt: future(3), reused: false }, error: null };
    let res = await post("/deletion-requests/3/review", {});
    expect(res.status).toBe(403); expect(res.body.code).toBe("execution_intent_required");
    expect(mocks.state.rpc).toEqual([]);
    res = await post("/deletion-requests/3/review", { intentToken: "intent-ok", actor: "someone-else" });
    expect(res.status).toBe(200); expect(res.body.taskId).toBe(mocks.TASK);
    expect(mocks.state.intents.at(-1)).toMatchObject({ action: "review_account_deletion", targetType: "platform", targetId: "deletion-request:3", scope: { requestId: 3, step: "open" } });
    expect(mocks.state.rpc).toEqual([{ name: "open_account_deletion_review_v1", params: { p_actor: mocks.ROOT.id, p_request: 3 } }]);
  });
});

describe("the review read", () => {
  test("a refused task is 403; nothing is audited or returned", async () => {
    mocks.state.rpcResult.account_deletion_review_status_v1 = { data: null, error: { message: "legal_task_not_authorized" } };
    const res = await get(`/deletion-requests/3/review?taskId=${mocks.TASK}`);
    expect(res.status).toBe(403); expect(res.body.code).toBe("deletion_review_not_authorized");
    expect(mocks.state.audits).toEqual([]);
    expect((await get("/deletion-requests/3/review?taskId=not-a-uuid")).status).toBe(400);
  });

  test("records reach the screen without staff network or session ids; the read is audited first, strings only", async () => {
    mocks.state.rpcResult.account_deletion_review_status_v1 = { data: statusData([
      { kind: "audit", key: "a1", hash: H(1), verdict: "review_required", control: null, record: { id: "a1", action_type: "user_restricted", ip_address: "203.0.113.9", session_id: "s", payload: {} } },
      audienceItem(1),
    ], { legacyMediaCount: 2 }), error: null };
    const res = await get(`/deletion-requests/3/review?taskId=${mocks.TASK}`);
    expect(res.status).toBe(200);
    const audit = res.body.records.items.find((i) => i.kind === "audit");
    expect(audit.record).toEqual({ id: "a1", action_type: "user_restricted", payload: {} });
    expect(res.body.inventory.categories.legacy_media).toMatchObject({ state: "retained", count: 2 });
    expect(res.body.inventory.clean).toBe(false);
    expect(res.body.inventory.evidenceReference).toMatch(/^portal:account-deletion-review:3:copy-inventory-v1:[a-f0-9]{64}$/);
    expect(res.body.policy.sha256).toBe(service.COPY_REVIEW_POLICY_SHA256);
    expect(mocks.state.audits).toEqual([expect.objectContaining({ actionType: "account_deletion_review_read", targetType: "platform", targetId: mocks.TASK, payload: { step: "status" } })]);
    const statusCall = mocks.state.rpc.find((c) => c.name === "account_deletion_review_status_v1");
    expect(statusCall.params).toEqual({ p_task: mocks.TASK, p_actor: mocks.ROOT.id, p_request: 3, p_email: null });
  });
});

describe("record decisions", () => {
  test("the intent binds the exact decisions, by the same digest text the portal builds", async () => {
    const reviews = [{ kind: "audit", key: "a1", hash: H(1), decision: "remove" }, { kind: "audience", key: "2026-10-01", hash: H(2), decision: "retain_cleared" }];
    expect(service.reviewsDigestInput(reviews)).toBe(portal.reviewsDigestInput(reviews));
    expect(service.reviewsDigest(reviews)).toBe(await portal.reviewsDigest(reviews));
    expect(service.reasonDigest("  a reason ")).toBe(await portal.reasonDigest("  a reason "));
    expect(service.reviewsDigestInput([...reviews].reverse())).toBe(service.reviewsDigestInput(reviews));
  });

  test("120 decisions go out as 3 batches of at most 50 with rule-derived controls; an existing current review keeps its dates", async () => {
    const audience = Array.from({ length: 119 }, (_, i) => audienceItem(i + 1));
    const kept = { state: "restricted", purpose: "security_accountability", reviewDueAt: future(20), expiresAt: future(40), hashCurrent: false };
    const items = [{ kind: "audit", key: "a1", hash: H(1), verdict: "review_required", control: kept, record: {} }, ...audience];
    mocks.state.rpcResult.account_deletion_review_status_v1 = { data: statusData(items), error: null };
    mocks.state.rpcResult.apply_account_deletion_reviews_v1 = (p) => ({ data: { applied: p.p_reviews.length }, error: null });
    const reviews = [{ kind: "audit", key: "a1", hash: H(1), decision: "remove" }, ...portal.decisionsFor(audience, "retain_cleared")];
    const res = await post("/deletion-requests/3/records", { taskId: mocks.TASK, reviews, intentToken: "intent-ok" });
    expect(res.status).toBe(200); expect(res.body.applied).toBe(120);
    expect(mocks.state.intents.at(-1).scope).toEqual({ requestId: 3, taskId: mocks.TASK, step: "records", reviewsSha256: service.reviewsDigest(reviews) });
    const batches = mocks.state.rpc.filter((c) => c.name === "apply_account_deletion_reviews_v1");
    expect(batches.map((b) => b.params.p_reviews.length)).toEqual([50, 50, 20]);
    for (const b of batches) expect(b.params).toMatchObject({ p_task: mocks.TASK, p_actor: mocks.ROOT.id, p_request: 3, p_email: null });
    const audit = batches[0].params.p_reviews.find((r) => r.kind === "audit");
    expect(audit).toMatchObject({ action: "remove", control: { purpose: "security_accountability", review_due_at: kept.reviewDueAt, expires_at: kept.expiresAt } });
    expect(audit.control.erasure_cleared).toBeUndefined();
    const day = batches[0].params.p_reviews.find((r) => r.kind === "audience");
    expect(day).toMatchObject({ action: "retain", control: { purpose: "product_measurement", erasure_cleared: "true" } });
    expect(Date.parse(day.control.expires_at)).toBeGreaterThanOrEqual(Date.parse(day.key) + 366 * DAY - 1000);
    expect(Date.parse(day.control.expires_at)).toBeGreaterThanOrEqual(Date.parse(day.control.review_due_at));
  });

  test("an audit row with no current review takes the enabled rule's 14/30 days", () => {
    const now = Date.parse("2026-10-29T00:00:00Z");
    const rules = { security_accountability: { purpose: "security_accountability", enabled: true, retention_days: 30, review_days: 14 } };
    const c = service.controlFor({ item: { kind: "audit", key: "a", control: null }, decision: "retain_cleared", taskId: mocks.TASK, rules, now });
    expect(c.review_due_at).toBe(new Date(now + 14 * DAY).toISOString());
    expect(c.expires_at).toBe(new Date(now + 30 * DAY).toISOString());
    expect(c.erasure_review_reference).toMatch(/task aaaaaaaa/);
  });

  test("a stale hash, a duplicate, a bad decision and an over-size submission are refused before the database writes", async () => {
    mocks.state.rpcResult.account_deletion_review_status_v1 = { data: statusData([{ kind: "note", key: "5", hash: H(1), verdict: "review_required", control: null, record: {} }]), error: null };
    const send = (reviews) => post("/deletion-requests/3/records", { taskId: mocks.TASK, reviews, intentToken: "intent-ok" });
    expect((await send([{ kind: "note", key: "5", hash: H(2), decision: "remove" }])).status).toBe(409);
    expect((await send([{ kind: "note", key: "5", hash: H(1), decision: "remove" }, { kind: "note", key: "5", hash: H(1), decision: "remove" }])).status).toBe(400);
    expect((await send([{ kind: "note", key: "5", hash: H(1), decision: "redact" }])).status).toBe(400);
    expect((await send(Array.from({ length: 501 }, (_, i) => ({ kind: "note", key: String(i), hash: H(1), decision: "remove" })))).status).toBe(400);
    expect(mocks.state.rpc.filter((c) => c.name === "apply_account_deletion_reviews_v1")).toEqual([]);
  });

  test("a refused second batch reports the decisions already recorded", async () => {
    const audience = Array.from({ length: 60 }, (_, i) => audienceItem(i + 1));
    mocks.state.rpcResult.account_deletion_review_status_v1 = { data: statusData(audience), error: null };
    let n = 0;
    mocks.state.rpcResult.apply_account_deletion_reviews_v1 = (p) => (++n === 1 ? { data: { applied: p.p_reviews.length }, error: null } : { data: null, error: { message: "admin_record_changed" } });
    const res = await post("/deletion-requests/3/records", { taskId: mocks.TASK, reviews: portal.decisionsFor(audience, "retain_cleared"), intentToken: "intent-ok" });
    expect(res.status).toBe(409); expect(res.body).toMatchObject({ code: "deletion_review_record_changed", applied: 50 });
  });
});

describe("the copy-review attestation", () => {
  const send = (body) => post("/deletion-requests/3/copy-review", { taskId: mocks.TASK, intentToken: "intent-ok", ...body });
  beforeEach(() => {
    mocks.state.rpcResult.account_deletion_review_status_v1 = { data: statusData([]), error: null };
    mocks.state.rpcResult.record_account_copy_review_v1 = { data: { outcome: "copies_cleared", purgeUnblocked: true }, error: null };
  });

  test("an outcome is required, and an outstanding one needs the reviewer's own reason", async () => {
    expect((await send({ outcome: "", nextReviewAt: future(10) })).status).toBe(400);
    const res = await send({ outcome: "copies_outstanding", reason: " ", nextReviewAt: future(10) });
    expect(res.status).toBe(400); expect(res.body.code).toBe("copy_review_reason_required");
    expect(mocks.state.rpc.filter((c) => c.name === "record_account_copy_review_v1")).toEqual([]);
  });

  test("without a verified backup window the reviewer must name the next review date, within bounds", async () => {
    expect((await send({ outcome: "copies_cleared" })).body.code).toBe("copy_review_next_review_at_required");
    expect((await send({ outcome: "copies_cleared", nextReviewAt: future(500) })).body.code).toBe("copy_review_next_review_at_invalid");
    expect((await send({ outcome: "copies_cleared", nextReviewAt: new Date(Date.now() - DAY).toISOString() })).body.code).toBe("copy_review_next_review_at_invalid");
  });

  test("a clean inventory may use the standing position; the evidence names the inventory digest and the policy hash", async () => {
    const next = future(10);
    const res = await send({ outcome: "copies_cleared", reason: "", nextReviewAt: next });
    expect(res.status).toBe(200);
    expect(mocks.state.intents.at(-1).scope).toEqual({ requestId: 3, taskId: mocks.TASK, step: "copy_review", outcome: "copies_cleared", nextReviewAt: next, reasonSha256: service.reasonDigest("") });
    const call = mocks.state.rpc.find((c) => c.name === "record_account_copy_review_v1");
    expect(call.params).toMatchObject({ p_task: mocks.TASK, p_actor: mocks.ROOT.id, p_request_id: 3 });
    expect(call.params.p_decision).toMatchObject({ outcome: "copies_cleared", nextReviewAt: next, exceptions: [], policySha256: service.COPY_REVIEW_POLICY_SHA256 });
    expect(call.params.p_decision.reason).toMatch(/^stores covered: /);
    expect(call.params.p_decision.evidenceReference).toMatch(/^portal:account-deletion-review:3:copy-inventory-v1:[a-f0-9]{64}$/);
  });

  test("a NOT clean inventory refuses the standing position and takes the reviewer's words", async () => {
    mocks.state.rpcResult.account_deletion_review_status_v1 = { data: statusData([], { legacyMediaCount: 1 }), error: null };
    const refused = await send({ outcome: "copies_cleared", reason: "", nextReviewAt: future(10) });
    expect(refused.status).toBe(400); expect(refused.body.error).toMatch(/legacy_media_retained/);
    const ok = await send({ outcome: "copies_cleared", reason: "legacy resource copies are removed by the cleanup itself", nextReviewAt: future(10) });
    expect(ok.status).toBe(200);
    expect(mocks.state.rpc.find((c) => c.name === "record_account_copy_review_v1").params.p_decision.reason).toBe("legacy resource copies are removed by the cleanup itself");
  });
});


describe("post-purge verification routes", () => {
  test.each(["admin", "root"])("%s can see completed verifications and the People destination", async tier => {
    mocks.state.actor.tier = tier;
    mocks.state.tables.account_deletion_verifications = [{ request_id: 9, completed_at: "2026-11-05T00:00:00Z", state: "pending", inventory: { backups: "unknown" }, revision: 1 }];
    const res = await get("/deletion-requests/verifications");
    expect(res.status).toBe(200); expect(res.body.items).toHaveLength(1);
    const { canDo } = await import("../moderationArch/privilege/privilegePolicyGate.js");
    const { visibleNavigation } = await import("../../rora-admin-portal/src/portal/destinations.js");
    const nav = visibleNavigation(actions => actions.some(a => canDo(mocks.state.actor, a)));
    expect(nav.find(w => w.id === "people").destinations.some(d => d.id === "deletion-requests")).toBe(true);
    expect(isPrivPortalApiPath("/deletion-requests/verifications/9")).toBe(true);
  });
  test("mod is refused; mutations bind the session actor, revision and exact decision", async () => {
    mocks.state.actor.tier = "mod";
    expect((await get("/deletion-requests/verifications")).status).toBe(403);
    mocks.state.actor.tier = "admin";
    const decision = { revision: 1, action: "verified", category: null, count: null };
    expect((await post("/deletion-requests/verifications/9", decision)).status).toBe(403);
    const res = await post("/deletion-requests/verifications/9", { ...decision, actor: "untrusted", intentToken: "intent-ok" });
    expect(res.status).toBe(200);
    expect(mocks.state.intents.at(-1)).toMatchObject({action: "verify_account_deletion", targetId: "deletion-verification:9", scope: {requestId: 9, ...decision}});
    expect(mocks.state.rpc.at(-1)).toEqual({name: "record_deletion_verification_v1", params: {p_actor: mocks.ROOT.id,p_request:9,p_revision:1,p_action:"verified",p_category:null,p_count:null}});
  });
});
