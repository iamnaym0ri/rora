// A disposable PostgreSQL (the data plane's own image, tests/helpers/disposablePostgres.mjs) carrying the LIVE public
// schema: a schema-only dump of production (no rows) taken read-only on rora-data-vps, plus the few objects outside
// `public` that it references (roles, auth.uid/role stubs, storage.objects/buckets, pgcrypto in `extensions`,
// vector and pg_trgm in `public`, as production has them). Proofs then seed synthetic rows only.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { startDisposablePostgres } from "../../../../backend-logic/tests/helpers/disposablePostgres.mjs";

const PREAMBLE = `
DO $$ BEGIN
  PERFORM 1; 
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='rora_media_worker') THEN CREATE ROLE rora_media_worker NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='supabase_admin') THEN CREATE ROLE supabase_admin NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='rora_session_store') THEN CREATE ROLE rora_session_store NOLOGIN; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS vector SCHEMA public; CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_user::text $$;
CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE IF NOT EXISTS storage.buckets (id text PRIMARY KEY, name text, public boolean DEFAULT false);
CREATE TABLE IF NOT EXISTS storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text, metadata jsonb, created_at timestamptz DEFAULT now());
`;

export async function startProofDb(label, dumpPath) {
  const db = await startDisposablePostgres(label, { dataTmpfsMb: 768 });
  const psql = (sql, stopOnError) => execFileSync("docker", ["exec", "-i", db.name, "psql", "-U", db.bootstrapUser, "-d", "postgres", "-X", "-q",
    "-v", `ON_ERROR_STOP=${stopOnError ? 1 : 0}`], { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 256 << 20 });
  psql(PREAMBLE, true);
  let errors = [];
  try { psql(readFileSync(dumpPath, "utf8"), false); }
  catch (error) { errors = String(error.stderr || "").split("\n").filter((l) => /ERROR/.test(l)); }
  // psql exits 0 with ON_ERROR_STOP=0 even when statements fail; capture stderr through a second run is costly, so
  // run once more capturing stderr explicitly.
  return { db, psql, loadErrors: errors };
}

export function loadWithErrors(db, dumpPath) {
  const result = execFileSync("sh", ["-c", `docker exec -i ${db.name} psql -U ${db.bootstrapUser} -d postgres -X -q -v ON_ERROR_STOP=0 2>&1 >/dev/null`], { input: readFileSync(dumpPath, "utf8"), encoding: "utf8", maxBuffer: 256 << 20 });
  return result.split("\n").filter((l) => /ERROR/.test(l));
}
