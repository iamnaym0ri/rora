// PLATFORM-SWEEP 20 (CS-6 item 2 gap G2, PS-SAFE-API-912): a MESSAGE whose media check could not be completed
// after the automatic retries ends as admission 'failed': never delivered, no bytes, no inbox event, no person's
// queue, not a moderation outcome. Runs the LIVE writers and guards (captured read-only on 2026-10-31,
// tests/fixtures/cs6ScreeningFailedLive-2026-10-31.sql) on a disposable PostgreSQL 17: before 20, after 20,
// after its rollback. Synthetic rows only.
//
//   S0 the disposable functions are md5-identical to production
//   S1 before 20 (the gap): both writers put an exhausted message scan in a person's queue
//   S2 20 refuses a drifted writer and changes nothing; it applies; a re-run changes nothing
//   S3 the job writer's last attempt: Main DM, Verse DM and Verse chat end failed (state, subject, envelope,
//      job, one event); not the last attempt retries as before
//   S4 the decision writer: hold_review with decision.exhausted ends failed; without the flag, with a policy
//      code, with a child-safety signal or a reason the writer chose itself, it is held for a person as before
//   S5 child-safety restricted messages, posts and slot subjects are never ended as failed
//   S6 failed stays hidden: no visible state, no inbox event, no Channel Hub bytes, no human decision
//   S7 catalog: the constraint, SECURITY DEFINER, EXECUTE for service_role and the worker only; D-066: the
//      worker's runtime identity ends a message as failed through the job writer
//   S8 rollback restores every live md5 exactly; with a failed row the constraint keeps 'failed' (no row is
//      rewritten); without one it returns to the six states; re-apply works
//   S9 review R4: a text-policy quarantine or removal on the subject is never ended as failed (both writers);
//      it stays with a person, whose hold and refuse decisions still apply
//
//   node tests/cs6ScreeningFailed.pgproof.mjs [--image=postgres:17] [--out=/abs/receipt.json]
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const fixture = read("./fixtures/cs6ScreeningFailedLive-2026-10-31.sql");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_20_screening_failed.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_20_screening_failed.rollback.sql");
const migration19 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_19_owner_held_media.sql");
const LIVE_MD5 = Object.fromEntries([...fixture.matchAll(/^--\s+(\S+\(.*?\)) md5 ([0-9a-f]{32})$/gm)].map((m) => [m[1], m[2]]));
const PATCHED = ["media_safety_fail_job_v1(bigint,text,integer,text,integer,integer)",
  "media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)", "media_safety_release_guard_v1()",
  "media_safety_held_target_v1()", "get_channel_hub_attachment_access_target(uuid,uuid)",
  "media_safety_human_decision_v1(uuid,uuid,uuid,text,text,text[],boolean,text,text)"];
const NEW_FN = "media_safety_fail_message_admission_v1(uuid,bigint,text,integer,text)";

const db = await startDisposablePostgres("cs6-g2", { dataTmpfsMb: 96, image: opts.image || "postgres:17" });
const c = new pg.Client({ connectionString: db.connectionString });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];
const errorOf = (promise) => promise.then(() => null, (error) => error);
const md5Of = async (sig) => (await one(`SELECT md5(pg_get_functiondef('public.${sig}'::regprocedure)) AS m`)).m;
const exists = async (sig) => (await one("SELECT to_regprocedure($1) IS NOT NULL AS e", [`public.${sig}`])).e;
const constraintHasFailed = async () => (await one(`SELECT pg_get_constraintdef(oid) d FROM pg_constraint
  WHERE conrelid='public.media_admissions'::regclass AND conname='media_admissions_state_check'`)).d.includes("'failed'");

const WORKER = "media-worker:proof", OWNER = 30, POLICY = randomUUID(), ROOT = randomUUID(), SESSION = randomUUID();
const SHA = "c".repeat(64);
let seq = 0;
const nextRev = () => (++seq).toString(16).padStart(64, "0");

// One held message (or a non-message subject) with its admission, state row and claimable job, shaped as the
// live hold leaves them (MEDIA_SAFETY 04: soft_hidden + pending_review, the admission marker, visible_at NULL).
async function held(kind, { restricted = false } = {}) {
  const revision = nextRev();
  let subjectType, subjectId;
  await c.query("BEGIN");
  await c.query("SELECT set_config('rora.media_safety_writer', 'hold', true)");
  if (kind === "main") { subjectType = "main_dm_message"; subjectId = String(5000 + seq); await c.query("INSERT INTO main_messages(id, thread_id, sender_id, meta) VALUES ($1, 77, $2, '{}')", [subjectId, OWNER]); }
  else if (kind === "verse_dm") { subjectType = "verse_dm_message"; subjectId = randomUUID(); await c.query("INSERT INTO dm_messages(id, thread_id, sender_subaccount_id) VALUES ($1, '55555555-0000-4000-8000-000000000001', 900)", [subjectId]); }
  else if (kind === "chat") { subjectType = "verse_chat_message"; subjectId = randomUUID(); await c.query("INSERT INTO verse_chat_messages(id, verse_type, channel_key, sender_subaccount_id, room_id, channel_id) VALUES ($1, 'aesthetic_club', NULL, 900, 61, 71)", [subjectId]); }
  else if (kind === "post") { subjectType = "post"; subjectId = String(7000 + seq); }
  else { subjectType = "verse_resource"; subjectId = randomUUID(); }
  const a = await one(`INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state, origin, required_capabilities, objects)
    VALUES ($1, $2, $3, $4, 'checking', 'db_default', '{suitability.image}', $5) RETURNING id::text`,
  [subjectType, subjectId, revision, OWNER, JSON.stringify([{ sha256: SHA, mime: "image/png", class: "image" }])]);
  const marker = { admissionId: a.id, state: "checking", revision };
  if (kind === "main") await c.query("UPDATE main_messages SET meta = jsonb_build_object('mediaAdmission', $2::jsonb) WHERE id = $1", [subjectId, JSON.stringify(marker)]);
  if (kind === "verse_dm") await c.query("UPDATE dm_messages SET media_admission = $2 WHERE id = $1", [subjectId, JSON.stringify(marker)]);
  if (kind === "chat") await c.query("UPDATE verse_chat_messages SET media_admission = $2 WHERE id = $1", [subjectId, JSON.stringify(marker)]);
  if (kind !== "slot") {
    await c.query(`INSERT INTO moderation_subject_state (subject_type, subject_id, origin_architecture, owner_user_id, visibility_state, decision_state, reason_codes, metadata)
      VALUES ($1, $2, 'main', $3, 'soft_hidden', 'pending_review', '[]', jsonb_build_object('admission', $4::jsonb))`, [subjectType, subjectId, OWNER, JSON.stringify(marker)]);
  }
  await c.query("COMMIT");
  if (restricted) await c.query("INSERT INTO child_safety_cases(subject_type, subject_id, state) VALUES ($1, $2, 'open')", [subjectType, subjectId]);
  return { subjectType, subjectId, admissionId: a.id, revision };
}
async function claim(subject, attempts) {
  return one(`UPDATE moderation_media_jobs SET status='claimed', claimed_by=$2, claimed_at=now(), attempts=$3
    WHERE admission_id=$1 RETURNING id::int, attempts`, [subject.admissionId, WORKER, attempts]);
}
const failJob = async (subject, attempts, client = c) => {
  const job = await claim(subject, attempts);
  return (await client.query("SELECT media_safety_fail_job_v1($1, $2, $3, 'provider_failure', 120, 8) o", [job.id, WORKER, job.attempts])).rows[0].o;
};
function exhaustedResult(subject, job, { exhausted = true, decisionCodes = ["screening_unavailable"], suitabilityCodes = [],
  childSafety = { status: "not_screened", restrictedReview: false, caseReference: null } } = {}) {
  return {
    schema: "rora.media-safety.v1",
    subject: { type: subject.subjectType, id: subject.subjectId, revision: subject.revision },
    objects: [{ sha256: SHA, mime: "image/png", class: "image" }],
    policy: { versionId: POLICY, version: "1.1.0", mappingVersion: "sfw-2026-10-06.1", required: ["suitability.image"] },
    capabilities: { "suitability.image": { status: "failed", error: { kind: "transient" } } },
    suitability: { verdict: "review", reasonCodes: suitabilityCodes },
    childSafety,
    decision: { action: "hold_review", complete: false, writer: "system:media-worker", jobId: job.id, reasonCodes: decisionCodes,
      ...(exhausted ? { exhausted: true } : {}) },
  };
}
const apply = async (subject, options = {}) => {
  const job = await claim(subject, 8);
  return (await c.query("SELECT media_safety_apply_automated_decision_v1($1, $2, $3, $4::uuid, $5, $6::uuid, $7::jsonb) o",
    [job.id, WORKER, job.attempts, subject.admissionId, subject.revision, POLICY, JSON.stringify(exhaustedResult(subject, job, options))])).rows[0].o;
};
const view = async (s) => one(`SELECT a.state, a.hold_reason, st.visibility_state, st.decision_state, st.reason_codes, st.actioned_by,
    st.metadata->'admission'->>'state' marker, (SELECT status FROM moderation_media_jobs j WHERE j.admission_id = a.id) job
  FROM media_admissions a LEFT JOIN moderation_subject_state st ON st.subject_type=a.subject_type AND st.subject_id=a.subject_id
  WHERE a.id = $1::uuid`, [s.admissionId]);
const envelope = async (s) => (await one(s.subjectType === "main_dm_message" ? "SELECT meta->'mediaAdmission'->>'state' s FROM main_messages WHERE id=$1::bigint"
  : s.subjectType === "verse_dm_message" ? "SELECT media_admission->>'state' s FROM dm_messages WHERE id=$1::uuid"
    : "SELECT media_admission->>'state' s FROM verse_chat_messages WHERE id=$1::uuid", [s.subjectId])).s;
const events = async (s) => (await c.query("SELECT event_type, new_state->>'admissionState' st, reason_codes FROM moderation_events WHERE subject_type=$1 AND subject_id=$2 ORDER BY created_at",
  [s.subjectType, s.subjectId])).rows;
const heldForPerson = (v) => v.state === "awaiting_review" && ["pending_review", "flagged"].includes(v.decision_state) && v.visibility_state !== "visible";
function assertFailed(v, label) {
  assert.equal(v.state, "failed", label);
  assert.equal(v.hold_reason, "screening_unavailable", label);
  if (v.visibility_state !== null) {
    assert.equal(v.visibility_state, "soft_hidden", `${label}: still hidden`);
    assert.equal(v.decision_state, "clean", `${label}: out of every queue, not a moderation outcome`);
    assert.deepEqual(v.reason_codes, ["screening_unavailable"], label);
    assert.equal(v.marker, "failed", label);
  }
}

try {
  await c.connect();
  await c.query(fixture);
  await c.query(`INSERT INTO moderation_policy_versions (id, version, policy_config, is_active, activated_at) VALUES ($1, '1.1.0', '{}', true, now());
    INSERT INTO dm_threads(id, verse_type) VALUES ('55555555-0000-4000-8000-000000000001', 'aesthetic_club');
    INSERT INTO privileged_accounts(id, tier, status) VALUES ($2, 'root', 'active');
    INSERT INTO privileged_sessions(id, account_id, expires_at) VALUES ($3, $2, now() + interval '1 hour');`.replaceAll("$1", `'${POLICY}'`).replaceAll("$2", `'${ROOT}'`).replaceAll("$3", `'${SESSION}'`));

  await check("S0 the disposable functions are md5-identical to production (31 Oct capture)", async () => {
    assert.equal(Object.keys(LIVE_MD5).length, 12);
    for (const [sig, md5] of Object.entries(LIVE_MD5)) assert.equal(await md5Of(sig), md5, sig);
  });

  await check("S1 before 20 (the gap): both writers put an exhausted message scan in a person's queue", async () => {
    const viaJob = await held("main");
    assert.equal((await failJob(viaJob, 8)).outcome, "held_for_review");
    assert.ok(heldForPerson(await view(viaJob)), "job writer: awaiting_review, pending_review");
    const viaDecision = await held("main");
    assert.equal((await apply(viaDecision)).outcome, "held_for_review");
    const v = await view(viaDecision);
    assert.ok(heldForPerson(v) && v.visibility_state === "quarantined", "decision writer: quarantined for a person");
    assert.equal(await constraintHasFailed(), false);
  });

  await check("S2 20 refuses a drifted writer and changes nothing; it applies; a re-run changes nothing", async () => {
    const sig = PATCHED[0];
    const def = (await one(`SELECT pg_get_functiondef('public.${sig}'::regprocedure) d`)).d;
    await c.query(def.replace("DECLARE j public.moderation_media_jobs;", "DECLARE /* drift */ j public.moderation_media_jobs;"));
    const refused = await errorOf(c.query(migration));
    await c.query("ROLLBACK").catch(() => {});
    assert.match(refused?.message || "", /PS-SWEEP 20 refused: public\.media_safety_fail_job_v1.* md5 is [0-9a-f]{32} \(expected 9d26afac03429da9431b0f73ada1ba70\)/);
    assert.equal(await exists(NEW_FN), false, "the new writer was rolled back with it");
    assert.equal(await constraintHasFailed(), false, "the constraint was rolled back with it");
    await c.query(def);
    assert.equal(await md5Of(sig), LIVE_MD5[sig]);
    await c.query(migration);
    const patched = {};
    for (const s of PATCHED) { patched[s] = await md5Of(s); assert.notEqual(patched[s], LIVE_MD5[s], s); }
    await c.query(migration);
    for (const s of PATCHED) assert.equal(await md5Of(s), patched[s], `${s}: second run changed nothing`);
    assert.equal(await constraintHasFailed(), true);
    cells.patched = patched;
    for (const [s, m] of Object.entries(patched)) process.stdout.write(`     patched ${s} md5 ${m}\n`);
  });

  await check("S3 the job writer's last attempt: Main DM, Verse DM and Verse chat end failed; earlier attempts retry as before", async () => {
    for (const kind of ["main", "verse_dm", "chat"]) {
      const s = await held(kind);
      const early = await failJob(s, 3);
      assert.equal(early.outcome, "retry_scheduled", `${kind}: attempt 3 of 8 retries`);
      assert.equal((await view(s)).state, "checking");
      const last = await failJob(s, 8);
      assert.deepEqual(last, { outcome: "screening_failed", admissionId: s.admissionId, reason: "screening_unavailable" }, kind);
      const v = await view(s);
      assertFailed(v, kind);
      assert.equal(v.job, "failed", `${kind}: the job is closed`);
      assert.equal(await envelope(s), "failed", `${kind}: the message envelope says failed`);
      assert.deepEqual(await events(s), [{ event_type: "auto_flagged", st: "failed", reason_codes: ["screening_unavailable"] }], kind);
    }
  });

  await check("S4 the decision writer: an exhausted hold ends failed; every other hold goes to a person as before", async () => {
    for (const kind of ["main", "verse_dm", "chat"]) {
      const s = await held(kind);
      assert.equal((await apply(s)).outcome, "screening_failed", kind);
      const v = await view(s);
      assertFailed(v, kind);
      assert.equal(v.job, "done");
      assert.equal(await envelope(s), "failed");
    }
    const s = await held("main");
    assert.equal((await apply(s, { decisionCodes: ["required_capability_unavailable", "screening_unavailable"] })).outcome, "screening_failed", "both operational codes");
    const heldCases = {
      noFlag: { exhausted: false },
      policyCode: { decisionCodes: ["adult_policy_violation"], suitabilityCodes: ["adult_policy_violation"] },
      mixedCode: { decisionCodes: ["screening_unavailable", "adult_policy_violation"] },
      suitabilityCode: { suitabilityCodes: ["adult_policy_violation"] },
      suspicion: { childSafety: { status: "suspicion", restrictedReview: true, caseReference: null } },
      restrictedReview: { childSafety: { status: "not_screened", restrictedReview: true, caseReference: null } },
      emptyCodes: { decisionCodes: [] },
    };
    for (const [name, options] of Object.entries(heldCases)) {
      const h = await held("main");
      const outcome = await apply(h, options);
      assert.equal(outcome.outcome, "held_for_review", name);
      assert.ok(heldForPerson(await view(h)), `${name}: held for a person`);
    }
  });

  await check("S5 child-safety restricted messages, posts and slot subjects are never ended as failed", async () => {
    const r1 = await held("main", { restricted: true });
    assert.equal((await failJob(r1, 8)).outcome, "held_for_review", "restricted, job writer");
    assert.equal((await view(r1)).state, "awaiting_review");
    const r2 = await held("chat", { restricted: true });
    assert.notEqual((await apply(r2)).outcome, "screening_failed", "restricted, decision writer");
    assert.notEqual((await view(r2)).state, "failed");
    const restrictedCode = await held("main");
    await c.query("UPDATE moderation_subject_state SET reason_codes='[\"csam_uncertain\"]' WHERE subject_type=$1 AND subject_id=$2", [restrictedCode.subjectType, restrictedCode.subjectId]);
    assert.equal((await failJob(restrictedCode, 8)).outcome, "held_for_review", "a restricted code on the subject");
    for (const kind of ["post", "slot"]) {
      const s = await held(kind);
      assert.equal((await failJob(s, 8)).outcome, "held_for_review", `${kind}: job writer`);
      const t = await held(kind);
      assert.notEqual((await apply(t)).outcome, "screening_failed", `${kind}: decision writer`);
      assert.notEqual((await view(t)).state, "failed");
    }
    const direct = await held("post");
    assert.equal((await one("SELECT media_safety_fail_message_admission_v1($1::uuid, 1, 'x', 8, 'x') o", [direct.admissionId])).o.outcome, "stale",
      "the writer itself refuses a non-message admission");
    const directRestricted = await held("verse_dm", { restricted: true });
    const raised = await errorOf(c.query("SELECT media_safety_fail_message_admission_v1($1::uuid, 1, 'x', 8, 'x')", [directRestricted.admissionId]));
    assert.match(raised?.message || "", /screening_failure_restricted/);
  });

  await check("S6 failed stays hidden: no visible state, no inbox event, no Channel Hub bytes, no human decision", async () => {
    const s = await held("main");
    await failJob(s, 8);
    const visible = await errorOf(c.query("UPDATE moderation_subject_state SET visibility_state='visible' WHERE subject_type=$1 AND subject_id=$2", [s.subjectType, s.subjectId]));
    assert.equal(visible?.code, "RMS01", "the release guard refuses");
    await c.query("INSERT INTO inbox_events(user_id, target_type, target_id) VALUES (31, 'main_message', $1)", [s.subjectId]);
    assert.equal((await one("SELECT count(*)::int n FROM inbox_events WHERE target_id=$1", [s.subjectId])).n, 0, "the inbox event is dropped");
    for (const decision of ["clear", "hold", "refuse"]) {
      const conflict = await errorOf(c.query("SELECT media_safety_human_decision_v1($1::uuid, $2::uuid, $3::uuid, $4, $5)",
        [s.admissionId, ROOT, SESSION, decision, s.revision]));
      assert.match(conflict?.message || "", /review_conflict/, decision);
    }
    assert.equal((await view(s)).state, "failed", "still failed");
    const hub = await held("chat");
    const stage = randomUUID(), attachment = randomUUID();
    await c.query(`INSERT INTO channel_hub_attachment_stages(id, actor_user_id, verse_id, room_id, channel_id, sender_subaccount_id, storage_bucket, storage_object_key, status, committed_message_id)
      VALUES ($1, ${OWNER}, 140, 61, 71, 900, 'channel-hub-private', 'hub.png', 'committed', $2);
      `.replace("$1", `'${stage}'`).replace("$2", `'${hub.subjectId}'`));
    await c.query("INSERT INTO channel_hub_message_attachments(id, message_id, stage_id, ordinal) VALUES ($1, $2, $3, 0)", [attachment, hub.subjectId, stage]);
    await c.query(`INSERT INTO channel_hub_send_receipts(actor_user_id, verse_id, message_id, room_id, channel_id, sender_subaccount_id, attachment_stage_id)
      VALUES (${OWNER}, 140, $1, 61, 71, 900, $2)`, [hub.subjectId, stage]);
    const target = () => one("SELECT count(*)::int n FROM get_channel_hub_attachment_access_target($1, $2)", [hub.subjectId, attachment]);
    await failJob(hub, 8);
    assert.equal((await target()).n, 0, "no bytes for a failed hub message");
    await c.query("BEGIN; SELECT set_config('rora.media_safety_writer', 'decision', true)");
    await c.query("UPDATE media_admissions SET state='released', released_at=now() WHERE id=$1", [hub.admissionId]);
    await c.query("COMMIT");
    assert.equal((await target()).n, 1, "control: the same attachment once released");
    assert.match(migration19, /ma\.state IN \('checking','awaiting_review','refused','failed'\)/, "19's v2 lists failed");
  });

  await check("S7 catalog: the constraint, SECURITY DEFINER, EXECUTE for service_role and the worker only; D-066 through the worker identity", async () => {
    const fn = await one(`SELECT p.prosecdef, has_function_privilege('service_role', p.oid, 'EXECUTE') sr, has_function_privilege('rora_media_worker', p.oid, 'EXECUTE') worker,
        has_function_privilege('anon', p.oid, 'EXECUTE') anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth
      FROM pg_proc p WHERE p.oid = $1::regprocedure`, [`public.${NEW_FN}`]);
    assert.deepEqual(fn, { prosecdef: true, sr: true, worker: true, anon: false, auth: false });
    for (const s of PATCHED) {
      const row = await one("SELECT p.prosecdef FROM pg_proc p WHERE p.oid = $1::regprocedure", [`public.${s}`]);
      assert.equal(row.prosecdef, true, s);
    }
    const s = await held("verse_dm");
    const job = await claim(s, 8);
    const w = new pg.Client({ connectionString: db.connectionString });
    await w.connect();
    try {
      await w.query("SET ROLE rora_media_worker");
      const o = (await w.query("SELECT media_safety_fail_job_v1($1, $2, $3, 'provider_failure', 120, 8) o", [job.id, WORKER, job.attempts])).rows[0].o;
      assert.equal(o.outcome, "screening_failed");
      const denied = await errorOf(w.query("SELECT count(*) FROM media_admissions"));
      assert.match(denied?.message || "", /permission denied/, "the worker reads no table directly");
    } finally { await w.end(); }
    assertFailed(await view(s), "worker identity");
  });

  await check("S9 review R4: a separate text-policy quarantine or removal is never ended as failed; both writers leave it with a person, whose decisions still apply", async () => {
    const shapes = { quarantine: ["quarantined", "pending_review", ["adult_policy_violation"]], removal: ["removed", "actioned", ["targeted_harassment"]] };
    for (const [name, [visibility, decision, codes]] of Object.entries(shapes)) {
      for (const writer of ["job", "decision"]) {
        const s = await held("main");
        // The state moderateAdmissionHeldMessage writes for a non-clean text verdict on an admission-held message.
        await c.query(`UPDATE moderation_subject_state SET visibility_state=$3, decision_state=$4, reason_codes=$5,
          metadata = metadata || jsonb_build_object('admissionTextEscalatedAt', now()) WHERE subject_type=$1 AND subject_id=$2`,
        [s.subjectType, s.subjectId, visibility, decision, JSON.stringify(codes)]);
        assert.equal((await one("SELECT media_safety_pure_operational_hold_v1($1::uuid) p", [s.admissionId])).p, false, `${name} is not a pure hold`);
        const outcome = writer === "job" ? await failJob(s, 8) : await apply(s);
        assert.equal(outcome.outcome, "held_for_review", `${name} via the ${writer} writer`);
        const v = await view(s);
        assert.equal(v.state, "awaiting_review", `${name} ${writer}: the held-media queue lists it`);
        assert.deepEqual(v.reason_codes.filter((x) => codes.includes(x)), codes, `${name} ${writer}: the policy reason stands`);
        for (const action of ["hold", "refuse"]) {
          const err = await errorOf(c.query("SELECT media_safety_human_decision_v1($1::uuid, $2::uuid, $3::uuid, $4, $5)", [s.admissionId, ROOT, SESSION, action, s.revision]));
          assert.equal(err, null, `${name} ${writer}: a person can still ${action} it`);
        }
        assert.equal((await view(s)).state, "refused");
      }
    }
    const direct = await held("verse_dm");
    await c.query("UPDATE moderation_subject_state SET metadata = metadata || jsonb_build_object('admissionTextEscalatedAt', now()) WHERE subject_type=$1 AND subject_id=$2", [direct.subjectType, direct.subjectId]);
    const raised = await errorOf(c.query("SELECT media_safety_fail_message_admission_v1($1::uuid, 1, 'x', 8, 'x')", [direct.admissionId]));
    assert.match(raised?.message || "", /screening_failure_policy_hold/, "the writer itself refuses a non-pure hold");
    const pure = await held("chat");
    assert.equal((await one("SELECT media_safety_pure_operational_hold_v1($1::uuid) p", [pure.admissionId])).p, true, "the admission's own hold is pure");
  });

  await check("S8 rollback restores every live md5; with a failed row the constraint keeps 'failed'; without, the six states; re-apply works", async () => {
    const failedRows = (await one("SELECT count(*)::int n FROM media_admissions WHERE state='failed'")).n;
    assert.ok(failedRows > 0);
    const notices = [];
    c.on("notice", (n) => notices.push(n.message));
    await c.query(rollback);
    for (const s of PATCHED) assert.equal(await md5Of(s), LIVE_MD5[s], s);
    assert.equal(await exists(NEW_FN), false);
    assert.equal(await constraintHasFailed(), true, "kept: failed rows exist");
    assert.ok(notices.some((m) => m.includes(`${failedRows} admission(s) are failed`)), "the rollback says so");
    assert.equal((await one("SELECT count(*)::int n FROM media_admissions WHERE state='failed'")).n, failedRows, "no row rewritten");
    // Proof data only: remove the synthetic failed rows, then the constraint returns to the six live states.
    await c.query("BEGIN; SELECT set_config('rora.media_safety_writer', 'decision', true)");
    await c.query("DELETE FROM media_admissions WHERE state='failed'");
    await c.query("COMMIT");
    await c.query(rollback);
    assert.equal(await constraintHasFailed(), false);
    await c.query(migration);
    for (const s of PATCHED) assert.equal(await md5Of(s), cells.patched[s], `${s}: re-applied`);
  });

  process.stdout.write(`\n${cells.length}/${cells.length} checks passed (disposable PostgreSQL ${(await one("SHOW server_version")).server_version})\n`);
  if (opts.out) writeFileSync(opts.out, JSON.stringify({ checks: [...cells], patched: cells.patched, live: LIVE_MD5 }, null, 2) + "\n");
} finally {
  await c.end().catch(() => {});
  await db.stop();
}
