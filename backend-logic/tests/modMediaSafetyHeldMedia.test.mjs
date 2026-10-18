// HELD MEDIA — the person's queue for media admissions (every subject type).
//
//   SUPABASE_URL=http://held.invalid SUPABASE_SERVICE_ROLE_KEY=not-a-key REDIS_URL= \
//     npx vitest run tests/modMediaSafetyHeldMedia.test.mjs
//
// The real privilege router (supertest) over an in-memory ledger:
//   - the list shows awaiting_review and OVERDUE checking admissions of every
//     subject type (slots included), oldest first, with owner, stage, hold
//     reason and admitted_at — and never a pending value, key or object id;
//   - tier: an unknown tier is refused, a dead session is 401;
//   - a decision calls media_safety_human_decision_v1 with the LIVE session and
//     the reviewed revision; a stale revision is 409 before the database;
//   - restricted guard: a restricted code on the ADMISSION (no subject row) or
//     the subject stops a moderator's clear (403) but not hold/refuse; a safety
//     operator's clear is audited fail-closed first and takes the restricted path;
//     an open child-safety case blocks a clear for every tier;
//   - bytes: only an open, unrestricted admission's own objects, audited.

import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const MOD = { id: "33333333-3333-4333-8333-333333333333", username: "mod", tier: "mod", status: "active" };
  const SESSION = "22222222-2222-4222-8222-222222222222";
  const state = {
    actor: { ...MOD }, session: { id: SESSION }, sessionValid: true,
    admissions: [], subjects: [], cases: [], reports: [], users: [], owned: [], resources: [],
    rpcCalls: [], order: [], streamed: [],
  };
  const match = (row, filters) => filters.every((f) => f(row));
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.wantCount = false; this.range0 = null; this.orders = []; }
    select(_cols, opts) { if (opts?.count) this.wantCount = true; return this; }
    eq(c, v) { this.filters.push((r) => String(r[c]) === String(v)); return this; }
    lt(c, v) { this.filters.push((r) => String(r[c]) < String(v)); return this; }
    in(c, vs) { const set = new Set(vs.map(String)); this.filters.push((r) => set.has(String(r[c]))); return this; }
    or(expr) {
      const m = /^state\.eq\.awaiting_review,and\(state\.eq\.checking,admitted_at\.lt\."([^"]+)"\)$/.exec(expr);
      if (!m) throw new Error(`unexpected or(): ${expr}`);
      this.filters.push((r) => r.state === "awaiting_review" || (r.state === "checking" && r.admitted_at < m[1]));
      return this;
    }
    order(c, { ascending = true } = {}) { this.orders.push([c, ascending]); return this; }
    range(a, b) { this.range0 = [a, b]; return this; }
    // MAIN-B5 R6: readOpenChildSafetyCases filters closed states in the query.
    not(c, op, list) {
      const values = op === "in" ? String(list).replace(/^\(|\)$/g, "").split(",") : [];
      this.filters.push((r) => !values.includes(String(r[c]))); return this;
    }
    limit() { return this; }
    rows() {
      const source = { media_admissions: state.admissions, moderation_subject_state: state.subjects, child_safety_cases: state.cases,
        content_reports: state.reports, rora: state.users, owned_media_objects: state.owned, verse_resources: state.resources }[this.table] || [];
      let out = source.filter((r) => match(r, this.filters));
      for (const [c, asc] of [...this.orders].reverse()) out = [...out].sort((x, y) => (String(x[c]) < String(y[c]) ? -1 : String(x[c]) > String(y[c]) ? 1 : 0) * (asc ? 1 : -1));
      const count = out.length;
      if (this.range0) out = out.slice(this.range0[0], this.range0[1] + 1);
      if (this.table === "media_admissions") out = out.map((r) => ({ ...r, suitability_codes: r.assessment?.suitability?.reasonCodes ?? null }));
      return { data: out, count };
    }
    async maybeSingle() { return { data: this.rows().data[0] || null, error: null }; }
    then(resolve, reject) { const { data, count } = this.rows(); return Promise.resolve({ data, error: null, count: this.wantCount ? count : null }).then(resolve, reject); }
  }
  const RESTRICTED = ["csam", "csam_match", "csam_uncertain", "csam_suspected_derived", "child_safety_review_priority"];
  const supabase = {
    from: (t) => new Query(t),
    rpc: async (name, p) => {
      state.rpcCalls.push({ name, params: p });
      state.order.push(`rpc:${p.p_decision}`);
      if (name !== "media_safety_human_decision_v1") return { data: null, error: null };
      const fail = (message) => ({ data: null, error: { message } });
      if (p.p_session_ref !== SESSION) return fail("moderator_session_required");
      const a = state.admissions.find((r) => r.id === p.p_admission_id);
      if (!a) return fail("admission_not_found");
      if (a.revision !== p.p_revision) return fail("review_conflict");
      // The database's own restricted check reads the subject row and cases only.
      const s = state.subjects.find((r) => r.subject_type === a.subject_type && r.subject_id === a.subject_id);
      const restricted = (s?.reason_codes || []).some((c) => RESTRICTED.includes(c))
        || state.cases.some((c) => c.subject_type === a.subject_type && c.subject_id === a.subject_id && !["resolved", "closed_no_escalation"].includes(c.state));
      if (restricted && p.p_decision === "clear" && (state.actor.tier === "mod" || !p.p_restricted)) return fail("restricted_review_required");
      a.state = p.p_decision === "clear" ? "released" : p.p_decision === "refuse" ? "refused" : "awaiting_review";
      const outcome = p.p_decision === "clear" ? "released" : p.p_decision === "refuse" ? "refused" : "held_for_review";
      return { data: { outcome, admissionId: a.id, decision: p.p_decision, auditId: "audit-1" }, error: null };
    },
  };
  const audit = {
    recordAuditEvent: async (params) => { state.order.push(`audit:${params.actionType}`); return { ok: true }; },
    recordAuditEventRequired: async (params) => { state.order.push(`required:${params.actionType}:${params.payload?.phase || params.payload?.basis || ""}`); return { ok: true }; },
  };
  return { state, MOD, SESSION, supabase, audit };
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
  validateSession: vi.fn(async () => (mocks.state.sessionValid ? { account: mocks.state.actor, session: mocks.state.session } : null)),
  isSafetySystemActor: () => false,
}));
vi.mock("../moderationArch/shared/audit.js", () => ({ recordPrivilegedEvent: vi.fn(async () => {}), getSubjectAuditTrail: vi.fn(async () => []) }));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => mocks.audit);
vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicy: vi.fn(async () => ({ id: 1, version: "active", policy_config: {} })),
  invalidatePolicyCache: vi.fn(() => {}),
}));
vi.mock("../moderationArch/emergencyMiddleware.js", () => ({ invalidateEmergencyCache: vi.fn(() => {}) }));
vi.mock("../roraArch/services/mediaReleaseDrainer.js", () => ({ wakeMediaReleaseDrainer: vi.fn(() => { mocks.state.order.push("wake"); }) }));
vi.mock("../mediaArch/storageObjectStream.js", async (importOriginal) => ({
  ...(await importOriginal()),
  streamStorageObject: vi.fn(async ({ res, bucket, objectKey, cacheControl, beforeResponse }) => {
    if (!(await beforeResponse())) return res.status(404).json({ ok: false });
    mocks.state.streamed.push(`${bucket}/${objectKey}`);
    res.setHeader("Cache-Control", cacheControl);
    return res.status(200).send("bytes");
  }),
}));

const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { isPrivPortalApiPath } = await import("../moderationArch/privilege/privPortalRouteAllowlist.js");
const { HELD_CHECKING_AFTER_MS } = await import("../moderationArch/mediaSafety/heldMediaService.js");

function app() {
  const a = express();
  a.use(cookieParser());
  a.use(express.json());
  a.use("/priv", privilegeRouter);
  return a;
}
const get = (path) => request(app()).get(`/priv${path}`).set("Cookie", "priv_csrf=t; priv_session=s");
const post = (path, body) => request(app()).post(`/priv${path}`)
  .set("Cookie", "priv_csrf=t; priv_session=s").set("x-priv-csrf-token", "t").send(body);

const ADMIN = { id: "44444444-4444-4444-8444-444444444444", username: "admin", tier: "admin", status: "active" };
const rev = (n) => String(n).repeat(64).slice(0, 64);
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const OBJ = "0bbbbbbb-0000-4000-8000-000000000001";
const BOARD = "b0a7d000-0000-4000-8000-000000000001";
const RES = "7e500000-0000-4000-8000-000000000001";

function admission(n, overrides = {}) {
  return {
    id: `ad000000-0000-4000-8000-00000000000${n}`, subject_type: "verse_profile", subject_id: "7001:pfp", revision: rev(n),
    owner_user_id: 9701, state: "awaiting_review", origin: "api", hold_reason: "screening_unavailable", human_decision: null,
    required_capabilities: ["suitability.image"], admitted_at: ago(60 * 60 * 1000), decided_at: null, released_at: null,
    objects: [{ objectId: OBJ, sha256: rev(9), mime: "image/jpeg", class: "image", bytes: 10 }],
    pending_target: { table: "verse_sub_accounts", key: { id: 7001 }, path: ["pfp"], value: "https://secret.invalid/pending.jpg" },
    assessment: null, ...overrides,
  };
}

beforeEach(() => {
  Object.assign(mocks.state, {
    actor: { ...mocks.MOD }, session: { id: mocks.SESSION }, sessionValid: true,
    admissions: [], subjects: [], cases: [], reports: [], users: [{ id: 9701, username: "ownerperson" }],
    owned: [{ id: OBJ, bucket: "rora-media", object_key: "verse/v/profile/7001/pfp/1.jpg", deleted_at: null }],
    resources: [], rpcCalls: [], order: [], streamed: [],
  });
});

describe("held media list", () => {
  test("lists awaiting_review and overdue checking admissions of every subject type, oldest first, with nothing private", async () => {
    mocks.state.admissions.push(
      admission(1, { admitted_at: ago(30 * 60 * 1000) }),
      admission(2, { subject_type: "board_cover", subject_id: BOARD, state: "checking", hold_reason: null,
        admitted_at: ago(HELD_CHECKING_AFTER_MS + 60_000),
        pending_target: { table: "verse_boards", key: { id: BOARD }, column: "cover_image_url", value: "https://secret.invalid/c.jpg", objectKey: "secret/key.jpg" } }),
      admission(3, { subject_type: "verse_visual", subject_id: "41:heroImageUrl", state: "checking", admitted_at: ago(60_000) }),
      admission(4, { subject_type: "verse_dm_message", subject_id: "aaaaaaaa-0000-4000-8000-000000000001", state: "released" }),
      admission(5, { subject_type: "user_profile", subject_id: "9701", admitted_at: ago(2 * 60 * 60 * 1000),
        pending_target: { table: "user_profiles", key: { user_id: 9701 }, column: "profile_picture", value: "https://secret.invalid/p.jpg" } }),
    );
    const res = await get("/held-media");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.items.map((i) => i.subjectType)).toEqual(["user_profile", "verse_profile", "board_cover"]);
    expect(res.body.page).toMatchObject({ total: 3, totalIsKnown: true });
    const [profile, persona, board] = res.body.items;
    expect(persona).toMatchObject({
      admissionId: admission(1).id, revision: rev(1), subjectId: "7001:pfp", slot: true, stage: "human", state: "awaiting_review",
      owner: { userId: 9701, username: "ownerperson" }, holdReason: "screening_unavailable", restricted: false,
      target: { table: "verse_sub_accounts", field: "pfp" }, objects: { count: 1, classes: ["image"] }, inQueue: false,
    });
    expect(board).toMatchObject({ stage: "automated", longRunning: true, target: { table: "verse_boards", field: "cover_image_url" } });
    expect(profile.target).toEqual({ table: "user_profiles", field: "profile_picture" });
    const text = JSON.stringify(res.body);
    for (const secret of ["secret.invalid", "secret/key.jpg", OBJ]) expect(text).not.toContain(secret);
  });

  test("filters by view and subject type; an unknown view is the open list", async () => {
    mocks.state.admissions.push(admission(1),
      admission(2, { subject_type: "board_cover", subject_id: BOARD, state: "checking", admitted_at: ago(HELD_CHECKING_AFTER_MS * 2) }));
    expect((await get("/held-media?view=checking")).body.items.map((i) => i.subjectType)).toEqual(["board_cover"]);
    expect((await get("/held-media?view=awaiting_review&subjectType=board_cover")).body.items).toEqual([]);
    expect((await get("/held-media?view=everything")).body.appliedFilters.view).toBe("open");
    expect((await get("/held-media?subjectType=main_group_avatar")).body.appliedFilters.subjectType).toBe("main_group_avatar");
  });

  test("tier and session: an unknown tier is refused, a dead session is 401", async () => {
    mocks.state.actor = { ...mocks.MOD, tier: "viewer" };
    expect((await get("/held-media")).status).toBe(403);
    expect((await post(`/held-media/${admission(1).id}/decision`, { decision: "hold", revision: rev(1) })).status).toBe(403);
    mocks.state.actor = { ...mocks.MOD };
    mocks.state.sessionValid = false;
    expect((await get("/held-media")).status).toBe(401);
  });

  test("one item carries its admission-scoped review paths; restricted bytes are withheld", async () => {
    mocks.state.admissions.push(admission(1), admission(2, { subject_id: "7002:pfp", hold_reason: "csam_match" }));
    const ok = await get(`/held-media/${admission(1).id}`);
    expect(ok.status).toBe(200);
    expect(ok.body.mediaReview).toMatchObject({ available: true, basis: "admission",
      items: [{ index: 0, kind: "image", path: `/held-media/${admission(1).id}/media/0` }] });
    const restricted = await get(`/held-media/${admission(2).id}`);
    expect(restricted.body.item.restricted).toBe(true);
    expect(restricted.body.mediaReview).toMatchObject({ available: false, reason: "child_safety_bytes_withheld" });
    expect((await get("/held-media/ad000000-0000-4000-8000-000000000009")).status).toBe(404);
  });
});

describe("held media decisions", () => {
  test("a moderator's clear goes to media_safety_human_decision_v1 with the live session and the reviewed revision", async () => {
    mocks.state.admissions.push(admission(1));
    const res = await post(`/held-media/${admission(1).id}/decision`, { decision: "clear", revision: rev(1), note: "looks fine" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ decision: "clear", outcome: "released", released: true });
    expect(mocks.state.rpcCalls[0]).toEqual({ name: "media_safety_human_decision_v1", params: expect.objectContaining({
      p_admission_id: admission(1).id, p_actor_account_id: mocks.MOD.id, p_session_ref: mocks.SESSION, p_decision: "clear",
      p_revision: rev(1), p_restricted: false, p_note: "looks fine", p_reason_codes: [] }) });
    expect(mocks.state.order).toEqual(["rpc:clear", "wake"]);
  });

  test("stale revision: refused before the database; a race the database sees is the same 409", async () => {
    mocks.state.admissions.push(admission(1));
    const stale = await post(`/held-media/${admission(1).id}/decision`, { decision: "clear", revision: rev(7) });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe("review_conflict");
    expect(mocks.state.rpcCalls).toHaveLength(0);
    // The admission changes between the read and the database call.
    const realRpc = mocks.supabase.rpc;
    mocks.supabase.rpc = async (name, p) => { mocks.state.admissions[0].revision = rev(8); return realRpc(name, p); };
    try {
      const raced = await post(`/held-media/${admission(1).id}/decision`, { decision: "refuse", revision: rev(1) });
      expect(raced.status).toBe(409);
      expect(raced.body.code).toBe("review_conflict");
    } finally { mocks.supabase.rpc = realRpc; }
    const missing = await post(`/held-media/${admission(1).id}/decision`, { decision: "clear" });
    expect([missing.status, missing.body.code]).toEqual([400, "revision_required"]);
  });

  test("restricted on the ADMISSION alone (no subject row): a moderator cannot clear, but may hold or refuse", async () => {
    mocks.state.admissions.push(admission(1, { hold_reason: "csam_match" }));
    const clear = await post(`/held-media/${admission(1).id}/decision`, { decision: "clear", revision: rev(1) });
    expect([clear.status, clear.body.code]).toEqual([403, "child_safety_restricted"]);
    expect(mocks.state.rpcCalls).toHaveLength(0);
    const hold = await post(`/held-media/${admission(1).id}/decision`, { decision: "hold", revision: rev(1) });
    expect(hold.status).toBe(200);
    expect(mocks.state.rpcCalls[0].params).toMatchObject({ p_decision: "hold", p_restricted: false });
  });

  test("restricted: a safety operator's clear is audited fail-closed first and takes the restricted path", async () => {
    mocks.state.actor = { ...ADMIN };
    mocks.state.admissions.push(admission(1, { assessment: { suitability: { reasonCodes: ["child_safety_review_priority"] } }, hold_reason: "coverage_incomplete" }));
    const res = await post(`/held-media/${admission(1).id}/decision`, { decision: "clear", revision: rev(1) });
    expect(res.status).toBe(200);
    expect(mocks.state.order).toEqual(["required:content_cleared:authorized", "rpc:clear", "wake"]);
    expect(mocks.state.rpcCalls[0].params.p_restricted).toBe(true);
  });

  test("an open child-safety case blocks a clear for every tier; specialist-only codes are refused", async () => {
    mocks.state.actor = { ...ADMIN };
    mocks.state.admissions.push(admission(1, { subject_type: "board_cover", subject_id: BOARD }));
    mocks.state.cases.push({ subject_type: "board_cover", subject_id: BOARD, state: "open" });
    const res = await post(`/held-media/${admission(1).id}/decision`, { decision: "clear", revision: rev(1) });
    expect([res.status, res.body.code]).toEqual([409, "child_safety_case_open"]);
    const code = await post(`/held-media/${admission(1).id}/decision`, { decision: "refuse", revision: rev(1), reasonCodes: ["csam_match"] });
    expect([code.status, code.body.code]).toEqual([400, "reason_code_not_human_applicable"]);
    const bad = await post(`/held-media/${admission(1).id}/decision`, { decision: "approve", revision: rev(1) });
    expect([bad.status, bad.body.code]).toEqual([400, "invalid_review_action"]);
    expect(mocks.state.rpcCalls).toHaveLength(0);
  });

  test("the database's own refusals stay typed (session, subject restriction)", async () => {
    mocks.state.admissions.push(admission(1, { subject_type: "verse_dm_message", subject_id: "aaaaaaaa-0000-4000-8000-000000000001" }));
    mocks.state.session = { id: "99999999-9999-4999-8999-999999999999" };
    const dead = await post(`/held-media/${admission(1).id}/decision`, { decision: "hold", revision: rev(1) });
    expect([dead.status, dead.body.code]).toEqual([401, "moderator_session_required"]);
  });
});

describe("held media bytes", () => {
  test("an open admission's own object, audited before the first byte; nothing once it is decided", async () => {
    mocks.state.admissions.push(admission(1));
    const res = await get(`/held-media/${admission(1).id}/media/0`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toMatch(/private/);
    expect(mocks.state.streamed).toEqual(["rora-media/verse/v/profile/7001/pfp/1.jpg"]);
    expect(mocks.state.order).toContain("required:subject_media_reviewed:admission");
    expect((await get(`/held-media/${admission(1).id}/media/1`)).status).toBe(404);
    mocks.state.admissions[0].state = "released";
    expect((await get(`/held-media/${admission(1).id}/media/0`)).status).toBe(404);
  });

  test("restricted or unknown tier: 404, no bytes", async () => {
    mocks.state.admissions.push(admission(1, { hold_reason: "csam_uncertain" }));
    expect((await get(`/held-media/${admission(1).id}/media/0`)).status).toBe(404);
    mocks.state.admissions[0].hold_reason = null;
    mocks.state.actor = { ...mocks.MOD, tier: "viewer" };
    expect((await get(`/held-media/${admission(1).id}/media/0`)).status).toBe(404);
    expect(mocks.state.streamed).toEqual([]);
  });

  test("a Resource's file is served only where the Resource row stores it", async () => {
    const named = { objectId: null, bucket: "rora-media", objectKey: "verse/970100/resources/r.jpg", mime: "image/jpeg", class: "image" };
    mocks.state.admissions.push(admission(1, { subject_type: "verse_resource", subject_id: RES, objects: [named] }));
    mocks.state.resources.push({ id: RES, storage_bucket: "rora-media", storage_object_key: "verse/970100/resources/r.jpg" });
    expect((await get(`/held-media/${admission(1).id}/media/0`)).status).toBe(200);
    mocks.state.resources[0].storage_object_key = "verse/970100/resources/other.jpg";
    const detail = await get(`/held-media/${admission(1).id}`);
    expect(detail.body.mediaReview).toMatchObject({ available: true, items: [], withheld: 1 });
  });

  test("the portal mount admits the held-media paths and slot ids on the queue's media path", () => {
    for (const path of ["/held-media", `/held-media/${admission(1).id}`, `/held-media/${admission(1).id}/decision`,
      `/held-media/${admission(1).id}/media/0`, "/queue/item/verse_profile/7001%3Apfp/media/0", "/queue/item/verse_visual/41:heroImageUrl/media/1"]) {
      expect(isPrivPortalApiPath(path), path).toBe(true);
    }
    for (const path of ["/held-media/not-a-uuid", `/held-media/${admission(1).id}/release`, `/held-media/${admission(1).id}/media/x`]) {
      expect(isPrivPortalApiPath(path), path).toBe(false);
    }
  });
});
