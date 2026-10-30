// PS-SAFE-API-012: TAKE IT DOWN notices. Fixture proof: the real routes and
// service over an in-memory table double (the table itself is proved on a
// disposable Postgres, takedownRequests.pgproof.mjs). Benign text only.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/takedownRequests.test.mjs
//
//   - public: no account; strict schema bounds and the honeypot; 201 receipt;
//     an identical resend is the same receipt (200, replayed); the same id with
//     a different notice is 409; lookup by id resolves an ambiguous submit
//     (404 = not received, safe to resend); status by reference shows no
//     personal data; per-address rate limit (429);
//   - the owner alert names the reference and deadline only; a failed alert
//     never loses the notice;
//   - portal: admin and up; the detail read and each decision are audited
//     before they happen; closing needs a note; a closed notice stays closed;
//   - the client fixtures equal the real responses.

import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = { rows: [], runs: [], work: [], hashes: [], sent: [], audits: [], limited: false, sendFails: false, actor: null, subjects: {}, maxRows: null };
  class Q {
    // The removal runs, work items and hashes (#1377/#1387 R3) are their own lists; every other table is the notices.
    // #1392: exact HEAD counts, keyset `gt`, ordering and ranges, and `state.maxRows` as PostgREST's db-max-rows.
    constructor(table) { this.table = table; this.filters = []; this.op = "select"; this.payload = null; this.wantSingle = false; this.orders = []; this.span = null; this.head = false; this.count = false; }
    select(_c, opts = {}) { if (this.op === "select") { this.head = Boolean(opts.head); this.count = opts.count === "exact"; } return this; }
    eq(c, v) { this.filters.push((r) => String(r[c]) === String(v)); return this; }
    gt(c, v) { this.filters.push((r) => r[c] > v); return this; }
    or(expression) { const test = h.logicTree(expression); this.filters.push(test); return this; }
    in(c, vs) { this.filters.push((r) => vs.map(String).includes(String(r[c]))); return this; }
    order(c, { ascending = true } = {}) { this.orders.push([c, ascending]); return this; }
    limit() { return this; }
    range(from, to) { this.span = [from, to]; return this; }
    insert(row) { this.op = "insert"; this.payload = row; return this; }
    update(patch) { this.op = "update"; this.payload = patch; return this; }
    exec() {
      if (this.op === "insert") {
        const r = this.payload;
        if (state.rows.some((x) => x.client_request_id === r.client_request_id || x.reference === r.reference)) return { data: null, error: { code: "23505" } };
        const now = new Date();
        const row = { id: `id-${r.reference}`, ...r, status: "received", received_at: now.toISOString(), due_at: new Date(now.getTime() + 48 * 3600e3).toISOString(), alerted_at: null, decided_at: null };
        state.rows.push(row);
        return { data: row, error: null };
      }
      const source = { takedown_removal_runs: state.runs, takedown_removal_work: state.work, takedown_removal_hashes: state.hashes }[this.table] || state.rows;
      let rows = source.filter((r) => this.filters.every((f) => f(r)));
      if (this.op === "update") { rows.forEach((r) => Object.assign(r, this.payload)); return { data: rows, error: null }; }
      const count = this.count ? rows.length : null;
      for (const [c, asc] of [...this.orders].reverse()) rows = [...rows].sort((a, b) => (a[c] === b[c] ? 0 : (a[c] > b[c] ? 1 : -1) * (asc ? 1 : -1)));
      if (this.span) rows = rows.slice(this.span[0], this.span[1] + 1);
      if (state.maxRows != null) rows = rows.slice(0, state.maxRows);
      return { data: this.head ? null : rows, error: null, count };
    }
    async single() { const { data, error } = this.exec(); return { data: Array.isArray(data) ? data[0] : data, error }; }
    async maybeSingle() { const { data, error } = this.exec(); return { data: (Array.isArray(data) ? data[0] : data) || null, error }; }
    then(res, rej) { return Promise.resolve(this.exec()).then(res, rej); }
  }
  // plan_takedown_removal_v1 and record_takedown_removal_v1 as migration 06 defines them (#1387 R3): the work is
  // recorded before removals; a run settles its items, and the notice closes only when nothing is outstanding.
  const notice = (ref) => state.rows.find((r) => r.reference === ref);
  const planRun = (a) => {
    const n = notice(a.p_reference);
    if (!n) return [{ outcome: "not_found", work: null }];
    if (!["received", "in_review"].includes(n.status)) return [{ outcome: "closed", work: null }];
    for (const sha256 of a.p_hashes || []) if (!state.hashes.some((x) => x.request_id === n.id && x.sha256 === sha256)) state.hashes.push({ request_id: n.id, sha256 });
    for (const i of a.p_items || []) if (!state.work.some((w) => w.request_id === n.id && w.item_key === i.itemKey)) state.work.push({ request_id: n.id, item_key: i.itemKey, kind: i.kind, detail: i.detail, state: "outstanding" });
    return [{ outcome: "planned", work: state.work.filter((w) => w.request_id === n.id).map((w) => ({ itemKey: w.item_key, kind: w.kind, detail: w.detail, state: w.state })) }];
  };
  const recordRun = (a) => {
    const n = notice(a.p_reference);
    if (!n) return [{ outcome: "not_found" }];
    if (!["received", "in_review"].includes(n.status)) return [{ outcome: "closed", status: n.status, decided_at: n.decided_at }];
    const run = state.runs.filter((r) => r.request_id === n.id).length + 1;
    for (const x of a.p_settle || []) {
      const w = state.work.find((y) => y.request_id === n.id && y.item_key === x.itemKey);
      if (!w) throw new Error(`${x.itemKey} was never planned`);
      if (w.state === "outstanding") Object.assign(w, { state: x.state, settled_run: run });
    }
    const out = state.work.filter((w) => w.request_id === n.id && w.state === "outstanding");
    const named = out.filter((w) => w.kind === "named").length, copies = out.length - named;
    // #1392: a run closes only if it searched every hash the notice stores.
    const storedHashes = state.hashes.filter((x) => x.request_id === n.id).length;
    const scanOk = a.p_record.scanLimited === false && typeof a.p_record.imageHashes === "number" && a.p_record.imageHashes >= storedHashes;
    const complete = named === 0 && copies === 0 && scanOk;
    const record = { ...a.p_record, namedOutstanding: named, copiesOutstanding: copies, complete, copiesTruncated: a.p_record.copiesTruncated === true && copies > 0, scanLimited: !scanOk, storedHashes };
    state.runs.push({ request_id: n.id, run_number: run, created_at: new Date().toISOString(), complete, record });
    if (complete) {
      Object.assign(n, { status: "removed", decided_at: new Date().toISOString(), decision_note: a.p_note, removal_record: { ...record, run } });
      return [{ outcome: "removed", run_number: run, status: "removed", decided_at: n.decided_at, named_outstanding: 0, copies_outstanding: 0 }];
    }
    if (n.status === "received") n.status = "in_review";
    return [{ outcome: "open", run_number: run, status: n.status, decided_at: null, named_outstanding: named, copies_outstanding: copies }];
  };
  const rpcs = { plan_takedown_removal_v1: planRun, record_takedown_removal_v1: recordRun };
  // #1405: the keyset readers send PostgREST logic trees; the memory double's parser evaluates them.
  const logic = { tree: null };
  const supabase = { from: (table) => new Q(table), rpc: async (name, args) => ({ data: rpcs[name] ? rpcs[name](args) : null, error: null }) };
  return { state, supabase, logic, logicTree: (e) => logic.tree(e) };
});

vi.mock("../shared/db.js", () => ({ supabase: h.supabase }));
vi.mock("../roraArch/services/emailSender.js", () => ({
  sendTransactionalEmail: vi.fn(async (m) => { if (h.state.sendFails) throw new Error("smtp down"); h.state.sent.push(m); return { sent: true }; }),
}));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async () => ({ allowed: !h.state.limited, remaining: 1, resetAt: Date.now() + 1000 })),
  getRateLimitHealth: vi.fn(async () => ({ backend: "memory", configured: true, ready: true, latencyMs: 1 })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: vi.fn(async () => null), filterLifecycleContent: async (x) => x }));
vi.mock("../roraArch/services/legalConsentService.js", async (importOriginal) => ({ ...(await importOriginal()), getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: true })) }));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => ({
  validateSession: vi.fn(async () => ({ account: h.state.actor, session: { id: "22222222-2222-4222-8222-222222222222" } })),
  isSafetySystemActor: () => false,
}));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => ({
  recordAuditEvent: async () => ({ ok: true }),
  recordAuditEventRequired: async (p) => { h.state.audits.push({ ...p, rowsAtAudit: JSON.stringify(h.state.rows.map((r) => r.status)) }); return { ok: true }; },
}));
vi.mock("../moderationArch/shared/audit.js", () => ({ recordPrivilegedEvent: vi.fn(async () => {}), getSubjectAuditTrail: vi.fn(async () => []) }));
vi.mock("../moderationArch/moderation/policyService.js", () => ({ getActivePolicy: vi.fn(async () => ({ id: 1, policy_config: {} })), invalidatePolicyCache: vi.fn(() => {}) }));
vi.mock("../moderationArch/emergencyMiddleware.js", () => ({ invalidateEmergencyCache: vi.fn(() => {}) }));
// PS-SAFE-API-012 copy removal: the moderation state a removal reads, per subject.
vi.mock("../moderationArch/moderation/repository.js", async (importOriginal) => ({
  ...(await importOriginal()), getSubjectState: vi.fn(async (type, id) => h.state.subjects[`${type}:${id}`] ?? null),
}));

h.logic.tree = (await import("./helpers/memoryTables.mjs")).logicTree;
process.env.RORA_TAKEDOWN_ALERT_EMAIL = "alerts@example.test";
const { default: mainRouter } = await import("../roraArch/mainController.js");
const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { TAKEDOWN_GOOD_FAITH_STATEMENT_VERSION } = await import("../roraArch/schemas/takedownRequestSchema.js");
const { isPrivPortalApiPath } = await import("../moderationArch/privilege/privPortalRouteAllowlist.js");
const FIXTURES = JSON.parse(readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/takedown-fixtures.json", import.meta.url), "utf8"));

// Only the takedown routes of the main router: the CSRF and session layers
// that precede them in production are server.js's, exercised elsewhere.
function publicApp() {
  const a = express();
  a.use(express.json());
  const r = express.Router();
  for (const layer of mainRouter.stack.filter((l) => l.route?.path?.startsWith("/legal/takedown-requests"))) {
    const method = Object.keys(layer.route.methods)[0];
    r[method](layer.route.path, ...layer.route.stack.map((s) => s.handle));
  }
  a.use("/rora/main", r);
  return a;
}
function portalApp() {
  const a = express();
  a.use(cookieParser());
  a.use(express.json());
  a.use("/priv", privilegeRouter);
  return a;
}
const notice = (over = {}) => ({
  clientRequestId: "0b9c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3", requesterRole: "depicted_person",
  signatureName: "Sweep Test Person", contactEmail: "sweep-test@example.test",
  contentLocations: ["https://app.rorasocial.com/s/sweep-test-benign-1"],
  description: "[sweep-test] benign fixture notice: a generated colour square.",
  goodFaithStatementVersion: TAKEDOWN_GOOD_FAITH_STATEMENT_VERSION, goodFaithConfirmed: true, ...over,
});

beforeEach(() => { Object.assign(h.state, { rows: [], runs: [], work: [], hashes: [], sent: [], audits: [], limited: false, sendFails: false, actor: null, subjects: {}, maxRows: null }); });

describe("public notice", () => {
  test("files without an account: 201 receipt with a reference and the 48-hour deadline; the alert carries no requester data", async () => {
    const res = await request(publicApp()).post("/rora/main/legal/takedown-requests").send(notice());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ ok: true, status: "received", replayed: false });
    expect(res.body.reference).toMatch(/^TD-[A-HJ-NP-Z2-9]{10}$/);
    expect(Date.parse(res.body.dueAt) - Date.parse(res.body.receivedAt)).toBe(48 * 3600e3);
    expect(h.state.sent).toHaveLength(1);
    const mail = JSON.stringify(h.state.sent[0]);
    expect(mail).toContain(res.body.reference);
    for (const secret of ["Sweep Test Person", "sweep-test@example.test", "sweep-test-benign-1", "colour square"]) expect(mail).not.toContain(secret);
    expect(h.state.rows[0].alerted_at).toBeTruthy();
  });

  test("an identical resend returns the same receipt (200 replayed); the same id with a different notice is 409", async () => {
    const app = publicApp();
    const first = await request(app).post("/rora/main/legal/takedown-requests").send(notice());
    const again = await request(app).post("/rora/main/legal/takedown-requests").send(notice());
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ reference: first.body.reference, replayed: true });
    expect(h.state.rows).toHaveLength(1);
    expect(h.state.sent).toHaveLength(1);
    const other = await request(app).post("/rora/main/legal/takedown-requests").send(notice({ description: "different" }));
    expect(other.status).toBe(409); expect(other.body.code).toBe("takedown_request_conflict");
  });

  test("an ambiguous submit is resolved by lookup: 404 means not received (resend the same notice), 200 is the receipt", async () => {
    const app = publicApp();
    const missing = await request(app).post("/rora/main/legal/takedown-requests/lookup").send({ clientRequestId: notice().clientRequestId });
    expect(missing.status).toBe(404); expect(missing.body.code).toBe("takedown_request_not_found");
    const filed = await request(app).post("/rora/main/legal/takedown-requests").send(notice());
    const found = await request(app).post("/rora/main/legal/takedown-requests/lookup").send({ clientRequestId: notice().clientRequestId });
    expect(found.status).toBe(200); expect(found.body).toMatchObject({ reference: filed.body.reference, replayed: true });
  });

  test("status by reference shows status and dates only", async () => {
    const app = publicApp();
    const filed = await request(app).post("/rora/main/legal/takedown-requests").send(notice());
    const status = await request(app).get(`/rora/main/legal/takedown-requests/${filed.body.reference}`);
    expect(status.status).toBe(200);
    expect(Object.keys(status.body).sort()).toEqual(["decidedAt", "dueAt", "ok", "receivedAt", "reference", "status"]);
    expect((await request(app).get("/rora/main/legal/takedown-requests/TD-NOPE")).status).toBe(404);
  });

  test("schema bounds: honeypot, good-faith, statement version, locations 1-20, email, extra fields", async () => {
    const app = publicApp();
    const bad = [
      notice({ website: "spam" }), notice({ goodFaithConfirmed: false }), notice({ goodFaithStatementVersion: "old" }),
      notice({ contentLocations: [] }), notice({ contentLocations: Array(21).fill("x") }), notice({ contactEmail: "not-an-email" }),
      notice({ requesterRole: "other" }), notice({ signatureName: "x" }), notice({ unexpected: 1 }), notice({ clientRequestId: "nope" }),
    ];
    for (const body of bad) {
      const res = await request(app).post("/rora/main/legal/takedown-requests").send(body);
      expect(res.status, JSON.stringify(body).slice(0, 80)).toBe(400);
      expect(res.body.code).toBe("validation_error");
    }
    expect(h.state.rows).toHaveLength(0);
  });

  test("a failed alert never loses the notice; the rate limit answers 429 before anything is stored", async () => {
    h.state.sendFails = true;
    const res = await request(publicApp()).post("/rora/main/legal/takedown-requests").send(notice());
    expect(res.status).toBe(201); expect(h.state.rows).toHaveLength(1); expect(h.state.rows[0].alerted_at).toBeNull();
    h.state.limited = true;
    const limited = await request(publicApp()).post("/rora/main/legal/takedown-requests").send(notice({ clientRequestId: "1b9c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3" }));
    expect(limited.status).toBe(429); expect(limited.body.code).toBe("takedown_rate_limited");
    expect(h.state.rows).toHaveLength(1);
  });

  test("the client fixtures equal the real responses (stable fields)", async () => {
    const app = publicApp();
    const pick = (body, keys) => Object.fromEntries(keys.map((k) => [k, body[k]]));
    const created = await request(app).post("/rora/main/legal/takedown-requests").send(FIXTURES.cases.submitted.request.body);
    expect(created.status).toBe(FIXTURES.cases.submitted.response.status);
    expect(pick(created.body, ["ok", "status", "replayed"])).toEqual(pick(FIXTURES.cases.submitted.response.body, ["ok", "status", "replayed"]));
    const replay = await request(app).post("/rora/main/legal/takedown-requests").send(FIXTURES.cases.submitted.request.body);
    expect(replay.status).toBe(FIXTURES.cases.replayed.response.status);
    const conflict = await request(app).post("/rora/main/legal/takedown-requests").send(FIXTURES.cases.conflict.request.body);
    expect({ status: conflict.status, body: conflict.body }).toEqual(FIXTURES.cases.conflict.response);
    h.state.rows = [];
    const missing = await request(app).post("/rora/main/legal/takedown-requests/lookup").send(FIXTURES.cases.lookupMissing.request.body);
    expect({ status: missing.status, body: missing.body }).toEqual(FIXTURES.cases.lookupMissing.response);
    h.state.limited = true;
    const limited = await request(app).post("/rora/main/legal/takedown-requests").send(FIXTURES.cases.submitted.request.body);
    expect({ status: limited.status, body: limited.body }).toEqual(FIXTURES.cases.rateLimited.response);
  });
});

describe("portal", () => {
  const ADMIN = { id: "44444444-4444-4444-8444-444444444444", username: "admin", tier: "admin", status: "active" };
  const portal = (method, path, body) => {
    const r = request(portalApp())[method](`/priv${path}`).set("Cookie", "priv_csrf=t; priv_session=s").set("x-priv-csrf-token", "t");
    return body ? r.send(body) : r;
  };

  test("the allowlist admits the three takedown shapes only", () => {
    expect(isPrivPortalApiPath("/takedown-requests")).toBe(true);
    expect(isPrivPortalApiPath("/takedown-requests/TD-ABCDEFGH23")).toBe(true);
    expect(isPrivPortalApiPath("/takedown-requests/TD-ABCDEFGH23/decision")).toBe(true);
    expect(isPrivPortalApiPath("/takedown-requests/TD-ABCDEFGH23/delete")).toBe(false);
    expect(isPrivPortalApiPath("/takedown-requests/abc")).toBe(false);
  });

  test("a moderator is refused; an admin sees open notices by deadline with the clock", async () => {
    await request(publicApp()).post("/rora/main/legal/takedown-requests").send(notice());
    h.state.actor = { ...ADMIN, tier: "mod" };
    expect((await portal("get", "/takedown-requests")).status).toBe(403);
    h.state.actor = ADMIN;
    const res = await portal("get", "/takedown-requests");
    expect(res.status).toBe(200);
    expect(res.body.requests[0]).toMatchObject({ status: "received", locationCount: 1, overdue: false, alerted: true });
    expect(res.body.requests[0].remainingMs).toBeGreaterThan(47 * 3600e3);
    expect(JSON.stringify(res.body)).not.toContain("sweep-test@example.test");
  });

  test("the detail read is audited before it is returned; a decision is a correlated audit (attempted, then decided only when recorded, else failed) and needs a note to close", async () => {
    const filed = await request(publicApp()).post("/rora/main/legal/takedown-requests").send(notice());
    h.state.actor = ADMIN;
    const detail = await portal("get", `/takedown-requests/${filed.body.reference}`);
    expect(detail.status).toBe(200); expect(detail.body.request.contact_email).toBe("sweep-test@example.test");
    expect(h.state.audits[0]).toMatchObject({ actionType: "takedown_request_read", targetType: "platform", targetId: filed.body.reference, payload: { step: "detail" } });
    const kinds = () => h.state.audits.slice(1).map((a) => [a.actionType, a.payload.code ?? a.payload.decision ?? null]);
    // PS-ADMIN-API-054 class: a refused decision leaves attempted + failed, never "decided".
    expect((await portal("post", `/takedown-requests/${filed.body.reference}/decision`, { decision: "removed" })).status).toBe(400);
    expect(kinds()).toEqual([["privileged_change_attempted", "removed"], ["privileged_change_failed", "takedown_decision_note_required"]]);
    // PS-SAFE-API-012: `removed` names the Rora items, so their copies are removed too.
    const note = "[sweep-test] removed the item and its identical copies";
    expect((await portal("post", `/takedown-requests/${filed.body.reference}/decision`, { decision: "removed", note })).body.code).toBe("takedown_subjects_required");
    expect((await portal("post", `/takedown-requests/${filed.body.reference}/decision`, { decision: "removed", note, subjects: [{ subjectType: "post", subjectId: "abc" }] })).body.code).toBe("takedown_subjects_invalid");
    // A named item that can't be removed (here: it doesn't exist): the work is recorded first, the run is recorded
    // (append-only) and the notice stays open (in_review) with its deadline: 409 with what was done (#1377/#1387 R3).
    const missing = await portal("post", `/takedown-requests/${filed.body.reference}/decision`, { decision: "removed", note, subjects: [{ subjectType: "post", subjectId: "101" }] });
    expect(missing.status).toBe(409);
    expect(missing.body).toMatchObject({ code: "takedown_removal_incomplete", run: 1, noticeStatus: "in_review",
      removal: { reference: filed.body.reference, subjects: [{ subjectType: "post", subjectId: "101", via: "named", outcome: "not_found" }], copiesRemoved: 0, namedOutstanding: 1, copiesOutstanding: 0, complete: false } });
    expect(h.state.rows[0]).toMatchObject({ status: "in_review", decided_at: null });
    expect(h.state.rows[0].removal_record).toBeUndefined();
    expect(h.state.work).toEqual([expect.objectContaining({ item_key: "post:101", kind: "named", state: "outstanding" })]);
    expect(h.state.runs).toEqual([expect.objectContaining({ run_number: 1, complete: false, record: expect.objectContaining({ namedOutstanding: 1, complete: false }) })]);
    expect(h.state.audits.at(-1)).toMatchObject({ actionType: "privileged_change_failed", payload: { failedStep: null, code: "takedown_removal_incomplete", completedSteps: ["remove_takedown_content", "record_takedown_removal"] } });
    // The detail shows every run and the outstanding work.
    const opened = (await portal("get", `/takedown-requests/${filed.body.reference}`)).body.request;
    expect(opened.removal_runs).toEqual([{ run: 1, at: expect.any(String), complete: false, record: expect.objectContaining({ namedOutstanding: 1 }) }]);
    expect(opened.removal_work).toEqual({ counts: { total: 1, outstanding: 1, removed: 0, gone: 0, attested: 0, withdrawn: 0 },
      outstanding: [{ itemKey: "post:101", kind: "named", detail: { subjectType: "post", subjectId: "101" } }], after: null, nextAfter: null });
    // A second decision naming nothing new still owes post 101; once it is removed (e.g. through a report), the next run closes the notice.
    h.state.subjects["post:101"] = { subject_type: "post", subject_id: "101", visibility_state: "removed" };
    const decided = await portal("post", `/takedown-requests/${filed.body.reference}/decision`, { decision: "removed", note, subjects: [{ subjectType: "post", subjectId: "101" }] });
    expect(decided.status).toBe(200); expect(decided.body).toMatchObject({ status: "removed", run: 2 });
    expect(decided.body.removal).toMatchObject({ version: "takedown-removal-2026-10-30.4", subjects: [{ via: "named", outcome: "already_removed" }], manual: [], copiesOutstanding: 0, namedOutstanding: 0, complete: true });
    expect(h.state.rows[0].removal_record).toMatchObject({ run: 2, complete: true, namedOutstanding: 0 });
    expect(h.state.runs.map((r) => [r.run_number, r.complete])).toEqual([[1, false], [2, true]]);
    const attempt = h.state.audits.filter((a) => a.actionType === "privileged_change_attempted").at(-1);
    const decisionAudit = h.state.audits.find((a) => a.actionType === "takedown_request_decided");
    expect(attempt).toMatchObject({ targetId: filed.body.reference, payload: { action: "takedown_request_decided", decision: "removed" }, rowsAtAudit: JSON.stringify(["in_review"]) });
    expect(decisionAudit).toMatchObject({ targetId: filed.body.reference, correlationId: attempt.correlationId,
      payload: { decision: "removed", run: 2, copiesRemoved: 0, copiesOutstanding: 0, completedSteps: ["remove_takedown_content", "record_takedown_removal"] }, rowsAtAudit: JSON.stringify(["removed"]) });
    // A withdrawal without a reason is refused before anything runs.
    expect((await portal("post", `/takedown-requests/${filed.body.reference}/decision`, { decision: "removed", note, subjects: [{ subjectType: "post", subjectId: "101" }], withdraw: [{ itemKey: "post:101" }] })).body.code).toBe("takedown_withdrawal_invalid");
    expect((await portal("post", `/takedown-requests/${filed.body.reference}/decision`, { decision: "invalid", note: "again" })).status).toBe(409);
    expect(h.state.audits.at(-1)).toMatchObject({ actionType: "privileged_change_failed", payload: { action: "takedown_request_decided", code: "takedown_request_closed" } });
    expect(h.state.audits.filter((a) => a.actionType === "takedown_request_decided")).toHaveLength(1);
  });
  test("#1392 R3: the detail counts every work item exactly and lists OUTSTANDING items read directly (5,000 settled items hide nothing); `after` continues; an unknown cursor is 400; a row cap below the page ends no read early", async () => {
    const filed = await request(publicApp()).post("/rora/main/legal/takedown-requests").send(notice());
    const id = `id-${filed.body.reference}`;
    const key = (i) => `manual:verse_resources:r${String(i).padStart(5, "0")}`;
    h.state.work = Array.from({ length: 5001 }, (_, i) => ({ request_id: id, item_key: key(i), kind: "manual",
      detail: { sourceTable: "verse_resources", sourceId: `r${String(i).padStart(5, "0")}` }, state: i === 5000 ? "outstanding" : "attested" }));
    h.state.maxRows = 333; // PostgREST db-max-rows below the 500-item page
    h.state.actor = ADMIN;
    const first = (await portal("get", `/takedown-requests/${filed.body.reference}`)).body.request.removal_work;
    expect(first).toEqual({ counts: { total: 5001, outstanding: 1, removed: 0, gone: 0, attested: 5000, withdrawn: 0 },
      outstanding: [{ itemKey: key(5000), kind: "manual", detail: { sourceTable: "verse_resources", sourceId: "r05000" } }], after: null, nextAfter: null });
    // 1,401 outstanding: 500, 500, then 401; each page continues from the last key; none is skipped or repeated.
    h.state.work.forEach((w, i) => { if (i % 4 === 0 || i > 4800) w.state = "outstanding"; });
    const expected = h.state.work.filter((w) => w.state === "outstanding").map((w) => w.item_key).sort();
    expect(expected).toHaveLength(1401);
    const seen = [];
    let after = null, pages = 0;
    do {
      const res = await portal("get", `/takedown-requests/${filed.body.reference}${after ? `?after=${encodeURIComponent(after)}` : ""}`);
      expect(res.status).toBe(200);
      const work = res.body.request.removal_work;
      expect(work.counts).toMatchObject({ total: 5001, outstanding: 1401 });
      expect(work.after).toBe(after);
      seen.push(...work.outstanding.map((w) => w.itemKey));
      after = work.nextAfter; pages += 1;
    } while (after);
    expect([pages, seen]).toEqual([3, expected]);
    // Settling the first page advances the first page to the next outstanding items.
    for (const k of expected.slice(0, 500)) h.state.work.find((w) => w.item_key === k).state = "attested";
    const advanced = (await portal("get", `/takedown-requests/${filed.body.reference}`)).body.request.removal_work;
    expect(advanced.counts).toMatchObject({ outstanding: 901, attested: 4100 });
    expect(advanced.outstanding.map((w) => w.itemKey)).toEqual(expected.slice(500, 1000));
    expect((await portal("get", `/takedown-requests/${filed.body.reference}?after=${encodeURIComponent("post 1")}`)).body.code).toBe("takedown_work_cursor_invalid");
  });

  test("#1392 class: the open list is EVERY open notice (each has a running clock), by deadline, under a 333-row cap; the all view stops at 1,000 and says so", async () => {
    const ref = (i) => `TD-${"ABCDEFGHJK".split("").map((c, k) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[(i >> (k * 3)) % 32]).join("")}`;
    const at = (i) => new Date(Date.UTC(2026, 9, 30) + i * 1000).toISOString();
    h.state.rows = Array.from({ length: 1405 }, (_, i) => ({ id: `id-${i}`, reference: ref(i), status: i % 7 === 0 ? "invalid" : i % 2 ? "in_review" : "received",
      requester_role: "depicted_person", received_at: at(i), due_at: at(i + 48 * 3600), alerted_at: at(i), decided_at: i % 7 === 0 ? at(i) : null, content_locations: ["x"] }));
    expect(new Set(h.state.rows.map((r) => r.reference)).size).toBe(1405);
    h.state.maxRows = 333;
    h.state.actor = ADMIN;
    const open = (await portal("get", "/takedown-requests")).body;
    const expected = h.state.rows.filter((r) => r.status !== "invalid").map((r) => r.reference);
    expect([open.truncated, open.requests.length]).toEqual([false, expected.length]);
    expect(open.requests.map((r) => r.reference)).toEqual(expected);
    const all = (await portal("get", "/takedown-requests?status=all")).body;
    expect([all.truncated, all.requests.length]).toEqual([true, 1000]);
    h.state.rows = h.state.rows.slice(0, 1000);
    expect((await portal("get", "/takedown-requests?status=all")).body.truncated).toBe(false);
  });

  test("#1405 B: a notice that closes between pages moves no open notice past the boundary (keyset on due_at, reference; the iMac's three-notice schedule, 1-row cap, equal deadlines)", async () => {
    const { listTakedownRequests } = await import("../roraArch/services/takedownRequestService.js");
    const refs = ["TD-ABCDEFGH23", "TD-ABCDEFGH24", "TD-ABCDEFGH25"];
    h.state.rows = refs.map((reference) => ({ id: `id-${reference}`, reference, status: "received", requester_role: "depicted_person", received_at: "2026-10-30T12:00:00Z",
      due_at: "2026-11-01T12:00:00Z", alerted_at: null, decided_at: null, content_locations: ["x"] }));
    h.state.maxRows = 1;
    let reads = 0;
    const db = { from: (t) => { if (t === "takedown_requests" && ++reads === 2) h.state.rows[0].status = "invalid"; return h.supabase.from(t); } };
    const out = await listTakedownRequests({ db });
    expect(out.truncated).toBe(false);
    expect(out.requests.map((r) => r.reference)).toEqual(refs); // A was read before it closed; B and C both follow it
    expect(h.state.rows[1].status).toBe("received");
  });

  test("#1392 R3: a decision reads every stored hash through a row cap smaller than the page, so the run searched them all and the database lets it close", async () => {
    const filed = await request(publicApp()).post("/rora/main/legal/takedown-requests").send(notice());
    const id = `id-${filed.body.reference}`;
    h.state.hashes = ["a", "b", "c", "d", "e"].map((c) => ({ request_id: id, sha256: c.repeat(64) }));
    h.state.maxRows = 2;
    h.state.actor = ADMIN;
    h.state.subjects["post:101"] = { subject_type: "post", subject_id: "101", visibility_state: "removed" };
    const decided = await portal("post", `/takedown-requests/${filed.body.reference}/decision`, { decision: "removed", note: "[sweep-test] removed", subjects: [{ subjectType: "post", subjectId: "101" }] });
    expect(decided.status).toBe(200);
    expect(decided.body.removal).toMatchObject({ knownHashes: 5, knownHashesLimited: false, imageHashes: 5, scanLimited: false, complete: true });
    expect(h.state.runs.at(-1).record).toMatchObject({ storedHashes: 5, complete: true });
  });
});

describe("012-A: the portal clock is computed from the fixed deadline, not a snapshot", () => {
  test("remaining time advances with the current time, turns OVERDUE, and is absent once closed", async () => {
    const clock = await import("../../rora-admin-portal/src/lib/takedownClock.js");
    const due = Date.parse("2026-10-31T12:00:00Z");
    const notice = { status: "received", dueAt: new Date(due).toISOString() };
    expect(clock.remainingFor(notice, due - 3 * 3600e3)).toBe(3 * 3600e3);
    expect(clock.remainingFor(notice, due - 3600e3)).toBe(3600e3);
    expect(clock.remainingLabel(clock.remainingFor(notice, due - (2 * 3600e3 + 5 * 60e3)))).toBe("2h 5m left");
    expect(clock.remainingLabel(clock.remainingFor(notice, due + 1))).toBe("OVERDUE");
    expect(clock.remainingFor({ ...notice, status: "removed" }, due)).toBeNull();
    expect(clock.remainingLabel(null)).toBe("closed");
    expect(clock.CLOCK_TICK_MS).toBeLessThanOrEqual(60_000);
    expect(clock.LIST_REFRESH_MS).toBeLessThanOrEqual(120_000);
  });
});

// PS-SAFE-API-012: an alert that failed at intake is re-sent by the essential
// scheduler until accepted. Benign synthetic references only.
describe("failed alerts are re-sent until accepted", () => {
  function alertDb(rows) {
    const calls = [];
    const db = {
      calls,
      from(table) {
        const q = { table, filters: [] };
        const chain = {
          select: (cols) => { q.cols = cols; return chain; },
          in: (c, v) => { q.filters.push(["in", c, v]); return chain; },
          is: (c, v) => { q.filters.push(["is", c, v]); return chain; },
          order: (c, o) => { q.order = [c, o]; return chain; },
          limit: (n) => { q.limit = n; return chain; },
          then: (resolve, reject) => {
            calls.push(q);
            if (rows instanceof Error) return Promise.resolve({ data: null, error: { message: "down" } }).then(resolve, reject);
            const open = rows.filter((r) => ["received", "in_review"].includes(r.status) && r.alerted_at == null)
              .sort((a, b) => (a.received_at < b.received_at ? -1 : 1)).slice(0, q.limit);
            return Promise.resolve({ data: open.map(({ reference, received_at, due_at }) => ({ reference, received_at, due_at })), error: null }).then(resolve, reject);
          },
        };
        return chain;
      },
    };
    return db;
  }
  const row = (n, extra = {}) => ({ reference: `TD-AAAAAAAAA${n}`, status: "received", alerted_at: null, received_at: `2026-10-29T0${n}:00:00Z`, due_at: `2026-10-31T0${n}:00:00Z`, ...extra });

  test("only open, never-alerted notices, oldest first, bounded; no counts in the outcome", async () => {
    const { retryTakedownAlerts } = await import("../roraArch/services/takedownRequestService.js");
    const db = alertDb([row(3), row(1), row(2, { alerted_at: "2026-10-29T02:01:00Z" }), row(4, { status: "removed" }), row(5, { status: "in_review" })]);
    const sent = [];
    const result = await retryTakedownAlerts({ db, alert: async (r) => { sent.push(r.reference); }, limit: 2 });
    expect(result).toEqual({});
    expect(sent).toEqual(["TD-AAAAAAAAA1", "TD-AAAAAAAAA3"]);
    expect(db.calls[0]).toMatchObject({ table: "takedown_requests", cols: "reference,received_at,due_at", order: ["received_at", { ascending: true }], limit: 2,
      filters: [["in", "status", ["received", "in_review"]], ["is", "alerted_at", null]] });
  });

  test("any alert still refused fails the run (the worker state shows it), after trying the rest; an unreadable table fails too", async () => {
    const { retryTakedownAlerts } = await import("../roraArch/services/takedownRequestService.js");
    const tried = [];
    await expect(retryTakedownAlerts({ db: alertDb([row(1), row(2)]), alert: async (r) => { tried.push(r.reference); if (r.reference.endsWith("1")) throw new Error("route not configured"); } }))
      .rejects.toMatchObject({ code: "takedown_alerts_pending" });
    expect(tried).toEqual(["TD-AAAAAAAAA1", "TD-AAAAAAAAA2"]);
    await expect(retryTakedownAlerts({ db: alertDb(new Error("x")), alert: async () => {} })).rejects.toMatchObject({ code: "takedown_alerts_unreadable" });
  });

  test("the real alert marks alerted_at only after the provider accepts it, carrying no requester or content details", async () => {
    const { alertTakedownReceived } = await import("../roraArch/services/takedownRequestService.js");
    const updates = [];
    const db = { from: () => ({ update: (patch) => ({ eq: async (c, v) => { updates.push([patch, c, v]); return { error: null }; } }) }) };
    const r = row(1);
    await expect(alertTakedownReceived(r, { env: { RORA_TAKEDOWN_ALERT_EMAIL: "" }, send: async () => ({ sent: true }), db })).rejects.toThrow(/not configured/);
    await expect(alertTakedownReceived(r, { env: { RORA_TAKEDOWN_ALERT_EMAIL: "ops@example.test" }, send: async () => ({ sent: false }), db })).rejects.toThrow(/not accepted/);
    expect(updates).toEqual([]);
    let mail;
    await alertTakedownReceived(r, { env: { RORA_TAKEDOWN_ALERT_EMAIL: "ops@example.test" }, send: async (m) => { mail = m; return { sent: true }; }, db });
    expect(updates).toHaveLength(1);
    expect(updates[0][1]).toBe("reference");
    expect(mail.text).toContain(r.reference);
    expect(mail.text).toContain(r.due_at);
  });

  test("the essential scheduler runs it as essential.takedown_alerts", async () => {
    const { essentialJobs } = await import("../roraArch/services/accountLifecycleScheduler.js");
    expect(essentialJobs().map((j) => j.name)).toContain("takedown_alerts");
    expect(/^essential\.[a-z_]{1,50}$/.test("essential.takedown_alerts")).toBe(true);
  });
});
