// CHILD-SAFETY DECISION GUARD + HUMAN ADMISSION DECISIONS (media safety M10.1).
//
//   SUPABASE_URL=http://guard.invalid SUPABASE_SERVICE_ROLE_KEY=not-a-key REDIS_URL= \
//     npx vitest run tests/modMediaSafetyDecisionGuard.test.mjs
//
// Drives the real privilege router (supertest) over mocked persistence:
//   - an ordinary moderator cannot clear/restore a restricted child-safety subject;
//   - an open child-safety case blocks lowering for every tier;
//   - a failed case lookup refuses (fail closed);
//   - restricted codes survive a relabel; specialist-only codes are refused;
//   - a restricted decision is audited fail-closed BEFORE it takes effect;
//   - a human clear of an admission-held subject goes through
//     media_safety_human_decision_v1 (never a direct visible write);
//   - batch never decides a restricted item; batch clear records humanClearedAt;
//   - ordinary decision audits are retried, not fire-and-forget.

import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const ROOT = { id: "11111111-1111-4111-8111-111111111111", username: "root", tier: "root", status: "active" };
  const state = {
    actor: { ...ROOT },
    session: { id: "22222222-2222-4222-8222-222222222222", account_id: ROOT.id, tier_at_creation: "root" },
    rows: [],
    cases: [],
    caseLookupFails: false,
    rpcCalls: [],
    rpcMissing: false,
    order: [],
    auditResults: [],
  };
  const find = (type, id) => state.rows.find((row) => row.subject_type === type && String(row.subject_id) === String(id)) || null;
  class Query {
    constructor(table) { this.table = table; this.filters = []; }
    select() { return this; }
    eq(column, value) { this.filters.push([column, value]); return this; }
    in() { return this; }
    not() { return this; } // MAIN-B5 R6: closed cases filtered in the query; the guard still filters too
    order() { return this; }
    limit() { return this; }
    async execute() {
      if (this.table === "child_safety_cases") {
        if (state.caseLookupFails) return { data: null, error: new Error("cases unavailable") };
        return { data: state.cases.filter((c) => this.filters.every(([k, v]) => String(c[k]) === String(v))), error: null };
      }
      return { data: [], error: null };
    }
    async maybeSingle() { const r = await this.execute(); return { data: (r.data || [])[0] || null, error: r.error || null }; }
    async single() { return this.maybeSingle(); }
    then(resolve, reject) { return this.execute().then(resolve, reject); }
  }
  const supabase = {
    from: (table) => new Query(table),
    rpc: async (name, params) => {
      state.rpcCalls.push({ name, params });
      if (name === "media_safety_human_decision_v1") {
        if (state.rpcMissing) return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
        state.order.push(`rpc:${params.p_decision}`);
        const outcome = params.p_decision === "clear" ? "released" : params.p_decision === "refuse" ? "refused" : "held_for_review";
        return { data: { outcome, admissionId: params.p_admission_id, decision: params.p_decision, auditId: "audit-1" }, error: null };
      }
      return { data: null, error: null };
    },
  };
  const audit = {
    recordAuditEvent: async (params) => {
      state.order.push(`audit:${params.actionType}`);
      return state.auditResults.length ? state.auditResults.shift() : { ok: true };
    },
    recordAuditEventRequired: async (params) => { state.order.push(`required:${params.actionType}:${params.payload?.phase || ""}`); return { ok: true }; },
  };
  const repository = {
    getSubjectState: async (type, id) => find(type, id),
    updateSubjectState: async (type, id, updates) => {
      state.order.push(`update:${updates.visibility_state}`);
      const row = find(type, id);
      Object.assign(row, updates);
      return { ...row };
    },
    restoreSubject: async (type, id, _ctx, { apply } = {}) => {
      const prev = find(type, id);
      const updated = apply ? await apply(prev) : { ...prev, visibility_state: "visible" };
      return { prev, updated, restoredOwnDecision: false };
    },
    upsertSubjectState: async () => ({}),
  };
  return { state, ROOT, supabase, audit, repository };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: vi.fn(async () => null), filterLifecycleContent: async (x) => x }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: true })) }));
vi.mock("../roraArch/contracts/sessionGuard.js", () => ({
  validateSessionUser: vi.fn(async (req) => { req.user = { id: 123 }; return { ok: true, user: req.user }; }),
  clearSessionUser: vi.fn(async () => {}),
}));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async () => ({ allowed: true, remaining: 99, resetAt: Date.now() + 60_000 })),
  getRateLimitHealth: vi.fn(async () => ({ backend: "memory", configured: true, ready: true, latencyMs: 1 })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => ({
  validateSession: vi.fn(async () => ({ account: mocks.state.actor, session: mocks.state.session })),
  isSafetySystemActor: () => false,
}));
vi.mock("../moderationArch/moderation/repository.js", () => mocks.repository);
vi.mock("../moderationArch/shared/audit.js", () => ({
  recordPrivilegedEvent: vi.fn(async () => { mocks.state.order.push("event"); }),
  getSubjectAuditTrail: vi.fn(async () => []),
}));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => mocks.audit);
vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicy: vi.fn(async () => ({ id: 1, version: "active", policy_config: {} })),
  invalidatePolicyCache: vi.fn(() => {}),
}));
vi.mock("../moderationArch/emergencyMiddleware.js", () => ({ invalidateEmergencyCache: vi.fn(() => {}) }));
vi.mock("../roraArch/services/mediaReleaseDrainer.js", () => ({ wakeMediaReleaseDrainer: vi.fn(() => { mocks.state.order.push("wake"); }) }));

const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const guard = await import("../moderationArch/privilege/moderationDecisionGuard.js");

function app() {
  const a = express();
  a.use(cookieParser());
  a.use(express.json());
  a.use("/priv", privilegeRouter);
  return a;
}
const post = (path, body) => request(app()).post(`/priv${path}`)
  .set("Cookie", "priv_csrf=t; priv_session=s").set("x-priv-csrf-token", "t").send(body);

const MOD = { id: "33333333-3333-4333-8333-333333333333", username: "mod", tier: "mod", status: "active" };
const ADMIN = { id: "44444444-4444-4444-8444-444444444444", username: "admin", tier: "admin", status: "active" };
const DM = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const DM2 = "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee";

function seed(row) { mocks.state.rows.push({ subject_type: "verse_dm_message", subject_id: DM, visibility_state: "quarantined",
  decision_state: "pending_review", reason_codes: [], metadata: {}, ...row }); }
function as(actor) { mocks.state.actor = { ...actor }; mocks.state.session = { ...mocks.state.session, account_id: actor.id, tier_at_creation: actor.tier }; }

beforeEach(() => {
  Object.assign(mocks.state, { rows: [], cases: [], caseLookupFails: false, rpcCalls: [], rpcMissing: false, order: [], auditResults: [] });
  as(mocks.ROOT);
});

describe("restricted child-safety subjects", () => {
  test("an ordinary moderator cannot clear a restricted subject; nothing is written", async () => {
    seed({ reason_codes: ["csam_uncertain"] });
    as(MOD);
    const res = await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("child_safety_restricted");
    expect(mocks.state.order.filter((x) => x.startsWith("update"))).toEqual([]);
  });

  for (const code of ["csam", "csam_match", "csam_uncertain", "csam_suspected_derived", "child_safety_review_priority"]) {
    test(`restore by a moderator is refused for ${code}`, async () => {
      seed({ reason_codes: [code], visibility_state: "removed", decision_state: "actioned", actioned_by: MOD.id });
      as(MOD);
      const res = await post("/actions/restore", { subjectType: "verse_dm_message", subjectId: DM });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("child_safety_restricted");
    });
  }

  test("a safety operator may clear it, and the audit is written fail-closed BEFORE the state changes", async () => {
    seed({ reason_codes: ["child_safety_review_priority"] });
    as(ADMIN);
    const res = await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM });
    expect(res.status).toBe(200);
    const intent = mocks.state.order.findIndex((x) => x.startsWith("required:content_cleared:authorized"));
    const update = mocks.state.order.findIndex((x) => x.startsWith("update:visible"));
    expect(intent).toBeGreaterThanOrEqual(0);
    expect(update).toBeGreaterThan(intent);
  });

  test("an open child-safety case blocks lowering for every tier, root included", async () => {
    seed({ reason_codes: [] });
    mocks.state.cases.push({ subject_type: "verse_dm_message", subject_id: DM, state: "assessing" });
    const res = await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("child_safety_case_open");
    // A case closed without escalation no longer blocks.
    mocks.state.cases[0].state = "closed_no_escalation";
    expect((await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM })).status).toBe(200);
  });

  test("an unreadable case state refuses the decision (fail closed)", async () => {
    seed({ reason_codes: [] });
    mocks.state.caseLookupFails = true;
    const res = await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("child_safety_state_unavailable");
  });

  test("a relabel never drops a restricted code", async () => {
    seed({ reason_codes: ["csam"], visibility_state: "quarantined" });
    const res = await post("/actions/remove", { subjectType: "verse_dm_message", subjectId: DM, reasonCodes: ["spam"] });
    expect(res.status).toBe(200);
    expect(mocks.state.rows[0].reason_codes.sort()).toEqual(["csam", "spam"]);
  });

  test("specialist-only and unknown codes cannot be applied by a person", async () => {
    seed({});
    let res = await post("/actions/quarantine", { subjectType: "verse_dm_message", subjectId: DM, reasonCodes: ["csam_match"] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("reason_code_not_human_applicable");
    res = await post("/actions/remove", { subjectType: "verse_dm_message", subjectId: DM, reasonCodes: ["not_a_code"] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("invalid_reason_codes");
  });
});

describe("admission-held subjects", () => {
  const marker = { admissionId: "99999999-8888-4777-8666-555555555555", revision: "f".repeat(64), state: "checking" };

  test("a human clear calls the release decision function, never a direct visible write", async () => {
    seed({ visibility_state: "soft_hidden", metadata: { admission: marker } });
    const res = await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM, note: "looks fine" });
    expect(res.status).toBe(200);
    expect(res.body.admissionDecision).toBe("clear");
    const call = mocks.state.rpcCalls.find((c) => c.name === "media_safety_human_decision_v1");
    expect(call.params).toMatchObject({ p_admission_id: marker.admissionId, p_revision: marker.revision, p_decision: "clear",
      p_actor_account_id: mocks.ROOT.id, p_session_ref: mocks.state.session.id, p_restricted: false, p_note: "looks fine" });
    expect(mocks.state.order.some((x) => x.startsWith("update:"))).toBe(false);
    expect(mocks.state.order).toContain("wake");
  });

  test("without the decision function a clear is refused (503), never applied directly", async () => {
    seed({ visibility_state: "soft_hidden", metadata: { admission: marker } });
    mocks.state.rpcMissing = true;
    const res = await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("admission_decision_unavailable");
    expect(mocks.state.order.some((x) => x.startsWith("update:"))).toBe(false);
  });

  test("a removal records a refusal through the function; without it, the stricter write still applies", async () => {
    seed({ visibility_state: "soft_hidden", metadata: { admission: marker } });
    let res = await post("/actions/remove", { subjectType: "verse_dm_message", subjectId: DM, reasonCodes: ["adult_policy_violation"] });
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls.at(-1).params.p_decision).toBe("refuse");
    mocks.state.rpcMissing = true;
    res = await post("/actions/remove", { subjectType: "verse_dm_message", subjectId: DM, reasonCodes: ["adult_policy_violation"] });
    expect(res.status).toBe(200);
    expect(mocks.state.order).toContain("update:removed");
  });

  test("restore of a held subject is a release decision", async () => {
    seed({ visibility_state: "removed", decision_state: "actioned", metadata: { admission: { ...marker, state: "refused" } } });
    const res = await post("/actions/restore", { subjectType: "verse_dm_message", subjectId: DM });
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls.at(-1).params.p_decision).toBe("clear");
  });

  test("a safety operator's clear of a restricted held subject takes the restricted review path", async () => {
    seed({ visibility_state: "soft_hidden", reason_codes: ["child_safety_review_priority"], metadata: { admission: marker } });
    as(ADMIN);
    const res = await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM });
    expect(res.status).toBe(200);
    expect(mocks.state.rpcCalls.at(-1).params).toMatchObject({ p_decision: "clear", p_restricted: true, p_actor_account_id: ADMIN.id });
  });

  test("a release the database refuses after recording the clear is a typed 409", async () => {
    seed({ visibility_state: "soft_hidden", metadata: { admission: marker } });
    const original = mocks.supabase.rpc;
    mocks.supabase.rpc = async (name, params) => (name === "media_safety_human_decision_v1"
      ? { data: { outcome: "owner_unavailable" }, error: null } : original(name, params));
    try {
      const res = await post("/actions/clear", { subjectType: "verse_dm_message", subjectId: DM });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe("admission_not_released");
    } finally {
      mocks.supabase.rpc = original;
    }
  });
});

describe("batch decisions", () => {
  test("a restricted item is never decided in a batch; batch clear records humanClearedAt like a single clear", async () => {
    seed({ subject_id: DM, reason_codes: ["csam_uncertain"] });
    seed({ subject_id: DM2, reason_codes: ["spam"] });
    const res = await post("/actions/batch", { action: "clear", items: [
      { subjectType: "verse_dm_message", subjectId: DM }, { subjectType: "verse_dm_message", subjectId: DM2 },
    ] });
    expect(res.status).toBe(200);
    expect(res.body.processed).toBe(1);
    expect(res.body.results[0]).toMatchObject({ success: false, code: "child_safety_single_decision_required" });
    const cleared = mocks.state.rows.find((r) => r.subject_id === DM2);
    expect(cleared.visibility_state).toBe("visible");
    expect(cleared.metadata.humanClearedAt).toBeTruthy();
    expect(cleared.actioned_by).toBeUndefined();
  });
});

describe("audit reliability", () => {
  test("an ordinary decision audit is retried until written", async () => {
    seed({ reason_codes: ["spam"] });
    mocks.state.auditResults = [{ ok: false }, { ok: false }, { ok: true }];
    const res = await post("/actions/quarantine", { subjectType: "verse_dm_message", subjectId: DM, reasonCodes: ["spam"] });
    expect(res.status).toBe(200);
    expect(mocks.state.order.filter((x) => x === "audit:content_quarantined")).toHaveLength(3);
  });

  test("preserveRestrictedCodes and validateHumanReasonCodes are exact", () => {
    expect(guard.preserveRestrictedCodes(["csam_match", "spam"], ["other"]).sort()).toEqual(["csam_match", "other"]);
    expect(guard.preserveRestrictedCodes(["spam"], [])).toEqual(["spam"]);
    expect(guard.validateHumanReasonCodes(["violent_imagery", "csam"])).toEqual(["violent_imagery", "csam"]);
    expect(() => guard.validateHumanReasonCodes(["csam_suspected_derived"])).toThrow();
    expect(() => guard.validateHumanReasonCodes("spam")).toThrow();
  });
});
