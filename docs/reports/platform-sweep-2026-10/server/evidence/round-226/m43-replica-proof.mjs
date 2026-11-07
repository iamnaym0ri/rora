// PS-SAFE-DB-116: the grant session's method (release 2.2.6 P0, 7 Nov 22:00Z) re-run on the corrected scripts.
// m43-live-shape-replica.sql is the grant's p0/proof43-replica.sql, copied unedited (the live storage shape read on
// 7 Nov). Every script runs through psql -X -v ON_ERROR_STOP=1 as role "operator" (NOSUPERUSER, BYPASSRLS, a member
// of the API roles, as live postgres) on a disposable postgres:17. Variants: live-shape (protect triggers) and
// control (the two protect triggers dropped). The superseded files are taken from the repo's fixtures.
// Since PS-SEC-DB-763 the live role closure is added on top of the replica (below).
// Usage: node m43-replica-proof.mjs  (from this folder; prints the transcript)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const repo = new URL("../../../../../../", import.meta.url);
const file = (p) => readFileSync(new URL(p, repo), "utf8");
const sql = {
  forward: file("backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.sql"),
  verify: file("backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.verify.sql"),
  rollback: file("backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.rollback.sql"),
  oldVerify: file("backend-logic/tests/fixtures/migration43-superseded/verify.sql"),
  oldRollback: file("backend-logic/tests/fixtures/migration43-superseded/rollback.sql"),
};
const replica = readFileSync(new URL("./m43-live-shape-replica.sql", import.meta.url), "utf8");
// PS-SEC-DB-763: the live SET-enabled role closure (m43-storage-catalog-results.json, 7 Nov 22:48Z) added to the
// grant's replica: authenticator -> anon/authenticated/service_role; supabase_storage_admin -> authenticator and the
// same three; postgres (operator) a member of authenticator. authenticator holds no storage USAGE, as live.
const liveClosure = `CREATE ROLE authenticator NOLOGIN NOINHERIT; GRANT anon, authenticated, service_role TO authenticator;
GRANT authenticator, anon, authenticated, service_role TO supabase_storage_admin; GRANT authenticator TO operator;\n`;
const { startDisposablePostgres } = await import(new URL("backend-logic/tests/helpers/disposablePostgres.mjs", repo));
const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 8);
const psql = (name, user, input) => {
  try {
    // stderr merged inside the container, so NOTICE and ERROR lines keep their order (as in the grant transcript).
    return { code: 0, out: execFileSync("docker", ["exec", "-i", name, "sh", "-c", `psql -X -v ON_ERROR_STOP=1 -U ${user} -d postgres -f - 2>&1`], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }) };
  } catch (e) { return { code: e.status, out: `${e.stdout || ""}${e.stderr || ""}` }; }
};
const state = (name) => psql(name, "postgres", "SELECT (SELECT count(*) FROM storage.buckets WHERE id='photodna-runtime') b, (SELECT count(*) FROM storage.objects WHERE bucket_id='photodna-runtime') o;").out.match(/\n\s*(\d+)\s*\|\s*(\d+)/).slice(1).join("/");
const log = [];
const step = (name, label, text, user = "operator") => {
  const r = psql(name, user, text);
  log.push(`----- ${label} (sha256 ${sha(text)}) [exit ${r.code}]`, r.out.trim().replace(/^psql:<stdin>/gm, "psql"), `  photodna-runtime bucket/objects: ${state(name)}`);
  return r;
};
for (const variant of ["live-shape", "control"]) {
  const box = await startDisposablePostgres(`m43-${variant}`, { image: "postgres:17" });
  try {
    const setup = psql(box.name, "postgres", replica + liveClosure + (variant === "control" ? "\nDROP TRIGGER protect_buckets_delete ON storage.buckets; DROP TRIGGER protect_objects_delete ON storage.objects;\n" : ""));
    if (setup.code !== 0) throw new Error(`replica setup failed: ${setup.out}`);
    const version = psql(box.name, "postgres", "SELECT version();").out.match(/PostgreSQL [0-9.]+/)[0];
    const triggers = psql(box.name, "postgres", "SELECT string_agg(tgname, ',' ORDER BY tgname) FROM pg_trigger WHERE tgrelid IN ('storage.buckets'::regclass,'storage.objects'::regclass) AND NOT tgisinternal;").out.split("\n")[2].trim();
    log.push(`========== VARIANT: ${variant} | ${version} | storage triggers: ${triggers}`);
    step(box.name, "43 forward", sql.forward);
    step(box.name, "superseded verify babab905", sql.oldVerify);
    step(box.name, "corrected verify", sql.verify);
    psql(box.name, "postgres", "INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'selfcheck.jpg');");
    log.push("  (synthetic object selfcheck.jpg placed in the bucket)");
    step(box.name, "corrected rollback, bucket not empty", sql.rollback);
    psql(box.name, "postgres", "BEGIN; SELECT set_config('storage.allow_delete_query','true',true); DELETE FROM storage.objects WHERE bucket_id='photodna-runtime'; COMMIT;");
    log.push("  (synthetic object removed)");
    step(box.name, "superseded rollback cba3dd0e, bucket empty", sql.oldRollback);
    step(box.name, "43 forward again (idempotent; restores the bucket where the superseded rollback removed it)", sql.forward);
    step(box.name, "corrected rollback, bucket empty", sql.rollback);
    step(box.name, "corrected rollback re-run, bucket absent", sql.rollback);
    const other = psql(box.name, "postgres", "SELECT string_agg(id, ',' ORDER BY id) FROM storage.buckets;").out.split("\n")[2].trim();
    log.push(`  remaining buckets: ${other}`);
  } finally { box.stop(); }
}
process.stdout.write(`Disposable postgres:17 proof, ${new Date().toISOString()}.\n${log.join("\n")}\n`);
