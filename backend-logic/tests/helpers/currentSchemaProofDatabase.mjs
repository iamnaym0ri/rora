// CURRENT-SCHEMA PROOF ENVIRONMENT — the production schema as of a decrypted
// recovery point, with configuration rows only and no person's data, on an
// internal Docker network with no published ports.
//
//   sg docker -c "node tests/helpers/currentSchemaProofDatabase.mjs up --point=/abs/decrypted-point --state=/abs/private/state.json"
//   sg docker -c "node tests/helpers/currentSchemaProofDatabase.mjs down --state=/abs/private/state.json"
//
// `up` restores roles, the full schema (pre-data, then only the configuration
// table data listed below, then indexes, constraints and triggers), moves every
// sequence past fixture ids, and applies the compatible migrations through the
// ledger into the pristine template `schema_current` (what production runs
// now); `schema_sealed` adds the sealed phase (what the rollout produces).
// Proofs use clones: `legal_full_schema` and `candidate_sealed`, recreated with
//   node tests/helpers/currentSchemaProofDatabase.mjs clone --state=... --template=current|sealed --database=<name>
// PostgREST, storage-api and a gateway proxy that stands in for Kong serve
// `candidate_sealed`. Credentials are generated per run and exist only in the
// state file (0600) and the containers.
//
// Replaces the stopped September 7 rehearsal container the legal, retention
// and media proofs were written against; they take RORA_PROOF_PG_* instead.

import { execFileSync, spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { closeSync, existsSync, openSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { startDisposablePostgres } from "./disposablePostgres.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BL = path.resolve(HERE, "../..");
const EDGE = path.join(HERE, "proofEdgeProxy.cjs");

/** Configuration tables whose rows functions depend on. None holds a person's data. */
export const CONFIGURATION_DATA = [
  "public admin_retention_rules", "public audience_processing_authority", "public legal_documents",
  "public legal_current_documents", "public legal_upcoming_notice", "public media_cache_invalidation",
  "public media_legacy_context_aliases", "public media_trusted_origins", "public rora_legal_migrations",
  "public rora_support_service_policies", "public system_settings", "public platform_emergency_state",
  "public platform_account_ledger_baseline", "storage buckets", "storage migrations",
];

const docker = (args, options = {}) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 << 20, ...options });
const b64url = (value) => Buffer.from(value).toString("base64url");
export function hs256(payload, secret) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" })); const body = b64url(JSON.stringify(payload));
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
}

function psql(container, database, sql) {
  return docker(["exec", "-i", container, "psql", "-X", "-U", "supabase_admin", "-d", database, "-v", "ON_ERROR_STOP=1", "-q"], { input: sql });
}

function restore(container, database, args) {
  const r = spawnSync("docker", ["exec", container, "pg_restore", "-U", "supabase_admin", "-d", database, "--exit-on-error", ...args, "/tmp/point.dump"], { encoding: "utf8", maxBuffer: 64 << 20, timeout: 1_800_000 });
  if (r.status !== 0) throw new Error(`pg_restore ${args.join(" ")} failed: ${(r.stderr || "").split("\n").filter(Boolean).slice(-3).join(" | ").slice(0, 600)}`);
}

function migrate(host, database, extra = []) {
  const r = spawnSync(process.execPath, [path.join(BL, "scripts/protectedDataMigrations.mjs"), "apply", "--allow-any-target", ...extra], {
    cwd: path.join(BL, "scripts"), encoding: "utf8", env: { PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: `postgres://postgres@${host}:5432/${database}` }, timeout: 600_000,
  });
  if (r.status !== 0) throw new Error(`migrations on ${database} failed: ${(r.stderr || r.stdout || "").slice(-600)}`);
  return (r.stdout.match(/"state":\s*"(committed|already_applied)"/g) || []).length;
}

async function waitHttp(url, ok, timeoutMs = 120_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(3000) }); if (ok(r)) return r.status; } catch { /* not yet */ }
    await new Promise((resolve) => setTimeout(resolve, 750));
  }
  throw new Error(`service not ready: ${new URL(url).pathname}`);
}

function ipOf(name, network) { return JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[network].IPAddress; }

export async function up({ point, state }) {
  for (const file of ["database.dump", "roles.sql"]) if (!existsSync(path.join(point, file))) throw new Error(`decrypted point is missing ${file}`);
  const db = await startDisposablePostgres("schema-proof", { bootstrapUser: "supabase_admin", dataTmpfsMb: 3072, preload: ["pg_stat_statements", "pg_net", "supabase_vault"] });
  const network = db.name; const created = [db.name];
  const record = { network, containers: created, host: db.host, templates: { current: "schema_current", sealed: "schema_sealed" }, databases: { current: "legal_full_schema", sealed: "candidate_sealed" } };
  try {
    await db.query("CREATE ROLE postgres LOGIN CREATEDB CREATEROLE BYPASSRLS");
    const roles = readFileSync(path.join(point, "roles.sql"), "utf8");
    if (/\bPASSWORD\s+'/i.test(roles)) throw new Error("roles_file_carries_passwords");
    psql(db.name, "postgres", roles.replace(/^CREATE ROLE (\w+);/gm, (_, name) => `DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='${name}') THEN CREATE ROLE ${name}; END IF; END $$;`));
    await db.query("CREATE DATABASE schema_current WITH TEMPLATE template0 OWNER postgres");
    const dumpFd = openSync(path.join(point, "database.dump"), "r");
    try { docker(["exec", "-i", db.name, "sh", "-c", "cat > /tmp/point.dump"], { stdio: [dumpFd, "pipe", "pipe"] }); } finally { closeSync(dumpFd); }

    restore(db.name, "schema_current", ["--section=pre-data"]);
    const toc = docker(["exec", db.name, "pg_restore", "-l", "/tmp/point.dump"]).split("\n");
    const wanted = toc.filter((line) => / TABLE DATA /.test(line) && CONFIGURATION_DATA.some((entry) => line.includes(` TABLE DATA ${entry} `)));
    if (wanted.length !== CONFIGURATION_DATA.length) throw new Error(`configuration data entries: expected ${CONFIGURATION_DATA.length}, found ${wanted.length}`);
    docker(["exec", "-i", db.name, "sh", "-c", "cat > /tmp/configuration.list"], { input: wanted.join("\n") + "\n" });
    restore(db.name, "schema_current", ["-L", "/tmp/configuration.list"]);
    // Staff identities are not restored; configuration rows drop their pointers
    // before the foreign keys are created.
    psql(db.name, "schema_current", "UPDATE public.system_settings SET updated_by = NULL; UPDATE public.platform_emergency_state SET activated_by = NULL;");
    restore(db.name, "schema_current", ["--section=post-data"]);
    docker(["exec", db.name, "rm", "-f", "/tmp/point.dump"]);
    psql(db.name, "schema_current", `DO $$ DECLARE s record; BEGIN
      FOR s IN SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'S' AND n.nspname = 'public' LOOP
        EXECUTE format('SELECT setval(%L, 5000000)', s.nspname || '.' || s.relname);
      END LOOP; END $$;`);
    const probe = new pg.Client({ host: db.host, user: "postgres", database: "schema_current" }); await probe.connect();
    record.emptyPersonTables = (await probe.query("SELECT (SELECT count(*) FROM rora)::int accounts, (SELECT count(*) FROM main_messages)::int messages, (SELECT count(*) FROM storage.objects)::int objects, (SELECT count(*) FROM rora_legal_migrations)::int ledger")).rows[0];
    await probe.end();
    record.compatibleMigrations = migrate(db.host, "schema_current");
    await db.query("CREATE DATABASE schema_sealed WITH TEMPLATE schema_current OWNER postgres");
    record.sealedMigrations = migrate(db.host, "schema_sealed", ["--phase=sealed"]);
    await db.query("CREATE DATABASE legal_full_schema WITH TEMPLATE schema_current OWNER postgres");
    await db.query("CREATE DATABASE candidate_sealed WITH TEMPLATE schema_sealed OWNER postgres");

    const secret = randomBytes(48).toString("base64url"); const now = Math.floor(Date.now() / 1000);
    record.jwt = { serviceKey: hs256({ iss: "supabase-proof", role: "service_role", iat: now, exp: now + 12 * 3600 }, secret), anonKey: hs256({ iss: "supabase-proof", role: "anon", iat: now, exp: now + 12 * 3600 }, secret) };
    const label = ["--label", "rora.restore=quarantine", "--network", network, "--memory=768m", "--cpus=2"];
    const rest = `${network}-rest`;
    docker(["run", "-d", "--name", rest, ...label, "-e", `PGRST_DB_URI=postgres://authenticator@${db.host}:5432/candidate_sealed`, "-e", "PGRST_DB_SCHEMAS=public,graphql_public", "-e", "PGRST_DB_ANON_ROLE=anon",
      "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000", "-e", "PGRST_DB_EXTRA_SEARCH_PATH=public", "postgrest/postgrest:v14.12"]); created.push(rest);
    const storage = `${network}-storage`;
    docker(["run", "-d", "--name", storage, ...label, "--tmpfs", "/var/lib/storage:rw,size=512m,mode=0700",
      "-e", `DATABASE_URL=postgres://supabase_storage_admin@${db.host}:5432/candidate_sealed`, "-e", `ANON_KEY=${record.jwt.anonKey}`, "-e", `SERVICE_KEY=${record.jwt.serviceKey}`,
      "-e", `AUTH_JWT_SECRET=${secret}`, "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "STORAGE_BACKEND=file", "-e", "FILE_STORAGE_BACKEND_PATH=/var/lib/storage", "-e", "GLOBAL_S3_BUCKET=proof",
      "-e", "TENANT_ID=proof", "-e", "REGION=proof", "-e", "FILE_SIZE_LIMIT=52428800", "-e", "ENABLE_IMAGE_TRANSFORMATION=false", "-e", "POSTGREST_URL=http://127.0.0.1:1", "-e", "STORAGE_PUBLIC_URL=http://storage.invalid",
      "supabase/storage-api:v1.60.4"]); created.push(storage);
    const edge = `${network}-edge`;
    docker(["run", "-d", "--name", edge, ...label, "-v", `${EDGE}:/edge.cjs:ro`, "-e", `REST_UPSTREAM=http://${ipOf(rest, network)}:3000`, "-e", `STORAGE_UPSTREAM=http://${ipOf(storage, network)}:5000`,
      "--entrypoint", "node", "node:22-bookworm-slim", "/edge.cjs"]); created.push(edge);
    record.supabaseUrl = `http://${ipOf(edge, network)}:8000`;
    await waitHttp(`${record.supabaseUrl}/rest/v1/`, (r) => r.status < 500);
    await waitHttp(`${record.supabaseUrl}/storage/v1/status`, (r) => r.status === 200);
    writeFileSync(state, JSON.stringify(record, null, 2) + "\n", { mode: 0o600 });
    return record;
  } catch (error) {
    writeFileSync(state, JSON.stringify({ ...record, error: String(error.message).slice(0, 600) }, null, 2) + "\n", { mode: 0o600 });
    throw error;
  }
}

/** Recreate a working database from a pristine template (connections to it are closed first). */
export async function clone({ state, template, database }) {
  const record = JSON.parse(readFileSync(state, "utf8"));
  const source = record.templates?.[template];
  if (!source || !/^[a-z][a-z0-9_]{2,40}$/.test(database) || database.startsWith("schema_")) throw new Error("clone needs --template=current|sealed and a working --database name");
  psql(record.containers[0], "postgres", `DROP DATABASE IF EXISTS ${database} WITH (FORCE); CREATE DATABASE ${database} WITH TEMPLATE ${source} OWNER postgres;`);
  // The forced drop ends PostgREST's and storage-api's pooled connections; a
  // restart gives both fresh pools instead of one failed request each.
  if (database === record.databases.sealed) {
    for (const name of record.containers.filter((c) => /-(rest|storage)$/.test(c))) docker(["restart", name]);
    await waitHttp(`${record.supabaseUrl}/rest/v1/`, (r) => r.status < 500);
    await waitHttp(`${record.supabaseUrl}/storage/v1/status`, (r) => r.status === 200);
  }
  return { database, template: source };
}

export function down({ state }) {
  const record = JSON.parse(readFileSync(state, "utf8"));
  for (const name of [...record.containers].reverse()) { try { docker(["rm", "-f", name]); } catch { /* gone */ } }
  try { docker(["network", "rm", record.network]); } catch { /* gone */ }
  return { removed: record.containers.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const opts = Object.fromEntries(rest.map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
  if (!path.isAbsolute(opts.state || "")) throw new Error("--state=/absolute/private/path.json is required");
  if (command === "up") {
    if (!path.isAbsolute(opts.point || "")) throw new Error("--point=/absolute/decrypted-point is required");
    const record = await up({ point: opts.point, state: opts.state });
    console.log(JSON.stringify({ up: true, databases: record.databases, emptyPersonTables: record.emptyPersonTables, compatibleMigrations: record.compatibleMigrations, sealedMigrations: record.sealedMigrations, containers: record.containers.length }));
  } else if (command === "clone") {
    console.log(JSON.stringify(await clone({ state: opts.state, template: opts.template, database: opts.database })));
  } else if (command === "down") {
    console.log(JSON.stringify(down({ state: opts.state })));
  } else {
    throw new Error("usage: currentSchemaProofDatabase.mjs up|down --state=... [--point=...]");
  }
}
