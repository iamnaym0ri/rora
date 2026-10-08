// Optional C7 A4 cases for msgMediaSafetyApi.rehearsal.mjs. Real API handlers,
// real PostgREST/database, synthetic images and simulated provider results.
// No production failure switch and no external classifier/push/email service.
import { randomUUID } from "node:crypto";
import { assert } from "./helpers/mediaSafetySchemaProof.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";

export async function runC7A4ApiCases({ proof, admin, one, rows, messaging, operations, call, pngFile }) {
  const A = 9401, B = 9402, C = 9403, T = 884101, WORKER = "media-worker:c7-a4", POLICY = randomUUID();
  await F.seedPeople(admin, [A, B, C]);
  for (const id of [A, B, C]) await admin.query(`INSERT INTO user_profiles (user_id) VALUES ($1)`, [id]);
  await admin.query(`INSERT INTO friends (user_id,friend_id) VALUES ($1,$2),($2,$1)`, [A, B]);
  await F.seedMainThread(admin, { threadId: T, userIds: [A, B] });
  await admin.query(`INSERT INTO moderation_policy_versions (id,version,policy_config,is_active,activated_at)
    VALUES ($1,'1.1.0','{"mediaSafety":{"mappingVersion":"sfw-2026-10-06.1"}}',true,now())`, [POLICY]);
  const { authorizeOwnedMedia } = await import("../mediaArch/ownedMedia.js");

  async function held() {
    const op = randomUUID();
    const sent = await call(messaging.sendMessage, { user: A, body: { threadId: T }, files: [pngFile()], key: op });
    assert.equal(sent.statusCode, 201, JSON.stringify(sent.body));
    const id = sent.body.payload.id;
    const adm = await one(`SELECT * FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(id)]);
    assert.equal(sent.body.payload._moderation.admission.state, "checking");
    return { id, op, adm };
  }
  async function claim(fixture) {
    // Isolate this synthetic job from earlier cases in the same rehearsal.
    await admin.query(`UPDATE moderation_media_jobs SET available_at=now()+interval '1 day' WHERE status='pending' AND admission_id<>$1`, [fixture.adm.id]);
    await admin.query(`UPDATE moderation_media_jobs SET available_at=now() WHERE admission_id=$1`, [fixture.adm.id]);
    const jobs = (await rows(`SELECT j FROM media_safety_claim_jobs_v1($1,20) j`, [WORKER])).map((r) => r.j);
    const job = jobs.find((j) => j.subjectId === String(fixture.id));
    assert.ok(job, "synthetic admission is claimable");
    return job;
  }
  function result(f, job, { action = "release", verdict = "pass", complete = true, capabilities, codes = [] } = {}) {
    return {
      schema: "rora.media-safety.v1", subject: { type: f.adm.subject_type, id: f.adm.subject_id, revision: f.adm.revision },
      objects: f.adm.objects.map(({ objectId, sha256, mime, bytes, class: kind }) => ({ objectId, sha256, mime, bytes, class: kind })),
      policy: { versionId: POLICY, version: "1.1.0", mappingVersion: "sfw-2026-10-06.1", required: f.adm.required_capabilities },
      capabilities: capabilities || { "suitability.image": { status: "completed", outcome: verdict } },
      suitability: { verdict, reasonCodes: codes }, childSafety: { status: "not_screened" },
      decision: { action, complete, writer: "system:media-worker", jobId: job.jobId },
    };
  }
  const apply = async (f, job, options) => (await one(`SELECT media_safety_apply_automated_decision_v1($1,$2,$3,$4,$5,$6,$7) r`,
    [job.jobId, WORKER, job.attempt, f.adm.id, f.adm.revision, POLICY, result(f, job, options)])).r;

  async function ownerAndDenied(f, state) {
    const own = await call(messaging.getThread, { user: A, params: { threadId: String(T) } });
    assert.equal(own.statusCode, 200);
    const list = await call(messaging.getThreads, { user: A });
    assert.equal(list.statusCode, 200);
    const receipt = await call(operations.getOperationResult, { user: A, params: { kind: "main_message", operationId: f.op } });
    assert.equal(receipt.statusCode, 200);
    const observedStates = {
      ledger: (await one(`SELECT state FROM media_admissions WHERE id=$1`, [f.adm.id])).state,
      thread: own.body.messages.find((m) => m.id === f.id)?._moderation.admission.state,
      threadPreview: own.body.thread.lastMessage?._moderation.admission.state,
      operation: receipt.body.result.payload._moderation.admission.state,
    };
    // The rail uses deliveredFilter for both owner and recipient. A held
    // first delivery must not become a rail preview or reorder the rail.
    assert.equal(list.body.threads.find((t) => Number(t.id) === T)?.lastMessage, null);
    const recipient = await call(messaging.getThread, { user: B, params: { threadId: String(T) } });
    assert.equal(recipient.statusCode, 200);
    const recipientRow = recipient.body.messages.find((m) => m.id === f.id);
    if (state === "refused") {
      // Existing removed-message contract permits only an empty shell.
      for (const row of [recipientRow, recipient.body.thread.lastMessage]) {
        assert.equal(row?.id, f.id);
        assert.equal(row._removed, true);
        assert.equal(row.body, null);
        assert.deepEqual(row.media, []);
        assert.equal(row.meta, undefined);
        assert.equal(row.attachments, undefined);
        assert.equal(row._moderation.admission, undefined);
      }
    } else {
      assert.equal(recipientRow, undefined);
      assert.notEqual(recipient.body.thread.lastMessage?.id, f.id);
    }
    const outsider = await call(messaging.getThread, { user: C, params: { threadId: String(T) } });
    assert.equal(outsider.statusCode, 404);
    for (const obj of f.adm.objects) for (const viewerId of [B, C, null])
      assert.equal(await authorizeOwnedMedia({ id: obj.objectId, viewerId }), null, `held bytes denied to ${viewerId}`);
    const effects = await one(`SELECT
      (SELECT count(*)::int FROM media_safety_release_outbox WHERE admission_id=$1) outbox,
      (SELECT count(*)::int FROM main_message_notification_jobs WHERE message_id=$2) push,
      (SELECT count(*)::int FROM inbox_events WHERE target_id=$3 AND user_id=$4) inbox,
      (SELECT coalesce(sum(unread_count),0)::int FROM main_thread_unread_counts_v1($4) WHERE thread_id=$5) unread`,
    [f.adm.id, f.id, String(f.id), B, T]);
    assert.deepEqual(effects, { outbox: 0, push: 0, inbox: 0, unread: 0 });
    assert.equal((await one(`SELECT visible_at FROM main_messages WHERE id=$1`, [f.id])).visible_at, null);
    const evidence = { messageId: f.id, state, sendInitialState: "checking", observedStates, ownerRailPreview: "absent (delivered messages only)", recipientHistory: state === "refused" ? "empty removed shell" : "absent", recipientPreview: state === "refused" ? "empty removed shell" : "absent", outsiderThread: 404, byteDenials: ["recipient", "outsider", "anonymous"], effects };
    (proof.receipt.c7A4ObservedStates ||= []).push(evidence);
    for (const [path, actual] of Object.entries(observedStates)) assert.equal(actual, state, `${path} agrees with ledger`);
    return evidence;
  }

  await proof.check("C7 A4 checking survives real thread/list/operation reads; held bytes and all delivery effects remain denied", async () => {
    const f = await held();
    return ownerAndDenied(f, "checking");
  });
  await proof.check("C7 A4 provider timeout: bounded failures become review, never refusal/release; all owner reads agree", async () => {
    const f = await held();
    let outcome;
    for (let i = 0; i < 3; i += 1) {
      const job = await claim(f);
      outcome = (await one(`SELECT media_safety_fail_job_v1($1,$2,$3,'provider_timeout',5,3) r`, [job.jobId, WORKER, job.attempt])).r;
      assert.equal(outcome.outcome, i < 2 ? "retry_scheduled" : "held_for_review");
    }
    assert.equal(outcome.reason, "screening_unavailable");
    return { ...(await ownerAndDenied(f, "awaiting_review")), attempts: 3, reason: outcome.reason };
  });
  for (const scenario of [
    { label: "provider error", options: { capabilities: { "suitability.image": { status: "failed", error: "UNAVAILABLE" } } }, reason: "required_capability_unavailable" },
    { label: "incomplete analysis", options: { complete: false }, reason: "coverage_incomplete" },
    { label: "explicit review", options: { action: "hold_review", verdict: "review", codes: ["awaiting_human_review"] }, reason: "awaiting_human_review" },
    { label: "explicit refusal", options: { action: "refuse", verdict: "refuse", codes: ["adult_policy_violation"] }, reason: "adult_policy_violation", state: "refused" },
  ]) {
    await proof.check(`C7 A4 ${scenario.label}: actual decision function and owner API states; no recipient bytes or effects`, async () => {
      const f = await held(), job = await claim(f);
      const outcome = await apply(f, job, scenario.options);
      assert.equal(outcome.outcome, scenario.state === "refused" ? "refused" : "held_for_review");
      assert.equal(outcome.reason, scenario.reason);
      return { ...(await ownerAndDenied(f, scenario.state || "awaiting_review")), reason: outcome.reason };
    });
  }
  await proof.check("C7 A4 genuine synthetic reviewer hold wins over a racing completed worker result; API still shows review", async () => {
    const f = await held(), job = await claim(f);
    const reviewer = await one(`INSERT INTO privileged_accounts (username,password_hash,totp_secret,tier) VALUES ('c7-a4-reviewer','synthetic','synthetic','mod') RETURNING id`);
    const session = await one(`INSERT INTO privileged_sessions (account_id,session_token_hash,tier_at_creation,expires_at)
      VALUES ($1,$2,'mod',now()+interval '1 hour') RETURNING id`, [reviewer.id, F.sha("c7-a4-session")]);
    const human = (await one(`SELECT media_safety_human_decision_v1($1,$2,$3,'hold',$4,'{}',false,'127.0.0.1','c7-a4-proof') r`, [f.adm.id, reviewer.id, session.id, f.adm.revision])).r;
    assert.equal(human.outcome, "held_for_review");
    const late = await apply(f, job);
    assert.equal(late.outcome, "stale");
    assert.equal((await one(`SELECT actioned_by FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=$1`, [String(f.id)])).actioned_by, reviewer.id);
    return { ...(await ownerAndDenied(f, "awaiting_review")), lateWorker: late.outcome, reviewerIdentity: "synthetic live session in disposable database" };
  });
  await proof.check("C7 A4 cancellation tombstone refuses a later media submission without a message or operation receipt", async () => {
    const op = randomUUID();
    const before = await one(`SELECT count(*)::int n FROM main_messages WHERE thread_id=$1`, [T]);
    const cancelled = await call(operations.cancelOperationRequest, { user: A, params: { kind: "main_message", operationId: op } });
    assert.deepEqual([cancelled.statusCode, cancelled.body.state], [200, "cancelled"]);
    const late = await call(messaging.sendMessage, { user: A, body: { threadId: T }, files: [pngFile()], key: op });
    assert.equal(late.statusCode, 409);
    assert.equal(late.body.code, "operation_cancelled");
    assert.equal(late.body.definite, true);
    const lookup = await call(operations.getOperationResult, { user: A, params: { kind: "main_message", operationId: op } });
    assert.deepEqual([lookup.statusCode, lookup.body.code, lookup.body.state], [404, "operation_cancelled", "cancelled"]);
    assert.deepEqual(await one(`SELECT count(*)::int n FROM main_messages WHERE thread_id=$1`, [T]), before);
    return { cancel: 200, lateMediaSend: 409, lookup: 404, state: "cancelled", newMessages: 0 };
  });
}
