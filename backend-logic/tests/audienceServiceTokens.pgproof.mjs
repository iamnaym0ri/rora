// AUDIENCE SERVICE TOKENS — the Track A / A2c migration against a disposable
// PostgreSQL 17.6. Nothing here touches any real database.
//
//   node --test tests/audienceServiceTokens.pgproof.mjs
//
// Proves, with the real SQL:
//   · the migration applies, is additive and re-runnable;
//   · the scope vocabulary is CLOSED — no write scope can be stored, however
//     the caller spells it;
//   · one token per hash, one grant per (token, Verse);
//   · a token cannot expire before it was created;
//   · revoking is a timestamp, never a delete, so the record survives;
//   · service-role only: RLS on, nothing for anon or authenticated, and no
//     DELETE grant even for the service role;
//   · a deleted Verse takes its grants with it, and a deleted token takes its
//     own grants — neither leaves a grant pointing at nothing.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const migration = readFileSync(
  new URL("../scripts/sql/TRACK_A_2026-09-22_audience_service_tokens.sql", import.meta.url),
  "utf8",
);

async function rejects(promise, pattern) {
  await assert.rejects(promise, (error) => {
    assert.match(String(error.message), pattern);
    return true;
  });
}

const TOKEN = (overrides = {}) => ({
  label: "audience project",
  token_hash: "hash-1",
  token_tail: "abcdef",
  scopes: ["metrics:read"],
  expires_at: new Date(Date.now() + 90 * 86400000).toISOString(),
  ...overrides,
});

async function insertToken(db, overrides = {}) {
  const row = TOKEN(overrides);
  const cols = Object.keys(row);
  const { rows } = await db.query(
    `INSERT INTO audience_service_tokens (${cols.join(", ")})
     VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *`,
    Object.values(row),
  );
  return rows[0];
}

test("audience service tokens migration against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("audience-tokens");
  t.after(() => db.stop());

  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    -- Supabase's own default privileges: every new public table starts with
    -- ALL for all three API roles, so the migration must revoke, not assume.
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    CREATE TABLE verses (verse_id integer PRIMARY KEY, slug text, owner_user_id bigint);
    INSERT INTO verses VALUES (101, 'salt-line', 5), (102, 'harbour', 9);
  `);

  await t.test("applies, and applies again without error", async () => {
    await db.query(migration);
    await db.query(migration);
    const { rows } = await db.query(`
      SELECT table_name FROM information_schema.tables
       WHERE table_schema='public' AND table_name LIKE 'audience%' ORDER BY table_name`);
    assert.deepEqual(rows.map((r) => r.table_name),
      ["audience_service_tokens", "audience_token_verse_grants"]);
  });

  await t.test("THE SCOPE VOCABULARY IS CLOSED — no write scope can be stored", async () => {
    const token = await insertToken(db, { token_hash: "hash-scopes", scopes: ["metrics:read", "feedback:read"] });
    assert.deepEqual(token.scopes, ["metrics:read", "feedback:read"]);
    for (const forbidden of [
      ["metrics:write"], ["drafts:create"], ["admin"], ["metrics:read", "metrics:write"], [],
    ]) {
      await rejects(
        insertToken(db, { token_hash: `hash-${forbidden.join("-") || "empty"}`, scopes: forbidden }),
        /scopes|check constraint/,
      );
    }
  });

  await t.test("one token per hash, and no token that expires before it exists", async () => {
    await insertToken(db, { token_hash: "hash-unique" });
    await rejects(insertToken(db, { token_hash: "hash-unique" }), /duplicate key|unique/);
    await rejects(
      insertToken(db, { token_hash: "hash-backwards", expires_at: new Date(Date.now() - 1000).toISOString() }),
      /check constraint/,
    );
  });

  await t.test("one grant per (token, Verse), recording the owner at grant time", async () => {
    const token = await insertToken(db, { token_hash: "hash-grants" });
    await db.query(
      `INSERT INTO audience_token_verse_grants (token_id, verse_id, granted_owner_user_id) VALUES ($1, 101, 5)`,
      [token.id],
    );
    await rejects(
      db.query(`INSERT INTO audience_token_verse_grants (token_id, verse_id, granted_owner_user_id) VALUES ($1, 101, 5)`,
        [token.id]),
      /duplicate key|unique/,
    );
    // Re-granting is an update of the same row, which is how a transferred
    // Verse is granted again under its new owner.
    await db.query(
      `INSERT INTO audience_token_verse_grants (token_id, verse_id, granted_owner_user_id)
       VALUES ($1, 101, 77)
       ON CONFLICT (token_id, verse_id) DO UPDATE SET granted_owner_user_id = 77, revoked_at = NULL`,
      [token.id],
    );
    const { rows } = await db.query(
      "SELECT granted_owner_user_id FROM audience_token_verse_grants WHERE token_id=$1 AND verse_id=101", [token.id]);
    assert.equal(Number(rows[0].granted_owner_user_id), 77);
  });

  await t.test("revoking is a timestamp, never a delete", async () => {
    const token = await insertToken(db, { token_hash: "hash-revoke" });
    await db.query("UPDATE audience_service_tokens SET revoked_at = now() WHERE id=$1", [token.id]);
    const { rows } = await db.query(
      "SELECT revoked_at, label, token_tail FROM audience_service_tokens WHERE id=$1", [token.id]);
    assert.ok(rows[0].revoked_at, "the row survives with a revocation time");
    assert.equal(rows[0].label, "audience project");
  });

  await t.test("service-role only: RLS on, nothing for anon or authenticated, no DELETE", async () => {
    for (const table of ["audience_service_tokens", "audience_token_verse_grants"]) {
      const { rows: [rls] } = await db.query(
        "SELECT relrowsecurity FROM pg_class WHERE oid = $1::regclass", [`public.${table}`]);
      assert.equal(rls.relrowsecurity, true, `${table} must have RLS enabled`);

      const { rows: grants } = await db.query(`
        SELECT grantee, string_agg(privilege_type, ',' ORDER BY privilege_type) privs
          FROM information_schema.role_table_grants
         WHERE table_schema='public' AND table_name=$1 AND grantee <> 'postgres'
         GROUP BY grantee ORDER BY grantee`, [table]);
      const byGrantee = Object.fromEntries(grants.map((g) => [g.grantee, g.privs]));
      assert.equal(byGrantee.anon, undefined, `anon must hold nothing on ${table}`);
      assert.equal(byGrantee.authenticated, undefined, `authenticated must hold nothing on ${table}`);
      assert.equal(byGrantee.service_role, "INSERT,SELECT,UPDATE",
        `service_role must hold exactly select/insert/update on ${table}`);
    }
  });

  await t.test("no grant is ever left pointing at nothing", async () => {
    const token = await insertToken(db, { token_hash: "hash-cascade" });
    await db.query(
      `INSERT INTO audience_token_verse_grants (token_id, verse_id, granted_owner_user_id) VALUES ($1, 102, 9)`,
      [token.id]);

    // A Verse that goes takes its grants with it.
    await db.query("DELETE FROM verses WHERE verse_id = 102");
    assert.equal((await db.query(
      "SELECT count(*)::int n FROM audience_token_verse_grants WHERE verse_id=102")).rows[0].n, 0);

    // And a token that goes takes its own.
    await db.query("INSERT INTO verses VALUES (103, 'third', 5)");
    await db.query(
      `INSERT INTO audience_token_verse_grants (token_id, verse_id, granted_owner_user_id) VALUES ($1, 103, 5)`,
      [token.id]);
    await db.query("DELETE FROM audience_service_tokens WHERE id=$1", [token.id]);
    assert.equal((await db.query(
      "SELECT count(*)::int n FROM audience_token_verse_grants WHERE token_id=$1", [token.id])).rows[0].n, 0);
  });
});
