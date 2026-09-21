// OUTREACH DRAFTS — the Track A / A2a migration against a disposable
// PostgreSQL 17.6 (the data plane's own image). Nothing here touches any real
// database: the container is unpublished, on an internal network, and removed
// at the end.
//
//   node --test tests/outreachDrafts.pgproof.mjs
//
// Proves, with the real SQL:
//   · the migration applies, is additive and re-runnable;
//   · `expires_at` is exactly `created_at + 30 days` on insert, and no other
//     pair is accepted;
//   · the shape constraints (neutral slug, the three recipes, name bounds,
//     status/ended coherence, unique Verse, slug and token hash);
//   · every transition is conditional: a terminal row never moves;
//   · CONCURRENT discard and expiry on two connections — exactly one wins;
//   · service-role only: RLS on, nothing for anon/authenticated, and no DELETE
//     grant even for the service role;
//   · the Verse foreign key blocks a hard delete of a draft's Verse.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const migration = readFileSync(
  new URL("../scripts/sql/TRACK_A_2026-09-21_verse_outreach_drafts.sql", import.meta.url),
  "utf8",
);

const SLUG = "d-bcdfghjk";
const ROW = (overrides = {}) => ({
  verse_slug: SLUG,
  created_by_user_id: 7,
  community_public_name: "Salt Line Writers",
  recipe_key: "editorial_journal.reader",
  preview_token_hash: "hash-1",
  preview_token_tail: "abcdef",
  preview_token_sealed: "v1.sealed",
  ...overrides,
});

async function insertDraft(db, overrides = {}) {
  const row = ROW(overrides);
  const cols = Object.keys(row);
  const { rows } = await db.query(
    `INSERT INTO verse_outreach_drafts (${cols.join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *`,
    Object.values(row),
  );
  return rows[0];
}

async function rejects(promise, pattern) {
  await assert.rejects(promise, (error) => {
    assert.match(String(error.message), pattern);
    return true;
  });
}

test("verse_outreach_drafts migration against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("outreach");
  t.after(() => db.stop());

  // The minimum of the real schema the migration references.
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    -- Supabase's own default privileges: every new public table starts with
    -- ALL for all three API roles, so the migration must revoke, not assume.
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY);
    CREATE TABLE public.verses (id serial PRIMARY KEY, verse_id integer NOT NULL UNIQUE, slug text NOT NULL UNIQUE,
      owner_user_id bigint REFERENCES public.rora(id), status text NOT NULL DEFAULT 'active');
    INSERT INTO public.rora (id) VALUES (7);
    INSERT INTO public.verses (verse_id, slug, owner_user_id) VALUES (101, '${SLUG}', 7), (102, 'd-cdfghjkl', 7);
  `);

  await t.test("applies, and applies again without error (additive, idempotent DDL)", async () => {
    await db.query(migration);
    await db.query(migration);
    const { rows } = await db.query(
      "SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name = 'verses'",
    );
    assert.equal(rows[0].n, 5, "the verses table is untouched");
  });

  await t.test("expires_at is created_at + 30 days, set on insert; no other pair is accepted", async () => {
    const draft = await insertDraft(db);
    const { rows } = await db.query(
      "SELECT expires_at - created_at AS ttl, status, verse_id, ended_at FROM verse_outreach_drafts WHERE id = $1",
      [draft.id],
    );
    assert.equal(rows[0].ttl.days, 30);
    assert.equal(rows[0].status, "active");
    assert.equal(rows[0].verse_id, null, "a reservation starts unbound");
    assert.equal(rows[0].ended_at, null);
    await rejects(
      insertDraft(db, { verse_slug: "d-dfghjklm", preview_token_hash: "hash-x", expires_at: "2099-01-01T00:00:00Z" }),
      /check constraint/,
    );
    await db.query("DELETE FROM verse_outreach_drafts");
  });

  await t.test("shape constraints hold", async () => {
    await rejects(insertDraft(db, { verse_slug: "salt-line-writers" }), /check constraint/);
    await rejects(insertDraft(db, { verse_slug: "d-ABCDEFGH" }), /check constraint/);
    await rejects(insertDraft(db, { recipe_key: "hearth.room" }), /check constraint/);
    await rejects(insertDraft(db, { community_public_name: "   " }), /check constraint/);
    await rejects(insertDraft(db, { community_public_name: "x".repeat(41) }), /check constraint/);
    await rejects(insertDraft(db, { preview_token_tail: "abc" }), /check constraint/);
    await rejects(insertDraft(db, { status: "draft" }), /check constraint/);
    // status and ended_* must agree.
    await rejects(insertDraft(db, { status: "expired" }), /check constraint/);
    const draft = await insertDraft(db);
    await rejects(
      db.query("UPDATE verse_outreach_drafts SET ended_at = now() WHERE id = $1", [draft.id]),
      /check constraint/,
    );
    await rejects(insertDraft(db, { preview_token_hash: "hash-2" }), /duplicate key/); // same slug
    await rejects(insertDraft(db, { verse_slug: "d-dfghjklm" }), /duplicate key/); // same token hash
    // One draft per Verse.
    await db.query("UPDATE verse_outreach_drafts SET verse_id = 101 WHERE id = $1", [draft.id]);
    const second = await insertDraft(db, { verse_slug: "d-cdfghjkl", preview_token_hash: "hash-3" });
    await rejects(db.query("UPDATE verse_outreach_drafts SET verse_id = 101 WHERE id = $1", [second.id]), /duplicate key/);
    await db.query("DELETE FROM verse_outreach_drafts");
  });

  await t.test("transitions are conditional: a terminal row never moves", async () => {
    const draft = await insertDraft(db);
    const transition = (to, reason) => db.query(
      "UPDATE verse_outreach_drafts SET status = $2, ended_at = now(), ended_reason = $3 WHERE id = $1 AND status = 'active' RETURNING id",
      [draft.id, to, reason],
    );
    assert.equal((await transition("discarded", "operator_discarded")).rowCount, 1);
    assert.equal((await transition("expired", "expired")).rowCount, 0);
    assert.equal((await transition("claimed", "claimed")).rowCount, 0);
    const { rows } = await db.query("SELECT status, ended_reason FROM verse_outreach_drafts WHERE id = $1", [draft.id]);
    assert.deepEqual(rows[0], { status: "discarded", ended_reason: "operator_discarded" });
    await db.query("DELETE FROM verse_outreach_drafts");
  });

  await t.test("concurrent discard and expiry on two connections: exactly one wins", async () => {
    for (let trial = 0; trial < 5; trial += 1) {
      const draft = await insertDraft(db, { preview_token_hash: `race-${trial}` });
      const a = new pg.Client({ connectionString: db.connectionString });
      const b = new pg.Client({ connectionString: db.connectionString });
      await a.connect();
      await b.connect();
      try {
        await a.query("BEGIN");
        await b.query("BEGIN");
        const discard = await a.query(
          "UPDATE verse_outreach_drafts SET status = 'discarded', ended_at = now(), ended_reason = 'operator_discarded' WHERE id = $1 AND status = 'active' RETURNING id",
          [draft.id],
        );
        // B's identical conditional update blocks on A's row lock...
        const expiryPromise = b.query(
          "UPDATE verse_outreach_drafts SET status = 'expired', ended_at = now(), ended_reason = 'expired' WHERE id = $1 AND status = 'active' RETURNING id",
          [draft.id],
        );
        await new Promise((resolve) => setTimeout(resolve, 150));
        await a.query("COMMIT");
        // ...and re-evaluates its WHERE against the committed row: no match.
        const expiry = await expiryPromise;
        await b.query("COMMIT");
        assert.equal(discard.rowCount + expiry.rowCount, 1, "exactly one transition wins");
        assert.equal(discard.rowCount, 1);
        const { rows } = await db.query("SELECT status FROM verse_outreach_drafts WHERE id = $1", [draft.id]);
        assert.equal(rows[0].status, "discarded");
      } finally {
        await a.end();
        await b.end();
      }
      await db.query("DELETE FROM verse_outreach_drafts");
    }
  });

  await t.test("service-role only: RLS on, nothing for anon/authenticated, no DELETE grant", async () => {
    const { rows: rls } = await db.query(
      "SELECT relrowsecurity FROM pg_class WHERE relname = 'verse_outreach_drafts'",
    );
    assert.equal(rls[0].relrowsecurity, true);
    const priv = async (role, action) => (await db.query(
      "SELECT has_table_privilege($1, 'public.verse_outreach_drafts', $2) AS ok", [role, action],
    )).rows[0].ok;
    for (const role of ["anon", "authenticated"]) {
      for (const action of ["SELECT", "INSERT", "UPDATE", "DELETE"]) assert.equal(await priv(role, action), false, `${role} ${action}`);
    }
    assert.equal(await priv("service_role", "SELECT"), true);
    assert.equal(await priv("service_role", "INSERT"), true);
    assert.equal(await priv("service_role", "UPDATE"), true);
    assert.equal(await priv("service_role", "DELETE"), false, "no hard delete, even for the backend");
    assert.equal(await priv("service_role", "TRUNCATE"), false);
    for (const role of ["anon", "authenticated"]) {
      const { rows: seq } = await db.query(
        "SELECT has_sequence_privilege($1, 'public.verse_outreach_drafts_id_seq', 'USAGE') AS ok", [role],
      );
      assert.equal(seq[0].ok, false, `${role} sequence`);
    }
  });

  await t.test("a draft's Verse cannot be hard-deleted while the draft names it", async () => {
    const draft = await insertDraft(db, { preview_token_hash: "fk-1" });
    await db.query("UPDATE verse_outreach_drafts SET verse_id = 101 WHERE id = $1", [draft.id]);
    await rejects(db.query("DELETE FROM verses WHERE verse_id = 101"), /foreign key/);
    // No FK to the account table: the account purge's classification gate is unaffected.
    const { rows } = await db.query(`
      SELECT count(*)::int AS n FROM pg_constraint
      WHERE contype = 'f' AND conrelid = 'public.verse_outreach_drafts'::regclass
        AND confrelid = 'public.rora'::regclass`);
    assert.equal(rows[0].n, 0);
  });
});
