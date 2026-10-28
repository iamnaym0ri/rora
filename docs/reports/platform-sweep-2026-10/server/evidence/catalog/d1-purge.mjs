// PLATFORM-SWEEP D1 (purge trace), read-only (§1.3). Request ids, statuses,
// step states, error codes and counts only; no subject, address or content.
import fs from "node:fs";
import { createRequire } from "node:module";
import { withReadOnly } from "./ro-client.mjs";
const require = createRequire(import.meta.url);
process.env.SUPABASE_URL ||= "http://127.0.0.1:9"; process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { flattenManifest } = await import("../../../../../../backend-logic/roraArch/contracts/accountDeletion.js");
const manifest = flattenManifest().map((m) => `${m.table}.${m.column}`);
const out = await withReadOnly(async (q) => ({
  requestCols: await q("account_deletion_requests columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='account_deletion_requests' ORDER BY ordinal_position`),
  byStatus: await q("requests by status", `SELECT status, count(*)::int n FROM account_deletion_requests GROUP BY 1 ORDER BY 1`),
  due: await q("due requests (id, status, last error code, dates)", `SELECT id, status, last_error_code, attempts, forced, requested_at, purge_after, lease_until, (cancelled_at IS NOT NULL) cancelled
     FROM account_deletion_requests WHERE status IN ('pending','purging') ORDER BY id`),
  steps: await q("cleanup steps of due requests", `SELECT s.request_id, s.step, s.status, s.error_code, s.attempts, s.updated_at
     FROM account_cleanup_steps s JOIN account_deletion_requests r ON r.id=s.request_id WHERE r.status IN ('pending','purging') ORDER BY 1,2`),
  copyReviews: await q("copy reviews per due request", `SELECT r.id request_id, count(c.*)::int reviews FROM account_deletion_requests r LEFT JOIN account_copy_reviews c ON c.request_id=r.id
     WHERE r.status IN ('pending','purging') GROUP BY 1 ORDER BY 1`),
  copyReviewCols: await q("account_copy_reviews columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='account_copy_reviews' ORDER BY ordinal_position`),
  legalTasks: await q("open privacy_request tasks (count)", `SELECT count(*)::int n FROM legal_admin_tasks WHERE purpose='privacy_request' AND closed_at IS NULL`),
  legalTaskCols: await q("legal_admin_tasks columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='legal_admin_tasks' ORDER BY ordinal_position`),
  worker: await q("essential worker state", `SELECT * FROM essential_worker_state WHERE name='essential.account_deletion'`),
  workerCols: await q("essential_worker_state columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='essential_worker_state' ORDER BY ordinal_position`),
  roraFks: await q("FKs referencing rora", `SELECT c.conrelid::regclass::text tbl, a.attname col FROM pg_constraint c
     JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum = ANY(c.conkey) WHERE c.contype='f' AND c.confrelid='public.rora'::regclass ORDER BY 1,2`),
  adminGateDef: await q("assert_admin_erasure_ready_v1 tables referenced", `SELECT (regexp_matches(pg_get_functiondef(p.oid), '(?:FROM|JOIN)\\s+(?:public\\.)?([a-z_]+)', 'g'))[1] AS tbl
     FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='assert_admin_erasure_ready_v1'`),
  erasureLedger: await q("erasure ledger rows (count)", `SELECT count(*)::int n FROM account_erasure_ledger`),
  purgedTotal: await q("requests ever purged (count)", `SELECT count(*)::int n FROM account_deletion_requests WHERE status='purged'`),
}));
const live = (out.result.roraFks.rows || []).map((r) => `${String(r.tbl).replace(/^public\./, "")}.${r.col}`);
out.manifestGuard = { liveFkCount: live.length, manifestEntries: manifest.length, unclassified: live.filter((x) => !manifest.includes(x)), staleManifest: manifest.filter((x) => !live.includes(x)).length };
fs.writeFileSync(new URL("./d1-purge-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 3000) : `ERR ${v.code} ${v.message}`);
console.log("manifestGuard", JSON.stringify(out.manifestGuard));
