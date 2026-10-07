/**
 * Media safety DB rehearsal 2/5 — database-enforced admission, delivery order
 * and the one release path, on production's schema with all fourteen
 * migrations applied.
 *
 * The lead's addendum is proved first: an insert shaped EXACTLY like the
 * deployed (pre-admission) API's addMessageInDb -- no admission metadata --
 * that carries an attachment is held, arms no dispatchable push and counts in
 * no unread; a text-only insert stays unheld and instant. Then: Verse DM,
 * Verse chat and Channel Hub holds; external/GIF and unsupported classes;
 * API metadata enriches but cannot weaken; the row, state and ledger guards;
 * no inbox event and no bytes while held; the worker's release (one outbox
 * row, push armed once, visible_at, unread); duplicate and stale releases;
 * since/before paging; replies and forwards; read marks; refusal and
 * hold-for-review.
 *
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/mediaSafetyAdmission.pgproof.mjs [--out=/abs/receipt.json] [--keep]
 */
import { randomUUID } from "node:crypto";
import { openProof, assert, asApiRole, rejects } from "./helpers/mediaSafetySchemaProof.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";

const proof = await openProof("admission");
const { env } = proof;
const DB = await env.clone("ms_admission");
const c = await env.client(DB);
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];
const rows = async (sql, params = []) => (await c.query(sql, params)).rows;

const A = 9201, B = 9202, OUT = 9203, T = 882001, T2 = 882002;
const WORKER = "media-worker:proof";
const POLICY = randomUUID();
let img, vid, pdf, img2;

// ── Setup ──
F.applyMigrations(env, DB, F.MIGRATIONS.filter((m) => m !== "12_storage_quicktime"));
await F.seedBucket(c);
env.psql(DB, F.sqlFile("12_storage_quicktime"));
await F.seedPeople(c, [A, B, OUT]);
await F.seedMainThread(c, { threadId: T, userIds: [A, B], lastReadAt: "2026-01-01T00:00:00Z" });
await F.seedMainThread(c, { threadId: T2, userIds: [A, OUT], lastReadAt: "2026-01-01T00:00:00Z" });
img = await F.seedObject(c, { ownerId: A, key: "main/messages/882001/9201/photo.jpg", mime: "image/jpeg", bytes: 2048 });
vid = await F.seedObject(c, { ownerId: A, key: "main/messages/882001/9201/clip.mov", mime: "video/quicktime", bytes: 548036 });
pdf = await F.seedObject(c, { ownerId: A, key: "main/messages/882001/9201/doc.pdf", mime: "application/pdf", bytes: 4000 });
img2 = await F.seedObject(c, { ownerId: A, key: "main/messages/882001/9201/photo2.png", mime: "image/png", bytes: 3000 });
await c.query(`INSERT INTO moderation_policy_versions (id, version, policy_config, is_active, activated_at)
  VALUES ($1, '1.1.0', '{"mediaSafety":{"mappingVersion":"sfw-2026-10-06.1"}}', true, now())`, [POLICY]);

const unread = async (user) => Object.fromEntries((await rows(`SELECT thread_id::text t, unread_count::int n FROM main_thread_unread_counts_v1($1)`, [user])).map((r) => [r.t, r.n]));
const admissionOf = (type, id) => one(`SELECT * FROM media_admissions WHERE subject_type=$1 AND subject_id=$2 ORDER BY admitted_at DESC LIMIT 1`, [type, String(id)]);
const stateOf = (type, id) => one(`SELECT visibility_state, decision_state, actioned_by, reason_codes, metadata FROM moderation_subject_state WHERE subject_type=$1 AND subject_id=$2`, [type, String(id)]);
const pushJob = (id) => one(`SELECT state, attempts FROM main_message_notification_jobs WHERE message_id=$1`, [id]);
function passingResult(adm, job, overrides = {}) {
  const caps = Object.fromEntries(adm.required_capabilities.map((cap) => [cap, { status: "completed", outcome: "pass", provider: "google.fake", model: "builtin/stable" }]));
  return {
    schema: "rora.media-safety.v1",
    subject: { type: adm.subject_type, id: adm.subject_id, revision: adm.revision },
    objects: adm.objects.map((o) => ({ objectId: o.objectId, sha256: o.sha256, mime: o.mime, bytes: o.bytes, class: o.class })),
    policy: { versionId: POLICY, version: "1.1.0", mappingVersion: "sfw-2026-10-06.1", required: adm.required_capabilities },
    capabilities: { ...caps, "child_safety.known_image": { status: "unavailable_not_required", reason: "not_activated_by_policy" } },
    suitability: { verdict: "pass", reasonCodes: [] },
    childSafety: { status: "not_screened", restrictedReview: false, caseReference: null },
    decision: { action: "release", complete: true, writer: "system:media-worker", jobId: job?.jobId ?? 0, decidedAt: new Date().toISOString() },
    ...overrides,
  };
}
async function claim(subjectId) {
  const claimed = (await rows(`SELECT j FROM media_safety_claim_jobs_v1($1, 20) j`, [WORKER])).map((r) => r.j);
  const mine = claimed.find((j) => j.subjectId === String(subjectId));
  // Put the other claims back untouched (the harness claims one subject at a time).
  const others = claimed.filter((j) => j !== mine).map((j) => j.jobId);
  if (others.length) await c.query(`UPDATE moderation_media_jobs SET status='pending', claimed_by=NULL, claimed_at=NULL, attempts=attempts-1 WHERE id = ANY($1::bigint[])`, [others]);
  return mine;
}

let text1, held, gif, unsupported;

await proof.check("ADDENDUM: old-API text insert is unheld and instant (visible_at = created_at, push job armed, unread counts it)", async () => {
  text1 = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, body: "hello before media" });
  assert.equal(text1.visible_at.toISOString(), text1.created_at.toISOString());
  assert.equal(await admissionOf("main_dm_message", text1.id), undefined);
  assert.equal(await stateOf("main_dm_message", text1.id), undefined);
  assert.deepEqual(await pushJob(text1.id), { state: "pending", attempts: 0 });
  assert.equal((await unread(B))[T], 1);
  return { id: text1.id, visible_at: text1.visible_at };
});

await proof.check("ADDENDUM: old-API insert with an attachment and NO admission metadata is held (db_default), same transaction", async () => {
  held = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: img.url, type: "image", name: "photo.jpg" }] });
  assert.equal(held.visible_at, null);
  const adm = await admissionOf("main_dm_message", held.id);
  assert.equal(adm.origin, "db_default");
  assert.equal(adm.state, "checking");
  assert.deepEqual(adm.required_capabilities, ["suitability.image"]);
  assert.equal(adm.objects.length, 1);
  assert.equal(adm.objects[0].sha256, img.sha256);
  assert.equal(adm.objects[0].objectId, img.id);
  const st = await stateOf("main_dm_message", held.id);
  assert.equal(st.visibility_state, "soft_hidden"); assert.equal(st.decision_state, "pending_review");
  assert.equal(st.metadata.admission.admissionId, adm.id);
  assert.equal(held.meta.mediaAdmission.admissionId, adm.id);
  const job = await one(`SELECT status, media_url, admission_id FROM moderation_media_jobs WHERE admission_id=$1`, [adm.id]);
  assert.deepEqual(job, { status: "pending", media_url: `admission:${adm.id}`, admission_id: adm.id });
  return { messageId: held.id, admissionId: adm.id, revision: adm.revision };
});

await proof.check("ADDENDUM: held row arms no push job and the claim never returns it (even a job forced in by old code)", async () => {
  assert.equal(await pushJob(held.id), undefined, "no job created");
  const owner = randomUUID();
  assert.deepEqual(await rows(`SELECT message_id FROM claim_main_message_notifications_v1($1, 25, $2)`, [owner, held.id]), []);
  await c.query("BEGIN");
  try {
    await c.query(`INSERT INTO main_message_notification_jobs(message_id,user_id) VALUES ($1,$2)`, [held.id, A]);
    assert.deepEqual(await rows(`SELECT message_id FROM claim_main_message_notifications_v1($1, 25, NULL)`, [owner]).then((r) => r.filter((x) => String(x.message_id) === String(held.id))), []);
  } finally { await c.query("ROLLBACK"); }
  return { claimable: false };
});

await proof.check("ADDENDUM: held row counts in no unread, no inbox read-through, no sender list", async () => {
  assert.equal((await unread(B))[T], 1, "only the text message");
  assert.equal(Number((await one(`SELECT main_unread_message_count_v1($1) n`, [B])).n), 1);
  // The old API's producer would emit the DM event; the inbox guard drops it for a held target.
  const before = Number((await one(`SELECT count(*) n FROM inbox_events WHERE target_id=$1`, [String(held.id)])).n);
  await c.query(`INSERT INTO inbox_events (user_id, actor_id, event_type, status, target_type, target_id, nav_target, idempotency_key)
    VALUES ($1,$2,'direct_message_received','read','main_message',$3,$4,$5)`, [B, A, String(held.id), { route: "messages", threadId: String(T) }, `dm:${held.id}:${B}`]);
  const after = Number((await one(`SELECT count(*) n FROM inbox_events WHERE target_id=$1`, [String(held.id)])).n);
  assert.equal(after, before, "inbox event for a held message is dropped");
  // The text message's event is accepted, and the snapshot's read-through never names the held message.
  await c.query(`INSERT INTO inbox_events (user_id, actor_id, event_type, status, target_type, target_id, nav_target, idempotency_key, created_at)
    VALUES ($1,$2,'direct_message_received','read','main_message',$3,$4,$5,$6)`, [B, A, String(text1.id), { route: "messages", threadId: String(T) }, `dm:${text1.id}:${B}`, text1.created_at]);
  const snap = (await one(`SELECT inbox_conversation_snapshot_v2($1) s`, [B])).s;
  const conv = snap.conversations.find((x) => x.thread_id === String(T));
  assert.equal(conv.read_through_id, String(text1.id));
  assert.equal(conv.unread_count, 1);
  return { inboxDropped: true, readThrough: conv.read_through_id, unread: conv.unread_count };
});

await proof.check("no bytes while held: authorize_owned_media_v4 refuses recipient, outsider and sender", async () => {
  for (const viewer of [B, OUT, A]) assert.equal((await rows(`SELECT id FROM authorize_owned_media_v4($1,$2)`, [img.id, viewer])).length, 0, `viewer ${viewer}`);
  return { refused: [B, OUT, A] };
});

await proof.check("row guard: an API UPDATE cannot set visible_at or strip the envelope of a held row", async () => {
  const svc = await asApiRole(env, DB, "service_role");
  try {
    await svc.query(`UPDATE main_messages SET visible_at = now(), meta = meta - 'mediaAdmission' WHERE id=$1`, [held.id]);
  } finally { await svc.end(); }
  const row = await one(`SELECT visible_at, meta FROM main_messages WHERE id=$1`, [held.id]);
  assert.equal(row.visible_at, null);
  assert.ok(row.meta.mediaAdmission?.admissionId, "envelope kept");
  return { visible_at: row.visible_at };
});

await proof.check("state guard: making a held subject visible outside the release path fails (RMS01)", async () => {
  const svc = await asApiRole(env, DB, "service_role");
  try {
    const err = await rejects(() => svc.query(`UPDATE moderation_subject_state SET visibility_state='visible', decision_state='clean' WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(held.id)]), /media_admission_release_required/);
    // An upsert (the old worker's / old clear path's shape) meets the same guard.
    const err2 = await rejects(() => svc.query(`INSERT INTO moderation_subject_state (subject_type,subject_id,origin_architecture,visibility_state,decision_state)
      VALUES ('main_dm_message',$1,'main','visible','clean') ON CONFLICT (subject_type,subject_id) DO UPDATE SET visibility_state='visible', decision_state='clean'`, [String(held.id)]), /media_admission_release_required/);
    return { update: err.code, upsert: err2.code };
  } finally { await svc.end(); }
});

await proof.check("ledger guard: service_role cannot insert a released admission or change a decision directly (RMS02)", async () => {
  const svc = await asApiRole(env, DB, "service_role");
  try {
    await rejects(() => svc.query(`INSERT INTO media_admissions (subject_type,subject_id,revision,state,released_at) VALUES ('user_profile',$1,repeat('c',64),'released',now())`, [String(A)]), /permission denied|media_admission_write_forbidden/);
    // The owner identity (the pooler's postgres) meets the trigger, not a grant.
    await rejects(() => c.query(`UPDATE media_admissions SET state='released', released_at=now() WHERE subject_id=$1`, [String(held.id)]), /media_admission_write_forbidden/);
    await rejects(() => c.query(`INSERT INTO media_admissions (subject_type,subject_id,revision,state,released_at) VALUES ('user_profile',$1,repeat('c',64),'released',now())`, [String(A)]), /media_admission_write_forbidden/);
    return { forbidden: true };
  } finally { await svc.end(); }
});

await proof.check("external/GIF reference -> awaiting_review external_media_unverified, no worker job", async () => {
  gif = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: "https://media.giphy.com/media/abc/giphy.gif", type: "gif" }] });
  const adm = await admissionOf("main_dm_message", gif.id);
  assert.equal(gif.visible_at, null);
  assert.deepEqual([adm.state, adm.hold_reason], ["awaiting_review", "external_media_unverified"]);
  assert.equal(Number((await one(`SELECT count(*) n FROM moderation_media_jobs WHERE admission_id=$1`, [adm.id])).n), 0);
  return { state: adm.state, reason: adm.hold_reason };
});

await proof.check("unsupported class (pdf) -> awaiting_review unsupported_media_class, never automatic", async () => {
  unsupported = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: pdf.url, type: "file" }] });
  const adm = await admissionOf("main_dm_message", unsupported.id);
  assert.deepEqual([adm.state, adm.hold_reason, adm.required_capabilities], ["awaiting_review", "unsupported_media_class", []]);
  const r = (await one(`SELECT media_safety_release_v1($1,$2,'{"type":"system"}') r`, [adm.id, adm.revision])).r;
  assert.equal(r.outcome, "not_releasable");
  return { state: adm.state, systemRelease: r.outcome };
});

await proof.check("API metadata enriches but cannot weaken: revision and hold_all honoured; 'released' ignored; text-only envelope dropped", async () => {
  const rev = "f".repeat(64);
  const viaApi = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: img2.url, type: "image" }],
    extraMeta: { mediaAdmission: { v: 1, revision: rev, state: "released", requiredCapabilities: [], objects: [{ objectId: img2.id, sha256: img2.sha256, mime: "image/png", class: "image", bytes: 3000 }] } } });
  const a1 = await admissionOf("main_dm_message", viaApi.id);
  assert.deepEqual([a1.origin, a1.state, a1.revision, a1.required_capabilities], ["api", "checking", rev, ["suitability.image"]]);
  assert.equal(viaApi.visible_at, null);
  const holdAll = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: img.url, type: "image" }],
    extraMeta: { mediaAdmission: { revision: "e".repeat(64), hold: { stage: "human", reason: "admission_mode_hold_all" } } } });
  const a2 = await admissionOf("main_dm_message", holdAll.id);
  assert.deepEqual([a2.state, a2.hold_reason], ["awaiting_review", "admission_mode_hold_all"]);
  const textWithEnvelope = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, body: "no media", extraMeta: { mediaAdmission: { admissionId: randomUUID(), state: "checking" } } });
  assert.ok(textWithEnvelope.visible_at, "text stays unheld");
  assert.equal(textWithEnvelope.meta.mediaAdmission, undefined, "a forged envelope on text is dropped");
  // Leave the main thread with only the held image and the two texts for the release checks.
  for (const id of [viaApi.id, holdAll.id, textWithEnvelope.id, gif.id, unsupported.id]) await c.query(`DELETE FROM main_messages WHERE id=$1`, [id]);
  return { api: a1.state, holdAll: a2.state };
});

let releasedAt;
await proof.check("worker release: claim -> apply(release): one outbox row, push armed once, visible_at after the newest, unread counts it, cleared event", async () => {
  const before = await one(`SELECT max(greatest(created_at, coalesce(visible_at, created_at))) m FROM main_messages WHERE thread_id=$1`, [T]);
  const job = await claim(held.id);
  assert.ok(job, "claimed");
  const adm = await admissionOf("main_dm_message", held.id);
  const r = (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`,
    [job.jobId, WORKER, job.attempt, adm.id, adm.revision, POLICY, passingResult(adm, job)])).r;
  assert.equal(r.outcome, "released");
  assert.equal(r.pushArmed, true);
  const msg = await one(`SELECT created_at, visible_at, meta FROM main_messages WHERE id=$1`, [held.id]);
  releasedAt = msg.visible_at;
  assert.ok(msg.visible_at > before.m, "after every earlier message");
  assert.equal(msg.created_at.toISOString(), held.created_at.toISOString(), "created_at untouched");
  assert.equal(msg.meta.mediaAdmission.state, "released");
  assert.equal(Number((await one(`SELECT count(*) n FROM media_safety_release_outbox WHERE subject_id=$1`, [String(held.id)])).n), 1);
  assert.deepEqual(await pushJob(held.id), { state: "pending", attempts: 0 });
  const st = await stateOf("main_dm_message", held.id);
  assert.deepEqual([st.visibility_state, st.decision_state], ["visible", "clean"]);
  const ev = await one(`SELECT actor_type, actor_id, new_state FROM moderation_events WHERE subject_id=$1 AND event_type='cleared'`, [String(held.id)]);
  assert.equal(ev.actor_type, "system");
  assert.equal(ev.new_state.automation.jobId, job.jobId);
  assert.equal(ev.new_state.automation.policyVersionId, POLICY);
  assert.equal((await unread(B))[T], 2, "text + released");
  const claimed = await rows(`SELECT message_id FROM claim_main_message_notifications_v1($1, 25, $2)`, [randomUUID(), held.id]);
  assert.equal(claimed.length, 1, "now dispatchable, exactly one job");
  assert.equal((await rows(`SELECT id FROM authorize_owned_media_v4($1,$2)`, [img.id, B])).length, 1, "recipient may now read the bytes");
  assert.equal((await rows(`SELECT id FROM authorize_owned_media_v4($1,$2)`, [img.id, OUT])).length, 0, "outsider still refused");
  return { visibleAt: msg.visible_at, createdAt: msg.created_at, outbox: 1, event: ev.actor_type };
});

await proof.check("duplicate release is a no-op; a stale claim and a stale revision are refused", async () => {
  const adm = await admissionOf("main_dm_message", held.id);
  const again = (await one(`SELECT media_safety_release_v1($1,$2,'{"type":"system"}') r`, [adm.id, adm.revision])).r;
  assert.equal(again.outcome, "already_released");
  assert.equal(Number((await one(`SELECT count(*) n FROM media_safety_release_outbox WHERE admission_id=$1`, [adm.id])).n), 1);
  assert.equal(Number((await one(`SELECT count(*) n FROM moderation_events WHERE subject_id=$1 AND event_type='cleared'`, [String(held.id)])).n), 1);
  const job = await one(`SELECT id, attempts FROM moderation_media_jobs WHERE admission_id=$1`, [adm.id]);
  const stale = (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`,
    [job.id, WORKER, job.attempts, adm.id, adm.revision, POLICY, passingResult(adm, null)])).r;
  assert.equal(stale.outcome, "stale");
  const wrongRev = (await one(`SELECT media_safety_release_v1($1,$2,'{"type":"system"}') r`, [adm.id, "0".repeat(64)])).r;
  assert.equal(wrongRev.outcome, "already_released", "a released admission answers already_released first");
  // A held one with a wrong revision:
  const h2 = await F.insertOldApiMainMessage(c, { threadId: T2, senderId: A, attachments: [{ url: img2.url, type: "image" }] });
  const a2 = await admissionOf("main_dm_message", h2.id);
  const sr = (await one(`SELECT media_safety_release_v1($1,$2,'{"type":"system"}') r`, [a2.id, "0".repeat(64)])).r;
  assert.equal(sr.outcome, "stale_revision");
  const unscreened = (await one(`SELECT media_safety_release_v1($1,$2,'{"type":"system"}') r`, [a2.id, a2.revision])).r;
  assert.equal(unscreened.outcome, "assessment_incomplete", "unscreened is never clean, even called directly");
  return { duplicate: again.outcome, staleClaim: stale.reason, staleRevision: sr.outcome, unscreened: unscreened.outcome };
});

await proof.check("since-paging by (visible_at, id) returns the released row exactly once; before-paging by created_at unchanged", async () => {
  // A reader caught up just before release had a cursor at the text message.
  // Cursors travel as text (microseconds), the way PostgREST returns them.
  const cursor = await one(`SELECT visible_at::text visible_at, id FROM main_messages WHERE id=$1`, [text1.id]);
  const since = (c1) => rows(`SELECT id FROM main_messages WHERE thread_id=$1 AND visible_at IS NOT NULL
    AND (visible_at > $2::timestamptz OR (visible_at = $2::timestamptz AND id > $3)) ORDER BY visible_at, id`, [T, c1.visible_at, c1.id]);
  const page1 = (await since(cursor)).map((r) => String(r.id));
  assert.deepEqual(page1, [String(held.id)], "the released row, once");
  const cursor2 = await one(`SELECT visible_at::text visible_at, id FROM main_messages WHERE id=$1`, [held.id]);
  assert.deepEqual(await since(cursor2), [], "and not again");
  // A client-built created_at|id cursor of an unheld row is the same cursor (visible_at = created_at).
  const clientBuilt = { visible_at: (await one(`SELECT created_at::text t FROM main_messages WHERE id=$1`, [text1.id])).t, id: text1.id };
  assert.deepEqual((await since(clientBuilt)).map((r) => String(r.id)), [String(held.id)]);
  // History keeps creation order: the held-then-released message sits where it was written.
  const history = (await rows(`SELECT id FROM main_messages WHERE thread_id=$1 ORDER BY created_at DESC, id DESC`, [T])).map((r) => String(r.id));
  assert.ok(history.indexOf(String(held.id)) < history.indexOf(String(text1.id)), "held message created after text1");
  // A message written after the release is delivered after it.
  const later = await F.insertOldApiMainMessage(c, { threadId: T, senderId: B, body: "after release" });
  assert.ok(later.visible_at > releasedAt);
  assert.equal(later.visible_at.toISOString(), later.created_at.toISOString(), "unheld: visible_at = created_at");
  assert.deepEqual((await since(cursor2)).map((r) => String(r.id)), [String(later.id)]);
  await c.query(`DELETE FROM main_messages WHERE id=$1`, [later.id]);
  return { since: page1, history };
});

await proof.check("release vs a concurrent insert: whichever commits second is delivered second (both race orders)", async () => {
  const x = await env.client(DB, { application: "ms-race-insert" });
  const y = await env.client(DB, { application: "ms-race-release" });
  const yPid = (await y.query("SELECT pg_backend_pid() p")).rows[0].p;
  try {
    // R1: the insert's transaction STARTS before the release but inserts after it.
    const h5 = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: img2.url, type: "image" }] });
    await x.query("BEGIN");
    const t0 = (await x.query("SELECT now() t")).rows[0].t;
    const j5 = await claim(h5.id); const a5 = await admissionOf("main_dm_message", h5.id);
    await c.query(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7)`, [j5.jobId, WORKER, j5.attempt, a5.id, a5.revision, POLICY, passingResult(a5, j5)]);
    const v5 = (await one(`SELECT visible_at::text v FROM main_messages WHERE id=$1`, [h5.id])).v;
    const late = (await x.query(`INSERT INTO main_messages (thread_id, sender_id, body, meta, created_at) VALUES ($1,$2,'late start','{}',now()) RETURNING id, created_at::text c, visible_at::text v`, [T, B])).rows[0];
    await x.query("COMMIT");
    const cmp = await one(`SELECT $1::timestamptz < $2::timestamptz started_before, $3::timestamptz > $2::timestamptz delivered_after, $3::timestamptz = $4::timestamptz same`, [t0, v5, late.v, late.c]);
    assert.deepEqual(cmp, { started_before: true, delivered_after: true, same: true }, "stamped after the release, visible_at = created_at");
    // R2: the insert holds the conversation lock; the release waits for it.
    const h6 = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: img.url, type: "image" }] });
    const j6 = await claim(h6.id); const a6 = await admissionOf("main_dm_message", h6.id);
    await x.query("BEGIN");
    const first = (await x.query(`INSERT INTO main_messages (thread_id, sender_id, body, meta, created_at) VALUES ($1,$2,'holds the lock','{}',now()) RETURNING visible_at::text visible_at`, [T, B])).rows[0];
    const pending = y.query(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`, [j6.jobId, WORKER, j6.attempt, a6.id, a6.revision, POLICY, passingResult(a6, j6)]);
    let waited = false;
    for (let i = 0; i < 40 && !waited; i += 1) {
      waited = (await one(`SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1`, [yPid]))?.wait_event_type === "Lock";
      if (!waited) await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok(waited, "the release waits on the conversation lock");
    await x.query("COMMIT");
    assert.equal((await pending).rows[0].r.outcome, "released");
    const v6 = (await one(`SELECT visible_at::text v FROM main_messages WHERE id=$1`, [h6.id])).v;
    assert.equal((await one(`SELECT $1::timestamptz > $2::timestamptz ok`, [v6, first.visible_at])).ok, true, "released after the committed insert");
    return { r1: { insertTxnStart: t0, released: v5, insertDelivered: late.v }, r2: { insert: first.visible_at, released: v6 } };
  } finally { await x.end(); await y.end(); }
});

await proof.check("read marks follow delivery: a read before release leaves the released message unread; reading through it uses its delivery time", async () => {
  await c.query(`UPDATE main_message_participants SET last_read_at='2026-01-01T00:00:00Z' WHERE thread_id=$1 AND user_id=$2`, [T, B]);
  // Hold another message, mark read while it is held: the mark stops at the newest DELIVERED message.
  const h3 = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: img2.url, type: "image" }] });
  const mark = (await one(`SELECT mark_main_thread_read($1,$2)::text m`, [T, B])).m;
  const newest = (await one(`SELECT max(visible_at)::text m FROM main_messages WHERE thread_id=$1`, [T])).m;
  assert.equal(mark, newest, "the newest DELIVERED message, not the held one");
  assert.equal((await unread(B))[T], 0);
  const job = await claim(h3.id);
  const adm = await admissionOf("main_dm_message", h3.id);
  const r = (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`, [job.jobId, WORKER, job.attempt, adm.id, adm.revision, POLICY, passingResult(adm, job)])).r;
  assert.equal(r.outcome, "released");
  assert.equal((await unread(B))[T], 1, "released after the read mark: unread");
  // mutate_inbox_presentation_v2 'read' through it reads up to its delivery time.
  const ev = (await one(`SELECT coalesce(max(id),0) m FROM inbox_events WHERE user_id=$1`, [B])).m;
  await c.query(`SELECT mutate_inbox_presentation_v2($1,'read',$2,$3,$4,$5)`, [B, ev, [`dm:${T}`], { [T]: String(h3.id) }, []]);
  assert.equal((await unread(B))[T], 0);
  return { markBeforeRelease: mark, released: r.outcome };
});

await proof.check("replies and forwards: a reply to a held message is text and delivered; a forward of held media is its own held admission", async () => {
  const h4 = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: img.url, type: "image" }] });
  const reply = await F.insertOldApiMainMessage(c, { threadId: T, senderId: B, body: "replying", extraMeta: { replyToMessageId: String(h4.id) } });
  assert.ok(reply.visible_at, "reply delivered");
  assert.equal(reply.meta.replyToMessageId, String(h4.id), "reference kept");
  const forward = await F.insertOldApiMainMessage(c, { threadId: T2, senderId: A, attachments: [{ url: img.url, type: "image" }], extraMeta: { forwardedFrom: String(h4.id) } });
  const af = await admissionOf("main_dm_message", forward.id);
  const ah = await admissionOf("main_dm_message", h4.id);
  assert.notEqual(af.id, ah.id);
  assert.equal(forward.visible_at, null);
  const job = await claim(h4.id);
  await c.query(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7)`, [job.jobId, WORKER, job.attempt, ah.id, ah.revision, POLICY, passingResult(ah, job)]);
  assert.equal((await one(`SELECT visible_at FROM main_messages WHERE id=$1`, [forward.id])).visible_at, null, "releasing the original does not release the forward");
  return { reply: reply.id, forwardAdmission: af.id };
});

await proof.check("worker refuse and hold_review: subject removed / quarantined, no outbox, no push, no unread", async () => {
  const r1 = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: img2.url, type: "image" }] });
  const r2 = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: vid.url, type: "video" }] });
  const before = (await unread(B))[T];
  const j1 = await claim(r1.id); const a1 = await admissionOf("main_dm_message", r1.id);
  const refuse = passingResult(a1, j1, { suitability: { verdict: "refuse", reasonCodes: ["adult_policy_violation"] } });
  refuse.decision = { ...refuse.decision, action: "refuse" };
  const o1 = (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`, [j1.jobId, WORKER, j1.attempt, a1.id, a1.revision, POLICY, refuse])).r;
  assert.equal(o1.outcome, "refused");
  const j2 = await claim(r2.id); const a2 = await admissionOf("main_dm_message", r2.id);
  assert.deepEqual(a2.required_capabilities, ["suitability.video"]);
  // The video capability is unavailable: a "release" claim is turned into a hold.
  const unavailable = passingResult(a2, j2, { capabilities: { "suitability.video": { status: "unavailable_required", reason: "provider_not_configured" } } });
  const o2 = (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`, [j2.jobId, WORKER, j2.attempt, a2.id, a2.revision, POLICY, unavailable])).r;
  assert.deepEqual([o2.outcome, o2.reason], ["held_for_review", "required_capability_unavailable"]);
  const s1 = await stateOf("main_dm_message", r1.id); const s2 = await stateOf("main_dm_message", r2.id);
  assert.deepEqual([s1.visibility_state, s1.decision_state], ["removed", "actioned"]);
  assert.deepEqual([s2.visibility_state, s2.decision_state], ["quarantined", "pending_review"]);
  for (const id of [r1.id, r2.id]) {
    assert.equal(await pushJob(id), undefined);
    assert.equal(Number((await one(`SELECT count(*) n FROM media_safety_release_outbox WHERE subject_id=$1`, [String(id)])).n), 0);
  }
  assert.equal((await unread(B))[T], before);
  const ev = (await rows(`SELECT event_type, actor_type FROM moderation_events WHERE subject_id IN ($1,$2) ORDER BY event_type`, [String(r1.id), String(r2.id)]));
  assert.deepEqual(ev.map((e) => `${e.event_type}:${e.actor_type}`), ["auto_quarantined:system", "auto_removed:system"]);
  return { refuse: o1.outcome, unavailable: o2.reason };
});

await proof.check("edits: adding media to a delivered message holds the new revision (delivery time kept); removing references holds nothing", async () => {
  const plain = await F.insertOldApiMainMessage(c, { threadId: T2, senderId: A, body: "plain text" });
  const svc = await asApiRole(env, DB, "service_role");
  try {
    await svc.query(`UPDATE main_messages SET attachments=$2, meta = meta || jsonb_build_object('attachments', $2::jsonb) WHERE id=$1`,
      [plain.id, JSON.stringify([{ url: img2.url, type: "image" }])]);
  } finally { await svc.end(); }
  const edited = await one(`SELECT visible_at, meta FROM main_messages WHERE id=$1`, [plain.id]);
  assert.equal(edited.visible_at.toISOString(), plain.visible_at.toISOString(), "an edit is not a new delivery");
  assert.equal(edited.meta.mediaAdmission.kind, "revision");
  const adm = await admissionOf("main_dm_message", plain.id);
  assert.equal(adm.state, "checking");
  assert.equal((await stateOf("main_dm_message", plain.id)).visibility_state, "soft_hidden", "hidden until the new revision is released");
  // A removal-style update (references nulled) on an admitted message adds nothing to screen.
  const count = Number((await one(`SELECT count(*) n FROM media_admissions WHERE subject_id=$1`, [String(held.id)])).n);
  await c.query(`UPDATE main_messages SET attachments = remove_owned_media_references(attachments, ARRAY[$2]),
      meta = jsonb_set(meta, '{attachments}', remove_owned_media_references(meta->'attachments', ARRAY[$2])) WHERE id=$1`, [held.id, img.url]);
  assert.equal(Number((await one(`SELECT count(*) n FROM media_admissions WHERE subject_id=$1`, [String(held.id)])).n), count);
  assert.equal((await stateOf("main_dm_message", held.id)).visibility_state, "visible");
  // Releasing the revision keeps the original delivery time and writes a revision outbox row.
  const job = await claim(plain.id);
  const r = (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`, [job.jobId, WORKER, job.attempt, adm.id, adm.revision, POLICY, passingResult(adm, job)])).r;
  assert.deepEqual([r.outcome, r.delivery, r.pushArmed], ["released", "revision", false]);
  assert.equal((await one(`SELECT visible_at FROM main_messages WHERE id=$1`, [plain.id])).visible_at.toISOString(), plain.visible_at.toISOString());
  return { revisionHold: adm.id, release: r.delivery };
});

// ── Verse DM, Verse chat, Channel Hub ──
let verse;
await proof.check("Verse DM (Look Into shape): media_url + storage key held, text unheld, dm unread excludes the held row, release under the DM lock", async () => {
  verse = await F.seedVerse(c, { userIds: [A, B] });
  const thread = randomUUID();
  await F.seedDmThread(c, { threadId: thread, verseType: verse.verseType, subaccountIds: [verse.subs[A], verse.subs[B]] });
  const vobj = await F.seedObject(c, { ownerId: A, key: "lookinto/9201/v.jpg", mime: "image/jpeg", bytes: 999 });
  const t = await one(`INSERT INTO dm_messages (thread_id, sender_subaccount_id, content) VALUES ($1,$2,'hi') RETURNING *`, [thread, verse.subs[A]]);
  const m = await one(`INSERT INTO dm_messages (thread_id, sender_subaccount_id, content, media_url, media_type, media_storage_provider, media_storage_bucket, media_storage_object_key)
    VALUES ($1,$2,'[attachment]',$3,'image','supabase','rora-media',$4) RETURNING *`, [thread, verse.subs[A], vobj.url, vobj.key]);
  assert.ok(t.visible_at); assert.equal(m.visible_at, null);
  const adm = await admissionOf("verse_dm_message", m.id);
  assert.deepEqual([adm.state, adm.origin, adm.objects[0].sha256], ["checking", "db_default", vobj.sha256]);
  assert.equal(m.media_admission.admissionId, adm.id);
  const counts = await rows(`SELECT thread_id::text, unread_count::int FROM dm_thread_unread_counts_v1($1)`, [verse.subs[B]]);
  assert.deepEqual(counts, [{ thread_id: thread, unread_count: 1 }]);
  const job = await claim(m.id);
  const r = (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`, [job.jobId, WORKER, job.attempt, adm.id, adm.revision, POLICY, passingResult(adm, job)])).r;
  assert.equal(r.outcome, "released");
  assert.equal(r.pushArmed, false, "no Main push job for a Verse DM; the outbox drives its effects");
  const after = await one(`SELECT visible_at FROM dm_messages WHERE id=$1`, [m.id]);
  assert.ok(after.visible_at > t.visible_at);
  assert.deepEqual(await rows(`SELECT unread_count::int FROM dm_thread_unread_counts_v1($1)`, [verse.subs[B]]), [{ unread_count: 2 }]);
  const mark = (await one(`SELECT mark_dm_thread_read($1,$2) m`, [thread, verse.subs[B]])).m;
  assert.equal(mark.toISOString(), after.visible_at.toISOString());
  return { held: m.id, released: r.outcome };
});

await proof.check("Verse chat: media_url insert held; commit order stamps unheld rows; Channel Hub attachment holds its message in the same transaction and denies bytes", async () => {
  const verseRow = await one(`INSERT INTO verses (compiled_payload, slug, owner_user_id) VALUES ('{}','ms-proof-verse',$1) RETURNING verse_id`, [A]);
  const room = await one(`INSERT INTO verse_chat_rooms (verse_id, name, created_by) VALUES ($1,'general',$2) RETURNING id`, [verseRow.verse_id, A]);
  const channel = await one(`INSERT INTO verse_chat_channels (room_id, verse_id, slug, name, created_by) VALUES ($1,$2,'chat','Chat',$3) RETURNING id`, [room.id, verseRow.verse_id, A]);
  const key = `${verseRow.verse_id}:general:chat`;
  const vc = await F.seedObject(c, { ownerId: A, key: "verse/chat/9201/c.jpg", mime: "image/jpeg", bytes: 777 });
  const text = await one(`INSERT INTO verse_chat_messages (verse_type, channel_key, room_id, channel_id, sender_subaccount_id, content) VALUES ('ms_rehearsal',$1,$2,$3,$4,'yo') RETURNING *`, [key, room.id, channel.id, verse.subs[A]]);
  assert.equal(text.visible_at.toISOString(), text.created_at.toISOString());
  const media = await one(`INSERT INTO verse_chat_messages (verse_type, channel_key, room_id, channel_id, sender_subaccount_id, content, media_url, media_type, media_storage_bucket, media_storage_object_key)
    VALUES ('ms_rehearsal',$1,$2,$3,$4,'',$5,'image','rora-media',$6) RETURNING *`, [key, room.id, channel.id, verse.subs[A], vc.url, vc.key]);
  assert.equal(media.visible_at, null);
  assert.equal((await admissionOf("verse_chat_message", media.id)).state, "checking");
  // Channel Hub: the send function's shape -- message, receipt, attachment row, one transaction.
  await c.query("BEGIN");
  let hubMessage; const stageId = randomUUID(); const action = randomUUID();
  try {
    hubMessage = await one(`INSERT INTO verse_chat_messages (verse_type, channel_key, room_id, channel_id, sender_subaccount_id, content) VALUES ('ms_rehearsal',$1,$2,$3,$4,'see attached') RETURNING *`, [key, room.id, channel.id, verse.subs[A]]);
    assert.ok(hubMessage.visible_at, "looks like text at insert");
    await c.query(`INSERT INTO channel_hub_attachment_stages (id, actor_user_id, verse_id, room_id, channel_id, sender_subaccount_id, action_id, storage_bucket, storage_object_key,
      display_name, media_class, mime_type, size_bytes, sha256, status, expires_at, committed_message_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,'rora-media',$8,'p.png','image','image/png',1234,$9,'committed',now()+interval '1 hour',$10)`,
    [stageId, A, verseRow.verse_id, room.id, channel.id, verse.subs[A], action, `channel-hub/stages/${randomUUID()}/${"a".repeat(32)}`, F.sha("hub"), hubMessage.id]);
    await c.query(`INSERT INTO channel_hub_send_receipts (actor_user_id, verse_id, action_id, request_fingerprint, room_id, channel_id, sender_subaccount_id, message_id, created_at, attachment_stage_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9)`, [A, verseRow.verse_id, action, F.sha("fp"), room.id, channel.id, verse.subs[A], hubMessage.id, stageId]);
    await c.query(`INSERT INTO channel_hub_message_attachments (message_id, stage_id, ordinal, display_name, media_class, mime_type, size_bytes, sha256)
      VALUES ($1,$2,0,'p.png','image','image/png',1234,$3)`, [hubMessage.id, stageId, F.sha("hub")]);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; }
  const hub = await one(`SELECT visible_at, media_admission FROM verse_chat_messages WHERE id=$1`, [hubMessage.id]);
  assert.equal(hub.visible_at, null, "held in the commit's transaction: first delivery waits for release");
  assert.equal(hub.media_admission.kind, "first_delivery");
  const adm = await admissionOf("verse_chat_message", hubMessage.id);
  assert.deepEqual([adm.state, adm.objects[0].sha256, adm.required_capabilities], ["checking", F.sha("hub"), ["suitability.image"]]);
  assert.equal((await stateOf("verse_chat_message", hubMessage.id)).visibility_state, "soft_hidden");
  const attachment = await one(`SELECT id FROM channel_hub_message_attachments WHERE message_id=$1`, [hubMessage.id]);
  assert.equal((await rows(`SELECT * FROM get_channel_hub_attachment_access_target($1,$2)`, [hubMessage.id, attachment.id])).length, 0, "no bytes while held");
  const job = await claim(hubMessage.id);
  await c.query(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7)`, [job.jobId, WORKER, job.attempt, adm.id, adm.revision, POLICY, passingResult(adm, job)]);
  assert.equal((await rows(`SELECT * FROM get_channel_hub_attachment_access_target($1,$2)`, [hubMessage.id, attachment.id])).length, 1, "served after release");
  const released = await one(`SELECT visible_at FROM verse_chat_messages WHERE id=$1`, [hubMessage.id]);
  assert.ok(released.visible_at > text.visible_at);
  return { verseChatHeld: media.id, hubHeld: hubMessage.id };
});

await c.end();
await proof.finish();
