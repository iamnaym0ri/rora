import "dotenv/config";
import assert from "node:assert/strict";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  process.stdout.write("Recipe message CRUD PostgreSQL proof — skipped (DATABASE_URL unavailable)\n");
  process.exit(0);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const columns = await client.query(`
    select table_name, column_name
      from information_schema.columns
     where table_schema = 'public'
       and table_name in ('dm_messages', 'verse_chat_messages')
       and column_name = 'edited_at'
     order by table_name
  `);
  assert.deepEqual(columns.rows, [
    { table_name: "dm_messages", column_name: "edited_at" },
    { table_name: "verse_chat_messages", column_name: "edited_at" },
  ]);

  const functions = await client.query(`
    select p.proname,
           p.prosecdef,
           p.proconfig,
           has_function_privilege('service_role', p.oid, 'EXECUTE') as service,
           has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
           has_function_privilege('public', p.oid, 'EXECUTE') as public
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('mutate_owned_dm_message_v1', 'mutate_owned_verse_chat_message_v1')
     order by p.proname
  `);
  assert.equal(functions.rows.length, 2);
  for (const row of functions.rows) {
    assert.equal(row.prosecdef, true, `${row.proname} must be SECURITY DEFINER`);
    assert.ok(row.proconfig?.some((entry) => entry.includes("search_path=pg_catalog, public")), `${row.proname} search_path`);
    assert.deepEqual(
      { service: row.service, anon: row.anon, authenticated: row.authenticated, public: row.public },
      { service: true, anon: false, authenticated: false, public: false },
      `${row.proname} execution grants`,
    );
  }

  // A deliberately impossible owner coordinate proves both functions execute
  // through the deployed interface without changing any row.
  const missingId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  const missingSender = "9223372036854775807";
  const dm = await client.query(
    "select outcome from public.mutate_owned_dm_message_v1($1::uuid,$2::bigint,'delete',null)",
    [missingId, missingSender],
  );
  const chat = await client.query(
    "select outcome from public.mutate_owned_verse_chat_message_v1($1::uuid,$2::bigint,'delete',null)",
    [missingId, missingSender],
  );
  assert.equal(dm.rows[0]?.outcome, "not_found");
  assert.equal(chat.rows[0]?.outcome, "not_found");

  process.stdout.write("Recipe message CRUD PostgreSQL proof — 4/4 passed\n");
} finally {
  await client.end();
}
