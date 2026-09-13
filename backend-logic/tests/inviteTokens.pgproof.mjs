// VERSE INVITATIONS — old and new formats, dead links, use-limit concurrency,
// and the legacy fallback's retirement — against a disposable PostgreSQL 17.6.
//
//   node --test tests/inviteTokens.pgproof.mjs
//
// The model talks to PostgREST, so its exact query shape is proved here with
// the SQL the migration and the model use: a hashed row resolves by hash, a
// row minted by older code resolves by plaintext while the fallback is on and
// not once it is off, expired/revoked/exhausted are distinguished in that
// order, the hash-and-null transform matches the application's hash, and six
// concurrent acceptances of a single-use invite admit exactly one.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { generateInviteToken, inviteTokenColumns, inviteTokenHash } from "../roraArch/contracts/inviteToken.js";

const migration = readFileSync(new URL("../scripts/sql/2026-09-13_protected_tokens.sql", import.meta.url), "utf8");

/** The model's lookup, as SQL: hash first, then plaintext when the fallback is on. */
async function resolve(db, token, { legacyLookup = true } = {}) {
  const hash = inviteTokenHash(token);
  const byHash = await db.query("SELECT * FROM verse_invites WHERE token_hash = $1", [hash]);
  if (byHash.rows.length) return byHash.rows[0];
  if (!legacyLookup) return null;
  const byToken = await db.query("SELECT * FROM verse_invites WHERE token = $1", [token]);
  return byToken.rows[0] || null;
}

/** The service's state ordering: revoked, then expired, then exhausted. */
function state(invite) {
  if (!invite) return "INVITE_NOT_FOUND";
  if (invite.revoked_at) return "INVITE_REVOKED";
  if (new Date(invite.expires_at) < new Date()) return "INVITE_EXPIRED";
  if (invite.max_uses != null && invite.use_count >= invite.max_uses) return "INVITE_EXHAUSTED";
  return "active";
}

/** verseModel.incrementInviteUseCount, as SQL: compare-and-set on use_count. */
async function acceptOnce(connectionString, id, maxUses) {
  const c = new pg.Client({ connectionString });
  await c.connect();
  try {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const { rows } = await c.query("SELECT use_count FROM verse_invites WHERE id = $1", [id]);
      if (maxUses != null && rows[0].use_count >= maxUses) return 0;
      const upd = await c.query("UPDATE verse_invites SET use_count = $2 WHERE id = $1 AND use_count = $3 RETURNING id", [id, rows[0].use_count + 1, rows[0].use_count]);
      if (upd.rowCount) return 1;
    }
    return 0;
  } finally { await c.end(); }
}

test("invite tokens against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("invites");
  t.after(() => db.stop());
  await db.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public; CREATE SCHEMA IF NOT EXISTS extensions;
    CREATE OR REPLACE FUNCTION extensions.digest(text, text) RETURNS bytea LANGUAGE sql IMMUTABLE AS $$ SELECT public.digest($1, $2) $$;
    CREATE ROLE service_role NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE TABLE public.email_verification_codes (id bigserial PRIMARY KEY, attempts int NOT NULL DEFAULT 0, max_attempts int NOT NULL DEFAULT 8, consumed_at timestamptz, expires_at timestamptz);
    CREATE TABLE public.verse_invites (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, created_by bigint NOT NULL, token text UNIQUE NOT NULL,
      expires_at timestamptz NOT NULL, max_uses int, use_count int NOT NULL DEFAULT 0, revoked_at timestamptz, created_at timestamptz DEFAULT now());
  `);
  // Rows as older code minted them: plaintext tokens, one live, one expired, one revoked.
  const legacyLive = generateInviteToken(); const legacyExpired = generateInviteToken(); const legacyRevoked = generateInviteToken();
  await db.query("INSERT INTO verse_invites (verse_id, created_by, token, expires_at, max_uses) VALUES (1, 1, $1, now() + interval '1 day', NULL), (1, 1, $2, now() - interval '1 day', NULL), (1, 1, $3, now() + interval '1 day', NULL)", [legacyLive, legacyExpired, legacyRevoked]);
  await db.query("UPDATE verse_invites SET revoked_at = now() WHERE token = $1", [legacyRevoked]);
  await db.query(migration);

  await t.test("the migration hashed every row with the application's own construction and dropped the plaintext", async () => {
    const { rows } = await db.query("SELECT token, token_hash, token_tail FROM verse_invites ORDER BY id");
    assert.ok(rows.every((r) => r.token === null));
    assert.equal(rows[0].token_hash, inviteTokenHash(legacyLive));
    assert.equal(rows[0].token_tail, legacyLive.slice(-6));
  });

  await t.test("old rows resolve by hash; states are distinguished in order", async () => {
    assert.equal(state(await resolve(db, legacyLive)), "active");
    assert.equal(state(await resolve(db, legacyExpired)), "INVITE_EXPIRED");
    assert.equal(state(await resolve(db, legacyRevoked)), "INVITE_REVOKED");
    assert.equal(state(await resolve(db, generateInviteToken())), "INVITE_NOT_FOUND");
  });

  await t.test("a row minted by older code AFTER the migration resolves through the fallback, and not once the fallback is retired", async () => {
    const late = generateInviteToken();
    await db.query("INSERT INTO verse_invites (verse_id, created_by, token, expires_at, max_uses) VALUES (1, 1, $1, now() + interval '1 day', 1)", [late]);
    assert.equal(state(await resolve(db, late)), "active");
    assert.equal(await resolve(db, late, { legacyLookup: false }), null);
    // The post-deployment sweep hashes it; then it resolves without the fallback.
    await db.query("UPDATE verse_invites SET token_hash = rtrim(translate(encode(extensions.digest('rora-protected-data/v1|verse_invite|' || token, 'sha256'), 'base64'), '+/', '-_'), '='), token_tail = right(token, 6), token = NULL WHERE token IS NOT NULL AND token_hash IS NULL");
    assert.equal(state(await resolve(db, late, { legacyLookup: false })), "active");
  });

  await t.test("a new-format row from the current code resolves and its plaintext is nowhere", async () => {
    const token = generateInviteToken();
    await db.query("INSERT INTO verse_invites (verse_id, created_by, token_hash, token_tail, expires_at, max_uses) VALUES (1, 1, $1, $2, now() + interval '1 day', 2)", [inviteTokenColumns(token).token_hash, inviteTokenColumns(token).token_tail]);
    const row = await resolve(db, token, { legacyLookup: false });
    assert.equal(state(row), "active");
    const dump = (await db.query("SELECT string_agg(coalesce(token,'') || token_hash || token_tail, '|') AS s FROM verse_invites")).rows[0].s;
    assert.ok(!dump.includes(token), "the raw token appears in no row");
  });

  await t.test("six concurrent acceptances of a single-use invite admit exactly one; a two-use invite admits two", async () => {
    const single = generateInviteToken();
    const { rows } = await db.query("INSERT INTO verse_invites (verse_id, created_by, token_hash, token_tail, expires_at, max_uses) VALUES (1, 1, $1, $2, now() + interval '1 day', 1) RETURNING id", [inviteTokenHash(single), single.slice(-6)]);
    const admitted = (await Promise.all(Array.from({ length: 6 }, () => acceptOnce(db.connectionString, rows[0].id, 1)))).reduce((a, b) => a + b, 0);
    assert.equal(admitted, 1);
    assert.equal(state(await resolve(db, single, { legacyLookup: false })), "INVITE_EXHAUSTED");
    const twice = generateInviteToken();
    const two = await db.query("INSERT INTO verse_invites (verse_id, created_by, token_hash, token_tail, expires_at, max_uses) VALUES (1, 1, $1, $2, now() + interval '1 day', 2) RETURNING id", [inviteTokenHash(twice), twice.slice(-6)]);
    const admitted2 = (await Promise.all(Array.from({ length: 6 }, () => acceptOnce(db.connectionString, two.rows[0].id, 2)))).reduce((a, b) => a + b, 0);
    assert.equal(admitted2, 2);
  });

  await t.test("the uniqueness of hashes holds and the check constraint refuses a row with neither representation", async () => {
    await assert.rejects(db.query("INSERT INTO verse_invites (verse_id, created_by, token_hash, expires_at) VALUES (1, 1, $1, now())", [inviteTokenHash(legacyLive)]), /verse_invites_token_hash_key/);
    await assert.rejects(db.query("INSERT INTO verse_invites (verse_id, created_by, expires_at) VALUES (1, 1, now())"), /verse_invites_token_or_hash/);
  });
});
