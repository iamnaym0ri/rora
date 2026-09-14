// ACCOUNT DELETION THROUGH THE REAL ENTRY POINT AND WORKER — isolated current
// schema with the sealed phase, PostgREST, storage-api and a CDN stand-in.
//
//   sg docker -c "node tests/helpers/currentSchemaProofDatabase.mjs up --point=... --state=/abs/state.json"
//   node tests/accountLifecycleWorker.pgproof.mjs --state=/abs/state.json [--evidence=/abs/out.json]
//
// A synthetic account with the sealed representation (sealed address and
// birthday, sealed session, sealed direct messages) asks for deletion through
// `requestDeletion`, the handler behind POST /account/deletion. Nothing below
// calls the sweep or the purge: `startAccountLifecycleScheduler` claims the
// `essential.account_deletion` lease through essential_worker_v1 and runs the
// real sweep, media removal, database purge and session cleanup.
//
// The 30-day recovery period is asserted as issued, then only this synthetic
// request's due time is moved into the past, and between attempts the request
// lease and the worker's next-due time are moved to now — a controlled clock,
// not a shorter period. The first attempts meet an active safety evidence hold
// on one object; the hold is honoured, the worker is stopped and a new one is
// started after the hold ends. The only stand-in is Cloudflare's purge API.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";
import bcrypt from "bcrypt";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BL = path.resolve(HERE, "..");
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
if (!path.isAbsolute(opts.state || "")) throw new Error("--state=/absolute/state.json from currentSchemaProofDatabase.mjs is required");
const env = JSON.parse(readFileSync(opts.state, "utf8"));
const DB = env.databases.sealed;

// No `.env` may be read: shared/db.js calls dotenv.config() from the cwd.
process.chdir(mkdtempSync(path.join(os.tmpdir(), "rora-lifecycle-proof-")));
const { generateKeyMaterial, resetKeyringCache } = await import("../shared/protectedData.js");
Object.assign(process.env, {
  NODE_ENV: "test", LOG_LEVEL: process.env.RORA_PROOF_LOG_LEVEL || "silent",
  SUPABASE_URL: env.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: env.jwt.serviceKey, SUPABASE_ANON_KEY: env.jwt.anonKey,
  DATABASE_URL: `postgres://postgres@${env.host}:5432/${DB}`, SESSION_DATABASE_URL: `postgres://rora_session_store@${env.host}:5432/${DB}`,
  RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(), RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: generateKeyMaterial(),
  RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: generateKeyMaterial(),
  RORA_PROTECTED_FIELDS: "sealed", RORA_PROTECTED_CONVERSATIONS: "sealed", RORA_SESSION_LEGACY_READS: "false",
  CLOUDFLARE_PURGE_TOKEN: "proof-only", CLOUDFLARE_ZONE_ID: "0123456789abcdef0123456789abcdef", RORA_PUBLIC_MEDIA_ORIGIN: "https://api.rorasocial.com",
  RORA_MEDIA_CLEANUP_SCHEDULER: "true", SESSION_SECRET: randomUUID() + randomUUID(),
});
delete process.env.REDIS_URL;
resetKeyringCache();

// The one external stand-in: Cloudflare's purge endpoint accepts the request.
const purgeCalls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (url.startsWith("https://api.cloudflare.com/")) { purgeCalls.push(JSON.parse(init?.body || "{}").prefixes?.length || 0); return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "content-type": "application/json" } }); }
  if (!url.startsWith(env.supabaseUrl)) throw new Error(`proof egress refused: ${new URL(url).host}`);
  return realFetch(input, init);
};

const { supabase } = await import("../shared/db.js");
const { ProtectedSessionStore, registerProtectedSessionStore } = await import("../roraArch/services/protectedSessionStore.js");
const { requestDeletion } = await import("../roraArch/services/accountDeletionService.js");
const { startAccountLifecycleScheduler } = await import("../roraArch/services/accountLifecycleScheduler.js");
const { startMediaCleanupScheduler } = await import("../mediaArch/mediaRuntime.js");
const { flattenManifest } = await import("../roraArch/contracts/accountDeletion.js");
const fields = await import("../roraArch/contracts/protectedFields.js");
const conversations = await import("../roraArch/contracts/protectedConversations.js");

const store = registerProtectedSessionStore(new ProtectedSessionStore({ connectionString: process.env.SESSION_DATABASE_URL, pruneIntervalSeconds: 0, legacyReads: false }));
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora_lifecycle_proof" });
await db.connect();
const sql = async (text, params = []) => (await db.query(text, params)).rows;
const one = async (text, params = []) => (await sql(text, params))[0];
const count = async (text, params = []) => Number((await one(text, params)).n);

const checks = [];
async function check(name, fn) { await fn(); checks.push(name); console.log(`PASS ${name}`); }
const evidence = { observedAt: new Date().toISOString(), environment: "isolated current schema + sealed phase; PostgREST, storage-api; Cloudflare purge stand-in; synthetic rows only", attempts: [], checks };

// ── Synthetic people and content ───────────────────────────────────────────
const D = 9_100_001; const M = 9_100_002; const D2 = 9_100_003;
const password = `proof-${randomUUID()}`;
// Distinct display names: the staff-record review matches a person's name inside audit text,
// and the operator's references below must not collide with it.
async function account(id, username, email, name) {
  const row = { id, username, name, password: await bcrypt.hash(password, 4), ...fields.emailColumns({ id, email, mode: "sealed" }), ...fields.birthdayColumns({ id, birthDate: "1990-05-01", mode: "sealed" }) };
  const cols = Object.keys(row);
  await sql(`INSERT INTO rora(${cols.join(",")}) VALUES(${cols.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row));
  await sql(`INSERT INTO rora_main_settings(user_id, settings) VALUES($1, '{"verseSystem":{"data":{"allowPersonalization":true,"allowTasteLearning":true}}}')`, [id]);
}
await account(D, "departing-proof", "departing@example.invalid", "Departing Proofperson");
await account(M, "member-proof", "member@example.invalid", "Member Proofperson");
const [sD] = await sql("INSERT INTO verse_sub_accounts(user_id, versetype) VALUES($1,'aesthetics') RETURNING id", [D]);
const [sM] = await sql("INSERT INTO verse_sub_accounts(user_id, versetype) VALUES($1,'aesthetics') RETURNING id", [M]);

const bucket = "rora-media";
const objects = {};
for (const name of ["own", "shared", "held"]) {
  const id = randomUUID(); const key = `lifecycle-proof/${D}/${name}-${id}.png`;
  const { error } = await supabase.storage.from(bucket).upload(key, Buffer.from(`synthetic ${name} bytes`), { contentType: "image/png", upsert: false });
  if (error) throw new Error(`upload failed: ${error.message}`);
  await sql("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id) VALUES($1,$2,$3,$4)", [id, bucket, key, D]);
  objects[name] = { id, key };
}
const inStorage = async (key) => count("SELECT count(*) n FROM storage.objects WHERE bucket_id=$1 AND name=$2", [bucket, key]);

const [post] = await sql("INSERT INTO rora_posts(user_id, post_type, visibility, text_content, media) VALUES($1,'post','public','departing post',$2) RETURNING id", [D, JSON.stringify([{ url: `/media/owned/${objects.own.id}` }, { url: `/media/owned/${objects.held.id}` }])]);
const [memberPost] = await sql("INSERT INTO rora_posts(user_id, post_type, visibility, text_content, media) VALUES($1,'post','public','member post reusing a shared image',$2) RETURNING id", [M, JSON.stringify([{ url: `/media/owned/${objects.shared.id}` }])]);
await sql("UPDATE rora_posts SET media=$2 WHERE id=$1", [post.id, JSON.stringify([{ url: `/media/owned/${objects.own.id}` }, { url: `/media/owned/${objects.held.id}` }, { url: `/media/owned/${objects.shared.id}` }])]);
const [comment] = await sql("INSERT INTO rora_comments(user_id, post_id, text) VALUES($1,$2,'member contribution on the departing post') RETURNING id", [M, post.id]);

const [thread] = await sql("INSERT INTO dm_threads(verse_type) VALUES('aesthetics') RETURNING id");
await sql("INSERT INTO dm_members(thread_id, subaccount_id) VALUES($1,$2),($1,$3)", [thread.id, sD.id, sM.id]);
const dMessageId = randomUUID(); const mReplyId = randomUUID();
const dm = (id, sender, text, replyTo = null) => { const c = conversations.messageColumns({ table: "dm_messages", id, text }); return sql(`INSERT INTO dm_messages(id, thread_id, sender_subaccount_id, reply_to_message_id, ${Object.keys(c).join(",")}) VALUES($1,$2,$3,$4,${Object.keys(c).map((_, i) => `$${i + 5}`).join(",")})`, [id, thread.id, sender, replyTo, ...Object.values(c)]); };
await dm(dMessageId, sD.id, "sealed message from the departing account");
await dm(mReplyId, sM.id, "sealed reply from the member", dMessageId);
// The member blocks the departing account after replying: the purge must still detach that reply.
await sql("INSERT INTO user_blocks(user_id, blocked_user_id, kind) VALUES($1,$2,'block')", [M, D]);

await sql("INSERT INTO friend_activity_events(friend_user_id, actor_user_id, event_type, payload) VALUES($1,$2,'friend_posted_main_content','{}'),($2,$1,'friend_posted_main_content','{}')", [D, M]);
await sql("INSERT INTO privacy_choices(user_id, path, value, source) VALUES($1,'privacy.profileVisibility','\"friends\"','settings_explicit_v1')", [D]);
await sql("INSERT INTO verse_user_tag_weights(user_id, tag) VALUES($1,'synthetic-tag')", [D]);
await sql("INSERT INTO verse_hub_events(user_id, verse_key, event_type) VALUES($1,'synthetic','view')", [D]);
await sql(`UPDATE rora_main_settings SET settings = jsonb_set(settings, '{verseSystem,data,allowPersonalization}', 'false') WHERE user_id=$1`, [D]);
await sql("INSERT INTO account_restore_restrictions(user_id, restoration_reference, reason, captured_at, review_after) VALUES($1,'synthetic-restore','restricted_at_restore',now(),now()+interval '1 day')", [D]);
await sql("INSERT INTO safety_media_holds(case_reference, bucket, object_key, assessment_ref, report_reference, reported_at, expires_at, review_at) VALUES('synthetic-case',$1,$2,'synthetic-assessment','synthetic-report',now(),now()+interval '7 days',now()+interval '1 day')", [bucket, objects.held.key]);
// A restricted staff note that names the departing person only by email address, and the
// privacy-request task an operator reviews it under.
const actor = randomUUID(); const task = randomUUID();
await sql("INSERT INTO privileged_accounts(id, username, password_hash, totp_secret, tier) VALUES($1,'lifecycle-proof-operator','synthetic','synthetic','root')", [actor]);
await sql("INSERT INTO legal_admin_tasks(id, case_reference, actor_account_id, purpose, subject_user_id, identity_review_reference, expires_at) VALUES($1,'synthetic:privacy-request',$2,'privacy_request',$3,'synthetic:identity-review',now()+interval '2 hours')", [task, actor, D]);
const [note] = await sql("INSERT INTO user_case_notes(author_account_id, author_username, author_tier, body) VALUES($1,'lifecycle-proof-operator','root','Follow up by writing to departing@example.invalid about the report.') RETURNING id", [actor]);
const currentSid = `proof-current-${randomUUID()}`; const otherSid = `proof-other-${randomUUID()}`;
const cookie = { originalMaxAge: 86_400_000, expires: new Date(Date.now() + 86_400_000).toISOString(), httpOnly: true, path: "/" };
for (const sid of [currentSid, otherSid]) await new Promise((resolve, reject) => store.set(sid, { cookie, user: { id: D, username: "departing-proof" }, lastActivity: Date.now() }, (e) => (e ? reject(e) : resolve())));

await check("fixture carries the sealed representation and every relationship under test", async () => {
  const row = await one("SELECT email, email_enc, email_bidx, birth_date, birth_date_enc FROM rora WHERE id=$1", [D]);
  assert.equal(row.email, null); assert.ok(row.email_enc && row.email_bidx); assert.equal(row.birth_date, null); assert.ok(row.birth_date_enc);
  assert.equal(await count("SELECT count(*) n FROM session WHERE (sess->>'enc') IS NOT NULL AND sess->'user'->>'id'=$1", [String(D)]), 2);
  assert.equal(await count("SELECT count(*) n FROM dm_messages WHERE thread_id=$1 AND content_enc IS NOT NULL", [thread.id]), 2);
  assert.equal(await count("SELECT count(*) n FROM privacy_choices WHERE user_id=$1", [D]), 1);
  assert.equal((await one("SELECT pending FROM learning_cleanup_state WHERE user_id=$1", [D])).pending, true);
  assert.ok(await count("SELECT count(*) n FROM media_storage_references WHERE owner_user_id=$1", [D]) >= 3);
  assert.equal(await count("SELECT count(*) n FROM media_storage_references WHERE owner_user_id=$1 AND object_key=$2", [M, objects.shared.key]), 1);
  assert.equal(await count("SELECT count(*) n FROM account_restore_restrictions WHERE user_id=$1", [D]), 1);
  for (const o of Object.values(objects)) assert.equal(await inStorage(o.key), 1);
});

// ── Regressions: what the purge did before this pass, inside a rolled-back transaction ──
async function claimedRequest(userId) {
  const [r] = await sql("SELECT * FROM request_account_deletion_v2($1)", [userId]);
  await sql("UPDATE account_deletion_requests SET purge_after=clock_timestamp()-interval '1 second' WHERE id=$1", [r.id]);
  const [c] = await sql("SELECT * FROM claim_account_purge_v2($1)", [r.id]);
  await sql("INSERT INTO account_copy_reviews(request_id, inventory_complete, copy_actions_complete, evidence_reference, next_review_at) VALUES($1,true,true,'synthetic proof: no copies outside the fixture',now()+interval '1 day')", [c.id]);
  for (const step of ["media", "derived_data", "retained_copies"]) await sql("SELECT record_account_cleanup_step_v2($1,$2,$3)", [c.id, c.claim_token, step]);
  return c;
}
await check("regression: the manifest before this pass is refused by the purge (unclassified foreign key)", async () => {
  const before = execFileSync("git", ["-C", path.resolve(BL, ".."), "show", "859c2219:backend-logic/roraArch/contracts/accountDeletion.js"], { encoding: "utf8" });
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), "rora-manifest-")), "accountDeletion.mjs"); writeFileSync(file, before);
  const old = await import(pathToFileURL(file).href);
  await sql("BEGIN");
  try {
    await account(D2, "regression-proof", "regression@example.invalid", "Regression Proofperson");
    const c = await claimedRequest(D2);
    await sql("SAVEPOINT old_manifest");
    await assert.rejects(sql("SELECT purge_account_database_v2($1,$2,$3)", [c.id, c.claim_token, JSON.stringify(old.flattenManifest())]), /unclassified_account_reference: (learning_cleanup_state|privacy_choices)\.user_id/);
    await sql("ROLLBACK TO SAVEPOINT old_manifest");
    await sql("SELECT purge_account_database_v2($1,$2,$3)", [c.id, c.claim_token, JSON.stringify(flattenManifest())]);
    assert.equal(await count("SELECT count(*) n FROM rora WHERE id=$1", [D2]), 0);
  } finally { await sql("ROLLBACK"); }
});
await check("regression: without the detachment rule the block guard stops the purge on another member's comment", async () => {
  const fixed = readFileSync(path.join(BL, "scripts/sql/2026-09-14_purge_detachment_guards.sql"), "utf8");
  const guard = fixed.slice(fixed.indexOf("CREATE OR REPLACE FUNCTION public.guard_blocked_contact_v1()"), fixed.indexOf("CREATE OR REPLACE FUNCTION public.guard_account_content_write()"));
  const previous = guard.replace(/ IF TG_OP='UPDATE' AND public\.content_free_detachment_v1\(to_jsonb\(OLD\),to_jsonb\(NEW\)\) THEN\n  RETURN NEW; -- Removing a link to someone's content creates no contact\.\n END IF;\n/, "");
  assert.notEqual(previous, guard);
  await sql("BEGIN");
  try {
    await sql(previous);
    await account(D2, "regression-proof", "regression@example.invalid", "Regression Proofperson");
    const [p] = await sql("INSERT INTO rora_posts(user_id, post_type, visibility, text_content) VALUES($1,'post','public','regression post') RETURNING id", [D2]);
    await sql("INSERT INTO rora_comments(user_id, post_id, text) VALUES($1,$2,'member comment')", [M, p.id]);
    const c = await claimedRequest(D2);
    await assert.rejects(sql("SELECT purge_account_database_v2($1,$2,$3)", [c.id, c.claim_token, JSON.stringify(flattenManifest())]), /blocked_contact/);
  } finally { await sql("ROLLBACK"); }
});

// ── Entry point ─────────────────────────────────────────────────────────────
const response = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
await requestDeletion({ session: { user: { id: D } }, user: null, sessionID: currentSid, body: { password, reason: "no_longer_needed" }, ip: "203.0.113.10", headers: {} }, response);
const request = await one("SELECT * FROM account_deletion_requests WHERE cleanup_user_id=$1", [D]);
await check("the deletion handler accepts the password, issues the 30-day recovery period, hides the account and ends the other session", async () => {
  assert.equal(response.statusCode, 200, JSON.stringify(response.body));
  assert.equal(Date.parse(request.purge_after) - Date.parse(request.requested_at), 30 * 86_400_000);
  assert.equal((await one("SELECT account_is_hidden($1) h", [D])).h, true);
  assert.equal(await count("SELECT count(*) n FROM lifecycle_hidden_subjects('post', ARRAY[$1::text])", [String(post.id)]), 1);
  const remaining = await sql("SELECT sid FROM session WHERE sess->'user'->>'id'=$1", [String(D)]);
  assert.equal(remaining.length, 1);
});

// Controlled clock: this synthetic request becomes due; the period itself was asserted above.
await sql("UPDATE account_deletion_requests SET requested_at=requested_at-interval '30 days 1 second', purge_after=purge_after-interval '30 days 1 second' WHERE id=$1", [request.id]);
// The server starts two workers: the lifecycle scheduler and the media cleanup scheduler, which drains
// CDN invalidation (two accepted purge passes at least 60 seconds apart). Its operator alert is silenced.
const quietLog = { info() {}, error() {}, warn() {} };
const mediaScheduler = startMediaCleanupScheduler({ intervalMs: 10_000, log: quietLog, attention: async () => {} });
// The operator's copy inventory for this account, as the restricted case workflow records it.
await sql("INSERT INTO account_copy_reviews(request_id, inventory_complete, copy_actions_complete, evidence_reference, next_review_at) VALUES($1,true,true,'synthetic proof: no copies outside the fixture',now()+interval '7 days')", [request.id]);

const worker = async (name) => one("SELECT runs, token, last_succeeded_at, first_failed_at, error_code FROM essential_worker_state WHERE name=$1", [name]);
async function advanceClock() {
  await sql("UPDATE account_deletion_requests SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1 AND status='purging' AND lease_until>clock_timestamp()", [request.id]);
  await sql("UPDATE essential_worker_state SET next_due_at=clock_timestamp()-interval '1 second' WHERE name='essential.account_deletion' AND token IS NULL AND next_due_at>clock_timestamp()");
}
// One purge attempt = one new claim of this request by the worker. Until that claim happens the
// request lease and the worker's next-due time are kept in the past (the controlled clock).
async function attempt(label) {
  const before = (await one("SELECT attempts FROM account_deletion_requests WHERE id=$1", [request.id])).attempts;
  const until = Date.now() + 240_000;
  for (;;) {
    const r = await one("SELECT status, attempts, last_error_code FROM account_deletion_requests WHERE id=$1", [request.id]);
    const w = await worker("essential.account_deletion");
    if (r.status === "purged" || (r.attempts > before && w && !w.token)) break;
    if (Date.now() > until) throw new Error(`no new claim by the worker (${label})`);
    if (r.attempts === before && (!w || !w.token)) await advanceClock();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const r = await one("SELECT status, attempts, last_error_code FROM account_deletion_requests WHERE id=$1", [request.id]);
  const w = await worker("essential.account_deletion");
  evidence.attempts.push({ label, status: r.status, claims: r.attempts, lastRecordedStepError: r.last_error_code, workerError: w?.error_code ?? null, workerRuns: Number(w?.runs ?? 0) });
  return r;
}

let scheduler = startAccountLifecycleScheduler({ intervalMs: 1000, log: { info() {}, error() {}, warn() {} } });
let state = await attempt("first run: a staff note names the account by address only");
await check("a staff note naming the sealed account only by email address stops erasure; it is a review candidate only with the opened address", async () => {
  assert.notEqual(state.status, "purged");
  assert.equal((await one("SELECT last_error_code FROM account_deletion_requests WHERE id=$1", [request.id])).last_error_code, "admin_records_review_required");
  assert.equal(await count("SELECT count(*) n FROM rora WHERE id=$1", [D]), 1);
  const noteCandidate = "SELECT count(*) n FROM admin_privacy_candidates_v1($1,$2,$3,$4) c WHERE c->>'kind'='note' AND c->>'key'=$5";
  assert.equal(await count(noteCandidate, [task, actor, D, null, String(note.id)]), 0);
  assert.equal(await count(noteCandidate, [task, actor, D, "departing@example.invalid", String(note.id)]), 1);
});
// The operator's review: redact the address from the note, with a recorded erasure clearance.
const noteHash = (await one("SELECT admin_record_hash_v1('note',$1) h", [String(note.id)])).h;
await sql("SELECT apply_admin_record_review_v1($1,$2,$3,'note',$4,$5,'redact',$6,$7,$8)", [task, actor, D, String(note.id), noteHash,
  { body: "Follow up about the report; contact details redacted after review." },
  { assessment_reference: "synthetic:assessment", purpose: "rights_compliance", review_due_at: new Date(Date.now() + 14 * 86_400_000).toISOString(), expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(), erasure_cleared: "true", erasure_review_reference: "synthetic:erasure-review" },
  "departing@example.invalid"]);
for (let i = 0; i < 2 && state.status !== "purged"; i += 1) state = await attempt(`retry ${i + 1}, hold active`);
// Restart: the worker process goes away (its in-flight run finishes first).
scheduler.stop();
for (const until = Date.now() + 60_000; (await worker("essential.account_deletion")).token && Date.now() < until;) await new Promise((resolve) => setTimeout(resolve, 250));
await check("after the note review, only the active safety evidence hold stops the purge: the account stays hidden, the held object stays", async () => {
  assert.notEqual(state.status, "purged");
  assert.equal(await count("SELECT count(*) n FROM rora WHERE id=$1", [D]), 1);
  assert.equal((await one("SELECT account_is_hidden($1) h", [D])).h, true);
  assert.equal(await inStorage(objects.held.key), 1);
  assert.equal(await count("SELECT count(*) n FROM media_erasure_ledger WHERE object_key=$1", [objects.held.key]), 0);
  const w = await worker("essential.account_deletion");
  assert.equal(w.error_code, "essential_cleanup_pending"); assert.ok(w.first_failed_at);
  // Diagnosis under this claim, rolled back: the staff review passes; the hold refuses removal.
  const token = (await one("SELECT claim_token FROM account_deletion_requests WHERE id=$1", [request.id])).claim_token;
  await sql("UPDATE account_deletion_requests SET lease_until=clock_timestamp()+interval '5 minutes' WHERE id=$1", [request.id]);
  await sql("BEGIN");
  try {
    await sql("SELECT assert_admin_erasure_ready_v1($1,$2,$3)", [request.id, token, "departing@example.invalid"]);
    await assert.rejects(sql("SELECT begin_media_storage_removal_v1($1,$2,'account',$3,$4)", [bucket, objects.held.key, String(request.id), token]), /media_safety_evidence_hold/);
  } finally { await sql("ROLLBACK"); }
});

// The hold ends; a new worker takes over.
await sql("UPDATE safety_media_holds SET expires_at=now()-interval '1 second', review_at=now()-interval '2 seconds' WHERE object_key=$1", [objects.held.key]);
scheduler = startAccountLifecycleScheduler({ intervalMs: 1000, log: { info() {}, error() {}, warn() {} } });
for (let i = 0, until = Date.now() + 10 * 60_000; state.status !== "purged" && Date.now() < until; i += 1) {
  // A pending CDN drain is real time, not clock control: give the media worker its window.
  if (state.last_error_code === "media_purge_pending") await new Promise((resolve) => setTimeout(resolve, 20_000));
  state = await attempt(`after restart ${i + 1}`);
}
scheduler.stop(); mediaScheduler.stop();

await check("after the hold ends, a restarted worker completes the purge and records success", async () => {
  assert.equal(state.status, "purged", JSON.stringify(evidence.attempts));
  const r = await one("SELECT user_id, cleanup_user_id, reason_code, additional_info, plan_snapshot FROM account_deletion_requests WHERE id=$1", [request.id]);
  assert.equal(r.user_id, null); assert.equal(r.cleanup_user_id, null); assert.equal(r.reason_code, null); assert.deepEqual(r.plan_snapshot, {});
  assert.equal(await count("SELECT count(*) n FROM account_erasure_ledger WHERE user_id=$1", [D]), 1);
  assert.equal(await count("SELECT count(*) n FROM rora WHERE id=$1", [D]), 0);
  const w = await worker("essential.account_deletion");
  assert.equal(w.error_code, null); assert.ok(w.last_succeeded_at); assert.ok(w.runs >= evidence.attempts.length);
  assert.ok(purgeCalls.length >= 1);
});
await check("privacy_choices and learning_cleanup_state went with the account; so did the learning data the queue targets", async () => {
  assert.equal(await count("SELECT count(*) n FROM privacy_choices WHERE user_id=$1", [D]), 0);
  assert.equal(await count("SELECT count(*) n FROM learning_cleanup_state WHERE user_id=$1", [D]), 0);
  assert.equal(await count("SELECT count(*) n FROM verse_user_tag_weights WHERE user_id=$1", [D]), 0);
  assert.equal(await count("SELECT count(*) n FROM verse_hub_events WHERE user_id=$1", [D]), 0);
});
await check("account_restore_restrictions no longer names the erased account; the erasure ledger still hides the id from a restore", async () => {
  assert.equal(await count("SELECT count(*) n FROM account_restore_restrictions WHERE user_id=$1", [D]), 0);
  assert.equal((await one("SELECT account_is_hidden($1) h", [D])).h, true);
});
await check("media references no longer name the account; the member's reference keeps the shared object; own and formerly held objects are removed and ledgered", async () => {
  assert.equal(await count("SELECT count(*) n FROM media_storage_references WHERE owner_user_id=$1", [D]), 0);
  assert.equal(await count("SELECT count(*) n FROM media_storage_references WHERE owner_user_id=$1 AND object_key=$2 AND active", [M, objects.shared.key]), 1);
  assert.equal(await inStorage(objects.shared.key), 1);
  for (const o of [objects.own, objects.held]) {
    assert.equal(await inStorage(o.key), 0);
    assert.equal(await count("SELECT count(*) n FROM media_erasure_ledger WHERE object_key=$1", [o.key]), 1);
  }
  assert.equal(await count("SELECT count(*) n FROM owned_media_objects WHERE owner_user_id=$1", [D]), 0);
});
await check("both sides of the friend feed that named the account are gone", async () => {
  assert.equal(await count("SELECT count(*) n FROM friend_activity_events WHERE friend_user_id=$1 OR actor_user_id=$1", [D]), 0);
});
await check("the member's comment and blocked-thread reply survive, detached from the erased content", async () => {
  const c = await one("SELECT post_id, text FROM rora_comments WHERE id=$1", [comment.id]);
  assert.equal(c.post_id, null); assert.equal(c.text, "member contribution on the departing post");
  const reply = await one("SELECT reply_to_message_id, content_enc FROM dm_messages WHERE id=$1", [mReplyId]);
  assert.equal(reply.reply_to_message_id, null); assert.ok(reply.content_enc);
  assert.equal(conversations.openMessage({ table: "dm_messages", id: mReplyId, sealed: reply.content_enc }), "sealed reply from the member");
  assert.equal(await count("SELECT count(*) n FROM dm_messages WHERE id=$1", [dMessageId]), 0);
  assert.equal(await count("SELECT count(*) n FROM rora_posts WHERE id=$1", [memberPost.id]), 1);
});
await check("the reviewed staff note survives without the address; its control records the clearance", async () => {
  const n = await one("SELECT body FROM user_case_notes WHERE id=$1", [note.id]);
  assert.ok(n && !n.body.includes("@"));
  assert.ok(await count("SELECT count(*) n FROM admin_record_controls WHERE record_kind='note' AND record_key=$1 AND erasure_clearances ? $2", [String(note.id), String(D)]) === 1);
});
await check("no session row names the erased account", async () => {
  assert.equal(await count("SELECT count(*) n FROM session WHERE sess->'user'->>'id'=$1", [String(D)]), 0);
});

evidence.completedAt = new Date().toISOString();
if (opts.evidence) writeFileSync(opts.evidence, JSON.stringify(evidence, null, 2) + "\n");
await db.end(); await store.pool?.end?.();
console.log(`${checks.length} lifecycle checks passed`);
process.exit(0);
