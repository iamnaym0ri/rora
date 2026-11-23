// REFINEMENT #2697: migration 69 on a disposable PostgreSQL 17 with the live schema of the six tables it touches
// (tests/fixtures/migration69Schema.sql: read-only schema dump, 23 Nov 2026, without FKs/triggers/policies).
// It releases exactly the holds the legacy-picture bug made, writes the portal clear's audit shape as the system, and
// leaves every other hold, counted with its reason. Fixture subject ids are synthetic.
//   node tests/migration69ProfileHoldRelease.pgproof.mjs      (docker, image postgres:17)
import assert from "node:assert/strict";
import fs from "node:fs";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const SCHEMA = read("./fixtures/migration69Schema.sql");
const MIGRATION = read("../scripts/sql/PLATFORM_SWEEP_2026-11-23_69_release_legacy_profile_holds.sql");
const VERIFY = read("../scripts/sql/PLATFORM_SWEEP_2026-11-23_69_release_legacy_profile_holds.verify.sql");
const NOTE = "System error: profile check unavailable (legacy picture path); released with the owner's approval, 23 Nov";
const LEGACY = "https://legacyhost.supabase.co/storage/v1/object/public/pfp/a.jpg";
const GATEWAY = "https://api.rorasocial.com/media/v1/o/x.jpg";

const db = await startDisposablePostgres("m69", { image: "postgres:17" });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const state = async (id) => (await db.query("SELECT visibility_state v, decision_state d, metadata FROM public.moderation_subject_state WHERE subject_type='user_profile' AND subject_id=$1", [id])).rows[0];
const outcomes = (result) => {
  const rows = (Array.isArray(result) ? result : [result]).flatMap((r) => r.rows || []).filter((r) => "outcome" in r);
  return Object.fromEntries(rows.map((r) => [`${r.outcome}${r.detail ? `:${r.detail}` : ""}`, Number(r.n)]));
};

// One held profile in the bug's exact shape, or with one part changed.
async function hold(id, { codes = ["screening_unavailable"], actionedBy = null, url = LEGACY, eventCodes = codes, eventActor = "system",
  jobResult = { legacy: { action: "manual", scanned: 1, reasonCodes: ["screening_unavailable"] } }, metadata = {} } = {}) {
  const at = "2026-11-22T21:14:56.610416Z";
  await db.query(`INSERT INTO public.moderation_subject_state(subject_type,subject_id,origin_architecture,owner_user_id,visibility_state,decision_state,
      reason_codes,actioned_by,created_at,updated_at,metadata)
    VALUES('user_profile',$1,'main',$2,'quarantined','pending_review',$3,$4,'2026-11-22T21:14:53.626925Z',$5,$6)`,
    [id, Number(id), JSON.stringify(codes), actionedBy, at, metadata]);
  await db.query(`INSERT INTO public.moderation_events(subject_type,subject_id,event_type,actor_type,new_state,reason_codes,created_at)
    VALUES('user_profile',$1,'auto_quarantined',$2,'{"decision_state":"pending_review","visibility_state":"quarantined"}',$3,$4)`,
    [id, eventActor, JSON.stringify(eventCodes), at]);
  await db.query(`INSERT INTO public.moderation_media_jobs(subject_type,subject_id,media_url,media_type,user_id,status,attempts,result,created_at,updated_at)
    VALUES('user_profile',$1,$2,'image',$3,'done',1,$4,'2026-11-22T21:14:53.678868Z',$5)`, [id, url, Number(id), jobResult, at]);
}

try {
  await db.query(SCHEMA);
  await hold("9001");                                                          // the bug, exactly
  await hold("9002", { actionedBy: "00000000-0000-4000-8000-000000000001" });  // a person acted
  await hold("9003", { codes: ["nudity"], eventCodes: ["nudity"] });           // another cause
  await hold("9004", { url: GATEWAY });                                        // screening_unavailable, not the legacy host
  await hold("9005");                                                          // the bug's shape, but a child-safety case is open
  await db.query(`INSERT INTO public.child_safety_cases(case_reference,subject_type,subject_id,state,origin)
    VALUES('RORA-00000000-0000-4000-8000-000000000005','user_profile','9005','open','human_review')`).catch(async (e) => {
    throw new Error(`fixture child_safety_cases insert: ${e.message}`); });
  await hold("9006", { eventActor: "root" });                                  // latest event by a person
  await db.query(`INSERT INTO public.moderation_subject_state(subject_type,subject_id,origin_architecture,visibility_state,decision_state)
    VALUES('user_profile','9007','main','visible','clean')`);                  // not held

  let first;
  await check("the migration releases only the bug's exact hold and leaves the other five, each with its reason", async () => {
    first = outcomes(await db.query(MIGRATION));
    assert.deepEqual(first, { released: 1, "left:a_person_acted": 1, "left:child_safety_case_open": 1, "left:history_differs": 1,
      "left:not_the_legacy_picture_path": 1, "left:other_cause": 1 });
  });
  await check("the released profile is visible / clean with humanClearedAt; the others are untouched", async () => {
    const r = await state("9001");
    assert.equal(r.v, "visible"); assert.equal(r.d, "clean"); assert.ok(r.metadata.humanClearedAt); assert.equal(r.metadata.humanClearedBy, null);
    for (const id of ["9002", "9003", "9004", "9005", "9006"]) assert.deepEqual([(await state(id)).v, (await state(id)).d], ["quarantined", "pending_review"]);
    assert.equal((await state("9007")).v, "visible");
  });
  await check("one system 'cleared' moderation event, with the owner-approved note in both states", async () => {
    const rows = (await db.query("SELECT subject_id, actor_type, actor_id, previous_state, new_state, reason_codes FROM public.moderation_events WHERE event_type='cleared'")).rows;
    assert.deepEqual(rows, [{ subject_id: "9001", actor_type: "system", actor_id: null, reason_codes: [],
      previous_state: { visibility: "quarantined", decision: "pending_review", note: NOTE }, new_state: { visibility: "visible", decision: "clean", note: NOTE } }]);
  });
  await check("one system 'content_cleared' audit entry in the portal's payload shape (the live actor-shape CHECK admits it)", async () => {
    const rows = (await db.query("SELECT actor_kind, actor_account_id, actor_tier, action_type, target_type, target_id, payload, step_up_verified, operation_id FROM public.privilege_audit_log")).rows;
    assert.deepEqual(rows, [{ actor_kind: "system", actor_account_id: null, actor_tier: null, action_type: "content_cleared", target_type: "content",
      target_id: "user_profile:9001", step_up_verified: false, operation_id: "platform-sweep-migration-69",
      payload: { subjectType: "user_profile", reasonCodes: [], note: NOTE,
        previousState: { visibility: "quarantined", decision: "pending_review", note: NOTE }, newState: { visibility: "visible", decision: "clean", note: NOTE } } }]);
  });
  await check("a second run releases nothing and writes nothing", async () => {
    const again = outcomes(await db.query(MIGRATION));
    assert.equal(again.released, undefined);
    assert.equal((await db.query("SELECT count(*)::int n FROM public.privilege_audit_log")).rows[0].n, 1);
    assert.equal((await db.query("SELECT count(*)::int n FROM public.moderation_events WHERE event_type='cleared'")).rows[0].n, 1);
  });
  await check("the verify script runs read-only and reports the one release", async () => {
    await db.query("BEGIN READ ONLY");
    const results = await db.query(VERIFY);
    await db.query("COMMIT");
    const released = results.flatMap((r) => r.rows).find((r) => r.check === "released_rows");
    assert.deepEqual({ n: Number(released.n), ok: Number(released.visible_clean_marked) }, { n: 1, ok: 1 });
  });
  process.stdout.write(`\nmigration 69 pgproof: ${passed}/${passed} checks passed\n`);
} finally {
  db.stop();
}
