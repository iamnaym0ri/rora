/**
 * Media safety DB rehearsal 3/5 — who may decide: the worker's fencing and
 * fail-closed rules, human precedence, the restricted-code guard, the human
 * decision function, decide_reviewed_post_v1 routed through the release path,
 * and slot (profile picture) release.
 *
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/mediaSafetyDecisions.pgproof.mjs [--out=/abs/receipt.json] [--keep]
 */
import { randomUUID } from "node:crypto";
import { openProof, assert, asApiRole, rejects } from "./helpers/mediaSafetySchemaProof.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";

const proof = await openProof("decisions");
const { env } = proof;
const DB = await env.clone("ms_decisions");
const c = await env.client(DB);
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];
const rows = async (sql, params = []) => (await c.query(sql, params)).rows;

const A = 9301, B = 9302, T = 883001, WORKER = "media-worker:decisions";
const POLICY = randomUUID(), OLD_POLICY = randomUUID();
F.applyMigrations(env, DB, F.MIGRATIONS.filter((m) => m !== "12_storage_quicktime"));
await F.seedBucket(c);
await F.seedPeople(c, [A, B]);
await F.seedMainThread(c, { threadId: T, userIds: [A, B] });
await c.query(`INSERT INTO moderation_policy_versions (id, version, policy_config, is_active, activated_at) VALUES
  ($1,'1.1.0','{"mediaSafety":{"mappingVersion":"sfw-2026-10-06.1"}}',true,now()), ($2,'1.0.0','{}',false,NULL)`, [POLICY, OLD_POLICY]);
const accounts = {};
for (const tier of ["mod", "admin", "root"]) {
  const acc = await one(`INSERT INTO privileged_accounts (username, password_hash, totp_secret, tier) VALUES ($1,'x','x',$2) RETURNING id`, [`ms-${tier}`, tier]);
  const ses = await one(`INSERT INTO privileged_sessions (account_id, session_token_hash, tier_at_creation, expires_at) VALUES ($1,$2,$3, now()+interval '1 hour') RETURNING id`, [acc.id, F.sha(tier), tier]);
  accounts[tier] = { id: acc.id, session: ses.id };
}
const objs = [];
for (let i = 0; i < 24; i += 1) objs.push(await F.seedObject(c, { ownerId: A, key: `main/messages/883001/9301/${i}.jpg` }));
let n = 0;
async function heldMessage() {
  const m = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: objs[n++].url, type: "image" }] });
  const adm = await one(`SELECT * FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(m.id)]);
  return { m, adm };
}
async function claim(subjectId) {
  const claimed = (await rows(`SELECT j FROM media_safety_claim_jobs_v1($1, 20) j`, [WORKER])).map((r) => r.j);
  const mine = claimed.find((j) => j.subjectId === String(subjectId));
  const others = claimed.filter((j) => j !== mine).map((j) => j.jobId);
  if (others.length) await c.query(`UPDATE moderation_media_jobs SET status='pending', claimed_by=NULL, claimed_at=NULL, attempts=attempts-1 WHERE id = ANY($1::bigint[])`, [others]);
  return mine;
}
function result(adm, job, { action = "release", verdict = "pass", codes = [], caps, complete = true, policy = POLICY, retryAfterSeconds } = {}) {
  return {
    schema: "rora.media-safety.v1",
    subject: { type: adm.subject_type, id: adm.subject_id, revision: adm.revision },
    objects: adm.objects.map((o) => ({ objectId: o.objectId, sha256: o.sha256, mime: o.mime, bytes: o.bytes, class: o.class })),
    policy: { versionId: policy, version: "1.1.0", mappingVersion: "sfw-2026-10-06.1", required: adm.required_capabilities },
    capabilities: caps ?? Object.fromEntries(adm.required_capabilities.map((cap) => [cap, { status: "completed", outcome: verdict === "pass" ? "pass" : verdict }])),
    suitability: { verdict, reasonCodes: codes },
    childSafety: { status: "not_screened" },
    decision: { action, complete, writer: "system:media-worker", jobId: job?.jobId ?? 0, ...(retryAfterSeconds ? { retryAfterSeconds } : {}) },
  };
}
const apply = async (job, adm, res, policy = POLICY) => (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`,
  [job.jobId, WORKER, job.attempt, adm.id, adm.revision, policy, res])).r;
const human = async (tier, adm, decision, { restricted = false, revision = adm.revision, session } = {}) => (await one(
  `SELECT media_safety_human_decision_v1($1,$2,$3,$4,$5,'{}',$6,'127.0.0.1','proof') r`,
  [adm.id, accounts[tier].id, session ?? accounts[tier].session, decision, revision, restricted])).r;

await proof.check("claim fencing: another worker, an old attempt or a job of another admission cannot apply", async () => {
  const { m, adm } = await heldMessage();
  const job = await claim(m.id);
  const other = await apply({ ...job, attempt: job.attempt + 1 }, adm, result(adm, job));
  assert.equal(other.reason, "claim_lost");
  const wrongWorker = (await one(`SELECT media_safety_apply_automated_decision_v1($1,'someone-else',$2,$3,$4,$5,$6) r`, [job.jobId, job.attempt, adm.id, adm.revision, POLICY, result(adm, job)])).r;
  assert.equal(wrongWorker.reason, "claim_lost");
  assert.equal((await one(`SELECT state FROM media_admissions WHERE id=$1`, [adm.id])).state, "checking", "nothing changed");
  const ok = await apply(job, adm, result(adm, job));
  assert.equal(ok.outcome, "released");
  return { fenced: other.reason };
});

await proof.check("policy must be active and named by the result; digests must match the admitted bytes", async () => {
  const { m, adm } = await heldMessage();
  const job = await claim(m.id);
  assert.equal((await apply(job, adm, result(adm, job, { policy: OLD_POLICY }), OLD_POLICY)).reason, "policy_inactive");
  const forged = result(adm, job); forged.objects = [{ ...forged.objects[0], sha256: "9".repeat(64) }];
  assert.equal((await apply(job, adm, forged)).reason, "digest_mismatch");
  const mismatch = result(adm, job); mismatch.subject = { ...mismatch.subject, revision: "1".repeat(64) };
  assert.equal((await apply(job, adm, mismatch)).reason, "revision_mismatch");
  return { policy: "refused", digest: "refused", revision: "refused" };
});

await proof.check("unscreened is never clean: pending -> retry (job available later), failed/missing -> hold, incomplete coverage -> hold", async () => {
  const p = await heldMessage(); const jp = await claim(p.m.id);
  const retry = await apply(jp, p.adm, result(p.adm, jp, { caps: { "suitability.image": { status: "pending" } }, retryAfterSeconds: 30 }));
  assert.equal(retry.outcome, "retry_scheduled");
  const job = await one(`SELECT status, available_at > now() + interval '20 seconds' later FROM moderation_media_jobs WHERE id=$1`, [jp.jobId]);
  assert.deepEqual(job, { status: "pending", later: true });
  const f = await heldMessage(); const jf = await claim(f.m.id);
  const failed = await apply(jf, f.adm, result(f.adm, jf, { caps: { "suitability.image": { status: "failed", error: "DEADLINE_EXCEEDED" } } }));
  assert.deepEqual([failed.outcome, failed.reason], ["held_for_review", "required_capability_unavailable"]);
  const i = await heldMessage(); const ji = await claim(i.m.id);
  const partial = await apply(ji, i.adm, result(i.adm, ji, { complete: false }));
  assert.deepEqual([partial.outcome, partial.reason], ["held_for_review", "coverage_incomplete"]);
  return { pending: retry.outcome, failed: failed.reason, partial: partial.reason };
});

await proof.check("provider still working: 20 consecutive poll-retries leave the job claimable and unescalated; real failures keep the 8-attempt cap", async () => {
  const { m, adm } = await heldMessage();
  const polling = { "suitability.image": { status: "pending", operationRef: "projects/p/operations/9" } };
  let last;
  for (let i = 0; i < 20; i += 1) {
    await c.query(`UPDATE moderation_media_jobs SET available_at = now() WHERE admission_id=$1`, [adm.id]);
    const job = await claim(m.id);
    assert.ok(job, `claimable at poll ${i + 1}`);
    last = await apply(job, adm, result(adm, job, { action: "retry", caps: polling, retryAfterSeconds: 5 }));
    assert.deepEqual([last.outcome, last.polling, last.attemptCounted], ["retry_scheduled", true, false]);
  }
  const job = await one(`SELECT status, attempts, (result->>'pollRetries')::int polls FROM moderation_media_jobs WHERE admission_id=$1`, [adm.id]);
  assert.deepEqual(job, { status: "pending", attempts: 0, polls: 20 });
  assert.deepEqual(await one(`SELECT state, hold_reason FROM media_admissions WHERE id=$1`, [adm.id]), { state: "checking", hold_reason: null });
  // A retry that is not polling (no capability pending) counts.
  await c.query(`UPDATE moderation_media_jobs SET available_at = now() WHERE admission_id=$1`, [adm.id]);
  const counted = await claim(m.id);
  const r2 = await apply(counted, adm, result(adm, counted, { action: "retry", caps: { "suitability.image": { status: "failed" } }, retryAfterSeconds: 5 }));
  assert.equal(r2.attemptCounted, true);
  assert.equal((await one(`SELECT attempts FROM moderation_media_jobs WHERE admission_id=$1`, [adm.id])).attempts, 1);
  // Real failures: escalated on the 8th attempt, not before.
  const outcomes = [];
  for (let i = 0; i < 7; i += 1) {
    await c.query(`UPDATE moderation_media_jobs SET available_at = now() WHERE admission_id=$1`, [adm.id]);
    const jf = await claim(m.id);
    outcomes.push({ attempt: jf.attempt, ...(await one(`SELECT media_safety_fail_job_v1($1,$2,$3,'provider_unavailable') r`, [jf.jobId, WORKER, jf.attempt])).r });
  }
  assert.deepEqual(outcomes.map((o) => o.outcome), [...Array(6).fill("retry_scheduled"), "held_for_review"]);
  assert.equal(outcomes[6].attempt, 8);
  assert.deepEqual(await one(`SELECT state, hold_reason FROM media_admissions WHERE id=$1`, [adm.id]), { state: "awaiting_review", hold_reason: "screening_unavailable" });
  return { polls: 20, attemptsAfterPolls: 0, escalatedAtAttempt: outcomes[6].attempt };
});

await proof.check("decision.retryAfterSeconds accepts decimals (5.0 -> 5 s, 7.4 -> 8 s) and clamps to [5, 3600]", async () => {
  const out = {};
  for (const [label, raw, expected] of [["5.0", "5.0", 5], ["7.4", "7.4", 8], ["2", "2", 5], ["99999.5", "99999.5", 3600], ["\"12.5\"", "\"12.5\"", 13], ["\"soon\"", "\"soon\"", 60]]) {
    const { m, adm } = await heldMessage();
    const job = await claim(m.id);
    const base = result(adm, job, { action: "retry", caps: { "suitability.video": { status: "pending" } } });
    base.decision.retryAfterSeconds = "__RA__";
    const text = JSON.stringify(base).replace('"__RA__"', raw); // the literal JSON number, e.g. 5.0
    const r = (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7::jsonb) r`, [job.jobId, WORKER, job.attempt, adm.id, adm.revision, POLICY, text])).r;
    assert.equal(r.retryAfterSeconds, expected, label);
    const wait = Number((await one(`SELECT extract(epoch FROM available_at - now()) s FROM moderation_media_jobs WHERE id=$1`, [job.jobId])).s);
    assert.ok(wait > expected - 1.5 && wait <= expected + 0.5, `${label}: waits ${wait}s`);
    out[label] = r.retryAfterSeconds;
  }
  assert.equal((await one(`SELECT '{"x":5.0}'::jsonb->>'x' v`)).v, "5.0", "the decimal reached SQL as 5.0");
  return out;
});

await proof.check("service failures: fail_job backs off, then holds for a person (screening_unavailable) -- never released, never refused", async () => {
  const { m, adm } = await heldMessage();
  let last;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await c.query(`UPDATE moderation_media_jobs SET available_at = now() WHERE admission_id=$1`, [adm.id]);
    const job = await claim(m.id);
    last = (await one(`SELECT media_safety_fail_job_v1($1,$2,$3,'provider_timeout',5,3) r`, [job.jobId, WORKER, job.attempt])).r;
  }
  assert.deepEqual([last.outcome, last.reason], ["held_for_review", "screening_unavailable"]);
  const a = await one(`SELECT state, hold_reason FROM media_admissions WHERE id=$1`, [adm.id]);
  assert.deepEqual(a, { state: "awaiting_review", hold_reason: "screening_unavailable" });
  assert.equal((await one(`SELECT visible_at FROM main_messages WHERE id=$1`, [m.id])).visible_at, null);
  return a;
});

await proof.check("a general classifier never produces a child-safety code: dropped, item held for a person, no case", async () => {
  const { m, adm } = await heldMessage(); const job = await claim(m.id);
  const r = await apply(job, adm, result(adm, job, { action: "refuse", verdict: "refuse", codes: ["adult_policy_violation", "csam_suspected_derived"] }));
  assert.equal(r.outcome, "held_for_review");
  const st = await one(`SELECT reason_codes FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(m.id)]);
  assert.ok(!st.reason_codes.includes("csam_suspected_derived"));
  assert.equal(Number((await one(`SELECT count(*) n FROM child_safety_cases WHERE subject_id=$1`, [String(m.id)])).n), 0);
  const a = await one(`SELECT assessment->>'anomaly' anomaly FROM media_admissions WHERE id=$1`, [adm.id]);
  assert.equal(a.anomaly, "restricted_code_without_specialist");
  return { codes: st.reason_codes, anomaly: a.anomaly };
});

await proof.check("human decisions are authoritative for their revision: a stale worker result cannot change them", async () => {
  const { m, adm } = await heldMessage();
  const job = await claim(m.id);
  const held = await human("mod", adm, "hold");
  assert.equal(held.outcome, "held_for_review");
  // The worker's (now stale) job: its admission is no longer checking.
  const late = await apply(job, adm, result(adm, job));
  assert.equal(late.outcome, "stale");
  const cleared = await human("mod", adm, "clear");
  assert.equal(cleared.outcome, "released");
  const replay = await human("mod", adm, "clear");
  assert.equal(replay.outcome, "already_decided");
  const st = await one(`SELECT visibility_state, actioned_by, metadata->>'humanClearedBy' by FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(m.id)]);
  assert.deepEqual(st, { visibility_state: "visible", actioned_by: accounts.mod.id, by: accounts.mod.id });
  const audit = await rows(`SELECT action_type FROM privilege_audit_log WHERE target_id=$1 ORDER BY created_at`, [`main_dm_message:${m.id}`]);
  assert.deepEqual(audit.map((a) => a.action_type), ["media_admission_hold", "media_admission_clear"]);
  const ev = await one(`SELECT actor_type, actor_id FROM moderation_events WHERE subject_id=$1 AND event_type='cleared'`, [String(m.id)]);
  assert.deepEqual(ev, { actor_type: "mod", actor_id: accounts.mod.id });
  return { worker: late.reason, human: cleared.outcome, audit: audit.length };
});

await proof.check("a worker never acts over a person's decision on the subject (actioned_by or humanClearedAt) or a human decision for the revision", async () => {
  const { m, adm } = await heldMessage(); const job = await claim(m.id);
  await c.query(`UPDATE moderation_subject_state SET actioned_by=$1 WHERE subject_type='main_dm_message' AND subject_id=$2`, [accounts.admin.id, String(m.id)]);
  const r = await apply(job, adm, result(adm, job));
  assert.equal(r.outcome, "human_decision_preserved");
  // humanClearedAt on the subject state (no actioned_by) is a person's decision too.
  const h = await heldMessage(); const jh = await claim(h.m.id);
  await c.query(`UPDATE moderation_subject_state SET metadata = metadata || jsonb_build_object('humanClearedAt', now()) WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(h.m.id)]);
  const r2 = await apply(jh, h.adm, result(h.adm, jh));
  assert.equal(r2.outcome, "human_decision_preserved");
  return { actionedBy: r.outcome, humanClearedAt: r2.outcome };
});

await proof.check("human decisions need a live session of an active privileged account", async () => {
  const { adm } = await heldMessage();
  await rejects(() => human("mod", adm, "clear", { session: randomUUID() }), /moderator_session_required/);
  await rejects(() => human("mod", adm, "clear", { session: accounts.admin.session }), /moderator_session_required/);
  await c.query(`UPDATE privileged_sessions SET invalidated_at=now() WHERE id=$1`, [accounts.root.session]);
  await rejects(() => human("root", adm, "clear"), /moderator_session_required/);
  await c.query(`UPDATE privileged_sessions SET invalidated_at=NULL WHERE id=$1`, [accounts.root.session]);
  await rejects(() => human("mod", adm, "clear", { revision: "2".repeat(64) }), /review_conflict/);
  return { refused: 4 };
});

await proof.check("restricted-code guard: a moderator cannot clear; admin/root only through the restricted path; the worker changes nothing", async () => {
  const { m, adm } = await heldMessage(); const job = await claim(m.id);
  await c.query(`UPDATE moderation_subject_state SET reason_codes='["csam_uncertain"]' WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(m.id)]);
  assert.equal((await apply(job, adm, result(adm, job))).outcome, "human_decision_preserved");
  await rejects(() => human("mod", adm, "clear"), /restricted_review_required/);
  await rejects(() => human("mod", adm, "clear", { restricted: true }), /restricted_review_required/);
  await rejects(() => human("admin", adm, "clear"), /restricted_review_required/);
  // A moderator may still make it stricter, and the floor code survives their codes.
  const refused = (await one(`SELECT media_safety_human_decision_v1($1,$2,$3,'refuse',$4,'{adult_policy_violation}',false,NULL,NULL) r`,
    [adm.id, accounts.mod.id, accounts.mod.session, adm.revision])).r;
  assert.equal(refused.outcome, "refused");
  const codes = (await one(`SELECT reason_codes FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(m.id)])).reason_codes;
  assert.deepEqual(codes.sort(), ["adult_policy_violation", "csam_uncertain"]);
  const released = await human("admin", adm, "clear", { restricted: true });
  assert.equal(released.outcome, "released", "admin through the restricted path");
  // An open case blocks the ordinary path too.
  const o = await heldMessage();
  await c.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id) VALUES ($1,'main_dm_message',$2)`, [`RORA-${randomUUID()}`, String(o.m.id)]);
  await rejects(() => human("admin", o.adm, "clear"), /restricted_review_required/);
  const viaRoot = await human("root", o.adm, "clear", { restricted: true });
  assert.equal(viaRoot.outcome, "released");
  return { mod: "refused", adminRestrictedPath: released.outcome, openCase: "refused without restricted path" };
});

await proof.check("decide_reviewed_post_v1: clear of a post with an open admission goes through the release path; restricted posts refused for every tier", async () => {
  const post = await one(`INSERT INTO rora_posts (user_id, post_type, visibility, scope, metadata, media)
    VALUES ($1,'post','public','shell','{"moderationGate":{"hold":true,"holdReason":"awaiting_human_review","reasonCodes":[]}}','[]') RETURNING id`, [A]);
  const st = await one(`SELECT visibility_state FROM moderation_subject_state WHERE subject_type='post' AND subject_id=$1`, [String(post.id)]);
  assert.equal(st.visibility_state, "soft_hidden", "publication gate hold");
  await c.query(`INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state, objects, required_capabilities)
    VALUES ('post',$1,$2,$3,'checking',$4,'{suitability.image}')`, [String(post.id), "3".repeat(64), A, JSON.stringify([{ objectId: objs[23].id, sha256: objs[23].sha256, mime: "image/jpeg", class: "image" }])]);
  // The old direct path is closed:
  await rejects(() => c.query(`UPDATE moderation_subject_state SET visibility_state='visible' WHERE subject_type='post' AND subject_id=$1`, [String(post.id)]), /media_admission_release_required/);
  const version = (await one(`SELECT get_post_moderation_review_v1($1) r`, [post.id])).r.reviewVersion;
  const decided = (await one(`SELECT decide_reviewed_post_v1($1,'clear',$2,$3,$4,'127.0.0.1') r`, [post.id, version, accounts.mod.id, accounts.mod.session])).r;
  assert.equal(decided.updated.visibility_state, "visible");
  const adm = await one(`SELECT state, human_decision->>'via' via FROM media_admissions WHERE subject_type='post' AND subject_id=$1`, [String(post.id)]);
  assert.deepEqual(adm, { state: "released", via: "decide_reviewed_post_v1" });
  assert.equal(Number((await one(`SELECT count(*) n FROM moderation_events WHERE subject_type='post' AND subject_id=$1 AND event_type='cleared'`, [String(post.id)])).n), 1, "one event");
  assert.equal(Number((await one(`SELECT count(*) n FROM media_safety_release_outbox WHERE subject_type='post' AND subject_id=$1`, [String(post.id)])).n), 1, "one outbox row");
  // Restricted: refused for admin too on this (ordinary) path.
  const p2 = await one(`INSERT INTO rora_posts (user_id, post_type, visibility, scope, metadata, media)
    VALUES ($1,'post','public','shell','{"moderationGate":{"hold":true,"reasonCodes":["child_safety_review_priority"]}}','[]') RETURNING id`, [A]);
  const v2 = (await one(`SELECT get_post_moderation_review_v1($1) r`, [p2.id])).r.reviewVersion;
  await rejects(() => c.query(`SELECT decide_reviewed_post_v1($1,'clear',$2,$3,$4)`, [p2.id, v2, accounts.admin.id, accounts.admin.session]), /restricted_review_required/);
  await rejects(() => c.query(`SELECT decide_reviewed_post_v1($1,'clear',$2,$3,$4)`, [p2.id, v2, accounts.mod.id, accounts.mod.session]), /restricted_review_required/);
  // Without an admission, the ordinary clear is unchanged.
  const p3 = await one(`INSERT INTO rora_posts (user_id, post_type, visibility, scope, metadata, media)
    VALUES ($1,'post','public','shell','{"moderationGate":{"hold":true,"reasonCodes":[]}}','[]') RETURNING id`, [A]);
  const v3 = (await one(`SELECT get_post_moderation_review_v1($1) r`, [p3.id])).r.reviewVersion;
  const d3 = (await one(`SELECT decide_reviewed_post_v1($1,'clear',$2,$3,$4) r`, [p3.id, v3, accounts.mod.id, accounts.mod.session])).r;
  assert.equal(d3.updated.visibility_state, "visible");
  return { routed: adm, restricted: "refused (admin, mod)", unchanged: d3.updated.visibility_state };
});

const slotRow = (subjectType, subjectId, rev, owner, target, objects = [], state = "awaiting_review", caps = []) => ({
  sql: `INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state, objects, required_capabilities, pending_target)
    VALUES ($1,$2,$3,$4,$5,$6,$8::text[],$7) RETURNING *`,
  params: [subjectType, String(subjectId), rev, owner, state, JSON.stringify(objects), target, caps],
});

await proof.check("API-shaped slot inserts succeed as service_role (PostgREST); forged inserts are refused (RMS02)", async () => {
  await c.query(`INSERT INTO user_profiles (user_id, profile_picture) VALUES ($1,'/old.jpg')`, [A]);
  const svc = await asApiRole(env, DB, "service_role");
  try {
    const ok = slotRow("user_profile", A, "8".repeat(64), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/media/owned/api" });
    const row = (await svc.query(ok.sql, ok.params)).rows[0];
    assert.deepEqual([row.state, row.origin], ["awaiting_review", "api"]);
    const forged = {
      released: [`INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state, released_at, pending_target) VALUES ('user_profile',$1,$2,$3,'released',now(),$4)`,
        [String(A), "a1".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/x" }]],
      humanDecision: [`INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state, human_decision, pending_target) VALUES ('user_profile',$1,$2,$3,'checking','{"decision":"clear"}',$4)`,
        [String(A), "a2".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/x" }]],
      otherOwnersProfile: [slotRow("user_profile", B, "a3".repeat(32), A, { table: "user_profiles", key: { user_id: B }, column: "profile_picture", value: "/x" }).sql,
        slotRow("user_profile", B, "a3".repeat(32), A, { table: "user_profiles", key: { user_id: B }, column: "profile_picture", value: "/x" }).params],
      subjectNotKey: [slotRow("user_profile", B, "a4".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/x" }).sql,
        slotRow("user_profile", B, "a4".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/x" }).params],
      unlistedColumn: [slotRow("user_profile", A, "a5".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "privacy_settings", value: "/x" }).sql,
        slotRow("user_profile", A, "a5".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "privacy_settings", value: "/x" }).params],
      unlistedTable: [slotRow("user_profile", A, "a6".repeat(32), A, { table: "rora", key: { id: A }, column: "password", value: "x" }).sql,
        slotRow("user_profile", A, "a6".repeat(32), A, { table: "rora", key: { id: A }, column: "password", value: "x" }).params],
      slotWithoutTarget: [`INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state) VALUES ('user_profile',$1,$2,$3,'checking')`, [String(A), "a7".repeat(32), A]],
      messageSubject: [`INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state) VALUES ('main_dm_message','1',$1,$2,'checking')`, ["a8".repeat(32), A]],
    };
    const out = {};
    for (const [label, [sql, params]] of Object.entries(forged)) out[label] = (await rejects(() => svc.query(sql, params), /media_admission_write_forbidden/)).code;
    await rejects(() => svc.query(`UPDATE media_admissions SET state='released' WHERE id=$1`, [row.id]), /permission denied/);
    await rejects(() => svc.query(`DELETE FROM media_admissions WHERE id=$1`, [row.id]), /permission denied/);
    return { inserted: row.id, refused: out };
  } finally { await svc.end(); }
});

await proof.check("slot release: a profile picture waits in pending_target; release installs it; an older upload never overwrites a newer one", async () => {
  const svc = await asApiRole(env, DB, "service_role");
  let older; let newer;
  try {
    const o = slotRow("user_profile", A, "4".repeat(64), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/media/owned/older" });
    older = (await svc.query(o.sql, o.params)).rows[0];
    assert.equal((await one(`SELECT profile_picture FROM user_profiles WHERE user_id=$1`, [A])).profile_picture, "/old.jpg", "live field unchanged while pending");
    const n2 = slotRow("user_profile", A, "5".repeat(64), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/media/owned/newer" });
    newer = (await svc.query(n2.sql, n2.params)).rows[0];
  } finally { await svc.end(); }
  assert.equal((await one(`SELECT state FROM media_admissions WHERE id=$1`, [older.id])).state, "superseded", "the newer upload supersedes the older");
  const r = await human("mod", newer, "clear");
  assert.equal(r.outcome, "released"); assert.equal(r.delivery, "slot");
  assert.equal((await one(`SELECT profile_picture FROM user_profiles WHERE user_id=$1`, [A])).profile_picture, "/media/owned/newer");
  await rejects(() => human("mod", older, "clear"), /review_conflict/);
  return { installed: "/media/owned/newer", supersede: true };
});

await proof.check("one subject per slot: '<key>:<slot>' ids; the suffix must name the target's field; a banner never supersedes a pending profile picture", async () => {
  const svc = await asApiRole(env, DB, "service_role");
  let pic; let banner;
  try {
    const p1 = slotRow("user_profile", `${A}:profile_picture`, "d1".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/media/owned/pic" });
    pic = (await svc.query(p1.sql, p1.params)).rows[0];
    const wrong = slotRow("user_profile", `${A}:banner_picture`, "d2".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/media/owned/x" });
    await rejects(() => svc.query(wrong.sql, wrong.params), /media_admission_write_forbidden/);
    const otherKey = slotRow("user_profile", `${B}:profile_picture`, "d3".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: "/media/owned/x" });
    await rejects(() => svc.query(otherKey.sql, otherKey.params), /media_admission_write_forbidden/);
    const b1 = slotRow("user_profile", `${A}:banner_picture`, "d4".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "banner_picture", value: "/media/owned/banner" });
    banner = (await svc.query(b1.sql, b1.params)).rows[0];
  } finally { await svc.end(); }
  assert.equal((await one(`SELECT state FROM media_admissions WHERE id=$1`, [pic.id])).state, "awaiting_review", "the banner did not supersede the picture");
  assert.equal((await human("mod", banner, "clear")).outcome, "released");
  assert.equal((await human("mod", pic, "clear")).outcome, "released");
  const prof = await one(`SELECT profile_picture, banner_picture FROM user_profiles WHERE user_id=$1`, [A]);
  assert.deepEqual(prof, { profile_picture: "/media/owned/pic", banner_picture: "/media/owned/banner" });
  return { picture: pic.subject_id, banner: banner.subject_id, installed: prof };
});

await proof.check("Verse visual '<verseId>:hero' (path showcase.hero): installed into builder_config; a canonical Verse is left to the canonical writer (no VL018)", async () => {
  const plain = await one(`INSERT INTO verses (compiled_payload, slug, owner_user_id, builder_config) VALUES ('{}','ms-visual-plain',$1,'{}') RETURNING verse_id`, [A]);
  const canon = await one(`INSERT INTO verses (compiled_payload, slug, owner_user_id, builder_config) VALUES ('{}','ms-visual-canon',$1,'{"showcase":{"hero":"/old"}}') RETURNING verse_id`, [A]);
  await c.query(`INSERT INTO verse_configs (verse_id, schema_version, config, config_hash, effective_hash, config_authority) VALUES ($1,1,'{}',repeat('a',64),repeat('b',64),'canonical')`, [canon.verse_id]);
  const svc = await asApiRole(env, DB, "service_role");
  const rows = {};
  try {
    for (const [name, v] of [["plain", plain.verse_id], ["canon", canon.verse_id]]) {
      const r = slotRow("verse_visual", `${v}:hero`, `e${name === "plain" ? 1 : 2}`.padEnd(64, "0"), A,
        { table: "verses", key: { verse_id: v }, path: ["showcase", "hero"], value: `/media/owned/${name}-hero` });
      rows[name] = (await svc.query(r.sql, r.params)).rows[0];
    }
    const mismatch = slotRow("verse_visual", `${plain.verse_id}:banner`, "e3".padEnd(64, "0"), A,
      { table: "verses", key: { verse_id: plain.verse_id }, path: ["showcase", "hero"], value: "/x" });
    await rejects(() => svc.query(mismatch.sql, mismatch.params), /media_admission_write_forbidden/);
  } finally { await svc.end(); }
  const r1 = await human("mod", rows.plain, "clear");
  assert.deepEqual([r1.outcome, r1.slot.installed, r1.slot.canonicalWriter], ["released", true, false]);
  assert.equal((await one(`SELECT builder_config #>> '{showcase,hero}' h FROM verses WHERE verse_id=$1`, [plain.verse_id])).h, "/media/owned/plain-hero");
  const r2 = await human("mod", rows.canon, "clear");
  assert.deepEqual([r2.outcome, r2.slot.installed, r2.slot.canonicalWriter], ["released", false, true]);
  assert.equal((await one(`SELECT builder_config #>> '{showcase,hero}' h FROM verses WHERE verse_id=$1`, [canon.verse_id])).h, "/old", "the outbox effect writes canonical config");
  assert.equal(Number((await one(`SELECT count(*) n FROM media_safety_release_outbox WHERE admission_id=$1`, [rows.canon.id])).n), 1);
  return { plain: r1.slot, canonical: r2.slot };
});

await proof.check("restricted slot admissions: a code in the admission itself (no state row, no case) blocks a moderator's clear; the restricted path records human_decision.restricted", async () => {
  const bg = await F.seedObject(c, { ownerId: A, key: "users/9301/bg-restricted.png", mime: "image/png" });
  const svc = await asApiRole(env, DB, "service_role");
  let viaWorker; let viaApi;
  try {
    const r1 = slotRow("user_profile", `${A}:background_image`, "f1".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "background_image", value: bg.url },
      [{ objectId: bg.id, sha256: bg.sha256, mime: "image/png", class: "image", bytes: bg.bytes }], "checking", ["suitability.image"]);
    viaWorker = (await svc.query(r1.sql, r1.params)).rows[0];
    const r3 = { sql: `INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state, hold_reason, objects, pending_target)
      VALUES ('user_profile',$1,$2,$3,'awaiting_review','child_safety_review_priority','[]',$4) RETURNING *`,
      params: [`${A}:banner_picture`, "f3".repeat(32), A, { table: "user_profiles", key: { user_id: A }, column: "banner_picture", value: "/media/owned/priority" }] };
    viaApi = (await svc.query(r3.sql, r3.params)).rows[0];
  } finally { await svc.end(); }
  // The worker's (specialist-confirmed) hold writes the code into the admission only: a slot has no state row.
  const job = await claim(`${A}:background_image`);
  const held = await apply(job, viaWorker, result(viaWorker, job, { action: "hold_review", verdict: "review", codes: ["csam_match"],
    caps: { "suitability.image": { status: "completed", outcome: "pass" }, "child_safety.known_image": { status: "completed", outcome: "match", reasonCodes: ["csam_match"] } } }));
  assert.deepEqual([held.outcome, held.reason], ["held_for_review", "csam_match"]);
  assert.equal(await one(`SELECT 1 x FROM moderation_subject_state WHERE subject_id=$1`, [`${A}:background_image`]), undefined, "no state row");
  assert.equal((await one(`SELECT media_safety_admission_restricted_v1($1) r`, [viaWorker.id])).r, true);
  assert.equal((await one(`SELECT media_safety_restricted_subject_v1('user_profile',$1) r`, [`${A}:background_image`])).r, false, "the subject check alone would have missed it");
  const fresh = (id) => one(`SELECT * FROM media_admissions WHERE id=$1`, [id]);
  const a1 = await fresh(viaWorker.id);
  await rejects(() => human("mod", a1, "clear"), /restricted_review_required/);
  await rejects(() => human("mod", a1, "clear", { restricted: true }), /restricted_review_required/);
  await rejects(() => human("admin", a1, "clear"), /restricted_review_required/);
  // A direct release with a forged human decision is refused too.
  const direct = (await one(`SELECT media_safety_release_v1($1,$2,$3) r`, [a1.id, a1.revision, { type: "human", accountId: accounts.admin.id, tier: "admin" }])).r;
  assert.equal(direct.outcome, "human_decision_required");
  const ok1 = await human("admin", a1, "clear", { restricted: true });
  assert.equal(ok1.outcome, "released");
  const hd1 = (await fresh(viaWorker.id)).human_decision;
  assert.deepEqual([hd1.restricted, hd1.tier], [true, "admin"]);
  assert.equal((await one(`SELECT background_image FROM user_profiles WHERE user_id=$1`, [A])).background_image, bg.url);
  // API-held with a restricted hold_reason.
  const a2 = await fresh(viaApi.id);
  await rejects(() => human("mod", a2, "clear"), /restricted_review_required/);
  const ok2 = await human("root", a2, "clear", { restricted: true });
  assert.equal(ok2.outcome, "released");
  assert.equal((await fresh(viaApi.id)).human_decision.restricted, true);
  const audit = await one(`SELECT payload FROM privilege_audit_log WHERE target_id=$1 AND action_type='media_admission_clear'`, [`user_profile:${A}:banner_picture`]);
  assert.deepEqual([audit.payload.restricted, audit.payload.restrictedPath], [true, true]);
  return { workerHeld: held.reason, modRefused: true, adminRestrictedPath: hd1.restricted, apiHeldRoot: ok2.outcome };
});

await proof.check("group avatar slot (main_group_avatar): owner/admin seat only; release installs meta.avatarUrl and publishes the stage", async () => {
  const G = 883900;
  await F.seedMainThread(c, { threadId: G, userIds: [A, B], kind: "group" });
  await c.query(`UPDATE main_message_participants SET role = CASE WHEN user_id=$2 THEN 'owner' ELSE 'member' END WHERE thread_id=$1`, [G, A]);
  const avatar = await F.seedObject(c, { ownerId: A, key: "main/groups/883900/avatar.png", mime: "image/png" });
  const target = { table: "main_message_threads", key: { id: G }, path: ["avatarUrl"], value: avatar.url };
  const objects = [{ objectId: avatar.id, sha256: avatar.sha256, mime: "image/png", class: "image", bytes: avatar.bytes }];
  const svc = await asApiRole(env, DB, "service_role");
  let adm;
  try {
    const member = slotRow("main_group_avatar", G, "b1".repeat(32), B, target, objects, "checking");
    await rejects(() => svc.query(member.sql, member.params), /media_admission_write_forbidden/);
    const owner = slotRow("main_group_avatar", G, "b2".repeat(32), A, target, objects, "checking", ["suitability.image"]);
    adm = (await svc.query(owner.sql, owner.params)).rows[0];
  } finally { await svc.end(); }
  assert.equal((await one(`SELECT meta->>'avatarUrl' a FROM main_message_threads WHERE id=$1`, [G])).a, null, "not installed while checking");
  const job = await claim(String(G));
  assert.ok(job, "a checking slot admission gets a worker job");
  const r = await apply(job, adm, result(adm, job));
  assert.deepEqual([r.outcome, r.delivery, r.slot.stagesPublished], ["released", "slot", 1]);
  assert.equal((await one(`SELECT meta->>'avatarUrl' a FROM main_message_threads WHERE id=$1`, [G])).a, avatar.url);
  assert.equal((await one(`SELECT status FROM media_upload_stages WHERE object_id=$1`, [avatar.id])).status, "published");
  // A DM thread has no group avatar.
  const dm = slotRow("main_group_avatar", T, "b3".repeat(32), A, { ...target, key: { id: T } }, objects);
  await rejects(() => c.query(dm.sql, dm.params), /media_admission_write_forbidden/);
  return { installed: avatar.url, stage: "published" };
});

await proof.check("upload stage lifetime: an open admission keeps its stage through an expired-claim pass; release publishes it; refusal returns it to cleanup", async () => {
  const mk = async (i) => {
    const o = await F.seedObject(c, { ownerId: A, key: `users/9301/avatar-${i}.png`, mime: "image/png" });
    await c.query(`UPDATE media_upload_stages SET expires_at = now() - interval '1 hour' WHERE object_id=$1`, [o.id]);
    const r = slotRow("user_profile", A, `c${i}`.padEnd(64, "0"), A, { table: "user_profiles", key: { user_id: A }, column: "profile_picture", value: o.url },
      [{ objectId: o.id, sha256: o.sha256, mime: "image/png", class: "image" }]);
    return { o, adm: await one(r.sql, r.params) };
  };
  const stageOf = async (o) => (await one(`SELECT status FROM media_upload_stages WHERE object_id=$1`, [o.id])).status;
  const pass = async () => (await c.query(`SELECT object_key FROM claim_expired_media_uploads_v1(20)`)).rows.map((x) => x.object_key);
  // Kept while open (awaiting_review), then published by release.
  const kept = await mk(1);
  // An unrelated expired stage is still cleaned in the same pass (no starvation, normal rule).
  const loose = await F.seedObject(c, { ownerId: A, key: "users/9301/abandoned.png", mime: "image/png" });
  await c.query(`UPDATE media_upload_stages SET expires_at = now() - interval '2 hours' WHERE object_id=$1`, [loose.id]);
  const first = await pass();
  assert.ok(!first.includes(kept.o.key), "open admission's stage not claimed");
  assert.ok(first.includes(loose.key), "an unreferenced expired stage is claimed as before");
  assert.equal(await stageOf(kept.o), "stored");
  const released = await human("mod", kept.adm, "clear");
  assert.equal(released.outcome, "released");
  assert.equal(await stageOf(kept.o), "published");
  assert.ok(!(await pass()).includes(kept.o.key));
  // Refused: back under the normal rule, claimable for cleanup on the next pass.
  const refused = await mk(2);
  assert.ok(!(await pass()).includes(refused.o.key));
  await human("mod", refused.adm, "refuse");
  assert.ok((await pass()).includes(refused.o.key), "refused admission's stage is claimed for cleanup");
  assert.equal(await stageOf(refused.o), "cleanup");
  return { kept: "stored -> published", refused: "cleanup", unrelated: "cleanup" };
});

await c.end();
await proof.finish();
