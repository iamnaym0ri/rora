// PS-AGE-API-031: the root-only store revocation route, through the REAL
// privilege router (supertest) over an in-memory database double, and the
// portal's list parsing. Synthetic install ids only; no real account.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/storeRevocationsRoute.test.mjs
//
//   - one allowlisted route shape; root only (an admin is refused before any read);
//   - malformed submissions are refused before the intent and before any read;
//   - the intent binds the exact id set by the same digest text as the portal's;
//   - the audit row (counts and digest, never ids) precedes the change;
//   - matched Android signals are marked revoked and each account is held
//     (store_consent_revoked); the response carries counts only;
//   - a failed hold answers 503 with the counts.

import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const ROOT = { id: "11111111-1111-4111-8111-111111111111", username: "root", tier: "root", status: "active" };
  const TASK = "aaaaaaaa-0000-4000-8000-000000000001";
  const state = { actor: { ...ROOT }, tables: {}, rpc: [], audits: [], intents: [], rpcResult: {}, updates: [] };
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.head = false; this.count = false; }
    select(_c, opts) { if (opts?.count) this.count = true; if (opts?.head) this.head = true; return this; }
    eq(c, v) { this.filters.push((r) => String(r[c]) === String(v)); return this; }
    neq(c, v) { this.filters.push((r) => String(r[c]) !== String(v)); return this; }
    gt(c, v) { this.filters.push((r) => String(r[c]) > String(v)); return this; }
    is(c, v) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
    in(c, vs) { const set = new Set(vs.map(String)); this.filters.push((r) => set.has(String(r[c]))); return this; }
    order() { return this; }
    update(patch) { this.patch = patch; return this; }
    limit() { return this; }
    rows() { return (state.tables[this.table] || []).filter((r) => this.filters.every((f) => f(r))); }
    async maybeSingle() { return { data: this.rows()[0] || null, error: null }; }
    then(resolve, reject) {
      const rows = this.rows();
      if (this.patch) { state.updates.push({ table: this.table, patch: this.patch, n: rows.length }); for (const r of rows) Object.assign(r, this.patch); }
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
const { canDo } = await import("../moderationArch/privilege/privilegePolicyGate.js");
const { EXECUTION_INTENT_REQUIRED } = await import("../moderationArch/privilege/privilegeSafetyGuard.js");
const service = await import("../roraArch/services/accountAgeSignalService.js");
const portal = await import("../../rora-admin-portal/src/lib/storeRevocations.js");
const contract = await import("../roraArch/contracts/storeAgeSignal.js");

function app() {
  const a = express();
  a.use(cookieParser());
  a.use(express.json({ limit: "1mb" }));
  a.use("/priv", privilegeRouter);
  return a;
}
const auth = (r) => r.set("Cookie", "priv_csrf=t; priv_session=s").set("x-priv-csrf-token", "t");
const post = (body) => auth(request(app()).post("/priv/age-signals/revocations")).send(body);
const IDS = ["inst-synthetic-a", "inst-synthetic-b", "inst-unknown"];

beforeEach(() => {
  Object.assign(mocks.state, { actor: { ...mocks.ROOT }, rpc: [], audits: [], intents: [], rpcResult: {}, updates: [] });
  mocks.state.tables = {
    // The record per account and platform, and the installIds per account
    // and installation (migration 07, amended after the iMac's review of 65d3093d).
    account_age_signals: [
      { user_id: 81001, platform: "android", consent_status: null, revision: 1 },
      { user_id: 81001, platform: "ios", consent_status: null, revision: 1 },
      { user_id: 81002, platform: "android", consent_status: null, revision: 4 },
      { user_id: 81003, platform: "ios", consent_status: null, revision: 1 },
    ],
    account_age_install_ids: [
      { user_id: 81001, provider_install_id: "inst-synthetic-a" },
      { user_id: 81001, provider_install_id: "inst-synthetic-older" },
      { user_id: 81002, provider_install_id: "inst-synthetic-b" },
    ],
  };
});

describe("route, authority and intent", () => {
  test("one allowlisted shape; root only, with step-up and an action-bound intent", () => {
    expect(isPrivPortalApiPath("/age-signals/revocations")).toBe(true);
    for (const bad of ["/age-signals", "/age-signals/revocations/1", "/age-signals/revocations.csv"]) expect(isPrivPortalApiPath(bad)).toBe(false);
    expect(canDo({ tier: "root" }, "apply_store_age_revocations")).toBe(true);
    for (const tier of ["admin", "mod"]) expect(canDo({ tier }, "apply_store_age_revocations")).toBe(false);
    expect(EXECUTION_INTENT_REQUIRED.has("apply_store_age_revocations")).toBe(true);
  });

  test("an admin is refused before anything is read or written", async () => {
    mocks.state.actor = { ...mocks.ROOT, tier: "admin" };
    const res = await post({ installIds: IDS, intentToken: "intent-ok" });
    expect(res.status).toBe(403);
    expect([mocks.state.rpc, mocks.state.audits, mocks.state.updates, mocks.state.intents]).toEqual([[], [], [], []]);
  });

  test("malformed submissions are refused before the intent and before any read", async () => {
    for (const body of [{}, { installIds: [] }, { installIds: "inst-a" }, { installIds: ["ok-id", "has space"] }, { installIds: ["ok-id", 7] },
      { installIds: Array.from({ length: 5001 }, (_, i) => `inst-${i}`) }]) {
      const res = await post({ ...body, intentToken: "intent-ok" });
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect([mocks.state.rpc, mocks.state.audits, mocks.state.updates, mocks.state.intents]).toEqual([[], [], [], []]);
  });

  test("without an intent nothing happens; the intent binds the exact id set by the portal's digest text", async () => {
    let res = await post({ installIds: IDS });
    expect(res.status).toBe(403); expect(res.body.code).toBe("execution_intent_required");
    expect([mocks.state.rpc, mocks.state.audits, mocks.state.updates]).toEqual([[], [], []]);
    res = await post({ installIds: [...IDS, "inst-synthetic-a"].reverse(), intentToken: "intent-ok", actor: "someone-else" });
    expect(res.status).toBe(200);
    const digest = await portal.installIdsDigest(IDS);
    expect(service.installIdsDigestInput(IDS)).toBe(portal.installIdsDigestInput([...IDS].reverse()));
    expect(service.installIdsDigest(IDS)).toBe(digest);
    expect(mocks.state.intents.at(-1)).toMatchObject({ action: "apply_store_age_revocations", targetType: "platform", targetId: "store-age-revocations",
      scope: { step: "apply", count: 3, installIdsSha256: digest } });
  });
});

describe("applying the list", () => {
  test("audit first (counts and digest only), then revoked + held per matched account; counts out, never ids", async () => {
    const res = await post({ installIds: IDS, intentToken: "intent-ok" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, submitted: 3, matched: 2, held: 2 });
    expect(JSON.stringify(res.body)).not.toMatch(/inst-/);
    expect(mocks.state.audits).toEqual([expect.objectContaining({ actionType: "store_age_revocations_applied", actorAccountId: mocks.ROOT.id,
      targetType: "platform", targetId: "store-age-revocations", payload: { submitted: 3, installIdsSha256: service.installIdsDigest(IDS) } })]);
    expect(JSON.stringify(mocks.state.audits)).not.toMatch(/inst-/);
    // Each matched Android record is revised under the revision it was read at
    // (the iMac's review of 7d5d944b, A), all before any hold.
    expect(mocks.state.updates).toEqual([
      { table: "account_age_signals", patch: { consent_status: "revoked", revision: 2 }, n: 1 },
      { table: "account_age_signals", patch: { consent_status: "revoked", revision: 5 }, n: 1 },
    ]);
    expect(mocks.state.rpc).toEqual([
      { name: "hold_account_eligibility_v1", params: { p_user_id: 81001, p_reason: "store_consent_revoked" } },
      { name: "hold_account_eligibility_v1", params: { p_user_id: 81002, p_reason: "store_consent_revoked" } },
    ]);
    expect(mocks.state.tables.account_age_signals.filter((r) => r.platform === "ios").map((r) => r.consent_status)).toEqual([null, null]);
  });

  test("a failed hold answers 503 with the counts; re-submitting the same list is safe", async () => {
    mocks.state.rpcResult.hold_account_eligibility_v1 = (p) => (p.p_user_id === 81002 ? { data: null, error: { message: "x" } } : { data: "ref", error: null });
    const res = await post({ installIds: IDS, intentToken: "intent-ok" });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ code: "revocation_hold_incomplete", submitted: 3, matched: 2, held: 1 });
    mocks.state.rpcResult = {};
    const updatesBefore = mocks.state.updates.length;
    expect((await post({ installIds: IDS, intentToken: "intent-ok" })).body).toEqual({ ok: true, submitted: 3, matched: 2, held: 2 });
    expect(mocks.state.updates.length, "already revoked: no second revision").toBe(updatesBefore);
  });
});

describe("the portal reads Play's CSV or a plain list", () => {
  test("a CSV with an installID column (BOM, CRLF, quotes, other columns); duplicates folded; non-ids counted", () => {
    const csv = "\uFEFFDate,\"installID\",Package\r\n2026-10-20,inst-synthetic-a,app\r\n2026-10-21,\"inst-synthetic-b\",app\r\n2026-10-22,inst-synthetic-a,app\r\n2026-10-23,not an id,app\r\n";
    expect(portal.parseRevocationList(csv)).toEqual({ installIds: ["inst-synthetic-a", "inst-synthetic-b"], invalid: 1, rows: 4, source: "csv" });
  });
  test("a plain list, one id per line; empty input is nothing", () => {
    expect(portal.parseRevocationList("inst-a\n\n inst-b \ninst-a\n")).toEqual({ installIds: ["inst-a", "inst-b"], invalid: 0, rows: 3, source: "list" });
    expect(portal.parseRevocationList("   ")).toEqual({ installIds: [], invalid: 0, rows: 0, source: null });
    expect(portal.MAX_REVOCATIONS_PER_SUBMIT).toBe(service.MAX_REVOCATIONS_PER_SUBMIT);
    expect(String(portal.PLAY_INSTALL_ID)).toBe(String(contract.PLAY_INSTALL_ID));
  });
});
