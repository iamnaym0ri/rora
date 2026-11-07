// Review fixture only. In-memory PostgreSQL WASM; no sockets, credentials or production data.
// Run from the managed repository root with the existing local PGlite dependency.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const { PGlite } = await import(pathToFileURL(path.resolve('.b6-builds/c00-sql-probe/node_modules/@electric-sql/pglite/dist/index.js')));
const source = '1d81fa09a21466b5e567ed527c35292757ef7f04';
const blob = p => execFileSync('git', ['show', `${source}:${p}`], { encoding: 'utf8' });
const verify = blob('backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.verify.sql');
const proof = blob('backend-logic/tests/photoDnaRuntimeBucket.pgproof.mjs');
const protect = proof.match(/const PROTECT_DELETE_SRC = `([\s\S]*?)`;/)[1];
const db = new PGlite();
await db.waitReady;
const version = (await db.query('SELECT version() v')).rows[0].v;
const oldVerify = blob('backend-logic/tests/fixtures/migration43-superseded/verify-f2050d4a.sql');
const outcome = async (sql = verify) => {
  await db.exec('SET SESSION AUTHORIZATION operator');
  let error = null;
  try { await db.exec(sql); } catch (e) { error = e.message; }
  await db.exec('ROLLBACK');
  await db.exec('SET SESSION AUTHORIZATION postgres; RESET ROLE');
  return error;
};
try {
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE ROLE authenticator NOLOGIN NOINHERIT;
    GRANT anon, authenticated, service_role TO authenticator;
    CREATE ROLE supabase_storage_admin NOLOGIN; GRANT authenticator, anon, authenticated, service_role TO supabase_storage_admin;
    CREATE ROLE operator LOGIN NOSUPERUSER BYPASSRLS;
    GRANT anon, authenticated, service_role, authenticator TO operator;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY);
    CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id), name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role, operator;
    GRANT ALL ON storage.objects, storage.buckets TO anon, authenticated, service_role, operator;
    INSERT INTO storage.buckets VALUES ('photodna-runtime');
    CREATE FUNCTION storage.protect_delete() RETURNS trigger LANGUAGE plpgsql AS $f$${protect}$f$;
    CREATE TRIGGER protect_objects_delete BEFORE DELETE ON storage.objects FOR EACH STATEMENT EXECUTE FUNCTION storage.protect_delete();
  `);
  const baseline = await outcome();
  assert.equal(baseline, null);
  await db.exec(`CREATE ROLE api_nested NOLOGIN BYPASSRLS;
    GRANT api_nested TO anon WITH INHERIT FALSE, SET TRUE;
    GRANT api_nested TO operator;
    GRANT USAGE ON SCHEMA storage TO api_nested;
    GRANT ALL ON storage.objects TO api_nested;`);
  const reachable = (await db.query("SELECT pg_has_role('authenticator','api_nested','SET') AS can_set")).rows[0].can_set;
  assert.equal(reachable, true);
  const oldResult = await outcome(oldVerify);
  assert.equal(oldResult, null);
  const correctedNestedResult = await outcome();
  assert.match(correctedNestedResult, /migration_43_verify_api_nested_can_list/);
  await db.exec("INSERT INTO storage.objects(bucket_id,name) VALUES ('photodna-runtime','benign-fixture'); SET SESSION AUTHORIZATION authenticator; SET ROLE api_nested;");
  const count = (await db.query("SELECT count(*)::int n FROM storage.objects WHERE bucket_id='photodna-runtime'")).rows[0].n;
  assert.equal(count, 1);
  await db.exec('RESET ROLE; SET SESSION AUTHORIZATION postgres');
  await db.exec('REVOKE api_nested FROM anon; GRANT api_nested TO anon WITH INHERIT FALSE, SET FALSE');
  const setDisabled = (await db.query("SELECT pg_has_role('authenticator','api_nested','SET') AS can_set")).rows[0].can_set;
  assert.equal(setDisabled, false);
  const disabledResult = await outcome();
  assert.equal(disabledResult, null);
  await db.exec('REVOKE api_nested FROM anon; REVOKE api_nested FROM operator; GRANT api_nested TO supabase_storage_admin');
  const cannotAssume = await outcome();
  assert.match(cannotAssume, /migration_43_verify_cannot_assume_api_nested/);
  await db.exec('GRANT api_nested TO operator');
  const storageSeedResult = await outcome();
  assert.match(storageSeedResult, /migration_43_verify_api_nested_can_list/);
  process.stdout.write(JSON.stringify({ source, engine: version, proofKind: 'fixture/WASM, sequential; not native PG17 or live proof', baselineVerify: baseline, nestedRoleReachable: reachable, oldNestedResult: oldResult, correctedNestedResult, nestedRoleVisibleRows: count, setDisabled, disabledResult, cannotAssume, storageSeedResult, assertions: 9, corrected: true }, null, 2) + '\n');
} finally { await db.close(); }
