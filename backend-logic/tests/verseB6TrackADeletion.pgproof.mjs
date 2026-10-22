// VERSE-B6 owner Q11 (21 Oct) and its siblings (owner pre-approval, 22 Oct):
// the pre-existing Track A deletion-manifest gap.
//
// Three account references in the Track A audience tables survived a purge:
//   audience_token_verse_grants.granted_by_user_id   (operator who granted)  → anonymise
//   audience_service_tokens.created_by_user_id       (operator who minted)   → anonymise
//   audience_token_verse_grants.granted_owner_user_id (owner a grant is under; NOT NULL) → purge
// The API reads neither operator column. A grant counts only while its
// recorded owner still owns the Verse (`authorizedVerseIds`), so once that
// owner is deleted each such row is void (the Verse changed hands) or goes with
// their Verse (FK cascade): purging them removes no effective grant.
// No SQL changes: the LIVE purge (`purge_account_database_v2`, md5 9772ff20…)
// walks the manifest the API passes it, so the fix ships as backend bytes,
// inside the SENSITIVE (account deletion) Q11 release item.
//
// Disposable PostgreSQL proof; nothing touches production:
//   T1 the Track A migration, run verbatim: both tables' account columns as
//      classified (operator columns NULL, granted_owner NOT NULL), no trigger,
//      no account FK
//   T2 the real manifest classifies all three; the census covers both tables;
//      every anonymise target is nullable
//   T3 negative control: the manifest before Q11 leaves every id (rolled back)
//   T4 an operator's deletion: their id leaves every grant and token; every row,
//      owner binding and the effective grants stay
//   T5 a former owner's deletion (their Verse was transferred, another still
//      owned): the void grants under them are purged, their own Verse's grants
//      cascade, every other row is untouched; no row keeps their id
//   T6 a current owner's deletion still removes only that Verse's grants
//   T7 the backend's runtime identity (service_role) still reads every column
//      the API selects from both tables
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
const GRANTS = "audience_token_verse_grants";
const TOKENS = "audience_service_tokens";
// What the API selects (verseArch/audience/audienceTokenModel.js).
const API_TOKEN_COLUMNS = "id, label, token_hash, token_tail, scopes, expires_at, revoked_at, last_used_at, created_at";
const API_GRANT_COLUMNS = "token_id, verse_id, granted_owner_user_id, granted_at, revoked_at";

const db = await startDisposablePostgres("b6-track-a-deletion", { dataTmpfsMb: 64, image: opts.image || "postgres:17" });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const count = async (sql, params = []) => Number((await one(sql, params)).n);

// The manifest loop, verbatim from the live definition.
const definition = live.definition;
const from = definition.indexOf(" FOR e IN SELECT value FROM jsonb_array_elements(p_manifest)");
const to = definition.indexOf(" END LOOP;", from) + " END LOOP;".length;
const loop = definition.slice(from, to);
// Run the loop, then the purge's own final account delete (FK cascades follow).
const purge = (uid, manifest, client = db) => client.query(`DO $purge$ DECLARE e jsonb; n int; report jsonb := '[]'::jsonb; uid bigint := ${Number(uid)};
  p_manifest jsonb := '${JSON.stringify(manifest)}'::jsonb; BEGIN ${loop} DELETE FROM public.rora WHERE id = uid; END $purge$;`);
// The grants the API treats as live: not revoked, and the Verse still has the owner who granted it.
const effective = () => rows(`SELECT g.token_id, g.verse_id FROM public.${GRANTS} g JOIN public.verses v ON v.verse_id = g.verse_id
  WHERE g.revoked_at IS NULL AND v.owner_user_id = g.granted_owner_user_id ORDER BY 1, 2`);
const grantRows = () => rows(`SELECT token_id, verse_id, granted_owner_user_id, granted_by_user_id, granted_at, revoked_at FROM public.${GRANTS} ORDER BY 1, 2`);
const key = (r) => `${r.token_id}:${r.verse_id}`;

try {
  // Supabase's roles and default privileges, as production hands them to a migration.
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY);
    CREATE TABLE public.verses (verse_id integer PRIMARY KEY, owner_user_id bigint REFERENCES public.rora(id) ON DELETE CASCADE);`);

  await check("T1 the Track A migration run verbatim: operator columns NULL, granted_owner NOT NULL, no trigger, no account FK", async () => {
    await db.query(migration);
    const cols = await rows(`SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
      WHERE table_schema = 'public' AND (table_name, column_name) IN
        (('${GRANTS}', 'granted_by_user_id'), ('${GRANTS}', 'granted_owner_user_id'), ('${TOKENS}', 'created_by_user_id'))
      ORDER BY 1, 2`);
    assert.deepEqual(cols, [
      { table_name: TOKENS, column_name: "created_by_user_id", data_type: "bigint", is_nullable: "YES" },
      { table_name: GRANTS, column_name: "granted_by_user_id", data_type: "bigint", is_nullable: "YES" },
      { table_name: GRANTS, column_name: "granted_owner_user_id", data_type: "bigint", is_nullable: "NO" },
    ]);
    assert.equal(await count(`SELECT count(*) n FROM pg_trigger WHERE tgrelid IN ('public.${GRANTS}'::regclass, 'public.${TOKENS}'::regclass) AND NOT tgisinternal`), 0);
    const fks = (await rows(`SELECT conrelid::regclass::text src, confrelid::regclass::text t FROM pg_constraint
      WHERE conrelid IN ('public.${GRANTS}'::regclass, 'public.${TOKENS}'::regclass) AND contype = 'f' ORDER BY 1, 2`)).map((r) => `${r.src}->${r.t}`);
    assert.deepEqual(fks, [`${GRANTS}->${TOKENS}`, `${GRANTS}->verses`]);
  });

  // Operators 10 and 11 (staff, not owners) mint tokens and grant Verses.
  // Owner 20 owns Verse 1; owner 21 owns Verse 2 and transferred Verse 3 to 99.
  await db.query(`INSERT INTO public.rora (id) VALUES (10), (11), (20), (21), (99);
    INSERT INTO public.verses VALUES (1, 20), (2, 21), (3, 99);
    INSERT INTO public.${TOKENS} (id, label, token_hash, token_tail, scopes, expires_at, created_by_user_id)
      VALUES (1, 'fixture one', 'hash-one', 'aaaaaa', ARRAY['metrics:read'], now() + interval '30 days', 10),
             (2, 'fixture two', 'hash-two', 'bbbbbb', ARRAY['metrics:read','feedback:read'], now() + interval '30 days', 11);
    INSERT INTO public.${GRANTS} (token_id, verse_id, granted_owner_user_id, granted_by_user_id, revoked_at) VALUES
      (1, 1, 20, 10, NULL),   -- effective
      (1, 2, 21, 10, now()),  -- revoked
      (2, 2, 21, 11, NULL),   -- effective
      (2, 3, 21, 10, NULL),   -- void: Verse 3 now belongs to 99
      (1, 3, 99, 11, NULL);   -- effective`);

  const entries = flattenManifest().filter((entry) => entry.table === GRANTS || entry.table === TOKENS);

  await check("T2 the real manifest classifies all three; the census covers both tables; every anonymise target is nullable", async () => {
    assert.deepEqual(entries.map((e) => `${e.table}.${e.column}:${e.disposition}`).sort(), [
      `${TOKENS}.created_by_user_id:${DISPOSITION.ANONYMISE}`,
      `${GRANTS}.granted_by_user_id:${DISPOSITION.ANONYMISE}`,
      `${GRANTS}.granted_owner_user_id:${DISPOSITION.PURGE}`,
    ].sort());
    assert.equal(assertManifestCoversSchema([
      { table: GRANTS, columns: ["granted_by_user_id", "granted_owner_user_id"] },
      { table: TOKENS, columns: ["created_by_user_id"] },
    ]).ok, true);
    for (const e of entries.filter((x) => x.disposition === DISPOSITION.ANONYMISE)) {
      assert.equal((await one(`SELECT is_nullable FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`, [e.table, e.column])).is_nullable, "YES");
    }
  });

  await check("T3 negative control: the manifest before Q11 leaves every id (one transaction, rolled back)", async () => {
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      await c.query("BEGIN");
      await purge(10, [], c);
      assert.equal(Number((await c.query(`SELECT count(*) n FROM public.${GRANTS} WHERE granted_by_user_id = 10`)).rows[0].n), 3);
      assert.equal(Number((await c.query(`SELECT count(*) n FROM public.${TOKENS} WHERE created_by_user_id = 10`)).rows[0].n), 1);
      await purge(21, [], c);
      // Verse 2 cascaded away, but the void grant under 21 on Verse 3 survives.
      assert.equal(Number((await c.query(`SELECT count(*) n FROM public.${GRANTS} WHERE granted_owner_user_id = 21`)).rows[0].n), 1);
    } finally { await c.query("ROLLBACK").catch(() => {}); await c.end(); }
  });

  await check("T4 an operator's deletion: their id leaves every grant and token; every row, owner binding and the effective grants stay", async () => {
    assert.equal(await count("SELECT count(*) n FROM public.rora WHERE id = 10"), 1);
    const before = await grantRows();
    const live0 = await effective();
    await purge(10, entries);
    const after = await grantRows();
    assert.equal(await count(`SELECT count(*) n FROM public.${GRANTS} WHERE granted_by_user_id = 10`), 0);
    assert.equal(await count(`SELECT count(*) n FROM public.${TOKENS} WHERE created_by_user_id = 10`), 0);
    assert.equal(await count(`SELECT count(*) n FROM public.${TOKENS}`), 2);
    assert.equal(after.length, before.length);
    after.forEach((row, i) => assert.deepEqual({ ...row, granted_by_user_id: null }, { ...before[i], granted_by_user_id: null }));
    assert.equal(await count(`SELECT count(*) n FROM public.${GRANTS} WHERE granted_by_user_id = 11`), 2);
    assert.deepEqual(await effective(), live0);
  });

  await check("T5 a former owner's deletion: void grants under them purged, their Verse's grants cascade, all else untouched", async () => {
    const live0 = (await effective()).map(key);
    const untouched = (await grantRows()).filter((r) => Number(r.granted_owner_user_id) !== 21 && Number(r.verse_id) !== 2);
    await purge(21, entries);
    assert.equal(await count(`SELECT count(*) n FROM public.${GRANTS} WHERE granted_owner_user_id = 21`), 0);
    assert.deepEqual(await grantRows(), untouched);
    // The only effective grant lost is Verse 2's, which went with the Verse itself.
    assert.deepEqual((await effective()).map(key), live0.filter((k) => !k.endsWith(":2")));
    assert.equal(await count("SELECT count(*) n FROM public.verses WHERE verse_id = 2"), 0);
  });

  await check("T6 a current owner's deletion still removes only that Verse's grants", async () => {
    const others = await count(`SELECT count(*) n FROM public.${GRANTS} WHERE verse_id <> 1`);
    await purge(20, entries);
    assert.equal(await count(`SELECT count(*) n FROM public.${GRANTS} WHERE verse_id = 1`), 0);
    assert.equal(await count(`SELECT count(*) n FROM public.${GRANTS}`), others);
  });

  await check("T7 the runtime identity (service_role) still reads every column the API selects from both tables", async () => {
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      await c.query("SET ROLE service_role");
      assert.equal((await c.query(`SELECT ${API_TOKEN_COLUMNS} FROM public.${TOKENS} ORDER BY id`)).rows.length, 2);
      const grants = (await c.query(`SELECT ${API_GRANT_COLUMNS} FROM public.${GRANTS} ORDER BY token_id, verse_id`)).rows;
      assert.deepEqual(grants.map((g) => [Number(g.token_id), Number(g.verse_id), Number(g.granted_owner_user_id)]), [[1, 3, 99]]);
    } finally { await c.end(); }
  });

  const version = (await one("SELECT version() v")).v;
  const receipt = {
    proof: "verseB6TrackADeletion.pgproof.mjs", date: "2026-10-22", postgres: version,
    migrationRunVerbatim: { file: MIGRATION, sha256: sha256(migration) },
    livePurge: { signature: PURGE, md5: live.md5, loopSha256: sha256(loop) },
    manifestEntries: entries, cells,
  };
  if (opts.out) writeFileSync(opts.out, `${JSON.stringify(receipt, null, 2)}\n`);
  process.stdout.write(`ALL ${cells.length} PASS on ${version}\n`);
} finally {
  db.stop();
}
