// VERSE-B6 owner Q11 (21 Oct): the pre-existing Track A deletion-manifest gap.
//
// `audience_token_verse_grants.granted_by_user_id` (the operator who granted an
// audience token a Verse) was not in the deletion manifest, so a deleted
// operator's id survived a purge. It is now classified `anonymise`. No SQL
// changes: the LIVE purge (`purge_account_database_v2`, md5 9772ff20…) walks
// the manifest the API passes it, so the fix ships as backend bytes and is
// listed as a separate SENSITIVE (account deletion) release item.
//
// Disposable PostgreSQL proof, nothing touches production:
//   T1 the Track A migration, run verbatim, gives the live shape (read-only
//      catalog, 2026-10-21): granted_by_user_id bigint NULL, no trigger, the
//      only FKs go to tokens and Verses
//   T2 the real manifest classifies the column `anonymise`; the census covers
//      it; the anonymise target is nullable
//   T3 negative control: the manifest before Q11 leaves the operator's id
//   T4 the live purge loop, verbatim, with the real manifest: a deleted
//      operator's id is gone from every grant; every grant row, its owner
//      binding, grant time and revocation stay; the grants the API treats as
//      effective are identical before and after
//   T5 a Verse owner's deletion still removes that Verse's grants (cascade,
//      unchanged) and nothing else
//   T6 the backend's runtime identity (service_role) still reads every column
//      the API selects, on the anonymised rows
//
//   node tests/verseB6TrackADeletion.pgproof.mjs [--image=postgres:17] [--out=/abs/receipt.json]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { assertManifestCoversSchema, flattenManifest, DISPOSITION } from "../roraArch/contracts/accountDeletion.js";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const PURGE = "purge_account_database_v2(bigint,uuid,jsonb,text)";
const live = JSON.parse(read("./fixtures/verseB6LiveChannelAuthority.json")).functions[PURGE];
const MIGRATION = "TRACK_A_2026-09-22_audience_service_tokens.sql";
const migration = read(`../scripts/sql/${MIGRATION}`);
const TABLE = "audience_token_verse_grants";
// What the API selects (verseArch/audience/audienceTokenModel.js GRANT_COLUMNS).
const API_GRANT_COLUMNS = "token_id, verse_id, granted_owner_user_id, granted_at, revoked_at";

const db = await startDisposablePostgres("b6-track-a-deletion", { dataTmpfsMb: 64, image: opts.image || "postgres:17" });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;

// The manifest loop, verbatim from the live definition.
const definition = live.definition;
const from = definition.indexOf(" FOR e IN SELECT value FROM jsonb_array_elements(p_manifest)");
const to = definition.indexOf(" END LOOP;", from) + " END LOOP;".length;
const loop = definition.slice(from, to);
// Run the loop, then the purge's own final account delete (FK cascades follow).
const purge = (uid, manifest, client = db) => client.query(`DO $purge$ DECLARE e jsonb; n int; report jsonb := '[]'::jsonb; uid bigint := ${Number(uid)};
  p_manifest jsonb := '${JSON.stringify(manifest)}'::jsonb; BEGIN ${loop} DELETE FROM public.rora WHERE id = uid; END $purge$;`);
// The grants the API treats as live: not revoked, and the Verse still has the owner who granted it.
const effective = () => rows(`SELECT g.token_id, g.verse_id FROM public.${TABLE} g JOIN public.verses v ON v.verse_id = g.verse_id
  WHERE g.revoked_at IS NULL AND v.owner_user_id = g.granted_owner_user_id ORDER BY 1, 2`);
const snapshot = () => rows(`SELECT token_id, verse_id, granted_owner_user_id, granted_by_user_id, granted_at, revoked_at FROM public.${TABLE} ORDER BY 1, 2`);

try {
  // Supabase's roles and default privileges, as production hands them to a migration.
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY);
    CREATE TABLE public.verses (verse_id integer PRIMARY KEY, owner_user_id bigint REFERENCES public.rora(id) ON DELETE CASCADE);`);

  await check("T1 the Track A migration run verbatim gives the live shape: granted_by_user_id bigint NULL, no trigger, FKs only to tokens and Verses", async () => {
    await db.query(migration);
    const cols = await rows(`SELECT column_name, data_type, is_nullable FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1 AND column_name IN ('granted_by_user_id', 'granted_owner_user_id') ORDER BY 1`, [TABLE]);
    assert.deepEqual(cols, [
      { column_name: "granted_by_user_id", data_type: "bigint", is_nullable: "YES" },
      { column_name: "granted_owner_user_id", data_type: "bigint", is_nullable: "NO" },
    ]);
    assert.equal(Number((await one(`SELECT count(*) n FROM pg_trigger WHERE tgrelid = 'public.${TABLE}'::regclass AND NOT tgisinternal`)).n), 0);
    const fks = (await rows(`SELECT confrelid::regclass::text t FROM pg_constraint WHERE conrelid = 'public.${TABLE}'::regclass AND contype = 'f' ORDER BY 1`)).map((r) => r.t);
    assert.deepEqual(fks, ["audience_service_tokens", "verses"]);
  });

  // Fixture: operators 10 and 11 (staff, not owners) grant tokens; owners 20 and 21.
  await db.query(`INSERT INTO public.rora (id) VALUES (10), (11), (20), (21), (99);
    INSERT INTO public.verses VALUES (1, 20), (2, 21), (3, 21);
    INSERT INTO public.audience_service_tokens (id, label, token_hash, token_tail, scopes, expires_at, created_by_user_id)
      VALUES (1, 'fixture one', 'hash-one', 'aaaaaa', ARRAY['metrics:read'], now() + interval '30 days', 10),
             (2, 'fixture two', 'hash-two', 'bbbbbb', ARRAY['metrics:read','feedback:read'], now() + interval '30 days', 11);
    INSERT INTO public.${TABLE} (token_id, verse_id, granted_owner_user_id, granted_by_user_id, revoked_at) VALUES
      (1, 1, 20, 10, NULL), (1, 2, 21, 10, now()), (2, 2, 21, 11, NULL), (2, 3, 21, 10, NULL), (1, 3, 21, 11, NULL);`);

  const entries = flattenManifest().filter((entry) => entry.table === TABLE);

  await check("T2 the real manifest classifies granted_by_user_id anonymise; the census covers it; the target is nullable", async () => {
    assert.deepEqual(entries.map((e) => `${e.column}:${e.disposition}`), [`granted_by_user_id:${DISPOSITION.ANONYMISE}`]);
    assert.equal(assertManifestCoversSchema([{ table: TABLE, columns: ["granted_by_user_id"] }]).ok, true);
    assert.equal((await one(`SELECT is_nullable FROM information_schema.columns WHERE table_name = $1 AND column_name = 'granted_by_user_id'`, [TABLE])).is_nullable, "YES");
  });

  await check("T3 negative control: the manifest before Q11 (no entry for this table) leaves a deleted operator's id on the grants", async () => {
    // One connection, so the purge (and its account delete) is rolled back.
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      await c.query("BEGIN");
      await purge(10, [], c);
      assert.equal(Number((await c.query(`SELECT count(*) n FROM public.${TABLE} WHERE granted_by_user_id = 10`)).rows[0].n), 3);
      assert.equal(Number((await c.query("SELECT count(*) n FROM public.rora WHERE id = 10")).rows[0].n), 0);
    } finally { await c.query("ROLLBACK").catch(() => {}); await c.end(); }
  });

  await check("T4 the live purge loop with the real manifest: a deleted operator's id leaves every grant; rows, owner binding, times and the effective grants are unchanged", async () => {
    assert.equal(Number((await one("SELECT count(*) n FROM public.rora WHERE id = 10")).n), 1);
    const before = await snapshot();
    const live0 = await effective();
    await purge(10, entries);
    const after = await snapshot();
    assert.equal(Number((await one(`SELECT count(*) n FROM public.${TABLE} WHERE granted_by_user_id = 10`)).n), 0);
    assert.equal(after.length, before.length);
    after.forEach((row, i) => {
      const was = before[i];
      assert.deepEqual({ ...row, granted_by_user_id: null }, { ...was, granted_by_user_id: null });
      assert.equal(row.granted_by_user_id, Number(was.granted_by_user_id) === 10 ? null : was.granted_by_user_id);
    });
    // Operator 11's attribution is untouched.
    assert.equal(Number((await one(`SELECT count(*) n FROM public.${TABLE} WHERE granted_by_user_id = 11`)).n), 2);
    assert.deepEqual(await effective(), live0);
    assert.equal(Number((await one("SELECT count(*) n FROM public.rora WHERE id = 10")).n), 0);
  });

  await check("T5 a Verse owner's deletion still removes only that Verse's grants (FK cascade, unchanged)", async () => {
    const others = Number((await one(`SELECT count(*) n FROM public.${TABLE} WHERE verse_id <> 1`)).n);
    await purge(20, entries);
    assert.equal(Number((await one(`SELECT count(*) n FROM public.${TABLE} WHERE verse_id = 1`)).n), 0);
    assert.equal(Number((await one(`SELECT count(*) n FROM public.${TABLE}`)).n), others);
  });

  await check("T6 the runtime identity (service_role) still reads every column the API selects on anonymised rows", async () => {
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      await c.query("SET ROLE service_role");
      const got = (await c.query(`SELECT ${API_GRANT_COLUMNS} FROM public.${TABLE} WHERE token_id = 2 ORDER BY verse_id`)).rows;
      assert.equal(got.length, 2);
      assert.deepEqual(got.map((r) => Number(r.granted_owner_user_id)), [21, 21]);
    } finally { await c.end(); }
  });

  const version = (await one("SELECT version() v")).v;
  const receipt = {
    proof: "verseB6TrackADeletion.pgproof.mjs", date: "2026-10-21", postgres: version,
    migrationRunVerbatim: { file: MIGRATION, sha256: sha256(migration) },
    livePurge: { signature: PURGE, md5: live.md5, loopSha256: sha256(loop) },
    manifestEntries: entries, cells,
  };
  if (opts.out) writeFileSync(opts.out, `${JSON.stringify(receipt, null, 2)}\n`);
  process.stdout.write(`ALL ${cells.length} PASS on ${version}\n`);
} finally {
  await db.stop();
}
