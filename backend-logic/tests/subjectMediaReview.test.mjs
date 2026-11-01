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
mock.module("../shared/logger.js", { namedExports: { logger: { info() {}, warn() {}, error() {}, debug() {} } } });
mock.module("../moderationArch/privilege/privilegeAuditService.js", { namedExports: {
  recordAuditEvent: async (event) => { audit.best.push(event); return { ok: true }; },
  recordAuditEventRequired: async (event) => {
    if (audit.failRequired) throw Object.assign(new Error("unavailable"), { code: "privilege_audit_unavailable", status: 503 });
    audit.required.push(event); return { ok: true };
  },
} });

const review = await import("../moderationArch/privilege/subjectMediaReviewService.js");
// The L1 object fence reads the database before any byte; this file has none, so it answers from an empty set
// (the R2 tests below inject their own answer).
const fence = await import("../mediaArch/withheldObjects.js");
fence.__pinWithheldObjectsForTests([]);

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

test("open queue items are review work; an assigned item is its assignee's alone", async () => {
  assert.deepEqual(await decide(MOD_A, 1).then((d) => [d.allowed, d.basis]), [true, "queue"]);
  assert.deepEqual(await decide(MOD_A, 6).then((d) => [d.allowed, d.basis]), [true, "queue"], "flagged is in the queue too");
  assert.deepEqual(await decide(MOD_A, 2).then((d) => [d.allowed, d.reason]), [false, "assigned_elsewhere"]);
  assert.deepEqual(await decide(ADMIN, 2).then((d) => [d.allowed, d.reason]), [false, "assigned_elsewhere"], "reassign first; the reassignment is audited");
  assert.deepEqual(await decide(MOD_B, 2).then((d) => [d.allowed, d.basis]), [true, "queue"]);
});

test("closed items, and subjects nobody is reviewing, get nothing", async () => {
  assert.deepEqual(await decide(MOD_A, 3).then((d) => [d.allowed, d.reason]), [false, "no_open_review"], "cleared, report resolved");
  assert.deepEqual(await decide(MOD_A, 12345).then((d) => [d.allowed, d.reason]), [false, "no_open_review"], "no state, no report");
});

test("an open report is review work; a stale assignment on a closed item does not block it", async () => {
  assert.deepEqual(await decide(MOD_A, 7).then((d) => [d.allowed, d.basis]), [true, "report"], "no state row at all");
  assert.deepEqual(await decide(MOD_A, 8).then((d) => [d.allowed, d.basis]), [true, "report"]);
});

test("an open appeal follows the portal's appeal rule: own decision for a mod, any for an admin", async () => {
  assert.deepEqual(await decide(MOD_A, 4).then((d) => [d.allowed, d.basis]), [true, "appeal"]);
  assert.deepEqual(await decide(MOD_B, 4).then((d) => [d.allowed, d.reason]), [false, "appeal_not_yours"]);
  assert.deepEqual(await decide(ADMIN, 4).then((d) => [d.allowed, d.basis]), [true, "appeal"]);
});

test("child-safety material is never served, at any tier", async () => {
  for (const id of [5, 9, 10]) {
    for (const actor of [MOD_A, ADMIN, { id: "r", tier: "root" }]) {
      assert.deepEqual(await decide(actor, id).then((d) => [d.allowed, d.reason]), [false, "child_safety_bytes_withheld"], `${id}/${actor.tier}`);
    }
  }
  assert.equal((await decide(MOD_A, 11)).allowed, true, "a case closed without escalation no longer withholds");
});

test("only privileged tiers, only known subjects", async () => {
  assert.equal((await decide({ id: "u", tier: "user" }, 1)).reason, "not_permitted");
  assert.equal((await decide(null, 1)).reason, "not_permitted");
  assert.equal((await decide(MOD_A, "1; drop", "post")).reason, "unknown_subject");
  assert.equal((await decide(MOD_A, 1, "verse")).reason, "unknown_subject");
  assert.equal((await decide(MOD_A, "1", "verse_dm_message")).reason, "unknown_subject", "a uuid subject needs a uuid");
});

test("objects come from the subject's own row: deduplicated, registered, live, never erased", async () => {
  const OWNED = "0f2b8a6e-4c1d-4e5f-9a7b-1c2d3e4f5a6b";
  tables.rora_posts = [{
    id: 1,
    media: { visualMedia: [url("p/1/a.png"), url("p/1/b.mp4"), "https://images.pexels.com/x.jpg"], caption: null },
    metadata: { storageObjects: [{ bucket: "rora-media", objectKey: "p/1/a.png", type: "image/png" }, { bucket: "rora-media", objectKey: "p/1/b.mp4", type: "video/mp4" }],
      attachments: [{ url: `/media/owned/${OWNED}` }, { objectKey: "p/1/erased.png" }, { objectKey: "p/1/removing.png" }, { objectKey: "p/1/unregistered.png" }, { objectKey: "p/1/deleted.png" }] },
  }];
  tables.owned_media_objects = [
    { id: "x1", bucket: "rora-media", object_key: "p/1/a.png", deleted_at: null },
    { id: "x2", bucket: "rora-media", object_key: "p/1/b.mp4", deleted_at: null },
    { id: OWNED, bucket: "rora-media", object_key: "p/1/by-id.webp", deleted_at: null },
    { id: "x4", bucket: "rora-media", object_key: "p/1/erased.png", deleted_at: null },
    { id: "x5", bucket: "rora-media", object_key: "p/1/removing.png", deleted_at: null },
    { id: "x6", bucket: "rora-media", object_key: "p/1/deleted.png", deleted_at: "2026-10-01T00:00:00Z" },
  ];
  tables.media_erasure_ledger = [{ bucket: "rora-media", object_key: "p/1/erased.png" }];
  tables.media_storage_fences = [{ bucket: "rora-media", object_key: "p/1/removing.png", state: "removing" }, { bucket: "rora-media", object_key: "p/1/a.png", state: "live" }];
  const { items, withheld } = await review.subjectReviewObjects("post", "1", { db });
  assert.deepEqual(items.map(({ index, objectKey, kind }) => [index, objectKey, kind]),
    [[0, "p/1/a.png", "image"], [1, "p/1/b.mp4", "video"], [2, "p/1/by-id.webp", "image"]]);
  assert.equal(withheld, 4, "erased, being removed, unregistered and deleted objects are withheld");
});

test("message and profile subjects resolve from their media columns only", async () => {
  const CHAT = "1b2c3d4e-5f60-4718-8a9b-0c1d2e3f4a5b";
  tables.verse_chat_messages = [{ id: CHAT, media_url: url("chat/x.jpg"), media_type: "image/jpeg", media_storage_bucket: "rora-media", media_storage_object_key: "chat/x.jpg" }];
  tables.main_messages = [{ id: 77, attachments: [{ url: url("dm/1.png"), type: "image" }], meta: { attachments: [{ storagePath: "dm/2.mov" }] } }];
  tables.user_profiles = [{ user_id: 55, profile_picture: url("pf/55.png"), banner_picture: "https://evil.invalid/x.png", background_image: null }];
  tables.owned_media_objects = ["chat/x.jpg", "dm/1.png", "dm/2.mov", "pf/55.png"].map((k, i) => ({ id: `o${i}`, bucket: "rora-media", object_key: k, deleted_at: null }));
  assert.deepEqual((await review.subjectReviewObjects("verse_chat_message", CHAT, { db })).items.map((i) => i.objectKey), ["chat/x.jpg"]);
  assert.deepEqual((await review.subjectReviewObjects("main_dm_message", "77", { db })).items.map((i) => [i.objectKey, i.kind]), [["dm/1.png", "image"], ["dm/2.mov", "video"]]);
  const profile = await review.subjectReviewObjects("user_profile", "55", { db });
  assert.deepEqual(profile.items.map((i) => i.objectKey), ["pf/55.png"], "a foreign host is never fetched");
  assert.deepEqual(await review.subjectReviewObjects("comment", "1", { db }), { items: [], withheld: 0 });
});

test("the portal descriptor carries paths and kinds, never a key", async () => {
  tables.rora_posts = [{ id: 1, media: [{ url: url("p/1/secret-key-name.png"), storagePath: "p/1/secret-key-name.png" }], metadata: {} }];
  tables.owned_media_objects = [{ id: "o", bucket: "rora-media", object_key: "p/1/secret-key-name.png", deleted_at: null }];
  const described = await review.describeSubjectMediaReview({ actor: MOD_A, subjectType: "post", subjectId: "1" }, { db });
  assert.deepEqual(described, { available: true, reason: null, basis: "queue", withheld: 0, items: [{ index: 0, kind: "image", path: "/queue/item/post/1/media/0" }] });
  assert.ok(!JSON.stringify(described).includes("secret-key-name"));
  assert.deepEqual(await review.describeSubjectMediaReview({ actor: MOD_A, subjectType: "post", subjectId: "2" }, { db }),
    { available: false, reason: "assigned_elsewhere", basis: null, items: [], withheld: 0 });
});

// ─── The byte route ─────────────────────────────────────────────────────────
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

test("authorised review: one audit row BEFORE the bytes, private no-store, same-origin, rechecked before the first byte", async () => {
  seedPost1();
  const streams = [];
  const stream = async (args) => { streams.push(args); assert.equal(audit.required.length, 1, "audit precedes the stream"); assert.equal(await args.beforeResponse(), true); args.res.status(200).end("bytes"); };
  const res = fakeRes();
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, { db, stream });
  assert.equal(res.statusCode, 200);
  assert.equal(streams.length, 1);
  assert.deepEqual({ bucket: streams[0].bucket, objectKey: streams[0].objectKey, cacheControl: streams[0].cacheControl, corp: streams[0].corp },
    { bucket: "rora-media", objectKey: "p/1/a.png", cacheControl: "private, no-store, max-age=0, must-revalidate", corp: "same-origin" });
  assert.equal(res.headers["referrer-policy"], "no-referrer");
  const row = audit.required[0];
  assert.deepEqual({ actionType: row.actionType, targetType: row.targetType, targetId: row.targetId, actor: row.actorAccountId, tier: row.actorTier, session: row.sessionId },
    { actionType: "subject_media_reviewed", targetType: "content", targetId: "post:1", actor: MOD_A.id, tier: "mod", session: "sess-1" });
  assert.deepEqual(row.payload, { subjectType: "post", basis: "queue", objectIndex: 0, kind: "image", decisionState: "pending_review", visibilityState: "quarantined", auditWindowSeconds: 600 });
  assert.ok(!JSON.stringify(row).includes("p/1/a.png"), "no object key in the audit row");

  // The same session, object and window: bytes again, no second row. A new session writes its own.
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), fakeRes(), { db, stream });
  assert.equal(audit.required.length, 1);
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1, "0", "sess-2"), fakeRes(), { db, stream });
  assert.equal(audit.required.length, 2);
  // After the window the row is written again.
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), fakeRes(), { db, stream, now: () => Date.now() + review.AUDIT_WINDOW_MS + 1 });
  assert.equal(audit.required.length, 3);
});

test("no audit, no bytes", async () => {
  seedPost1();
  audit.failRequired = true;
  let streamed = false;
  const res = fakeRes();
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, { db, stream: async () => { streamed = true; } });
  assert.equal(streamed, false);
  assert.equal(res.statusCode, 502);
  assert.equal(res.headers["cache-control"], "no-store");
});

test("refusals are the gateway's 404, no-store, with a best-effort denial record", async () => {
  seedPost1();
  let streamed = 0;
  const stream = async () => { streamed += 1; };
  for (const [actor, id, index] of [[MOD_A, 2, "0"], [MOD_A, 3, "0"], [MOD_A, 5, "0"], [MOD_B, 4, "0"], [MOD_A, 1, "7"], [MOD_A, "x", "0"], [MOD_A, 1, "abc"]]) {
    const res = fakeRes();
    await review.serveSubjectMediaForReview(reqFor(actor, id, index), res, { db, stream });
    assert.equal(res.statusCode, 404, `${id}/${index}`);
    assert.equal(res.headers["cache-control"], "no-store");
    assert.match(String(res.body), /MEDIA_NOT_FOUND/);
  }
  assert.equal(streamed, 0);
  assert.equal(audit.required.length, 0);
  assert.deepEqual(audit.best.map((e) => [e.actionType, e.targetId, e.payload.reason]),
    [["permission_denied", "post:2", "assigned_elsewhere"], ["permission_denied", "post:3", "no_open_review"],
      ["permission_denied", "post:5", "child_safety_bytes_withheld"], ["permission_denied", "post:4", "appeal_not_yours"]]);
});

test("a decision landing between authorisation and the first byte stops the bytes", async () => {
  seedPost1();
  const stream = async (args) => {
    tables.moderation_subject_state.find((s) => s.subject_id === "1").decision_state = "actioned"; // removed meanwhile
    return { allowed: await args.beforeResponse() };
  };
  const observed = [];
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), fakeRes(), { db, stream: async (args) => observed.push(await stream(args)) });
  assert.deepEqual(observed, [{ allowed: false }]);
  // …and a reassignment does too.
  tables.moderation_subject_state.find((s) => s.subject_id === "1").decision_state = "pending_review";
  const reassigned = [];
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), fakeRes(), { db, stream: async (args) => {
    tables.moderation_subject_state.find((s) => s.subject_id === "1").assigned_to = MOD_B.id;
    reassigned.push(await args.beforeResponse());
  } });
  assert.deepEqual(reassigned, [false]);
});

// ─── PLATFORM-SWEEP owner B1 (29 Oct) ────────────────────────────────────────
// Replaces MAIN-B5 C5-6.7: child-safety media is NEVER revealed, at any tier,
// with or without a flag. Quarantined nudity is served BLURRED to reviewers and
// only root may reveal the original, with a required audit row on every reveal.
const ROOT = { id: "00000000-0000-4000-8000-0000000000a9", tier: "root" };
const withFlag = (actor, id) => review.decideSubjectMediaReview({ actor, subjectType: "post", subjectId: String(id), childSafetyReveal: true }, { db });

test("B1: child-safety media is withheld from every tier, root included, even with the old reveal flag", async () => {
  tables.content_reports.push({ subject_type: "post", subject_id: "12", status: "open", reason_code: "csam" });
  tables.moderation_subject_state.push(state(12, "pending_review"));
  for (const actor of [MOD_A, ADMIN, ROOT]) {
    for (const id of [12, 10, 9, 5]) {
      assert.deepEqual(await withFlag(actor, id).then((d) => [d.allowed, d.reason]), [false, "child_safety_bytes_withheld"], `${actor.tier} ${id}`);
    }
  }
  tables.content_reports.push({ subject_type: "post", subject_id: "1", status: "open", reason_code: "csam" });
  seedPost1();
  let streamed = false;
  const res = fakeRes();
  await review.serveSubjectMediaForReview({ ...reqFor(ROOT, 1), query: { reveal: "child_safety" } }, res, { db, stream: async () => { streamed = true; } });
  assert.equal(streamed, false); assert.equal(res.statusCode, 404);
  assert.equal(audit.required.length, 0, "nothing served, nothing recorded as served");
});

function nudityPost1() {
  seedPost1();
  tables.moderation_subject_state.find((row) => row.subject_id === "1").reason_codes = ["adult_policy_violation"];
}
const blurDeps = (log) => ({ download: async (object) => { log.push(["download", object.objectKey]); return Buffer.from("original"); },
  render: async (buffer) => { log.push(["render", buffer.toString()]); return Buffer.from("blurred"); } });

test("B1: quarantined nudity is served blurred to a moderator: never the original, private, no-store", async () => {
  nudityPost1();
  const log = [];
  let streamed = false;
  const res = fakeRes();
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, { db, stream: async () => { streamed = true; }, ...blurDeps(log) });
  assert.equal(streamed, false, "the original is not streamed");
  assert.equal(res.statusCode, 200); assert.equal(String(res.body), "blurred");
  assert.equal(res.headers["content-type"], "image/jpeg"); assert.equal(res.headers["cache-control"], "private, no-store");
  assert.deepEqual(log, [["download", "p/1/a.png"], ["render", "original"]]);
  assert.equal(audit.required.length, 1); assert.equal(audit.required[0].actionType, "subject_media_reviewed");
  const described = await review.describeSubjectMediaReview({ actor: MOD_A, subjectType: "post", subjectId: "1" }, { db });
  assert.equal(described.blurred, true); assert.equal(described.revealTier, "root"); assert.equal(described.canReveal, false);
});

test("B1: only root may reveal; every reveal is audited (required, no window) before the bytes; no audit, no bytes", async () => {
  nudityPost1();
  let streamed = 0;
  const stream = async (args) => { assert.equal(await args.beforeResponse(), true); streamed += 1; args.res.status(200).end("original"); };
  const revealReq = (actor) => ({ ...reqFor(actor, 1), query: { reveal: "nudity" } });
  for (const actor of [MOD_A, ADMIN]) {
    const refused = fakeRes();
    await review.serveSubjectMediaForReview(revealReq(actor), refused, { db, stream, ...blurDeps([]) });
    assert.equal(refused.statusCode, 404, actor.tier);
  }
  assert.equal(streamed, 0);
  await review.serveSubjectMediaForReview(revealReq(ROOT), fakeRes(), { db, stream, ...blurDeps([]) });
  await review.serveSubjectMediaForReview(revealReq(ROOT), fakeRes(), { db, stream, ...blurDeps([]) });
  assert.equal(streamed, 2);
  const reveals = audit.required.filter((row) => row.actionType === "quarantined_media_revealed");
  assert.equal(reveals.length, 2, "one reveal row per request");
  assert.deepEqual(reveals[0].payload, { subjectType: "post", basis: "queue", objectIndex: 0, kind: "image", reveal: "nudity" });
  audit.failRequired = true;
  const noAudit = fakeRes();
  await review.serveSubjectMediaForReview(revealReq(ROOT), noAudit, { db, stream, ...blurDeps([]) });
  assert.equal(streamed, 2, "no audit, no bytes");
});

// Review R2 (PS-SAFE-API-724): the blur path downloads and renders the original itself, so the L1 object fence is
// checked before the download and again before the first byte; an unknown answer refuses.
test("R2: a withheld object is refused on the blur path (subject review): no download, no render, no bytes", async () => {
  nudityPost1();
  const log = [];
  const res = fakeRes();
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, { db, stream: async () => { log.push("stream"); }, ...blurDeps(log),
    isWithheld: async ({ bucket, objectKey }) => bucket === "rora-media" && objectKey === "p/1/a.png" });
  assert.equal(res.statusCode, 404); assert.notEqual(String(res.body), "blurred");
  assert.deepEqual(log, [], "nothing downloaded, rendered or streamed");
});

test("R2: the fence that cannot answer refuses the blur path (fail-closed)", async () => {
  nudityPost1();
  const log = [];
  const res = fakeRes();
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, { db, stream: async () => { log.push("stream"); }, ...blurDeps(log),
    isWithheld: async () => { throw new fence.MediaWithholdUnknownError(); } });
  assert.equal(res.statusCode, 404); assert.deepEqual(log, []);
});

test("R2: a withhold that lands while the blur renders stops the bytes (in-flight)", async () => {
  nudityPost1();
  const log = [];
  let calls = 0;
  const res = fakeRes();
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, { db, stream: async () => { log.push("stream"); }, ...blurDeps(log),
    isWithheld: async () => { calls += 1; return calls > 1; } });
  assert.equal(calls, 2, "checked before the download and again before the first byte");
  assert.equal(res.statusCode, 404); assert.notEqual(String(res.body), "blurred");
});

test("R2 control: an object that is not withheld is still served blurred, with the same checks", async () => {
  nudityPost1();
  const log = [];
  const res = fakeRes();
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, { db, stream: async () => {}, ...blurDeps(log), isWithheld: async () => false });
  assert.equal(res.statusCode, 200); assert.equal(String(res.body), "blurred");
  assert.deepEqual(log, [["download", "p/1/a.png"], ["render", "original"]]);
});

test("B1: a quarantined video has no blurred preview: withheld until root reveals it", async () => {
  nudityPost1();
  tables.rora_posts[0].media = [{ url: url("p/1/a.mp4"), storagePath: "p/1/a.mp4", type: "video" }];
  tables.owned_media_objects[0].object_key = "p/1/a.mp4";
  const res = fakeRes();
  const log = [];
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, { db, stream: async () => { log.push("stream"); }, ...blurDeps(log) });
  assert.equal(res.statusCode, 404); assert.deepEqual(log, []);
});

test("B1: the real blur turns a (generated, benign) image into a small JPEG with no recoverable detail", async () => {
  const sharp = (await import("sharp")).default;
  const source = await sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 30, g: 140, b: 200 } } })
    .composite([{ input: Buffer.from('<svg width="640" height="480"><text x="40" y="240" font-size="64">sweep-test</text></svg>') }]).png().toBuffer();
  const blurred = await review.renderBlurred(source);
  const meta = await sharp(blurred).metadata();
  assert.equal(meta.format, "jpeg");
  assert.ok(meta.width <= 480 && meta.height <= 480);
  assert.ok(blurred.length < source.length);
});

// ─── The iMac's review of bd51af75: the final check before the first byte ───
// The blur's download and render are asynchronous, and the original stream's
// recheck used to test authority and object only. Now both paths, subject and
// admission, re-decide authority, the CURRENT serving mode and the object (and
// the admission revision) immediately before the response; a changed mode is
// refused, never served under the earlier mode or reveal audit. Benign text
// buffers and mocked case rows only.
const ROOT_ACTOR = { id: "00000000-0000-4000-8000-0000000000f0", tier: "root" };

test("010 race: a child-safety case added while the blur renders: refused, no bytes", async () => {
  nudityPost1();
  const res = fakeRes();
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, {
    db,
    download: async () => {
      tables.child_safety_cases.push({ subject_type: "post", subject_id: "1", state: "assessing" });
      return Buffer.from("benign fixture bytes");
    },
    render: async () => Buffer.from("benign blurred fixture bytes"),
  });
  assert.equal(res.statusCode, 404);
  assert.notEqual(String(res.body), "benign blurred fixture bytes", "no blurred byte after the case appeared");
});

test("010 race: the blurred mode changing before the response (code cleared, object replaced) is refused", async () => {
  for (const change of [
    () => { tables.moderation_subject_state.find((s) => s.subject_id === "1").reason_codes = []; },
    () => { tables.rora_posts[0].media = [{ url: url("p/1/other.png"), storagePath: "p/1/other.png" }]; tables.owned_media_objects.push({ id: "o2", bucket: "rora-media", object_key: "p/1/other.png", deleted_at: null }); },
    () => { tables.moderation_subject_state.find((s) => s.subject_id === "1").decision_state = "clean"; },
  ]) {
    nudityPost1();
    review.resetReviewAuditWindow();
    const res = fakeRes();
    await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), res, {
      db, download: async () => { change(); return Buffer.from("x"); }, render: async () => Buffer.from("blurred"),
    });
    assert.equal(res.statusCode, 404);
    assert.notEqual(String(res.body), "blurred");
  }
});

test("010 race: an ordinary item gaining a nudity code before the first byte stops the ORIGINAL stream", async () => {
  seedPost1();
  let allowed;
  await review.serveSubjectMediaForReview(reqFor(MOD_A, 1), fakeRes(), {
    db,
    stream: async (args) => {
      tables.moderation_subject_state.find((s) => s.subject_id === "1").reason_codes = ["adult_policy_violation"];
      allowed = await args.beforeResponse();
    },
  });
  assert.equal(allowed, false, "the newly required blur/root reveal is enforced, not the earlier ordinary mode");
});

test("010 race: a root reveal is not reused for a changed subject (child-safety case, replaced object)", async () => {
  for (const change of [
    () => tables.child_safety_cases.push({ subject_type: "post", subject_id: "1", state: "assessing" }),
    () => { tables.rora_posts[0].media = [{ url: url("p/1/other.png"), storagePath: "p/1/other.png" }]; tables.owned_media_objects.push({ id: "o2", bucket: "rora-media", object_key: "p/1/other.png", deleted_at: null }); },
  ]) {
    nudityPost1();
    tables.child_safety_cases = tables.child_safety_cases.filter((c) => c.subject_id !== "1");
    review.resetReviewAuditWindow();
    let allowed;
    await review.serveSubjectMediaForReview({ ...reqFor(ROOT_ACTOR, 1), query: { reveal: "nudity" } }, fakeRes(), {
      db, stream: async (args) => { change(); allowed = await args.beforeResponse(); },
    });
    assert.equal(allowed, false);
  }
  // Steady state: the root reveal still streams when nothing changed.
  nudityPost1();
  tables.child_safety_cases = tables.child_safety_cases.filter((c) => c.subject_id !== "1");
  let steady;
  await review.serveSubjectMediaForReview({ ...reqFor(ROOT_ACTOR, 1), query: { reveal: "nudity" } }, fakeRes(), {
    db, stream: async (args) => { steady = await args.beforeResponse(); },
  });
  assert.equal(steady, true);
});

// The admission path (held slots): the same final check, plus its revision.
// A change REPLACES the row (a real read returns a fresh row, never the
// request's own object).
const ADMISSION = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";
const HELD_OBJECT = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";
function seedAdmission(codes = []) {
  tables.media_admissions = [{ id: ADMISSION, subject_type: "post", subject_id: "1", revision: 3, state: "awaiting_review",
    hold_reason: null, objects: [{ objectId: HELD_OBJECT, mime: "image/png" }], suitability_codes: codes }];
  tables.owned_media_objects = [{ id: HELD_OBJECT, bucket: "rora-media", object_key: "held/a.png", deleted_at: null }];
}
const admissionReq = (actor, query = {}) => ({ params: { admissionId: ADMISSION, index: "0" }, query,
  privilegedActor: actor, privilegedSession: { id: "sess-adm" }, ip: "198.51.100.23", method: "GET", headers: {} });

test("010 race (admission): steady state serves; a nudity code, a new revision or a child-safety hold before the first byte stops the original", async () => {
  seedAdmission();
  let steady;
  await review.serveAdmissionMediaForReview(admissionReq(MOD_A), fakeRes(), { db, stream: async (args) => { steady = await args.beforeResponse(); } });
  assert.equal(steady, true);
  for (const change of [
    () => { tables.media_admissions[0] = { ...tables.media_admissions[0], suitability_codes: ["adult_policy_violation"] }; },
    () => { tables.media_admissions[0] = { ...tables.media_admissions[0], revision: 4 }; },
    () => { tables.media_admissions[0] = { ...tables.media_admissions[0], hold_reason: "csam" }; },
    () => { tables.media_admissions[0] = { ...tables.media_admissions[0], state: "released" }; },
  ]) {
    seedAdmission();
    review.resetReviewAuditWindow();
    let allowed;
    await review.serveAdmissionMediaForReview(admissionReq(MOD_A), fakeRes(), { db, stream: async (args) => { change(); allowed = await args.beforeResponse(); } });
    assert.equal(allowed, false);
  }
});

test("010 race (admission): a blurred held image is refused when authority or mode changes during the render", async () => {
  for (const change of [
    () => { tables.child_safety_cases.push({ subject_type: "post", subject_id: "1", state: "assessing" }); },
    () => { tables.media_admissions[0] = { ...tables.media_admissions[0], suitability_codes: [] }; },
    () => { tables.media_admissions[0] = { ...tables.media_admissions[0], revision: 4 }; },
  ]) {
    seedAdmission(["adult_policy_violation"]);
    tables.child_safety_cases = tables.child_safety_cases.filter((c) => c.subject_id !== "1");
    review.resetReviewAuditWindow();
    const res = fakeRes();
    await review.serveAdmissionMediaForReview(admissionReq(MOD_A), res, {
      db, download: async () => { change(); return Buffer.from("x"); }, render: async () => Buffer.from("blurred"),
    });
    assert.equal(res.statusCode, 404);
    assert.notEqual(String(res.body), "blurred");
  }
  // Steady state: blurred is served.
  seedAdmission(["adult_policy_violation"]);
  tables.child_safety_cases = tables.child_safety_cases.filter((c) => c.subject_id !== "1");
  review.resetReviewAuditWindow();
  const res = fakeRes();
  await review.serveAdmissionMediaForReview(admissionReq(MOD_A), res, { db, download: async () => Buffer.from("x"), render: async () => Buffer.from("blurred") });
  assert.equal(res.statusCode, 200);
  assert.equal(String(res.body), "blurred");
});

test("R2 (admission review): a withheld held image is refused on the blur path; unknown refuses; not withheld is blurred", async () => {
  for (const [isWithheld, served] of [[async () => true, false], [async () => { throw new fence.MediaWithholdUnknownError(); }, false], [async () => false, true]]) {
    seedAdmission(["adult_policy_violation"]);
    review.resetReviewAuditWindow();
    const log = [];
    const res = fakeRes();
    await review.serveAdmissionMediaForReview(admissionReq(MOD_A), res, { db, stream: async () => { log.push("stream"); }, ...blurDeps(log), isWithheld });
    if (served) { assert.equal(res.statusCode, 200); assert.equal(String(res.body), "blurred"); }
    else { assert.equal(res.statusCode, 404); assert.deepEqual(log, []); }
  }
});
