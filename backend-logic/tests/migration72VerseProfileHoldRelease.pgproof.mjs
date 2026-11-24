// REFINEMENT #2714: migration 72 on a disposable PostgreSQL 17 with the live schema of the tables it touches
// (tests/fixtures/migration69Schema.sql, the live dump migrations 69 and 71 were proved on) plus the two id columns it
// reads from verse_sub_accounts and user_profiles. It releases exactly the two holds the coordinator named (#7: the
// internal-origin job with the persona's slots passed just before; #5: the orphan of a deleted account), each pinned to
// its hold instant, writes the portal clear's audit shape as the system, and leaves every near miss with its reason.
// More than two releasable rows aborts the whole migration. Fixture subject and owner ids are synthetic.
//   node tests/migration72VerseProfileHoldRelease.pgproof.mjs      (docker, image postgres:17)
import assert from "node:assert/strict";
import fs from "node:fs";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const SCHEMA = read("./fixtures/migration69Schema.sql");
const MIGRATION = read("../scripts/sql/PLATFORM_SWEEP_2026-11-24_72_release_remaining_verse_profile_holds.sql");
const VERIFY = read("../scripts/sql/PLATFORM_SWEEP_2026-11-24_72_release_remaining_verse_profile_holds.verify.sql");
const NOTE = "System error: profile check unavailable (legacy picture path); released with the owner's approval, 23 Nov";
const LEGACY = "https://legacyhost.supabase.co/storage/v1/object/public/pfp/a.jpg";
const GATEWAY = "http://rora-tail-gateway.railway.internal:8080/storage/v1/object/public/rora-media/b.jpg";
const H7 = "2026-11-23T19:18:09.970514Z";
const H5 = "2026-11-14T06:05:57.289120Z";
const REV = "a".repeat(64);
const RELEASE = { action: "release", writer: "system:media-worker", complete: true, reasonCodes: [] };

const db = await startDisposablePostgres("m72", { image: "postgres:17" });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const state = async (id) => (await db.query("SELECT visibility_state v, decision_state d, metadata FROM public.moderation_subject_state WHERE subject_type='verse_profile' AND subject_id=$1", [id])).rows[0];
const outcomes = (result) => {
  const rows = (Array.isArray(result) ? result : [result]).flatMap((r) => r.rows || []).filter((r) => "outcome" in r);
  return Object.fromEntries(rows.map((r) => [`${r.outcome}${r.detail ? `:${r.detail}` : ""}`, Number(r.n)]));
};
const count = async (sql) => (await db.query(sql)).rows[0].n;

// One held persona in the bug's shape at instant `at`, or with one part changed.
async function hold(id, { at = H7, owner = 4242, codes = ["screening_unavailable"], actionedBy = null, eventActor = "system", job = GATEWAY,
  persona = true, ownerRow = true, slots = [{ slot: "pfp", ago: 20, decision: RELEASE }, { slot: "banner", ago: 11, decision: RELEASE }] } = {}) {
  await db.query(`INSERT INTO public.moderation_subject_state(subject_type,subject_id,origin_architecture,owner_user_id,visibility_state,decision_state,
      reason_codes,actioned_by,created_at,updated_at)
    VALUES('verse_profile',$1,'verse',$2,'quarantined','pending_review',$3,$4,$5::timestamptz - interval '2 seconds',$5)`,
    [id, owner, JSON.stringify(codes), actionedBy, at]);
  await db.query(`INSERT INTO public.moderation_events(subject_type,subject_id,event_type,actor_type,new_state,reason_codes,created_at)
    VALUES('verse_profile',$1,'auto_quarantined',$2,'{"decision_state":"pending_review","visibility_state":"quarantined"}',$3,$4)`,
    [id, eventActor, JSON.stringify(codes), at]);
  if (job) {
    await db.query(`INSERT INTO public.moderation_media_jobs(subject_type,subject_id,media_url,media_type,user_id,status,attempts,result,created_at,updated_at)
      VALUES('verse_profile',$1,$2,'image',$3,'skipped',1,'{"action":"skipped","reason":"attachment_obsolete"}',$4::timestamptz - interval '2 seconds',$4::timestamptz - interval '900 milliseconds')`, [id, job.replace(/\.jpg$/, "-banner.jpg"), owner, at]);
    await db.query(`INSERT INTO public.moderation_media_jobs(subject_type,subject_id,media_url,media_type,user_id,status,attempts,result,created_at,updated_at)
      VALUES('verse_profile',$1,$2,'image',$3,'done',1,'{"legacy":{"action":"manual","scanned":1,"reasonCodes":["screening_unavailable"]}}',$4::timestamptz - interval '2 seconds',$4)`, [id, job, owner, at]);
  }
  for (const s of slots) {
    await db.query(`INSERT INTO public.media_admissions(subject_type,subject_id,revision,owner_user_id,state,assessment,admitted_at,decided_at,released_at,updated_at)
      VALUES('verse_profile',$1,$2,$3,$4,$5,$6::timestamptz - make_interval(secs => $7 + 1),
             $6::timestamptz - make_interval(secs => $7), CASE WHEN $4 = 'released' THEN $6::timestamptz - make_interval(secs => $7) END,
             $6::timestamptz - make_interval(secs => $7))`,
      [`${id}:${s.slot}`, REV, owner, s.state || "released", { decision: s.decision }, at, s.ago]);
  }
  if (persona) await db.query("INSERT INTO public.verse_sub_accounts(id,user_id) VALUES($1,$2)", [Number(id), owner]);
  if (ownerRow && owner != null) await db.query("INSERT INTO public.user_profiles(user_id) VALUES($1) ON CONFLICT DO NOTHING", [owner]);
}
const orphan = { at: H5, owner: null, job: null, persona: false, ownerRow: false, slots: [] };

try {
  await db.query(SCHEMA);
  await db.query("CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint); CREATE TABLE public.user_profiles (user_id integer PRIMARY KEY);");
  await hold("7001");                                                                    // #7 exactly
  await hold("5001", orphan);                                                            // #5 exactly
  await hold("7002", { slots: [{ slot: "pfp", ago: 20, decision: RELEASE }, { slot: "banner", ago: 11, state: "refused", decision: { action: "refuse", reasonCodes: ["nudity"] } }] });
  await hold("7003", { job: LEGACY });                                                   // #7's instant, legacy host
  await hold("7004", { slots: [{ slot: "pfp", ago: 20, decision: { ...RELEASE, reasonCodes: ["nudity"] } }] }); // a slot released with a code
  await hold("7005", { slots: [] });                                                     // no slot passed
  await hold("7006", { slots: [{ slot: "pfp", ago: 900, decision: RELEASE }] });         // slot passed, but 15 min before
  await hold("5002", { ...orphan, persona: true });                                      // #5's instant, persona still there
  await hold("5003", { ...orphan, owner: 4243, ownerRow: true });                        // #5's instant, owner account exists
  await hold("5004", { ...orphan, job: GATEWAY });                                       // #5's instant, a job exists
  await hold("9001", { at: "2026-11-23T19:20:00.000Z" });                                // #7's shape at another instant
  await hold("9002", { actionedBy: "00000000-0000-4000-8000-000000000001" });            // a person acted
  await hold("9003");                                                                    // child-safety case open
  await db.query(`INSERT INTO public.child_safety_cases(case_reference,subject_type,subject_id,state,origin)
    VALUES('RORA-00000000-0000-4000-8000-000000000003','verse_profile','9003','open','human_review')`);
  await hold("9004", { eventActor: "root" });                                            // latest event by a person
  await hold("9005", { codes: ["nudity"] });                                             // another cause
  await db.query(`INSERT INTO public.moderation_subject_state(subject_type,subject_id,origin_architecture,owner_user_id,visibility_state,decision_state,reason_codes,actioned_by)
    VALUES('verse_profile','9011','verse',28,'removed','actioned','["other"]','00000000-0000-4000-8000-000000000002')`); // removed by a person

  await check("the migration releases exactly #7 and #5 and leaves every near miss with its reason", async () => {
    assert.deepEqual(outcomes(await db.query(MIGRATION)), {
      released: 2, "left:a_person_acted": 1, "left:child_safety_case_open": 1, "left:history_differs": 1, "left:no_slot_admission_passed": 3,
      "left:not_a_pending_quarantine": 1, "left:not_named_by_the_coordinator": 1, "left:not_the_internal_origin_job": 1,
      "left:orphan_has_a_job": 1, "left:orphan_owner_exists": 1, "left:orphan_persona_exists": 1, "left:other_cause": 1,
      "left:slot_admission_not_clean": 1 });
  });
  await check("the two released personas are visible / clean with humanClearedAt; the others are untouched", async () => {
    for (const id of ["7001", "5001"]) {
      const r = await state(id);
      assert.deepEqual([r.v, r.d, Boolean(r.metadata.humanClearedAt), r.metadata.humanClearedBy], ["visible", "clean", true, null]);
    }
    for (const id of ["7002", "7003", "7004", "7005", "7006", "5002", "5003", "5004", "9001", "9002", "9003", "9004", "9005"]) {
      const r = await state(id); assert.deepEqual([id, r.v, r.d], [id, "quarantined", "pending_review"]);
    }
    assert.equal((await state("9011")).v, "removed");
  });
  await check("one system 'cleared' event and one system 'content_cleared' audit entry per release, with migrations 69/71's note", async () => {
    const ev = (await db.query("SELECT subject_id, actor_type, actor_id, previous_state, new_state, reason_codes FROM public.moderation_events WHERE event_type='cleared' ORDER BY subject_id")).rows;
    assert.deepEqual(ev, ["5001", "7001"].map((subject_id) => ({ subject_id, actor_type: "system", actor_id: null, reason_codes: [],
      previous_state: { visibility: "quarantined", decision: "pending_review", note: NOTE }, new_state: { visibility: "visible", decision: "clean", note: NOTE } })));
    const audit = (await db.query("SELECT actor_kind, actor_account_id, actor_tier, action_type, target_type, target_id, payload, step_up_verified, operation_id FROM public.privilege_audit_log ORDER BY target_id")).rows;
    assert.deepEqual(audit, ["5001", "7001"].map((id) => ({ actor_kind: "system", actor_account_id: null, actor_tier: null, action_type: "content_cleared",
      target_type: "content", target_id: `verse_profile:${id}`, step_up_verified: false, operation_id: "platform-sweep-migration-72",
      payload: { subjectType: "verse_profile", reasonCodes: [], note: NOTE,
        previousState: { visibility: "quarantined", decision: "pending_review", note: NOTE }, newState: { visibility: "visible", decision: "clean", note: NOTE } } })));
  });
  await check("a second run releases nothing and writes nothing", async () => {
    assert.equal(outcomes(await db.query(MIGRATION)).released, undefined);
    assert.equal(await count("SELECT count(*)::int n FROM public.privilege_audit_log"), 2);
    assert.equal(await count("SELECT count(*)::int n FROM public.moderation_events WHERE event_type='cleared'"), 2);
  });
  await check("the verify script runs read-only and reports the two releases and both named holds visible", async () => {
    await db.query("BEGIN READ ONLY");
    const rows = (await db.query(VERIFY)).flatMap((r) => r.rows);
    await db.query("COMMIT");
    const released = rows.find((r) => r.check === "released_rows");
    assert.deepEqual({ n: Number(released.n), ok: Number(released.visible_clean_marked) }, { n: 2, ok: 2 });
    const named = rows.filter((r) => r.check === "named_holds" && r.visibility_state === "visible" && r.marked);
    assert.deepEqual(named.map((r) => r.hold_at).sort(), ["2026-11-14T06:05:57.289", "2026-11-23T19:18:09.970"]);
  });
  await check("three releasable rows abort the whole migration: nothing is written", async () => {
    await hold("7101"); await hold("7102"); await hold("5101", orphan);
    await assert.rejects(db.query(MIGRATION), /would release 3 holds/);
    await db.query("ROLLBACK");
    for (const id of ["7101", "7102", "5101"]) assert.equal((await state(id)).v, "quarantined");
    assert.equal(await count("SELECT count(*)::int n FROM public.privilege_audit_log"), 2);
  });
  process.stdout.write(`\nmigration 72 pgproof: ${passed}/${passed} checks passed\n`);
} finally {
  db.stop();
}
