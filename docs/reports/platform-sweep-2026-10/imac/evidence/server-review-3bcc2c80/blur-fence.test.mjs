/**
 * Phase 8B follow-up (§5.3) — the privileged media review path, in isolation:
 * who may review which subject's media, which objects a subject may serve, and
 * what the byte route does (audit before bytes, protected headers, the recheck
 * before the first byte, uniform refusals). The real-stack proof against the
 * production schema, the real router and the real gateway is
 * tests/moderatorReview.pgproof.mjs.
 *
 *   node --experimental-test-module-mocks --test tests/subjectMediaReview.test.mjs
 */
import { test, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";

const STORAGE = "https://storage.review-tests.invalid";
process.env.SUPABASE_URL = STORAGE;
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "review-tests-not-a-real-key";
delete process.env.SUPABASE_MEDIA_BUCKET;

const audit = { required: [], best: [], failRequired: false };
mock.module("/Users/josh/Projects/rora-main-b4/.b6-builds/review-3bcc2c80/backend-logic/shared/logger.js", { namedExports: { logger: { info() {}, warn() {}, error() {}, debug() {} } } });
mock.module("/Users/josh/Projects/rora-main-b4/.b6-builds/review-3bcc2c80/backend-logic/moderationArch/privilege/privilegeAuditService.js", { namedExports: {
  recordAuditEvent: async (event) => { audit.best.push(event); return { ok: true }; },
  recordAuditEventRequired: async (event) => {
    if (audit.failRequired) throw Object.assign(new Error("unavailable"), { code: "privilege_audit_unavailable", status: 503 });
    audit.required.push(event); return { ok: true };
  },
} });

const review = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-3bcc2c80/backend-logic/moderationArch/privilege/subjectMediaReviewService.js");

// ─── An in-memory PostgREST-shaped client ─────────────────────────────────
let tables;
function query(rows) {
  const filters = []; let single = false; let lim = null;
  const q = {
    select() { return q; },
    eq(column, value) { filters.push((r) => String(r[column]) === String(value)); return q; },
    in(column, values) { const set = values.map(String); filters.push((r) => set.includes(String(r[column]))); return q; },
    limit(n) { lim = n; return q; },
    maybeSingle() { single = true; return q; },
    then(resolve, reject) {
      const out = rows.filter((r) => filters.every((f) => f(r)));
      return Promise.resolve({ data: single ? (out[0] ?? null) : (lim ? out.slice(0, lim) : out), error: null }).then(resolve, reject);
    },
  };
  return q;
}
const db = { from: (table) => query(tables[table] || []) };

const MOD_A = { id: "00000000-0000-4000-8000-0000000000a1", tier: "mod" };
const MOD_B = { id: "00000000-0000-4000-8000-0000000000a2", tier: "mod" };
const ADMIN = { id: "00000000-0000-4000-8000-0000000000a3", tier: "admin" };
const url = (key) => `${STORAGE}/storage/v1/object/public/rora-media/${key}`;
const state = (id, decision, extra = {}) => ({ subject_type: "post", subject_id: String(id), decision_state: decision,
  visibility_state: decision === "clean" ? "visible" : decision === "actioned" ? "removed" : "quarantined", reason_codes: [], assigned_to: null, actioned_by: null, ...extra });
const decide = (actor, id, type = "post") => review.decideSubjectMediaReview({ actor, subjectType: type, subjectId: String(id) }, { db });

beforeEach(() => {
  audit.required = []; audit.best = []; audit.failRequired = false;
  review.resetReviewAuditWindow();
  tables = {
    moderation_subject_state: [
      state(1, "pending_review"),
      state(2, "pending_review", { assigned_to: MOD_B.id }),
      state(3, "clean"),
      state(4, "actioned", { actioned_by: MOD_A.id }),
      state(5, "pending_review", { reason_codes: ["csam"] }),
      state(6, "flagged", { visibility_state: "visible" }),
      state(8, "clean", { assigned_to: MOD_B.id }),
    ],
    content_reports: [
      { subject_type: "post", subject_id: "7", status: "open", reason_code: "spam" },
      { subject_type: "post", subject_id: "3", status: "resolved_no_action", reason_code: "spam" },
      { subject_type: "post", subject_id: "8", status: "under_review", reason_code: "other" },
      { subject_type: "post", subject_id: "9", status: "resolved_action", reason_code: "csam" },
    ],
    appeal_submissions: [{ subject_type: "post", subject_id: "4", status: "open" }],
    child_safety_cases: [{ subject_type: "post", subject_id: "10", state: "assessing" }, { subject_type: "post", subject_id: "11", state: "closed_no_escalation" }],
    rora_posts: [],
    owned_media_objects: [],
    media_erasure_ledger: [],
    media_storage_fences: [],
  };
  tables.moderation_subject_state.push(state(9, "pending_review"), state(10, "pending_review"), state(11, "pending_review"));
});

function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: null, headersSent: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, getHeader(k) { return this.headers[k.toLowerCase()]; },
    removeHeader(k) { delete this.headers[k.toLowerCase()]; },
    status(code) { this.statusCode = code; return this; }, type() { return this; },
    end(body) { this.body = body ?? null; this.headersSent = true; return this; }, destroy() {} };
  return res;
}
const reqFor = (actor, subjectId, index = "0", session = "sess-1") => ({ params: { subjectType: "post", subjectId: String(subjectId), index },
  privilegedActor: actor, privilegedSession: { id: session }, ip: "198.51.100.23", method: "GET", headers: {} });

function seedPost1() {
  tables.rora_posts = [{ id: 1, media: [{ url: url("p/1/a.png"), storagePath: "p/1/a.png" }], metadata: {} }];
  tables.owned_media_objects = [{ id: "o", bucket: "rora-media", object_key: "p/1/a.png", deleted_at: null }];
}


const fence=await import("/Users/josh/Projects/rora-main-b4/.b6-builds/review-3bcc2c80/backend-logic/mediaArch/withheldObjects.js");
test("REPRO: object withhold does not fence blurred moderator preview", async () => {
 seedPost1();
 tables.moderation_subject_state[0].reason_codes=["adult_policy_violation"];
 fence.__pinWithheldObjectsForTests([{bucket:"rora-media",objectKey:"p/1/a.png"}]);
 assert.equal(await fence.isMediaObjectWithheld({bucket:"rora-media",objectKey:"p/1/a.png"}),true);
 let downloads=0,renders=0,streams=0;
 const res=fakeRes();
 await review.serveSubjectMediaForReview(reqFor(MOD_A,1),res,{db,
 download:async()=>{downloads++;return Buffer.from("benign original fixture");},
 render:async()=>{renders++;return Buffer.from("benign blurred fixture");},
 stream:async()=>{streams++;}});
 assert.equal(downloads,1);assert.equal(renders,1);assert.equal(streams,0);
 assert.equal(res.statusCode,200);assert.equal(String(res.body),"benign blurred fixture");
 fence.__pinWithheldObjectsForTests(null);
});
