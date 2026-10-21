/**
 * Account deletion manifest — live schema proof.
 *
 * The purge walks a declared manifest. That is only safe while the manifest
 * matches the database: a user-referencing table nobody classified survives a
 * purge silently, which is either a data leak (the account was supposed to be
 * gone) or an orphan (rows pointing at an id that no longer exists).
 *
 * This scans the LIVE schema and fails when the two drift. It is the reason
 * the manifest can be trusted at runtime without a schema scan in the request
 * path — that scan happens here instead, where a failure blocks a deploy
 * rather than a user's deletion.
 *
 * Run: node tests/accountDeletionManifest.pgproof.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import pg from "pg";

import {
  DISPOSITION,
  DELETION_MANIFEST,
  flattenManifest,
  assertManifestCoversSchema,
} from "../roraArch/contracts/accountDeletion.js";

// Every column name that means "this row belongs to / was made by a user".
// Widened deliberately: a column this list misses is a column the manifest
// will never be asked about.
const USER_COLUMNS = [
  "user_id", "owner_user_id", "actor_user_id", "sender_id", "recipient_id",
  "author_user_id", "appellant_user_id", "friend_id", "target_user_id",
  "blocked_user_id", "reporter_user_id", "liker_id", "commenter_id",
  "inviter_user_id", "requester_user_id",
  // Referral attribution (2026-08-27). Added to the census with the tables, not
  // after them: a user-referencing column the census does not know about is a
  // column that silently survives a purge, which is the one failure this whole
  // suite exists to make impossible.
  "referrer_user_id", "joined_user_id",
  // The recipient of a friend-activity row: that person's own feed (2026-09-14).
  "friend_user_id",
  // The actor who granted or withdrew a grant (VERSE-B6 SR6-07, 2026-10-21):
  // verse_support_grants and verse_chat_channel_grants anonymise them.
  "granted_by_user_id", "revoked_by_user_id",
];

// `RORA_PROOF_DATABASE_URL` points the census at an isolated schema database;
// otherwise it reads the catalog of the database in `backend-logic/.env`
// (catalog metadata only — no row is read or written).
const env = process.env.RORA_PROOF_DATABASE_URL
  ? { DATABASE_URL: process.env.RORA_PROOF_DATABASE_URL }
  : Object.fromEntries(
    fs.readFileSync(new URL("../.env", import.meta.url), "utf8")
      .split("\n").filter((l) => l.includes("="))
      .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }),
  );

const results = [];
function check(name, fn) {
  try { fn(); results.push({ name, ok: true }); }
  catch (err) { results.push({ name, ok: false, message: err.message }); }
}

// NOTE: `rejectUnauthorized: false` matches every other pg script in this repo
// (applyAuthenticatedSideClosure, applyVariantLayerPhase3, and others). It is a
// real weakness — a MITM on this connection would go unnoticed — but fixing it
// in one test while five scripts keep the old behaviour would be cosmetic. The
// fix is repo-wide: pin Supabase's CA and drop this everywhere at once.
const isolated = Boolean(process.env.RORA_PROOF_DATABASE_URL);
const client = new pg.Client(isolated
  ? { connectionString: env.DATABASE_URL }
  : { connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

// Every column of every base table, for existence and nullability checks. The
// census used to read only the named columns, so a manifest entry under any
// other name (`viewer_user_id`, `claimed_by_user_id`, …) looked "gone" and its
// nullability was never checked.
const { rows: allColumns } = await client.query(
  `select c.table_name, c.column_name, c.is_nullable
     from information_schema.columns c
     join information_schema.tables t
       on t.table_name = c.table_name and t.table_schema = 'public' and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public'`,
);
// What references an account: (1) every foreign key to public.rora — the same
// set purge_account_database_v2 refuses to purge past when one is unclassified;
// (2) every column carrying one of the logical reference names above.
const { rows: fkRows } = await client.query(
  `select distinct c.relname as table_name, a.attname as column_name
     from pg_constraint k
     join pg_class c on c.oid = k.conrelid
     join pg_namespace ns on ns.oid = c.relnamespace and ns.nspname = 'public'
     join unnest(k.conkey) ck on true
     join pg_attribute a on a.attrelid = k.conrelid and a.attnum = ck
    where k.contype = 'f' and k.confrelid = 'public.rora'::regclass`,
);
const referencing = new Set([
  ...fkRows.map((r) => `${r.table_name}.${r.column_name}`),
  ...allColumns.filter((r) => USER_COLUMNS.includes(r.column_name)).map((r) => `${r.table_name}.${r.column_name}`),
]);
const liveTables = [...[...referencing].reduce((map, key) => {
  const [table, column] = key.split(".");
  if (!map.has(table)) map.set(table, []);
  map.get(table).push(column);
  return map;
}, new Map())].map(([table, columns]) => ({ table, columns }));
const existing = new Set(allColumns.map((r) => `${r.table_name}.${r.column_name}`));
const nullableByKey = new Map(allColumns.map((r) => [`${r.table_name}.${r.column_name}`, r.is_nullable === "YES"]));

// ─────────────────────────────────────────────────────────────────────

check("every user-referencing column in the live schema is classified", () => {
  const { ok, unclassified } = assertManifestCoversSchema(liveTables);
  assert.ok(
    ok,
    `these columns would SURVIVE a purge because nothing classified them:\n  ${unclassified.join("\n  ")}\n`
    + "Add each to DELETION_MANIFEST with a disposition.",
  );
});

check("the manifest names no column the database does not have", () => {
  // A stale entry is harmless at runtime but means the manifest is describing
  // a schema that no longer exists, which makes the rest of it less trustworthy.
  // Existence is checked against every column, not just the census names.
  const stale = flattenManifest().map((e) => `${e.table}.${e.column}`).filter((key) => !existing.has(key));
  assert.deepEqual(stale, [], `manifest references columns that are gone:\n  ${stale.join("\n  ")}`);
});

check("every foreign key to the account table is classified (the purge's own refusal set)", () => {
  const classified = new Set(flattenManifest().map((e) => `${e.table}.${e.column}`));
  const missing = fkRows.map((r) => `${r.table_name}.${r.column_name}`).filter((key) => !classified.has(key));
  assert.deepEqual(missing, [], `purge_account_database_v2 would raise unclassified_account_reference for:\n  ${missing.join("\n  ")}`);
});

check("every anonymise target is nullable", () => {
  // This is the failure that would strand a purge halfway: an UPDATE ... SET
  // col = NULL against a NOT NULL column errors, and the account is left
  // partly erased.
  const blocked = flattenManifest()
    .filter((entry) => entry.disposition === DISPOSITION.ANONYMISE)
    .filter((entry) => nullableByKey.get(`${entry.table}.${entry.column}`) === false)
    .map((entry) => `${entry.table}.${entry.column}`);

  assert.deepEqual(
    blocked, [],
    `anonymise cannot null a NOT NULL column:\n  ${blocked.join("\n  ")}\n`
    + "Either make it nullable in a migration, or change its disposition to purge.",
  );
});

check("no moderation or audit record is purged", () => {
  // Deleting these would make account deletion a way to launder a ban.
  const mustSurvive = [
    "moderation_subject_state", "verse_moderation_actions", "verse_moderation_reports",
    "content_reports", "user_case_notes", "verse_audit_events", "verse_owner_audit_events",
  ];
  const purged = flattenManifest()
    .filter((entry) => entry.disposition === DISPOSITION.PURGE)
    .filter((entry) => mustSurvive.includes(entry.table))
    .map((entry) => `${entry.table}.${entry.column}`);
  assert.deepEqual(purged, [], `moderation history would be destroyed:\n  ${purged.join("\n  ")}`);
});

const { rows: [{ tbl }] } = await client.query(`select to_regclass('public.account_deletion_requests')::text as tbl`);
console.log(`target: ${isolated ? "isolated schema database" : "catalog of the backend-logic/.env database"}; ${fkRows.length} account foreign keys, ${referencing.size} referencing columns`);
if (tbl) {
  const { rows: [acl] } = await client.query(`
    select c.relrowsecurity rls,
           has_table_privilege('anon','public.account_deletion_requests','SELECT') anon_select,
           has_table_privilege('authenticated','public.account_deletion_requests','SELECT') auth_select
      from pg_class c where c.oid = 'public.account_deletion_requests'::regclass`);
  check("account_deletion_requests is closed to anon and authenticated", () => {
    assert.equal(acl.rls, true, "RLS is off");
    assert.equal(acl.anon_select, false, "anon can read who is being deleted");
    assert.equal(acl.auth_select, false, "any signed-in user can read who is being deleted");
  });
} else {
  results.push({
    name: "account_deletion_requests exists",
    ok: false,
    message: "table missing — apply scripts/sql/2026-08-26_account_deletion_requests.sql",
  });
}

await client.end();

let failed = 0;
for (const r of results) {
  if (r.ok) console.log(`  PASS  ${r.name}`);
  else { failed += 1; console.log(`  FAIL  ${r.name}\n        ${r.message}`); }
}
console.log(`\n${results.length - failed}/${results.length} live checks passed`);
console.log(`manifest: ${DELETION_MANIFEST.length} entries / ${flattenManifest().length} columns`);
process.exit(failed > 0 ? 1 : 0);
