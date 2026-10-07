// MEDIA-SAFETY REHEARSAL DATABASE — production's public + storage schema
// (schema only, no rows) restored into a disposable Supabase Postgres.
//
//   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/mediaSafety<...>.pgproof.mjs
//
// Shape:
//   * The image production's data plane runs (public.ecr.aws/supabase/postgres:17.6.1.165),
//     started through its OWN init (docker-entrypoint + migrate.sh), so the
//     Supabase roles exist exactly as a self-hosted cluster has them: anon,
//     authenticated, service_role (BYPASSRLS), authenticator (NOINHERIT,
//     member of the three API roles), supabase_admin (bootstrap superuser),
//     postgres (demoted: NOSUPERUSER, BYPASSRLS, CREATEROLE), supabase_storage_admin,
//     the auth/extensions schemas, pgcrypto in `extensions`, and supautils as a
//     session preload (so a migration run as `postgres` meets the same
//     reserved-role rules it meets in production).
//   * pg_cron and pg_net are NOT preloaded: their background workers hold a
//     session on the `postgres` database, which would make it unusable as a
//     template. Production's public/storage schema references neither.
//   * Internal Docker network, no published ports, PGDATA on tmpfs, trust
//     authentication on the internal network only. The container and network
//     are removed by stop().
//   * The dump is fed to psql as supabase_admin into `ms_base` (a copy of the
//     initialised `postgres` database whose init-created public and storage
//     schemas are replaced by production's). Every psql ERROR is recorded in
//     `restore.errors`; the known, explained ones are listed in KNOWN_RESTORE_GAPS
//     and anything else fails the start.
//   * Proofs work on clones: `await env.clone("name")` = CREATE DATABASE name TEMPLATE ms_base.
//
// The dump is production's schema; it must never be copied into the repository.

import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";

export const IMAGE = "public.ecr.aws/supabase/postgres:17.6.1.165";
const PRELOAD = "pg_stat_statements, pgaudit, plpgsql, plpgsql_check, pgsodium, auto_explain, pg_tle, plan_filter, supabase_vault";
export const BASE_DATABASE = "ms_base";

/**
 * psql errors the restore is expected to produce, each with the reason it is
 * harmless for these proofs. Matched against the ERROR line. Anything not in
 * this list fails startMediaSafetySchema().
 */
export const KNOWN_RESTORE_GAPS = [
  // None. The 2026-10-06 dump restores with zero psql errors; table, function,
  // trigger and policy counts equal the dump's (241 / 315 / 165 / 163).
];

/**
 * What this rehearsal does NOT reproduce (by construction, not by error):
 *   * rows: the dump is schema-only. storage.buckets has no `rora-media` row;
 *     proofs seed one (allowed_mime_types is a stand-in list, not production's).
 *   * schemas outside public/storage: auth, realtime, graphql, vault, cron, net
 *     come from the image's own init (a fresh Supabase cluster), not from
 *     production. public references only auth.uid()/auth.role(), which exist.
 *   * publications (supabase_realtime) and event triggers are not in a
 *     schema-scoped dump; the image's default event triggers are present.
 *   * extensions are created by this harness where production has them:
 *     vector and pg_trgm in public, pgcrypto in extensions (image default).
 *   * pg_cron and pg_net are not preloaded (their workers pin the template).
 *   * production-only roles: rora_session_store is created NOLOGIN; pooler
 *     users (postgres.<tenant>) are Supavisor aliases of `postgres`, which the
 *     proofs use directly.
 */

const docker = (args, options = {}) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 256 << 20, ...options });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;

function psqlIn(container, database, sql, { user = "supabase_admin", stopOnError = true } = {}) {
  const r = spawnSync("docker", ["exec", "-i", container, "psql", "-X", "-q", "-U", user, "-d", database, "-v", `ON_ERROR_STOP=${stopOnError ? 1 : 0}`],
    { input: sql, encoding: "utf8", maxBuffer: 256 << 20, timeout: 900_000 });
  return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "" };
}

/** Lines of psql stderr that are errors, with their statement context collapsed. */
function errorLines(stderr) {
  return stderr.split("\n").filter((line) => /\bERROR:/.test(line)).map((line) => line.replace(/^psql:<stdin>:\d+:\s*/, "").trim());
}

/**
 * Start the rehearsal cluster and restore the dump. Returns
 * `{ name, host, restore, clone, drop, client, query, psql, stop }`.
 */
export async function startMediaSafetySchema({ label = "ms", dumpPath = process.env.RORA_MEDIA_SAFETY_SCHEMA_DUMP, memoryMb = 2048 } = {}) {
  if (!dumpPath || !dumpPath.startsWith("/")) throw new Error("RORA_MEDIA_SAFETY_SCHEMA_DUMP must be an absolute path to the schema dump");
  if (!/^[a-z0-9-]{1,20}$/.test(label)) throw new Error("invalid label");
  const dump = readFileSync(dumpPath, "utf8");
  const name = `rora-ms-${label}-${process.pid}-${Date.now().toString(36)}`;
  const password = randomBytes(24).toString("hex"); // init needs one; never leaves the container
  docker(["network", "create", "--internal", name]);
  const stop = () => { try { docker(["rm", "-f", name]); } catch { /* gone */ } finally { try { docker(["network", "rm", name]); } catch { /* gone */ } } };
  try {
    docker(["run", "-d", "--name", name, "--network", name, "--label", "rora.proof=media-safety",
      `--memory=${memoryMb}m`, "--cpus=2", "--tmpfs", "/var/lib/postgresql/data:rw,size=2048m,mode=0700",
      "-e", `POSTGRES_PASSWORD=${password}`, IMAGE, "postgres", "-D", "/etc/postgresql", "-c", `shared_preload_libraries=${PRELOAD}`]);
    let ready = false;
    for (let i = 0; i < 240 && !ready; i += 1) {
      const logs = spawnSync("docker", ["logs", name], { encoding: "utf8" });
      const text = `${logs.stdout || ""}${logs.stderr || ""}`;
      if (/init process complete/.test(text)) {
        try { docker(["exec", name, "pg_isready", "-h", "localhost", "-U", "supabase_admin"]); ready = true; } catch { /* final server starting */ }
      }
      if (!ready) await sleep(500);
    }
    if (!ready) throw new Error("rehearsal cluster did not finish its init");
    // Trust on the internal network only (the container has no published port).
    docker(["exec", name, "sh", "-c", "sed -i '1i host all all 0.0.0.0/0 trust' /etc/postgresql/pg_hba.conf"]);
    psqlIn(name, "postgres", "SELECT pg_reload_conf();");
    const host = JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[name].IPAddress;

    // Base database: the initialised `postgres` database (auth, extensions,
    // event triggers, grants), with production's public and storage instead.
    const created = psqlIn(name, "template1", `CREATE DATABASE ${BASE_DATABASE} WITH TEMPLATE postgres OWNER postgres;`);
    if (created.status !== 0) throw new Error(`base database: ${created.stderr.slice(0, 400)}`);
    const prepared = psqlIn(name, BASE_DATABASE, `
      DROP SCHEMA IF EXISTS storage CASCADE;
      DROP SCHEMA public CASCADE;
      CREATE SCHEMA public;
      ALTER SCHEMA public OWNER TO pg_database_owner;
      -- Production keeps these two in public (the dump names public.vector and public.gin_trgm_ops).
      CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
      CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
      -- A production role the dump grants to; not part of a Supabase init.
      DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rora_session_store') THEN CREATE ROLE rora_session_store NOLOGIN; END IF; END $$;
    `);
    if (prepared.status !== 0) throw new Error(`base preparation: ${prepared.stderr.slice(0, 400)}`);
    // The dump's own CREATE SCHEMA public would fail on the schema just made.
    const body = dump.replace(/^CREATE SCHEMA "public";$/m, "-- (public created by the rehearsal harness)");
    const restored = psqlIn(name, BASE_DATABASE, body, { stopOnError: false });
    const errors = errorLines(restored.stderr);
    const unexplained = errors.filter((line) => !KNOWN_RESTORE_GAPS.some((gap) => gap.match.test(line)));
    const catalog = (await withClient(host, BASE_DATABASE, "supabase_admin", (c) => c.query(`SELECT
      (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p'))::int tables,
      (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind IN ('f','p')
         AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e'))::int functions,
      (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef
         AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e'))::int security_definer,
      (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relacl IS NOT NULL)::int tables_with_acl,
      (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='storage')::int storage_functions,
      (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','storage') AND NOT t.tgisinternal)::int triggers,
      (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','storage'))::int policies,
      (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relrowsecurity)::int rls_tables,
      (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='i')::int indexes,
      (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relkind='r')::int storage_tables`))).rows[0];
    const expected = {
      tables: (dump.match(/^CREATE TABLE "public"\./gm) || []).length,
      functions: (dump.match(/^CREATE FUNCTION "public"\./gm) || []).length + (dump.match(/^CREATE PROCEDURE "public"\./gm) || []).length,
      triggers: (dump.match(/^CREATE TRIGGER /gm) || []).length,
      policies: (dump.match(/^CREATE POLICY /gm) || []).length,
      securityDefiner: (dump.match(/^\s+LANGUAGE "[a-z]+"(?: [A-Z]+)* SECURITY DEFINER/gm) || []).length,
    };
    const mismatch = ["tables", "functions", "triggers", "policies"].filter((k) => catalog[k] !== expected[k]);
    if (mismatch.length) throw Object.assign(new Error(`restore count mismatch: ${mismatch.map((k) => `${k} ${catalog[k]}/${expected[k]}`).join(", ")}`), { restore: { errors, catalog, expected } });
    const restore = { errors, unexplained, catalog, expected };
    if (unexplained.length) {
      const sample = unexplained.slice(0, 12).join("\n  ");
      throw Object.assign(new Error(`restore produced ${unexplained.length} unexplained error(s):\n  ${sample}`), { restore });
    }
    return makeEnv({ name, host, restore, stop });
  } catch (error) {
    stop();
    throw error;
  }
}

/**
 * Re-attach to a cluster started earlier with `{ keep: true }` semantics (the
 * proofs' `--keep`), for iterating on one container. stop() still removes it.
 */
export function attachMediaSafetySchema(name) {
  if (!/^rora-ms-[a-z0-9-]+$/.test(name)) throw new Error("invalid container name");
  const host = JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[name].IPAddress;
  const stop = () => { try { docker(["rm", "-f", name]); } catch { /* gone */ } finally { try { docker(["network", "rm", name]); } catch { /* gone */ } } };
  return makeEnv({ name, host, restore: { attached: true }, stop });
}

/** Start a fresh cluster, or attach to RORA_MEDIA_SAFETY_REUSE when set (development only). */
export async function mediaSafetySchemaFromEnv(options = {}) {
  const reuse = process.env.RORA_MEDIA_SAFETY_REUSE;
  return reuse ? attachMediaSafetySchema(reuse) : startMediaSafetySchema(options);
}

async function withClient(host, database, user, fn) {
  const c = new pg.Client({ host, port: 5432, user, database, application_name: "ms-rehearsal" });
  await c.connect();
  try { return await fn(c); } finally { await c.end().catch(() => {}); }
}

function makeEnv({ name, host, restore, stop }) {
  const env = {
    name, host, restore, stop,
    /** Fresh working database from the restored base. */
    async clone(database) {
      if (!IDENT.test(database) || database === BASE_DATABASE || database === "postgres") throw new Error("invalid clone name");
      const r = psqlIn(name, "postgres", `DROP DATABASE IF EXISTS ${database} WITH (FORCE); CREATE DATABASE ${database} WITH TEMPLATE ${BASE_DATABASE} OWNER postgres;`);
      if (r.status !== 0) throw new Error(`clone ${database}: ${r.stderr.slice(0, 400)}`);
      return database;
    },
    async drop(database) {
      if (!IDENT.test(database) || database === BASE_DATABASE) throw new Error("invalid database");
      psqlIn(name, "postgres", `DROP DATABASE IF EXISTS ${database} WITH (FORCE);`);
    },
    /** A connected pg.Client. `user` is the login role (trust); callers SET ROLE themselves. */
    async client(database, { user = "postgres", application = "ms-proof" } = {}) {
      const c = new pg.Client({ host, port: 5432, user, database, application_name: application });
      await c.connect();
      return c;
    },
    async query(database, sql, params = [], { user = "postgres" } = {}) {
      return withClient(host, database, user, (c) => c.query(sql, params));
    },
    /** Run a whole SQL file through psql (BEGIN/COMMIT and all), as `user`. Throws on error. */
    psql(database, sql, { user = "postgres" } = {}) {
      const r = psqlIn(name, database, sql, { user });
      if (r.status !== 0) {
        const err = new Error(`psql failed: ${errorLines(r.stderr).slice(0, 3).join(" | ") || r.stderr.slice(0, 400)}`);
        err.stderr = r.stderr;
        throw err;
      }
      return r;
    },
    /** As psql(), but returns the result instead of throwing. */
    psqlTry(database, sql, { user = "postgres" } = {}) {
      const r = psqlIn(name, database, sql, { user });
      return { ok: r.status === 0, errors: errorLines(r.stderr), stderr: r.stderr };
    },
  };
  return env;
}

/**
 * Comparable fingerprint of named objects: function md5s, triggers, columns,
 * constraints, indexes, policies, grants. Used to prove a rollback returns the
 * catalog to its baseline.
 */
export async function catalogFingerprint(client, { tables = [], functionPrefixes = [], functions = [] } = {}) {
  const fns = (await client.query(`SELECT p.oid::regprocedure::text sig, md5(pg_get_functiondef(p.oid)) m,
      coalesce(array_to_string(p.proacl,','),'') acl
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='public' AND p.prokind='f' AND (p.proname = ANY($1::text[]) OR p.proname LIKE ANY($2::text[])) ORDER BY 1`,
  [functions, functionPrefixes.map((x) => `${x}%`)])).rows;
  const rels = tables.length ? (await client.query(`SELECT c.oid, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public' AND c.relname = ANY($1::text[])`, [tables])).rows : [];
  const oids = rels.map((r) => r.oid);
  const triggers = (await client.query(`SELECT tgrelid::regclass::text||'.'||tgname n, pg_get_triggerdef(oid) d, tgenabled e FROM pg_trigger
     WHERE tgrelid = ANY($1::oid[]) AND NOT tgisinternal ORDER BY 1`, [oids])).rows.map((r) => `${r.n}[${r.e}]: ${r.d}`);
  const columns = (await client.query(`SELECT table_name||'.'||column_name n, data_type, is_nullable, column_default FROM information_schema.columns
     WHERE table_schema='public' AND table_name = ANY($1::text[]) ORDER BY table_name, ordinal_position`, [tables])).rows.map((r) => `${r.n} ${r.data_type} ${r.is_nullable} ${r.column_default ?? ""}`);
  const constraints = (await client.query(`SELECT conrelid::regclass::text||'.'||conname n, pg_get_constraintdef(oid) d FROM pg_constraint
     WHERE conrelid = ANY($1::oid[]) ORDER BY 1`, [oids])).rows.map((r) => `${r.n}: ${r.d}`);
  const indexes = (await client.query(`SELECT indexrelid::regclass::text n, pg_get_indexdef(indexrelid) d FROM pg_index WHERE indrelid = ANY($1::oid[]) ORDER BY 1`, [oids])).rows.map((r) => `${r.n}: ${r.d}`);
  const policies = (await client.query(`SELECT polrelid::regclass::text||'.'||polname n, pg_get_expr(polqual, polrelid) q, pg_get_expr(polwithcheck, polrelid) w, polroles::regrole[]::text r FROM pg_policy
     WHERE polrelid = ANY($1::oid[]) ORDER BY 1`, [oids])).rows.map((r) => `${r.n} ${r.r} ${r.q ?? ""} ${r.w ?? ""}`);
  const grants = (await client.query(`SELECT c.relname, coalesce(array_to_string(c.relacl,','),'') acl, c.relrowsecurity rls, c.relforcerowsecurity force FROM pg_class c
     WHERE c.oid = ANY($1::oid[]) ORDER BY 1`, [oids])).rows.map((r) => `${r.relname} rls=${r.rls}/${r.force} ${r.acl}`);
  const roles = (await client.query(`SELECT rolname, rolcanlogin, rolbypassrls, rolsuper FROM pg_roles WHERE rolname LIKE 'rora_media%' ORDER BY 1`)).rows.map((r) => `${r.rolname} login=${r.rolcanlogin} bypass=${r.rolbypassrls} super=${r.rolsuper}`);
  return { functions: Object.fromEntries(fns.map((f) => [f.sig, `${f.m} ${f.acl}`])), triggers, columns, constraints, indexes, policies, grants, roles };
}
