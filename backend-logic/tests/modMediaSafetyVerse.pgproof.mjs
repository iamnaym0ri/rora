/**
 * MOD media-safety rehearsal on the REAL migrations (01..14) over production's
 * schema in a disposable Supabase Postgres (tests/helpers/mediaSafetySchema.mjs).
 * Proves the MOD workstream's code agrees with the database it ships against:
 *
 *   - a Verse DM / Verse chat insert with media is held at insert; the hold
 *     marker is what admissionMarkerOf() reads; visible_at is NULL;
 *   - the Verse unread/latest predicates (visible_at IS NOT NULL / > mark)
 *     exclude the held row, agreeing with dm_thread_unread_counts_v1;
 *   - decideHeldAdmission() calls media_safety_human_decision_v1 with the
 *     real parameter names; a clear releases; the restricted path works only
 *     for a safety operator; refusals map to typed errors;
 *   - a direct visible write is refused with RMS01 and maps to a typed error;
 *   - every slot pending_target shape MOD writes (Verse persona picture, board
 *     cover, Verse visual, Resource) is installed by media_safety_install_slot_v1;
 *   - a held Resource (`removed` + pending marker) satisfies the existing CHECK
 *     and is withheld by authorize_public_resource_media until release;
 *   - the reporting store's parameter names match migration 13's functions;
 *   - FINDING: service_role (the API's PostgREST identity) cannot INSERT a slot
 *     admission (the table grants it SELECT only).
 *
 *   SUPABASE_URL=http://pg.invalid SUPABASE_SERVICE_ROLE_KEY=not-a-key REDIS_URL= \
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/modMediaSafetyVerse.pgproof.mjs [--out=/abs/receipt.json]
 */
import { randomUUID } from "node:crypto";

process.env.SUPABASE_URL ||= "http://pg.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-key";

const { openProof, assert, asApiRole, rejects } = await import("./helpers/mediaSafetySchemaProof.mjs");
const F = await import("./helpers/mediaSafetySchemaFixtures.mjs");
const { decideHeldAdmission, admissionMarkerOf, HUMAN_DECISIONS } = await import("../moderationArch/mediaSafety/humanAdmissionDecision.js");
const { mapAdmissionGuardError } = await import("../moderationArch/moderation/repository.js");
const { buildMediaAdmission } = await import("../shared/mediaAdmission.js");
const { verseProfileSlotTarget } = await import("../verseArch/services/verseProfileMediaAdmission.js");
const { boardCoverTarget, verseVisualTarget } = await import("../verseArch/services/verseSlotMediaAdmission.js");
const { resourceReleaseTarget, pendingResourceMarker, isResourcePendingAdmission } = await import("../verseArch/resources/resourceMediaAdmission.js");
const { createSupabaseReportingStore } = await import("../moderationArch/childSafety/childSafetyReportingService.js");

const proof = await openProof("mod-verse");
const { env } = proof;
const DB = await env.clone("ms_mod_verse");
const c = await env.client(DB);
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];

/** A PostgREST-shaped `db.rpc` over pg, with named arguments (so a wrong parameter name fails here). */
const rpcDb = {
  async rpc(name, params) {
    const keys = Object.keys(params);
    const args = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
    const values = keys.map((k) => (params[k] && typeof params[k] === "object" && !Array.isArray(params[k]) ? JSON.stringify(params[k]) : params[k]));
    try {
      const r = await c.query(`SELECT to_jsonb(x) AS r FROM public.${name}(${args}) x`, values);
      return { data: r.rows[0]?.r ?? null, error: null };
    } catch (error) {
      return { data: null, error: { code: error.code, message: error.message } };
    }
  },
};

const A = 9701, B = 9702, VERSE = 970100, THREAD = randomUUID();
F.applyMigrations(env, DB, F.MIGRATIONS);
await F.seedBucket(c);
await F.seedPeople(c, [A, B]);
const { verseType, subs } = await F.seedVerse(c, { userIds: [A, B], verseType: "ms_mod", subaccountBase: 7_970_000 });
await F.seedDmThread(c, { threadId: THREAD, verseType, subaccountIds: [subs[A], subs[B]] });
const accounts = {};
for (const tier of ["mod", "admin"]) {
  const acc = await one(`INSERT INTO privileged_accounts (username, password_hash, totp_secret, tier) VALUES ($1,'x','x',$2) RETURNING id`, [`ms-mod-${tier}`, tier]);
  const ses = await one(`INSERT INTO privileged_sessions (account_id, session_token_hash, tier_at_creation, expires_at) VALUES ($1,$2,$3, now()+interval '1 hour') RETURNING id`, [acc.id, F.sha(`mod-${tier}`), tier]);
  accounts[tier] = { id: acc.id, tier, session: ses.id };
}

let objectN = 0;
async function heldDm({ restricted = false } = {}) {
  const obj = await F.seedObject(c, { ownerId: A, key: `verse/${verseType}/dm/${THREAD}/${objectN++}.jpg` });
  const envelope = buildMediaAdmission({ objects: [{ objectId: obj.id, sha256: obj.sha256, mime: obj.mime, class: "image", bytes: obj.bytes }] });
  const id = randomUUID();
  const row = await one(`INSERT INTO dm_messages (id, thread_id, sender_subaccount_id, content, media_url, media_type, media_storage_provider,
      media_storage_bucket, media_storage_object_key, media_admission)
    VALUES ($1,$2,$3,'[attachment]',$4,'image/jpeg','supabase','rora-media',$5,$6) RETURNING id, visible_at, media_admission`,
  [id, THREAD, subs[A], obj.url, obj.key, envelope]);
  if (restricted) await c.query(`UPDATE moderation_subject_state SET reason_codes = reason_codes || '["child_safety_review_priority"]'::jsonb
    WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id]);
  const state = await one(`SELECT * FROM moderation_subject_state WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id]);
  return { id, row, state, envelope };
}

await proof.check("a Verse DM with media is held at insert; admissionMarkerOf reads the database's marker", async () => {
  const { row, state, envelope } = await heldDm();
  assert.equal(row.visible_at, null);
  assert.equal(state.visibility_state, "soft_hidden");
  assert.equal(state.decision_state, "pending_review");
  const marker = admissionMarkerOf(state);
  assert.ok(marker?.admissionId, "marker present");
  assert.equal(marker.revision, envelope.revision, "the API's revision is kept");
  const adm = await one(`SELECT state, revision FROM media_admissions WHERE id=$1`, [marker.admissionId]);
  assert.equal(adm.state, "checking");
  return { admission: marker.admissionId };
});

await proof.check("unread/latest predicates exclude the held row and agree with dm_thread_unread_counts_v1", async () => {
  const before = await one(`SELECT unread_count FROM dm_thread_unread_counts_v1($1, ARRAY[$2]::uuid[])`, [subs[B], THREAD]);
  const js = await one(`SELECT count(*)::int n FROM dm_messages WHERE thread_id=$1 AND sender_subaccount_id<>$2
    AND visible_at IS NOT NULL AND visible_at > '2026-01-01T00:00:00Z'`, [THREAD, subs[B]]);
  assert.equal(Number(before.unread_count), 0);
  assert.equal(js.n, 0);
  await c.query(`INSERT INTO dm_messages (id, thread_id, sender_subaccount_id, content) VALUES ($1,$2,$3,'plain text')`, [randomUUID(), THREAD, subs[A]]);
  const after = await one(`SELECT unread_count FROM dm_thread_unread_counts_v1($1, ARRAY[$2]::uuid[])`, [subs[B], THREAD]);
  const js2 = await one(`SELECT count(*)::int n FROM dm_messages WHERE thread_id=$1 AND sender_subaccount_id<>$2
    AND visible_at IS NOT NULL AND visible_at > '2026-01-01T00:00:00Z'`, [THREAD, subs[B]]);
  assert.equal(Number(after.unread_count), 1);
  assert.equal(js2.n, 1, "the JS predicate counts exactly what the SQL function counts");
  return { sqlUnread: Number(after.unread_count), jsUnread: js2.n };
});

await proof.check("decideHeldAdmission → media_safety_human_decision_v1: a moderator's clear releases with first delivery", async () => {
  const { id, state } = await heldDm();
  const result = await decideHeldAdmission({ marker: admissionMarkerOf(state), decision: HUMAN_DECISIONS.CLEAR,
    actor: accounts.mod, sessionId: accounts.mod.session, note: "proof", ipAddress: "127.0.0.1", db: rpcDb });
  assert.equal(result.released, true);
  const msg = await one(`SELECT visible_at FROM dm_messages WHERE id=$1`, [id]);
  assert.ok(msg.visible_at, "visible_at stamped by the release");
  const st = await one(`SELECT visibility_state, decision_state FROM moderation_subject_state WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id]);
  assert.deepEqual([st.visibility_state, st.decision_state], ["visible", "clean"]);
  const outbox = await one(`SELECT delivery FROM media_safety_release_outbox WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id]);
  assert.equal(outbox.delivery, "first_delivery");
  const audit = await one(`SELECT action_type FROM privilege_audit_log WHERE id=$1`, [result.auditId]);
  assert.equal(audit.action_type, "media_admission_clear", "the audit row is written in the decision's transaction");
  const again = await decideHeldAdmission({ marker: { ...admissionMarkerOf(state) }, decision: "clear", actor: accounts.mod,
    sessionId: accounts.mod.session, db: rpcDb });
  assert.equal(again.replayed, true, "a lost-response retry is a replay");
  return { outcome: result.outcome };
});

await proof.check("restricted subject: a moderator is refused (typed 403); a safety operator clears on the restricted path", async () => {
  const { state } = await heldDm({ restricted: true });
  const marker = admissionMarkerOf(state);
  const refused = await decideHeldAdmission({ marker, decision: "clear", actor: accounts.mod, sessionId: accounts.mod.session, db: rpcDb })
    .then(() => null, (e) => e);
  assert.equal(refused?.code, "restricted_review_required");
  assert.equal(refused?.status, 403);
  const plainAdmin = await decideHeldAdmission({ marker, decision: "clear", actor: accounts.admin, sessionId: accounts.admin.session, db: rpcDb })
    .then(() => null, (e) => e);
  assert.equal(plainAdmin?.code, "restricted_review_required", "an admin needs the restricted path too");
  const ok = await decideHeldAdmission({ marker, decision: "clear", actor: accounts.admin, sessionId: accounts.admin.session, restricted: true, db: rpcDb });
  assert.equal(ok.released, true);
  return { refused: refused.code };
});

await proof.check("a stale session and a stale revision are typed refusals", async () => {
  const { state } = await heldDm();
  const marker = admissionMarkerOf(state);
  const noSession = await decideHeldAdmission({ marker, decision: "hold", actor: accounts.mod, sessionId: randomUUID(), db: rpcDb }).then(() => null, (e) => e);
  assert.equal(noSession?.code, "moderator_session_required");
  const stale = await decideHeldAdmission({ marker: { ...marker, revision: "0".repeat(64) }, decision: "refuse", actor: accounts.mod,
    sessionId: accounts.mod.session, db: rpcDb }).then(() => null, (e) => e);
  assert.equal(stale?.code, "review_conflict");
  const refuse = await decideHeldAdmission({ marker, decision: "refuse", actor: accounts.mod, sessionId: accounts.mod.session,
    reasonCodes: ["adult_policy_violation"], db: rpcDb });
  assert.equal(refuse.outcome, "refused");
  return { session: noSession.code, revision: stale.code };
});

await proof.check("a direct visible write on a held subject fails RMS01 and maps to a typed refusal", async () => {
  const { id } = await heldDm();
  const api = await asApiRole(env, DB, "service_role");
  try {
    const failure = await rejects(() => api.query(`UPDATE moderation_subject_state SET visibility_state='visible', decision_state='clean'
      WHERE subject_type='verse_dm_message' AND subject_id=$1`, [id]), /media_admission_release_required|RMS01/);
    const mapped = mapAdmissionGuardError({ code: failure.code, message: failure.message });
    assert.equal(mapped.code, "media_admission_release_required");
    assert.equal(mapped.status, 409);
    return { sqlstate: failure.code };
  } finally { await api.end(); }
});

async function slotAdmission({ subjectType, subjectId, target, objectKey }) {
  const obj = await F.seedObject(c, { ownerId: A, key: objectKey });
  return one(`INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state, objects, required_capabilities, pending_target)
    VALUES ($1,$2,$3,$4,'checking',$5,'{suitability.image}',$6) RETURNING *`,
  [subjectType, subjectId, F.sha(`${subjectType}:${subjectId}:${objectKey}`), A,
    JSON.stringify([{ objectId: obj.id, sha256: obj.sha256, mime: obj.mime, class: "image", bytes: obj.bytes }]), target]);
}
const clear = (adm, actor = accounts.mod) => decideHeldAdmission({ marker: { admissionId: adm.id, revision: adm.revision },
  decision: "clear", actor, sessionId: actor.session, db: rpcDb });

await proof.check("slot shapes: Verse persona picture, board cover, Verse visual and Resource install on release", async () => {
  // Persona picture.
  const pfp = await slotAdmission({ subjectType: "verse_profile", subjectId: `${subs[A]}:pfp`,
    target: verseProfileSlotTarget(subs[A], "pfp", "https://api.invalid/media/owned/pfp"), objectKey: `verse/${verseType}/profile/${subs[A]}/pfp/1.jpg` });
  assert.equal((await clear(pfp)).released, true);
  assert.equal((await one(`SELECT profiledata->>'pfp' v FROM verse_sub_accounts WHERE id=$1`, [subs[A]])).v, "https://api.invalid/media/owned/pfp");
  // Board cover.
  const board = await one(`INSERT INTO verse_boards (subaccount_id, verse_type, name) VALUES ($1,$2,'Proof board') RETURNING id`, [subs[A], verseType]);
  const cover = await slotAdmission({ subjectType: "board_cover", subjectId: board.id,
    target: boardCoverTarget({ boardId: board.id, url: "https://api.invalid/media/owned/cover", objectKey: "verse/ms_mod/boards/9701/c.jpg" }),
    objectKey: "verse/ms_mod/boards/9701/c.jpg" });
  assert.equal((await clear(cover)).released, true);
  const b = await one(`SELECT cover_image_url, cover_image_object_key FROM verse_boards WHERE id=$1`, [board.id]);
  assert.deepEqual([b.cover_image_url, b.cover_image_object_key], ["https://api.invalid/media/owned/cover", "verse/ms_mod/boards/9701/c.jpg"]);
  // Verse visual.
  await c.query(`INSERT INTO verses (id, verse_id, compiled_payload, slug, owner_user_id, builder_config, status, visibility)
    VALUES ($1,$1,'{}','ms-mod-proof',$2,'{"showcase":{"title":"t"}}','active','public')`, [VERSE, A]);
  const visual = await slotAdmission({ subjectType: "verse_visual", subjectId: `${VERSE}:hero`,
    target: verseVisualTarget({ verseId: VERSE, field: "heroImageUrl", value: "https://api.invalid/media/owned/hero",
      positionField: "heroImagePosition", position: "50.0% 50.0%", previousValue: null }), objectKey: `verse/${VERSE}/design/hero/1.jpg` });
  assert.equal((await clear(visual)).released, true);
  const v = await one(`SELECT builder_config->'showcase' s FROM verses WHERE verse_id=$1`, [VERSE]);
  assert.equal(v.s.heroImageUrl, "https://api.invalid/media/owned/hero");
  assert.equal(v.s.title, "t", "siblings kept");
  // Resource: held as `removed` + pending marker (existing CHECK), withheld, then clean on release.
  const res = await one(`INSERT INTO verse_resources (verse_id, resource_type, title, storage_bucket, storage_object_key, visibility,
      storage_access_mode, moderation_status, metadata, created_by_user_id)
    VALUES ($1,'image','Proof image','rora-media','verse/970100/resources/r.jpg','public','public','removed',$2,$3) RETURNING *`,
  [VERSE, JSON.stringify({ mediaAdmission: pendingResourceMarker() }), A]);
  assert.equal(isResourcePendingAdmission(res), true);
  const withheld = await one(`SELECT authorize_public_resource_media('rora-media','verse/970100/resources/r.jpg') ok`);
  assert.equal(withheld.ok, false, "a held Resource's bytes are not public");
  const radm = await slotAdmission({ subjectType: "verse_resource", subjectId: res.id, target: resourceReleaseTarget(res.id),
    objectKey: "verse/970100/resources/r-stage.jpg" });
  assert.equal((await clear(radm)).released, true);
  assert.equal((await one(`SELECT moderation_status FROM verse_resources WHERE id=$1`, [res.id])).moderation_status, "clean");
  return { installed: ["verse_profile", "board_cover", "verse_visual", "verse_resource"] };
});

await proof.check("FINDING: the API's service_role cannot INSERT a slot admission (SELECT-only grant)", async () => {
  const api = await asApiRole(env, DB, "service_role");
  try {
    const denied = await rejects(() => api.query(`INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state, pending_target)
      VALUES ('verse_profile', $1, $2, $3, 'checking', $4)`, [`${subs[B]}:banner`, F.sha("grant"), B,
      verseProfileSlotTarget(subs[B], "banner", "x")]), /permission denied/);
    return { sqlstate: denied.code, consequence: "every API slot admission (MSG profile, MOD persona/board/visual/resource) fails closed until a grant or SECURITY DEFINER admit function exists" };
  } finally { await api.end(); }
});

await proof.check("reporting store parameter names match migration 13; a prepared row cannot be retracted", async () => {
  const kase = `RORA-${randomUUID()}`;
  await c.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id, opened_by, assessment_ref, state)
    VALUES ($1,'post','1',$2,'proof','open')`, [kase, accounts.admin.id]);
  const store = createSupabaseReportingStore(rpcDb);
  const objectId = randomUUID();
  const prepared = await store.prepare({ caseReference: kase, objectId, actorId: accounts.admin.id, idempotencyKey: `${kase}:${objectId}`,
    review: { decision: "report", basis: "human_review", reviewedAt: new Date().toISOString(), actorId: accounts.admin.id } });
  assert.equal(prepared.state, null);
  const retract = await store.transition({ id: prepared.id, fromStates: [null], state: "retracted", actorId: accounts.admin.id }).then(() => null, (e) => e);
  assert.equal(retract?.code, "submission_state_conflict");
  const send = await store.transition({ id: prepared.id, fromStates: [null], state: "submitted", actorId: accounts.admin.id }).then(() => null, (e) => e);
  assert.equal(send?.code, "reporting_disabled", "nothing is 'sent' while policy keeps reporting off");
  return { prepared: prepared.id };
});

await proof.finish();
