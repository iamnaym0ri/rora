// Free-emails brief, W2c: finish the confirmed E4 holder's purge, which the essential worker cannot finish.
// purge_account_database_v2 takes ~11.7 s for this account (28 test Verses); the API reaches the database through
// PostgREST as `authenticator`, whose statement_timeout is 8 s, so every worker attempt is cancelled (57014). This runs
// the deployed purgeAccount() sequence step for step, inside the live API container, with ONE difference: the
// purge_account_database_v2 call goes over the container's direct database connection with a 120 s statement timeout.
//   claimPurge -> runCleanupPrerequisites (legal hold, fails closed; media) -> revokeAppleForCleanup ->
//   purge_account_database_v2(request, token, flattenManifest(), subject address) -> recordStep database ->
//   deleteOtherSessionsForUser -> recordStep sessions -> markPurged
// Read-only unless --write=finish-e4-holder-purge. The target is named by its step-0 tag; ids are never printed.
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const pg = createRequire("/app/backend-logic/package.json")("pg");
const BASE = "file:///app/backend-logic/";
const { supabase } = await import(BASE + "shared/db.js");
const deletionModel = await import(BASE + "roraArch/models/accountDeletionModel.js");
const { runCleanupPrerequisites } = await import(BASE + "roraArch/services/accountCleanupService.js");
const { revokeAppleForCleanup } = await import(BASE + "roraArch/services/appleRevocationService.js");
const sessionModel = await import(BASE + "roraArch/models/sessionModel.js");
const { flattenManifest } = await import(BASE + "roraArch/contracts/accountDeletion.js");
const TAG = "3950a548527c";
const WRITE = process.argv.includes("--write=finish-e4-holder-purge");
const tag = (id) => createHash("sha256").update(`rora-free-emails-2026-11-13|${id}`).digest("hex").slice(0, 12);
const out = { mode: WRITE ? "write" : "read-only", at: new Date().toISOString() };
const { data: open, error } = await supabase.from("account_deletion_requests").select("id, cleanup_user_id, status, lease_until, attempts").in("status", ["pending", "purging"]);
if (error) throw error;
const request = (open || []).find((r) => r.cleanup_user_id && tag(r.cleanup_user_id) === TAG);
out.request = request ? { status: request.status, attempts: request.attempts, leased: new Date(request.lease_until) > new Date() } : null;
// Continuation after a run that committed the database step but stopped at the session sweep (the API process
// registers the session store; a script does not): the purge function already deleted the account's session rows in
// its own transaction, so this checks none is left with the same predicate, then records `sessions` and finishes.
if (process.argv.includes("--write=finish-e4-holder-purge-steps") && request) {
  const db = new pg.Client({ connectionString: String(process.env.DATABASE_URL || "").trim() });
  await db.connect();
  try {
    const { rows: [r] } = await db.query(`SELECT d.claim_token, d.cleanup_user_id, (SELECT status FROM account_cleanup_steps s WHERE s.request_id = d.id AND s.step = 'database') AS database_step,
        EXISTS (SELECT 1 FROM rora WHERE id = d.cleanup_user_id) AS account_left FROM account_deletion_requests d WHERE d.id = $1 AND d.status = 'purging'`, [request.id]);
    if (!r || r.database_step !== "succeeded" || r.account_left) throw new Error("database_step_not_done");
    const { rowCount } = await db.query(`DELETE FROM session WHERE sess::jsonb->'user'->>'id' = $1`, [String(r.cleanup_user_id)]);
    out.sessionsLeftDeleted = rowCount;
    await deletionModel.recordStep(request.id, r.claim_token, "sessions");
    await deletionModel.markPurged(request.id, r.claim_token);
    out.finished = true;
  } catch (e) { out.error = { code: e?.code || null, message: String(e?.message || e).slice(0, 200) }; }
  finally { await db.end(); }
  const { data: after } = await supabase.from("account_deletion_requests").select("status").eq("id", request.id);
  out.after = after?.[0]?.status || null;
}
if (WRITE && request) {
  const db = new pg.Client({ connectionString: String(process.env.DATABASE_URL || "").trim() });
  await db.connect();
  try {
    // A failed attempt still holds its 30-minute lease; release it only if it is this request and still purging.
    await db.query(`UPDATE public.account_deletion_requests SET lease_until = clock_timestamp() WHERE id = $1 AND status = 'purging' AND lease_until > clock_timestamp()`, [request.id]);
    const claim = await deletionModel.claimPurge(request.id);
    if (!claim) throw new Error("not_claimable");
    const userId = Number(claim.cleanup_user_id);
    const { subjectEmail } = await runCleanupPrerequisites(claim);
    await revokeAppleForCleanup(claim, { recordStep: deletionModel.recordStep });
    const started = Date.now();
    await db.query("BEGIN");
    await db.query("SET LOCAL statement_timeout = '120s'");
    const { rows } = await db.query(`SELECT public.purge_account_database_v2($1, $2, $3::jsonb, $4) AS steps`, [claim.id, claim.claim_token, JSON.stringify(flattenManifest()), subjectEmail]);
    await db.query("COMMIT");
    const steps = rows[0]?.steps || [];
    out.database = { ms: Date.now() - started, manifestEntries: steps.length, rowsDeleted: steps.reduce((t, e) => t + (Number(e?.rows) || 0), 0) };
    await deletionModel.recordStep(claim.id, claim.claim_token, "database");
    await sessionModel.deleteOtherSessionsForUser(userId);
    await deletionModel.recordStep(claim.id, claim.claim_token, "sessions");
    await deletionModel.markPurged(claim.id, claim.claim_token);
    out.finished = true;
  } catch (e) {
    try { await db.query("ROLLBACK"); } catch { /* not in a transaction */ }
    out.error = { code: e?.code || null, message: String(e?.message || e).slice(0, 200) };
  } finally { await db.end(); }
  const { data: after } = await supabase.from("account_deletion_requests").select("status").eq("id", request.id);
  out.after = after?.[0]?.status || null;
}
process.stdout.write(JSON.stringify(out, null, 2) + "\n");
