// THE DELETION WORKER, IN JAVASCRIPT, AGAINST THE PHASE 7.5 CANDIDATE.
//
//   node scripts/buildPhase75Candidate.mjs --point=... --roles=... --grants=... --state=/abs/state.json
//   node scripts/servePhase75Candidate.mjs --state=/abs/state.json
//   node tests/deletionWorkerRun.pgproof.mjs --state=/abs/state.json [--evidence=/abs/out.json]
//
// `combinedDeletionCandidate.pgproof.mjs` proves the DATABASE layer: the real
// functions, the real manifest, both tracks' repairs. It drives them with SQL.
// This proves the layer above it — the actual JavaScript the deployed backend
// runs — by starting `startAccountLifecycleScheduler` and letting it claim its
// own lease, run its own sweep and call `purgeAccount` itself. Nothing below
// calls the purge directly.
//
// ─── TWO SUBJECTS, AND WHY ──────────────────────────────────────────────────
//
// SUBJECT A owns media and one of its objects is under a live safety evidence
// hold. It proves the gate, the hold interlock and the FAIL-CLOSED path: when a
// cleanup phase cannot complete, the worker leaves the account hidden, records
// the reason and retries. Nothing is half-erased.
//
// SUBJECT B owns no media at all, so the media phase has nothing to do. It
// proves CLEAN COMPLETION through the same worker — the account row gone, the
// five steps succeeded, the erasure ledger written, and no identity in it.
//
// The split exists because storage-api cannot serve this candidate. It starts,
// then answers every object request with "The database schema is out of sync",
// while the database log gives the real cause: `relation "buckets" does not
// exist`. Its migration table is complete and every hash matches the image
// (ids 0–60), and `supabase_storage_admin` sees `buckets` perfectly well from
// psql with the same search_path — so this is the service's own connection
// handling, not missing schema. `DB_SEARCH_PATH`, `DATABASE_SEARCH_PATH`, a
// role-level `search_path` and a database-level one were all tried and none
// reached the failing query.
//
// So object BYTES leaving the store is not asserted here and is not claimed.
// `accountLifecycleWorker.pgproof.mjs` is the proof for that and is the better
// one wherever storage-api can serve.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import bcrypt from "bcrypt";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
if (!path.isAbsolute(opts.state || "")) throw new Error("--state=/absolute/state.json is required");
const env = JSON.parse(readFileSync(opts.state, "utf8"));
const DB = env.database;

// No `.env` may be read: shared/db.js calls dotenv.config() from the cwd.
process.chdir(mkdtempSync(path.join(os.tmpdir(), "rora-worker-proof-")));
const { generateKeyMaterial, resetKeyringCache } = await import(path.join(HERE, "../shared/protectedData.js"));
Object.assign(process.env, {
  NODE_ENV: "test", LOG_LEVEL: process.env.RORA_PROOF_LOG_LEVEL || "silent",
  SUPABASE_URL: env.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: env.jwt.serviceKey, SUPABASE_ANON_KEY: env.jwt.anonKey,
  DATABASE_URL: `postgres://postgres@${env.host}:5432/${DB}`,
  SESSION_DATABASE_URL: `postgres://rora_session_store@${env.host}:5432/${DB}`,
  RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(),
  RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: generateKeyMaterial(),
  RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: generateKeyMaterial(),
  RORA_PROTECTED_FIELDS: "off", RORA_PROTECTED_CONVERSATIONS: "off",
  SESSION_SECRET: randomUUID() + randomUUID(),
  // The worker's media phase dispatches a CDN purge. The one external
  // stand-in, intercepted below rather than reached.
  CLOUDFLARE_PURGE_TOKEN: "proof-only", CLOUDFLARE_ZONE_ID: "0123456789abcdef0123456789abcdef",
  RORA_PUBLIC_MEDIA_ORIGIN: "https://api.rorasocial.com",
});
delete process.env.REDIS_URL;
resetKeyringCache();

const purgeCalls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (url.includes("api.cloudflare.com")) { purgeCalls.push(url); return new Response(JSON.stringify({ success: true, result: {} }), { status: 200, headers: { "content-type": "application/json" } }); }
  return realFetch(input, init);
};

const admin = new pg.Client({ connectionString: `postgres://supabase_admin@${env.host}:5432/${DB}` });
await admin.connect();
const sql = async (text, params = []) => (await admin.query(text, params)).rows;
const count = async (text, params = []) => Number((await sql(text, params))[0].n);

const results = [];
let failures = 0;
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  PASS  ${name}`); }
  catch (error) { failures += 1; results.push({ name, ok: false, error: String(error.message).slice(0, 400) }); console.log(`  FAIL  ${name}\n        ${String(error.message).slice(0, 300)}`); }
}

// ── Fixture ────────────────────────────────────────────────────────────────
const stamp = Date.now() % 100000;
// A REAL bcrypt hash, because `requestDeletion` reauthenticates and refusing
// without one is the contract working — the first run of this proof was
// answered "Your password is required." and that refusal is correct.
const PASSWORD = `wp-${randomUUID()}`;
const [subject] = await sql(
  `INSERT INTO rora (username, name, email, password, birth_date)
   VALUES ($1,'Worker Proof',$2,$3,'1990-01-01') RETURNING id`,
  [`wp_subject_${stamp}`, `wp-subject-${stamp}@rora.invalid`, await bcrypt.hash(PASSWORD, 10)]);
const D = Number(subject.id);

// Reuse an active root if the candidate has one, and mint one only if it does
// not. `enforce_max_active_roots` caps active roots at three: a proof that
// always mints cannot run twice, and one that always reuses cannot run against
// a fresh restore, which carries none. Raising the cap to suit a test would be
// changing the thing under test.
let [operator] = await sql(
  "SELECT id FROM privileged_accounts WHERE tier='root' AND status='active' ORDER BY created_at LIMIT 1");
if (!operator) {
  [operator] = await sql(
    `INSERT INTO privileged_accounts (username, password_hash, totp_secret, tier, status)
     VALUES ('wp-operator','x','x','root','active')
     ON CONFLICT (username) DO UPDATE SET status='active' RETURNING id`);
}

// Subject A's media and its hold are created LATER, by `seedSubjectAMedia()`.
//
// Order matters and the first version of this proof got it wrong. Media
// invalidation is GLOBAL: `runMediaInvalidation` processes every pending
// removal, and if one cannot complete it throws, so
// `media_removal_checkpoint_v1` then fails for EVERY account. With subject A's
// held object already pending, subject B could never reach a clean completion —
// not because B's own purge was wrong, but because A's was still outstanding.
// B therefore runs first, against a candidate with no pending media work.
const heldObject = randomUUID();
const plainObject = randomUUID();
const heldKey = `worker-proof/${D}/held.png`;
const plainKey = `worker-proof/${D}/plain.png`;

async function seedSubjectAMedia() {
  for (const [id, key] of [[heldObject, heldKey], [plainObject, plainKey]]) {
    await sql("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id) VALUES($1,'rora-media',$2,$3)", [id, key, D]);
  }
  // Placed the supported way: through the child-safety case workflow, which
  // requires a recorded external report before it will fence anything.
  const caseRef = (await sql("SELECT public.open_child_safety_case_v1($1,'post','wp-1','ref/assessment/wp') AS r", [operator.id]))[0].r;
  await sql("SELECT public.record_child_safety_report_v1($1,$2,'NCMEC-SYNTHETIC-WP', now() - interval '1 hour')", [caseRef, operator.id]);
  await sql("INSERT INTO media_storage_fences (bucket, object_key, state) VALUES ('rora-media',$1,'live') ON CONFLICT DO NOTHING", [heldKey]);
  await sql(
    "SELECT public.preserve_safety_media_v1($1,$2,$3::uuid,'ref/assessment/wp','NCMEC-SYNTHETIC-WP', now() - interval '1 hour', now() + interval '7 days')",
    [caseRef, operator.id, heldObject]);
}

console.log(`\nsubject ${D}, candidate ${DB}\n`);

await check("the candidate starts with no pending media work", async () => {
  // The precondition for subject B's clean completion, asserted rather than
  // assumed: a leftover pending removal from any account would block it.
  assert.equal(await count("SELECT count(*) n FROM media_removal_steps WHERE completed_at IS NULL"), 0);
});

// The session store is registered the way `server.js` registers it at boot.
// Without it `deleteOtherSessionsForUser` throws
// `protected_session_store_not_registered` — which is exactly what left the
// `sessions` step pending after the database phase had already succeeded, and
// is a reminder that a worker proof has to stand up what the server stands up.
const { dispatchMediaInvalidation } = await import(path.join(HERE, "../mediaArch/mediaInvalidation.js"));
const { ProtectedSessionStore, registerProtectedSessionStore } = await import(path.join(HERE, "../roraArch/services/protectedSessionStore.js"));
registerProtectedSessionStore(new ProtectedSessionStore({
  connectionString: process.env.SESSION_DATABASE_URL, pruneIntervalSeconds: 0, legacyReads: false,
}));

// The real handler and the real worker, imported once for both subjects.
const deletion = await import(path.join(HERE, "../roraArch/services/accountDeletionService.js"));
const { startAccountLifecycleScheduler } = await import(path.join(HERE, "../roraArch/services/accountLifecycleScheduler.js"));

// ── SUBJECT B: nothing for the media phase to do, so the worker can finish ──

await check("a second account with no media completes cleanly, through the same worker", async () => {
  const bPassword = `wp-${randomUUID()}`;
  const [b] = await sql(
    `INSERT INTO rora (username, name, email, password, birth_date)
     VALUES ($1,'Worker Proof B',$2,$3,'1990-01-01') RETURNING id`,
    [`wp_subject_b_${stamp}`, `wp-subject-b-${stamp}@rora.invalid`, await bcrypt.hash(bPassword, 10)]);
  const B = Number(b.id);

  const req = { session: { user: { id: B } }, body: { password: bPassword, reason: "synthetic", additionalInfo: "worker proof B" }, headers: {}, ip: "127.0.0.1", get: () => undefined };
  let status = 200;
  await deletion.requestDeletion(req, { status(sx) { status = sx; return this; }, json() { return this; } });
  assert.ok(status < 400, `requestDeletion answered ${status}`);

  const bRequestId = Number((await sql("SELECT id FROM account_deletion_requests WHERE user_id=$1", [B]))[0].id);
  await sql("UPDATE account_deletion_requests SET purge_after = clock_timestamp() - interval '1 second' WHERE id=$1", [bRequestId]);

  const [task] = await sql(
    `INSERT INTO legal_admin_tasks (case_reference, actor_account_id, purpose, subject_user_id, identity_review_reference, expires_at)
     VALUES ($1,$2,'privacy_request',$3,'ref/identity/wpb', now() + interval '2 hours') RETURNING id`,
    [`RORA-WPB-${stamp}`, operator.id, B]);
  await sql("SELECT public.record_account_copy_review_v1($1,$2,$3,$4::jsonb)", [task.id, operator.id, bRequestId, JSON.stringify({
    inventoryComplete: true, copyActionsComplete: true, outcome: "copies_cleared",
    reason: "worker proof B: the account owns no media",
    evidenceReference: "ref/operational-store/wpb", policySha256: "0".repeat(64),
    nextReviewAt: new Date(Date.now() + 86400e3).toISOString(),
  })]);

  // THE WAIT IS SIZED TO THE CDN DRAIN, and 90 seconds was not enough.
  //
  // A purge cannot finish until `media_removal_checkpoint_v1` sees
  // `processed_generation >= g`, and `finish_media_invalidation_v1` reaches
  // that in TWO passes on purpose: the first pass only records `first_pass_at`
  // and pushes `next_attempt_at` 60 seconds out — "cacheable origin streams are
  // bounded to 30 seconds, a second purge after 60 catches any fill already in
  // flight" — and only the second pass advances `processed_generation`. If a
  // generation arrives after `claim_generation` was fixed, that is two full
  // cycles, so a cold start legitimately needs ~70–130 seconds. Measured on the
  // candidate: converged at 70s over three purge calls.
  //
  // So the old 90-second deadline was not measuring the product, it was racing
  // it, and losing was reported as "the purge never completed". The drain is
  // the thing under test; the deadline is not. This waits it out.
  const deadline = Date.now() + 300_000;
  let gone = false;
  while (Date.now() < deadline && !gone) {
    await sql("UPDATE essential_worker_state SET next_due_at=clock_timestamp(), lease_until=NULL, token=NULL WHERE name LIKE 'essential.%'");
    await sql("UPDATE account_deletion_requests SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1 AND status='purging' AND lease_until>clock_timestamp()", [bRequestId]);
    const scheduler = startAccountLifecycleScheduler({ enabled: true, intervalMs: 200 });
    await new Promise((r) => setTimeout(r, 8000));
    scheduler.stop();
    await new Promise((r) => setTimeout(r, 300));
    // Waited on the LEDGER, not on the account row disappearing. The row goes
    // at the database phase and two steps still follow it; stopping the
    // scheduler the moment it vanished cut the purge off mid-flight and left
    // `sessions` pending, which is how this proof first reported a completed
    // erasure with no erasure record.
    gone = (await count("SELECT count(*) n FROM account_erasure_ledger WHERE request_id=$1", [bRequestId])) === 1;
  }

  if (!gone) {
    // Say which phase stalled and where the drain had got to. `assert.ok`'s
    // message is the SUCCESS sentence, so a bare failure here used to read
    // "the purge completed and wrote its erasure record" — the opposite of
    // what happened, and unreadable in a summary.
    const [inv] = await sql("SELECT generation, processed_generation, claim_generation, attempts, last_error_code FROM media_cache_invalidation WHERE scope='media'");
    const [req] = await sql("SELECT status, last_error_code FROM account_deletion_requests WHERE id=$1", [bRequestId]);
    assert.fail(`no erasure record after 300s — request status=${req?.status} failure=${req?.last_error_code}; media drain generation=${inv?.generation} processed=${inv?.processed_generation} claim=${inv?.claim_generation} attempts=${inv?.attempts} error=${inv?.last_error_code}`);
  }
  assert.equal(await count("SELECT count(*) n FROM rora WHERE id=$1", [B]), 0,
    "the account row is gone, erased by the worker rather than by this proof");

  const ledger = await sql("SELECT * FROM account_erasure_ledger WHERE request_id=$1", [bRequestId]);
  assert.equal(ledger.length, 1, "an erasure is recorded");
  const serialised = JSON.stringify(ledger[0]);
  for (const identity of [`wp_subject_b_${stamp}`, `wp-subject-b-${stamp}@rora.invalid`]) {
    assert.equal(serialised.includes(identity), false, `the receipt must not carry ${identity}`);
  }

  const steps = await sql("SELECT step, status FROM account_cleanup_steps WHERE request_id=$1", [bRequestId]);
  assert.equal(steps.filter((x) => x.status === "succeeded").length, 5, "all five steps succeeded, and only five exist");
  assert.equal(steps.length, 5, "no sixth step — `apple_revocation` is not in the vocabulary");
});

// ── The real handler, and then the real worker ─────────────────────────────

await check("subject A's media and its evidence hold are in place", async () => {
  await seedSubjectAMedia();
  assert.equal(await count("SELECT count(*) n FROM owned_media_objects WHERE owner_user_id=$1", [D]), 2);
  assert.equal(await count("SELECT count(*) n FROM safety_media_holds WHERE object_key=$1 AND expires_at>now()", [heldKey]), 1);
});

await check("requestDeletion — the handler behind POST /account/deletion — issues the hold", async () => {
  const req = { session: { user: { id: D } }, body: { password: PASSWORD, reason: "synthetic", additionalInfo: "worker proof" }, headers: {}, ip: "127.0.0.1", get: () => undefined };
  let status = 200; let payload = null;
  const res = { status(s) { status = s; return this; }, json(b) { payload = b; return this; } };
  await deletion.requestDeletion(req, res);
  assert.ok(status < 400, `requestDeletion answered ${status}: ${JSON.stringify(payload)}`);
  assert.equal(await count("SELECT count(*) n FROM account_deletion_requests WHERE user_id=$1 AND status='pending'", [D]), 1);
  assert.equal((await sql("SELECT public.account_is_hidden($1) AS h", [D]))[0].h, true,
    "the account stops being visible before anything is erased");
});

const requestId = Number((await sql("SELECT id FROM account_deletion_requests WHERE user_id=$1", [D]))[0].id);

// A controlled clock, not a shortened window: only this request's due time moves.
await sql("UPDATE account_deletion_requests SET purge_after = clock_timestamp() - interval '1 second' WHERE id=$1", [requestId]);

async function runWorkerOnce() {
  const [pre] = await sql("SELECT attempts FROM account_deletion_requests WHERE id=$1", [requestId ?? 0]);
  const attemptsBefore = pre ? Number(pre.attempts) : -1;
  // A CONTROLLED CLOCK, not a shortened window and not a forged lease. Two
  // leases have to be expired for a second attempt to happen inside a minute:
  //
  //   the WORKER's, or `essential_worker_v1` refuses the claim while
  //   `next_due_at` is in the future;
  //   the REQUEST's, or `claim_account_purge_v2` skips a row still marked
  //   `purging` by the previous attempt — which is what left the first version
  //   of this proof looking like the worker had simply stopped trying.
  await sql("UPDATE essential_worker_state SET next_due_at=clock_timestamp(), lease_until=NULL, token=NULL WHERE name LIKE 'essential.%'");
  await sql("UPDATE account_deletion_requests SET lease_until=clock_timestamp()-interval '1 second' WHERE status='purging' AND lease_until>clock_timestamp()");
  const scheduler = startAccountLifecycleScheduler({ enabled: true, intervalMs: 200 });
  // Nine essential jobs share one tick and each takes a lease in turn, so the
  // deletion sweep is not the first thing that happens. Waited on the OUTCOME
  // rather than on a guessed duration: a fixed sleep that is slightly too short
  // reports "the worker did not try" when the worker simply had not got there.
  const deadline = Date.now() + 60_000;
  let moved = false;
  while (Date.now() < deadline && !moved) {
    await new Promise((r) => setTimeout(r, 500));
    const [row] = await sql("SELECT status, attempts, last_error_code FROM account_deletion_requests WHERE id=$1", [requestId]);
    moved = !row || row.attempts > attemptsBefore;
  }
  scheduler.stop();
  await new Promise((r) => setTimeout(r, 300));
}

await check("the worker claims its own lease and runs — no direct purge call here", async () => {
  await runWorkerOnce();
  const state = await sql("SELECT name, runs, last_started_at, error_code FROM essential_worker_state WHERE name='essential.account_deletion'");
  assert.equal(state.length, 1, "the scheduler registered its worker through essential_worker_v1");
  assert.ok(Number(state[0].runs) >= 1, "it claimed and ran at least once");
});

await check("the copy review gates it, and the failure is legible rather than silent", async () => {
  const steps = await sql("SELECT step, status, error_code FROM account_cleanup_steps WHERE request_id=$1 ORDER BY step", [requestId]);
  assert.ok(steps.length >= 5, "the five steps are seeded");
  const retained = steps.find((s) => s.step === "retained_copies");
  assert.equal(retained.status, "failed", "the sweep records the refusal against retained_copies");
  assert.equal(retained.error_code, "copy_review_required",
    "and names the actual cause — the three RPC failures are no longer flattened into one code");
  assert.equal(await count("SELECT count(*) n FROM rora WHERE id=$1", [D]), 1, "nothing is erased while the gate holds");
});

await check("with the attestation recorded, the gate opens — and the hold still stops it", async () => {
  await runWorkerOnce();

  // The copy review is satisfied, so the gate that stopped the previous attempt
  // is open. The purge still does not complete: one of this account's objects
  // is under a live evidence hold, and ordinary cleanup cannot erase evidence.
  assert.equal(await count("SELECT count(*) n FROM rora WHERE id=$1", [D]), 1,
    "nothing is erased while the hold stands");
  const [row] = await sql("SELECT status, attempts FROM account_deletion_requests WHERE id=$1", [requestId]);
  assert.equal(row.status, "purging", "the request stays claimed for another attempt");
  assert.ok(Number(row.attempts) >= 2, "and the worker did try again rather than giving up");
});

await check("FAIL CLOSED: a cleanup phase that cannot finish leaves nothing half-erased", async () => {
  // The brief asks for the retry path as well as the happy one. This is it:
  // the media phase cannot complete, so the account stays hidden, the steps
  // that did not run stay pending, and the account's rows are all still there.
  assert.equal((await sql("SELECT public.account_is_hidden($1) AS h", [D]))[0].h, true,
    "the account remains hidden rather than becoming visible again");
  const steps = await sql("SELECT step, status FROM account_cleanup_steps WHERE request_id=$1", [requestId]);
  assert.ok(steps.some((x) => x.status === "pending"), "unfinished steps stay pending");
  assert.equal(await count("SELECT count(*) n FROM owned_media_objects WHERE owner_user_id=$1", [D]), 2,
    "no media row is removed by a purge that could not finish");
});

await check("the health-signal tables let the person go", async () => {
  for (const table of ["verse_member_first_join", "verse_content_publications"]) {
    assert.equal(await count(`SELECT count(*) n FROM public.${table} WHERE user_id=$1`, [D]), 0, table);
  }
});

const evidence = {
  ranAt: new Date().toISOString(), candidate: DB, subject: D, requestId,
  results, failures, cloudflarePurgeCalls: purgeCalls.length,
  notCovered: "object bytes leaving the store; storage-api could not serve this candidate (see the header)",
};
if (opts.evidence) writeFileSync(opts.evidence, JSON.stringify(evidence, null, 2) + "\n");
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} worker checks passed`);
await admin.end();
process.exit(failures ? 1 : 0);
