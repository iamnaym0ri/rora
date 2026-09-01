/**
 * Recommendation taste history — live PostgreSQL proof.
 *
 * Every mutation runs inside one transaction that is rolled back. The proof
 * validates the production DDL, backend-private access posture, atomic profile
 * revision/checkpoint behavior, dedupe, retention, and account-deletion wiring.
 *
 * Run: node tests/recommendationTasteHistory.pgproof.mjs
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";

import { DELETION_MANIFEST, DISPOSITION } from "../roraArch/contracts/accountDeletion.js";

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
await client.query("begin");

try {
  const { rows: [shape] } = await client.query(`
    select
      to_regclass('public.verse_user_taste_profiles')::text profile_table,
      to_regclass('public.verse_user_taste_checkpoints')::text checkpoint_table,
      to_regprocedure(
        'public.persist_verse_user_taste_profile_v1(integer,text,integer,jsonb,jsonb,text[],text[],text,bigint,timestamp with time zone,text,boolean,timestamp with time zone,integer)'
      )::text persist_function
  `);
  assert.equal(shape.profile_table, "verse_user_taste_profiles");
  assert.equal(shape.checkpoint_table, "verse_user_taste_checkpoints");
  assert.ok(shape.persist_function?.startsWith("persist_verse_user_taste_profile_v1("));

  const { rows: securityRows } = await client.query(`
    select c.relname,
           c.relrowsecurity rls,
           count(p.policyname)::int policy_count,
           has_table_privilege('anon', c.oid, 'SELECT') anon_select,
           has_table_privilege('authenticated', c.oid, 'SELECT') auth_select,
           has_table_privilege('authenticated', c.oid, 'INSERT') auth_insert,
           has_table_privilege('service_role', c.oid, 'SELECT,INSERT,UPDATE,DELETE') service_crud
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      left join pg_policies p on p.schemaname = n.nspname and p.tablename = c.relname
     where n.nspname = 'public'
       and c.relname in ('verse_user_taste_profiles', 'verse_user_taste_checkpoints')
     group by c.oid, c.relname, c.relrowsecurity
     order by c.relname
  `);
  assert.equal(securityRows.length, 2);
  for (const row of securityRows) {
    assert.equal(row.rls, true, `${row.relname}: RLS disabled`);
    assert.equal(row.policy_count, 0, `${row.relname}: browser policy exists`);
    assert.equal(row.anon_select, false, `${row.relname}: anon can read taste`);
    assert.equal(row.auth_select, false, `${row.relname}: browser can read taste`);
    assert.equal(row.auth_insert, false, `${row.relname}: browser can forge taste`);
    assert.equal(row.service_crud, true, `${row.relname}: service role lacks CRUD`);
  }

  const { rows: indexes } = await client.query(`
    select indexname from pg_indexes
     where schemaname = 'public'
       and indexname in (
         'idx_vhe_user_created_id',
         'verse_user_taste_checkpoints_timeline_idx',
         'verse_user_taste_checkpoints_retention_idx'
       )
     order by indexname
  `);
  assert.deepEqual(indexes.map((row) => row.indexname), [
    "idx_vhe_user_created_id",
    "verse_user_taste_checkpoints_retention_idx",
    "verse_user_taste_checkpoints_timeline_idx",
  ]);

  for (const table of ["verse_user_taste_profiles", "verse_user_taste_checkpoints"]) {
    const entry = DELETION_MANIFEST.find((row) => row.table === table);
    assert.ok(entry, `${table} missing from account deletion manifest`);
    assert.deepEqual(entry.columns, ["user_id"]);
    assert.equal(entry.disposition, DISPOSITION.PURGE);
  }

  const { rows: [user] } = await client.query("select id from public.rora order by id limit 1");
  assert.ok(user?.id, "a live account is required for the rollback-only FK proof");
  await client.query("delete from public.verse_user_taste_checkpoints where user_id = $1", [user.id]);
  await client.query("delete from public.verse_user_taste_profiles where user_id = $1", [user.id]);

  const callSql = `select * from public.persist_verse_user_taste_profile_v1(
    $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14
  )`;
  const baseArgs = [
    user.id,
    "v2-pgproof",
    1,
    { "recipe:reader": 4, "tag:writing": 1.1 },
    { created: 0, joined: 1, events: 0 },
    [],
    ["reader"],
    "a".repeat(64),
    100,
    "2026-08-27T12:00:00.000Z",
    "joined",
    true,
    "2026-08-27T12:00:00.000Z",
    730,
  ];
  const first = (await client.query(callSql, baseArgs)).rows[0];
  const same = (await client.query(callSql, baseArgs)).rows[0];
  const changedArgs = [...baseArgs];
  changedArgs[3] = { "recipe:reader": 4, "tag:writing": 1.1, "capability:publishing": 0.8 };
  changedArgs[7] = "b".repeat(64);
  changedArgs[10] = "liked";
  const changed = (await client.query(callSql, changedArgs)).rows[0];

  assert.deepEqual(first, { profile_revision: "1", checkpoint_created: true });
  assert.deepEqual(same, { profile_revision: "1", checkpoint_created: false });
  assert.deepEqual(changed, { profile_revision: "2", checkpoint_created: true });

  const { rows: [counts] } = await client.query(`
    select
      (select count(*)::int from public.verse_user_taste_profiles where user_id = $1) profiles,
      (select count(*)::int from public.verse_user_taste_checkpoints where user_id = $1) checkpoints,
      (select min(retain_until - captured_at) >= interval '729 days'
         from public.verse_user_taste_checkpoints where user_id = $1) retention_ok
  `, [user.id]);
  assert.deepEqual(counts, { profiles: 1, checkpoints: 2, retention_ok: true });

  const serviceSource = await readFile(
    new URL("../roraArch/services/recommendationV2Service.js", import.meta.url),
    "utf8",
  );
  assert.match(serviceSource, /const PERSISTED_FEATURE_PREFIXES = \[/);
  assert.doesNotMatch(
    serviceSource.slice(
      serviceSource.indexOf("const PERSISTED_FEATURE_PREFIXES"),
      serviceSource.indexOf("];", serviceSource.indexOf("const PERSISTED_FEATURE_PREFIXES")) + 2,
    ),
    /topic:/,
    "free-form topic tokens must not fossilize in long-lived checkpoints",
  );

  console.log("recommendation taste history PostgreSQL proof: ok");
} finally {
  await client.query("rollback");
  await client.end();
}
