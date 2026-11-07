// Migration 43 (round 2.2.6 S-02) on a disposable PostgreSQL 17: the private photodna-runtime bucket.
// The storage schema is a minimal stand-in with the live shape the migration touches (storage.buckets with its
// public flag and limits, storage.objects with its bucket FK and RLS). Synthetic rows only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.rollback.sql");
const verify = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.verify.sql");
const box = await startDisposablePostgres("photodna-runtime-bucket", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
let checks = 0;
const check = async (name, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${name}\n`); };
const refused = async (sql, pattern, client = db) => {
  let error; try { await client.query(sql); } catch (e) { error = e; }
  await client.query("ROLLBACK").catch(() => {});
  assert.match(String(error?.message || ""), pattern);
};
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
try {
  await db.connect();
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, owner uuid, public boolean DEFAULT false,
      file_size_limit bigint, allowed_mime_types text[], created_at timestamptz DEFAULT now());
    CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id),
      name text, created_at timestamptz DEFAULT now());
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    -- Supabase's default storage grants: the API roles hold table privileges and RLS decides (so the behavioural
    -- verify below is meaningful: a grant alone would refuse everything for the wrong reason).
    GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
    GRANT ALL ON storage.objects, storage.buckets TO anon, authenticated, service_role;
    INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true), ('child-safety-evidence', 'child-safety-evidence', false);
    CREATE POLICY "avatars public read" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'avatars');`);

  await check("negative control: an API-role policy on every bucket refuses the migration and creates nothing", async () => {
    await db.query(`CREATE POLICY "everything" ON storage.objects FOR SELECT TO authenticated USING (true)`);
    await refused(migration, /migration_43_api_role_policy_on_every_bucket: everything/);
    assert.equal((await one("SELECT count(*)::int n FROM storage.buckets WHERE id='photodna-runtime'")).n, 0);
    await db.query(`DROP POLICY "everything" ON storage.objects`);
  });
  await check("negative control: an API-role policy naming the bucket refuses the migration", async () => {
    await db.query(`CREATE POLICY "pdna" ON storage.objects FOR SELECT TO anon USING (bucket_id = 'photodna-runtime')`);
    await refused(migration, /migration_43_api_role_policy_names_bucket: pdna/);
    await db.query(`DROP POLICY "pdna" ON storage.objects`);
  });
  await check("applies: one private bucket, 50 MiB limit, existing buckets and policies untouched; re-run is a no-op", async () => {
    const before = (await db.query("SELECT * FROM storage.buckets WHERE id<>'photodna-runtime' ORDER BY id")).rows;
    await db.query(migration);
    await db.query(migration);
    assert.deepEqual(await one("SELECT id, name, public, file_size_limit::text, allowed_mime_types FROM storage.buckets WHERE id='photodna-runtime'"),
      { id: "photodna-runtime", name: "photodna-runtime", public: false, file_size_limit: "52428800", allowed_mime_types: null });
    assert.deepEqual((await db.query("SELECT * FROM storage.buckets WHERE id<>'photodna-runtime' ORDER BY id")).rows, before);
    assert.equal((await one("SELECT count(*)::int n FROM pg_policies WHERE schemaname='storage'")).n, 1);
  });
  const verifyOutcome = async () => {
    let error; const notices = [];
    const onNotice = (n) => notices.push(n.message); db.on("notice", onNotice);
    try { await db.query(verify); } catch (e) { error = e; } finally { db.off("notice", onNotice); }
    await db.query("ROLLBACK").catch(() => {});
    return { error: error ? String(error.message) : null, passed: notices.includes("migration_43_verify_passed") };
  };
  await check("behavioural verify (coordinator review): on the clean apply anon/authenticated cannot list, upload, update or delete; service_role reads; nothing persists", async () => {
    const before = (await one("SELECT count(*)::int n FROM storage.objects")).n;
    assert.deepEqual(await verifyOutcome(), { error: null, passed: true });
    assert.equal((await one("SELECT count(*)::int n FROM storage.objects")).n, before, "the probe object was rolled back");
  });
  await check("negative control: a `bucket_id <> 'avatars'` policy passes the text guard, and the behavioural verify catches it (list and upload)", async () => {
    await db.query(`CREATE POLICY "not avatars read" ON storage.objects FOR SELECT TO anon USING (bucket_id <> 'avatars')`);
    await db.query(migration); // the text guard alone lets it through: that is the gap the verify closes
    assert.match((await verifyOutcome()).error, /migration_43_verify_anon_can_list/);
    await db.query(`DROP POLICY "not avatars read" ON storage.objects`);
    await db.query(`CREATE POLICY "not avatars write" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id <> 'avatars')`);
    assert.match((await verifyOutcome()).error, /migration_43_verify_authenticated_can_upload/);
    await db.query(`DROP POLICY "not avatars write" ON storage.objects`);
    assert.deepEqual(await verifyOutcome(), { error: null, passed: true });
  });
  await check("D-066-style runtime read: service_role can read the bucket's objects; anon and authenticated see none of them", async () => {
    await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'selfcheck.jpg'), ('avatars', 'a.png')");
    for (const [role, expected] of [["service_role", 1], ["anon", 0], ["authenticated", 0]]) {
      await db.query("BEGIN"); await db.query(`SET LOCAL ROLE ${role}`);
      const n = (await one("SELECT count(*)::int n FROM storage.objects WHERE bucket_id='photodna-runtime'")).n;
      await db.query("ROLLBACK");
      assert.equal(n, expected, role);
    }
  });
  await check("rollback refuses while the owner's files are in the bucket (data-preserving)", async () => {
    await refused(rollback, /migration_43_rollback_bucket_not_empty/);
    assert.equal((await one("SELECT count(*)::int n FROM storage.buckets WHERE id='photodna-runtime'")).n, 1);
    assert.equal((await one("SELECT count(*)::int n FROM storage.objects WHERE bucket_id='photodna-runtime'")).n, 1);
  });
  await check("rollback takes the lock first: an upload in flight blocks it, then it refuses", async () => {
    await db.query("DELETE FROM storage.objects WHERE bucket_id='photodna-runtime'");
    const writer = new pg.Client({ connectionString: box.connectionString }); await writer.connect();
    const roller = new pg.Client({ connectionString: box.connectionString }); await roller.connect();
    try {
      await writer.query("BEGIN"); await writer.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('photodna-runtime', 'hasher.mjs')");
      const pending = roller.query(rollback.replace("'5s'", "'20s'")).then(() => null, (e) => e);
      for (let i = 0; i < 100; i += 1) {
        const waiting = (await one("SELECT count(*)::int n FROM pg_locks l JOIN pg_class c ON c.oid=l.relation WHERE c.relname='objects' AND NOT l.granted")).n;
        if (waiting) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      assert.equal((await one("SELECT count(*)::int n FROM pg_locks l JOIN pg_class c ON c.oid=l.relation WHERE c.relname='objects' AND NOT l.granted")).n, 1, "the rollback waits on the writer");
      await writer.query("COMMIT");
      const error = await pending; await roller.query("ROLLBACK").catch(() => {});
      assert.match(String(error?.message), /migration_43_rollback_bucket_not_empty/);
    } finally { await writer.end(); await roller.end(); }
  });
  await check("rollback on an empty bucket removes only that bucket", async () => {
    await db.query("DELETE FROM storage.objects WHERE bucket_id='photodna-runtime'");
    await db.query(rollback);
    assert.deepEqual((await db.query("SELECT id FROM storage.buckets ORDER BY id")).rows.map((r) => r.id), ["avatars", "child-safety-evidence"]);
    assert.equal((await one("SELECT count(*)::int n FROM storage.objects")).n, 1);
  });
  process.stdout.write(`${JSON.stringify({ pass: true, checks })}\n`);
} finally {
  await db.end().catch(() => {});
  await box.stop();
}
