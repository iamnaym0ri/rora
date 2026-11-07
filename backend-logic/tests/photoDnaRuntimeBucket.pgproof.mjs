// Migration 43 (round 2.2.6 S-02; verify and rollback corrected by PS-SAFE-DB-116) on a disposable PostgreSQL 17:
// the private photodna-runtime bucket.
// The storage schema is a stand-in with the live shape the migration, its verify and its rollback touch:
//   * storage.buckets / storage.objects / storage.s3_multipart_uploads, RLS on, the API roles' table grants;
//   * Supabase's delete protection: storage.protect_delete() and the statement-level BEFORE DELETE triggers
//     protect_buckets_delete / protect_objects_delete, byte-identical to live (md5 digests read on 7 Nov 2026 by the
//     audit role: docs/reports/platform-sweep-2026-10/server/evidence/round-226/m43-storage-catalog-results.json);
//   * the migration identity as live: "operator", NOSUPERUSER, BYPASSRLS, a member of anon/authenticated/service_role;
//     the API connection role authenticator, which can assume anon, authenticated and service_role.
// The superseded verify (babab905) and rollback (cba3dd0e) are kept as fixtures: red here, as on the grant's replica.
// Synthetic rows only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.rollback.sql");
const verify = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.verify.sql");
const supersededVerify = read("./fixtures/migration43-superseded/verify.sql");
const supersededRollback = read("./fixtures/migration43-superseded/rollback.sql");
// The forward SQL is unchanged by PS-SAFE-DB-116 (it applies on the live shape); the fixtures are the R2.2.6 files.
assert.equal(sha256(migration), "6dbad947f60b8a40620af5e7cf33c54728221e3c614b2d26ba2320654e2406c6");
assert.equal(sha256(supersededVerify), "babab905d24cd7188155d6cb449707447fee6220ed92e55baa4d4c55823be784");
assert.equal(sha256(supersededRollback), "cba3dd0e091955228e07c012c38af498c0d0bd9627053e3111592f9df606470e");
const LIVE = { protectDeleteSrc: "998d324ea2b1abc49351e8c2367b5796", bucketsTrigger: "50288cfc0da92cd8f2f573c018c16382", objectsTrigger: "45c5692d486583888bac16ef789d847f" };
const PROTECT_DELETE_SRC = `
BEGIN
    -- Check if storage.allow_delete_query is set to 'true'
    IF COALESCE(current_setting('storage.allow_delete_query', true), 'false') != 'true' THEN
        RAISE EXCEPTION 'Direct deletion from storage tables is not allowed. Use the Storage API instead.'
            USING HINT = 'This prevents accidental data loss from orphaned objects.',
                  ERRCODE = '42501';
    END IF;
    RETURN NULL;
END;
`;
const PROTECTED = /Direct deletion from storage tables is not allowed/;

const box = await startDisposablePostgres("photodna-runtime-bucket", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString });
const operatorUrl = box.connectionString.replace(`${box.bootstrapUser}@`, "operator@");
const op = new pg.Client({ connectionString: operatorUrl });
let checks = 0;
const check = async (name, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${name}\n`); };
const failure = async (sql, client = op) => {
  let error = null; try { await client.query(sql); } catch (e) { error = e; }
  await client.query("ROLLBACK").catch(() => {});
  return error;
};
const refused = async (sql, pattern, client = op) => {
  const error = await failure(sql, client);
  assert.match(String(error?.message || ""), pattern);
  return error;
};
const one = async (sql, args = [], client = admin) => (await client.query(sql, args)).rows[0];
// Test-harness cleanup through the trigger's own opt-in (the stand-in's protection refuses a bare DELETE).
const purge = (sql) => admin.query(`BEGIN; SELECT set_config('storage.allow_delete_query', 'true', true); ${sql}; COMMIT`);
const protection = (on) => admin.query(`ALTER TABLE storage.objects ${on ? "ENABLE" : "DISABLE"} TRIGGER protect_objects_delete;
  ALTER TABLE storage.buckets ${on ? "ENABLE" : "DISABLE"} TRIGGER protect_buckets_delete`);
const verifyOutcome = async (sql = verify) => {
  let error = null; const notices = [];
  const onNotice = (n) => notices.push(n.message); op.on("notice", onNotice);
  try { await op.query(sql); } catch (e) { error = e; } finally { op.off("notice", onNotice); }
  await op.query("ROLLBACK").catch(() => {});
  return { error: error ? String(error.message) : null, passed: notices.includes("migration_43_verify_passed"), notices };
};
const objectNames = async () => (await admin.query("SELECT bucket_id || '/' || name n FROM storage.objects ORDER BY 1")).rows.map((r) => r.n);
const flagAfter = async () => (await one("SELECT coalesce(current_setting('storage.allow_delete_query', true), '') v", [], op)).v;
try {
  await admin.connect();
  await admin.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE ROLE authenticator NOLOGIN NOINHERIT; GRANT anon, authenticated, service_role TO authenticator;
    CREATE ROLE operator LOGIN NOSUPERUSER BYPASSRLS; GRANT anon, authenticated, service_role TO operator;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, owner uuid, public boolean DEFAULT false,
      file_size_limit bigint, allowed_mime_types text[], created_at timestamptz DEFAULT now());
    CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id),
      name text, created_at timestamptz DEFAULT now());
    CREATE TABLE storage.s3_multipart_uploads (id text PRIMARY KEY, bucket_id text NOT NULL REFERENCES storage.buckets(id), key text NOT NULL);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    -- Supabase's storage grants: the API roles hold table privileges and RLS decides (so the behavioural verify is
    -- meaningful: a grant alone would refuse everything for the wrong reason).
    GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role, operator;
    GRANT ALL ON storage.objects, storage.buckets, storage.s3_multipart_uploads TO anon, authenticated, service_role, operator;
    INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true), ('child-safety-evidence', 'child-safety-evidence', false);
    CREATE POLICY "avatars public read" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'avatars');
    CREATE FUNCTION storage.protect_delete() RETURNS trigger LANGUAGE plpgsql AS $f$${PROTECT_DELETE_SRC}$f$;
    CREATE TRIGGER protect_buckets_delete BEFORE DELETE ON storage.buckets FOR EACH STATEMENT EXECUTE FUNCTION storage.protect_delete();
    CREATE TRIGGER protect_objects_delete BEFORE DELETE ON storage.objects FOR EACH STATEMENT EXECUTE FUNCTION storage.protect_delete();`);
  await op.connect();

  await check("live fixture: protect_delete() and both statement triggers equal the live definitions; a direct DELETE is refused (42501) unless storage.allow_delete_query is on", async () => {
    assert.equal((await one("SELECT md5(prosrc) m FROM pg_proc WHERE proname = 'protect_delete'")).m, LIVE.protectDeleteSrc);
    const defs = Object.fromEntries((await admin.query("SELECT tgname, md5(pg_get_triggerdef(oid)) m FROM pg_trigger WHERE tgname LIKE 'protect_%'")).rows.map((r) => [r.tgname, r.m]));
    assert.deepEqual(defs, { protect_buckets_delete: LIVE.bucketsTrigger, protect_objects_delete: LIVE.objectsTrigger });
    const error = await refused("DELETE FROM storage.objects WHERE false", PROTECTED);
    assert.equal(error.code, "42501");
    await refused("DELETE FROM storage.buckets WHERE false", PROTECTED);
    await op.query("BEGIN; SELECT set_config('storage.allow_delete_query', 'true', true); DELETE FROM storage.objects WHERE false; ROLLBACK");
  });
  await check("negative control: an API-role policy on every bucket refuses the migration and creates nothing", async () => {
    await admin.query(`CREATE POLICY "everything" ON storage.objects FOR SELECT TO authenticated USING (true)`);
    await refused(migration, /migration_43_api_role_policy_on_every_bucket: everything/);
    assert.equal((await one("SELECT count(*)::int n FROM storage.buckets WHERE id='photodna-runtime'")).n, 0);
    await admin.query(`DROP POLICY "everything" ON storage.objects`);
  });
  await check("negative control: an API-role policy naming the bucket refuses the migration", async () => {
    await admin.query(`CREATE POLICY "pdna" ON storage.objects FOR SELECT TO anon USING (bucket_id = 'photodna-runtime')`);
    await refused(migration, /migration_43_api_role_policy_names_bucket: pdna/);
    await admin.query(`DROP POLICY "pdna" ON storage.objects`);
  });
  await check("forward SQL unchanged (6dbad947) applies as the migration identity on the protected shape: one private bucket, 50 MiB, others untouched; re-run is a no-op", async () => {
    const before = (await admin.query("SELECT * FROM storage.buckets WHERE id<>'photodna-runtime' ORDER BY id")).rows;
    await op.query(migration);
    await op.query(migration);
    assert.deepEqual(await one("SELECT id, name, public, file_size_limit::text, allowed_mime_types FROM storage.buckets WHERE id='photodna-runtime'"),
      { id: "photodna-runtime", name: "photodna-runtime", public: false, file_size_limit: "52428800", allowed_mime_types: null });
    assert.deepEqual((await admin.query("SELECT * FROM storage.buckets WHERE id<>'photodna-runtime' ORDER BY id")).rows, before);
    assert.equal((await one("SELECT count(*)::int n FROM pg_policies WHERE schemaname='storage'")).n, 1);
  });
  await check("RED: the superseded verify (babab905) stops at the anon DELETE on the live trigger and never raises migration_43_verify_passed", async () => {
    const outcome = await verifyOutcome(supersededVerify);
    assert.match(outcome.error, PROTECTED);
    assert.equal(outcome.passed, false);
    assert.deepEqual(await objectNames(), []);
  });
  await check("GREEN: the corrected verify passes on the protected shape, both modes, roles anon+authenticated, protection present; nothing persists, the flag is off afterwards", async () => {
    const outcome = await verifyOutcome();
    assert.deepEqual({ error: outcome.error, passed: outcome.passed }, { error: null, passed: true });
    assert.ok(outcome.notices.includes("migration_43_verify_roles: anon,authenticated; delete protection: present"), outcome.notices.join(" | "));
    assert.deepEqual(await objectNames(), []);
    assert.notEqual(await flagAfter(), "true");
    await refused("DELETE FROM storage.objects WHERE false", PROTECTED);
  });
  await check("compatibility: without the protection triggers the corrected verify passes and reports it absent (the superseded verify also passed there: the old proof's blind spot)", async () => {
    await protection(false);
    try {
      const outcome = await verifyOutcome();
      assert.deepEqual({ error: outcome.error, passed: outcome.passed }, { error: null, passed: true });
      assert.ok(outcome.notices.includes("migration_43_verify_roles: anon,authenticated; delete protection: absent"), outcome.notices.join(" | "));
      assert.equal((await verifyOutcome(supersededVerify)).passed, true);
      assert.deepEqual(await objectNames(), []);
    } finally { await protection(true); }
  });
  await check("negative controls, trigger active: list and upload exposures (`bucket_id <> 'avatars'`) pass the text guard and are caught in the active pass", async () => {
    await admin.query(`CREATE POLICY "not avatars read" ON storage.objects FOR SELECT TO anon USING (bucket_id <> 'avatars')`);
    await op.query(migration); // the text guard alone lets it through: that is the gap the verify closes
    assert.match((await verifyOutcome()).error, /migration_43_verify_anon_can_list \(trigger active\)/);
    await admin.query(`DROP POLICY "not avatars read" ON storage.objects`);
    await admin.query(`CREATE POLICY "not avatars write" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id <> 'avatars')`);
    assert.match((await verifyOutcome()).error, /migration_43_verify_authenticated_can_upload \(trigger active\)/);
    await admin.query(`DROP POLICY "not avatars write" ON storage.objects`);
  });
  await check("negative control, trigger bypassed: an exposure only RLS would stop (open once the flag is on) survives the active pass and is caught in the bypassed pass", async () => {
    await admin.query(`CREATE POLICY "open when unprotected" ON storage.objects FOR ALL TO anon
      USING (bucket_id <> 'avatars' AND current_setting('storage.allow_delete_query', true) = 'true')`);
    assert.match((await verifyOutcome()).error, /migration_43_verify_anon_can_list \(trigger bypassed\)/);
    await admin.query(`DROP POLICY "open when unprotected" ON storage.objects`);
  });
  await check("controls: an ineffective bypass is caught; a refusal in the bypassed pass that is neither grant nor RLS fails; a revoked DELETE grant counts as refused", async () => {
    try {
      await admin.query(`CREATE OR REPLACE FUNCTION storage.protect_delete() RETURNS trigger LANGUAGE plpgsql AS $f$
        BEGIN RAISE EXCEPTION 'Direct deletion from storage tables is not allowed.' USING ERRCODE = '42501'; END; $f$`);
      assert.match((await verifyOutcome()).error, /migration_43_verify_delete_bypass_ineffective/);
      await admin.query(`CREATE OR REPLACE FUNCTION storage.protect_delete() RETURNS trigger LANGUAGE plpgsql AS $f$
        BEGIN IF current_user = 'anon' OR COALESCE(current_setting('storage.allow_delete_query', true), 'false') != 'true' THEN
          RAISE EXCEPTION 'Direct deletion from storage tables is not allowed.' USING ERRCODE = '42501'; END IF; RETURN NULL; END; $f$`);
      assert.match((await verifyOutcome()).error, /migration_43_verify_anon_delete_refused_by_trigger_not_rls \(trigger bypassed\)/);
    } finally {
      await admin.query(`CREATE OR REPLACE FUNCTION storage.protect_delete() RETURNS trigger LANGUAGE plpgsql AS $f$${PROTECT_DELETE_SRC}$f$`);
    }
    assert.equal((await one("SELECT md5(prosrc) m FROM pg_proc WHERE proname = 'protect_delete'")).m, LIVE.protectDeleteSrc);
    await admin.query("REVOKE DELETE ON storage.objects FROM anon");
    try {
      assert.equal((await verifyOutcome()).passed, true);
    } finally { await admin.query("GRANT DELETE ON storage.objects TO anon"); }
    assert.equal((await verifyOutcome()).passed, true);
  });
  await check("every role the API connection role can assume is checked: an extra BYPASSRLS role is caught; one the identity cannot assume stops the verify", async () => {
    await admin.query(`CREATE ROLE api_extra NOLOGIN BYPASSRLS; GRANT api_extra TO authenticator; GRANT api_extra TO operator;
      GRANT USAGE ON SCHEMA storage TO api_extra; GRANT ALL ON storage.objects TO api_extra`);
    try {
      assert.match((await verifyOutcome()).error, /migration_43_verify_api_extra_can_list \(trigger active\)/);
      await admin.query("REVOKE api_extra FROM operator");
      assert.match((await verifyOutcome()).error, /migration_43_verify_cannot_assume_api_extra/);
    } finally {
      await admin.query(`REVOKE api_extra FROM authenticator; REVOKE ALL ON storage.objects FROM api_extra;
        REVOKE USAGE ON SCHEMA storage FROM api_extra; DROP ROLE api_extra`);
    }
    assert.equal((await verifyOutcome()).passed, true);
  });
  await check("RED: the superseded rollback (cba3dd0e) is refused by protect_buckets_delete even on the empty bucket; the bucket stays", async () => {
    assert.deepEqual(await objectNames(), []);
    await refused(supersededRollback, PROTECTED);
    assert.equal((await one("SELECT count(*)::int n FROM storage.buckets WHERE id='photodna-runtime'")).n, 1);
  });
  await check("D-066-style runtime read: service_role can read the bucket's objects; anon and authenticated see none of them", async () => {
    await admin.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'selfcheck.jpg'), ('avatars', 'a.png')");
    for (const [role, expected] of [["service_role", 1], ["anon", 0], ["authenticated", 0]]) {
      await op.query("BEGIN"); await op.query(`SET LOCAL ROLE ${role}`);
      const n = (await one("SELECT count(*)::int n FROM storage.objects WHERE bucket_id='photodna-runtime'", [], op)).n;
      await op.query("ROLLBACK");
      assert.equal(n, expected, role);
    }
  });
  await check("rollback refuses while the owner's files are in the bucket (data-preserving), and leaves the flag off", async () => {
    await refused(rollback, /migration_43_rollback_bucket_not_empty/);
    assert.equal((await one("SELECT count(*)::int n FROM storage.buckets WHERE id='photodna-runtime'")).n, 1);
    assert.deepEqual(await objectNames(), ["avatars/a.png", "photodna-runtime/selfcheck.jpg"]);
    assert.notEqual(await flagAfter(), "true");
  });
  await check("rollback refuses while a multipart upload into the bucket is unfinished", async () => {
    await purge("DELETE FROM storage.objects WHERE bucket_id='photodna-runtime'");
    await admin.query("INSERT INTO storage.s3_multipart_uploads (id, bucket_id, key) VALUES ('u1', 'photodna-runtime', 'hasher.mjs')");
    await refused(rollback, /migration_43_rollback_bucket_has_unfinished_uploads/);
    assert.equal((await one("SELECT count(*)::int n FROM storage.buckets WHERE id='photodna-runtime'")).n, 1);
    await admin.query("DELETE FROM storage.s3_multipart_uploads");
  });
  await check("rollback takes the lock first: an upload in flight blocks it, then it refuses", async () => {
    const writer = new pg.Client({ connectionString: operatorUrl }); await writer.connect();
    const roller = new pg.Client({ connectionString: operatorUrl }); await roller.connect();
    try {
      await writer.query("BEGIN"); await writer.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'hasher.mjs')");
      const pending = roller.query(rollback.replace("'5s'", "'20s'")).then(() => null, (e) => e);
      const waiting = async () => (await one("SELECT count(*)::int n FROM pg_locks l JOIN pg_class c ON c.oid=l.relation WHERE c.relname='objects' AND NOT l.granted")).n;
      for (let i = 0; i < 100 && !(await waiting()); i += 1) await new Promise((r) => setTimeout(r, 50));
      assert.equal(await waiting(), 1, "the rollback waits on the writer");
      await writer.query("COMMIT");
      const error = await pending; await roller.query("ROLLBACK").catch(() => {});
      assert.match(String(error?.message), /migration_43_rollback_bucket_not_empty/);
    } finally { await writer.end(); await roller.end(); }
  });
  await check("GREEN: the corrected rollback on an empty bucket removes only that bucket through the trigger's opt-in; flag off afterwards; protection intact; a re-run is a no-op", async () => {
    await purge("DELETE FROM storage.objects WHERE bucket_id='photodna-runtime'");
    await op.query(rollback);
    assert.deepEqual((await admin.query("SELECT id FROM storage.buckets ORDER BY id")).rows.map((r) => r.id), ["avatars", "child-safety-evidence"]);
    assert.deepEqual(await objectNames(), ["avatars/a.png"]);
    assert.notEqual(await flagAfter(), "true");
    await refused("DELETE FROM storage.objects WHERE false", PROTECTED);
    await refused("DELETE FROM storage.buckets WHERE false", PROTECTED);
    await op.query(rollback);
  });
  await check("compatibility: without the protection triggers the corrected rollback still removes only the empty bucket", async () => {
    await op.query(migration);
    await protection(false);
    try { await op.query(rollback); } finally { await protection(true); }
    assert.deepEqual((await admin.query("SELECT id FROM storage.buckets ORDER BY id")).rows.map((r) => r.id), ["avatars", "child-safety-evidence"]);
  });
  process.stdout.write(`${JSON.stringify({ pass: true, checks })}\n`);
} finally {
  await op.end().catch(() => {});
  await admin.end().catch(() => {});
  await box.stop();
}
