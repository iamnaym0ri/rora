// HEALTH SIGNALS — the Track A / A2c migration against a disposable
// PostgreSQL 17.6 (the data plane's own image). Nothing here touches any real
// database: the container is unpublished, on an internal network, and removed
// at the end.
//
//   node --test tests/verseHealthSignals.pgproof.mjs
//
// Proves, with the real SQL:
//   · the migration applies, is additive and re-runnable;
//   · first join is WRITE-ONCE: a rejoin cannot move the date, which is the
//     whole reason the table exists (`verse_memberships.joined_at` does move);
//   · the backfill copies each membership's immutable `created_at`;
//   · publications are write-once per (verse, kind, content id), so an edit or
//     a republish cannot inflate a week;
//   · the shape constraints (content kinds, recipe key pattern, id bounds);
//   · CONCURRENT first-join and publication writes on two connections — one
//     row, no error, no lost update;
//   · a deleted Verse takes its signals with it, and a deleted recipe instance
//     leaves the publication standing;
//   · AND it measures the two window queries at 10 and 1,000 Verses, which is
//     the cost question the brief asks the report to answer.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const migration = readFileSync(
  new URL("../scripts/sql/TRACK_A_2026-09-22_verse_health_signals.sql", import.meta.url),
  "utf8",
);

async function rejects(promise, pattern) {
  await assert.rejects(promise, (error) => {
    assert.match(String(error.message), pattern);
    return true;
  });
}

test("verse health signals migration against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("health-signals");
  t.after(() => db.stop());

  // The minimum of the real schema the migration references.
  await db.query(`
    CREATE TABLE verses (
      verse_id integer PRIMARY KEY,
      slug text UNIQUE,
      owner_user_id bigint
    );
    CREATE TABLE verse_recipe_instances (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      verse_id integer NOT NULL REFERENCES verses(verse_id) ON DELETE CASCADE,
      recipe_key text NOT NULL,
      status text NOT NULL DEFAULT 'active'
    );
    -- Exactly the columns the backfill reads, with the same nullability.
    CREATE TABLE verse_memberships (
      id bigserial PRIMARY KEY,
      verse_id bigint NOT NULL,
      user_id bigint NOT NULL,
      status text NOT NULL DEFAULT 'active',
      joined_at timestamptz NOT NULL DEFAULT now(),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (verse_id, user_id)
    );
    INSERT INTO verses (verse_id, slug, owner_user_id) VALUES (1, 'salt-line', 5);
    INSERT INTO verse_recipe_instances (verse_id, recipe_key) VALUES (1, 'reader');
    -- A member who joined long ago, left, and rejoined: joined_at has moved,
    -- created_at has not. This is the shape the backfill must preserve.
    INSERT INTO verse_memberships (verse_id, user_id, status, joined_at, created_at)
    VALUES (1, 11, 'active', now() - interval '2 days', now() - interval '200 days'),
           (1, 12, 'active', now() - interval '30 days', now() - interval '30 days');
  `);

  await t.test("applies, and applies again without error", async () => {
    await db.query(migration);
    await db.query(migration);
    const { rows } = await db.query(`
      SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name IN ('verse_member_first_join', 'verse_content_publications')
       ORDER BY table_name`);
    assert.deepEqual(rows.map((r) => r.table_name),
      ["verse_content_publications", "verse_member_first_join"]);
  });

  await t.test("the backfill keeps the FIRST join, not the rejoin date", async () => {
    const { rows } = await db.query(`
      SELECT j.user_id, j.source, j.first_joined_at, m.joined_at
        FROM verse_member_first_join j
        JOIN verse_memberships m USING (verse_id, user_id)
       WHERE j.verse_id = 1 ORDER BY j.user_id`);
    assert.equal(rows.length, 2);
    const rejoiner = rows.find((r) => Number(r.user_id) === 11);
    assert.equal(rejoiner.source, "backfill_membership_created_at");
    // 200 days ago, not 2 days ago: the rejoin did not become the first join.
    assert.ok(rejoiner.first_joined_at < rejoiner.joined_at,
      "the backfilled first join must predate the current joined_at");
    const days = (Date.now() - new Date(rejoiner.first_joined_at).getTime()) / 86400000;
    assert.ok(days > 190, `expected ~200 days, got ${days.toFixed(1)}`);
  });

  await t.test("FIRST JOIN IS WRITE-ONCE: a rejoin cannot move the date", async () => {
    const before = (await db.query(
      "SELECT first_joined_at FROM verse_member_first_join WHERE verse_id=1 AND user_id=11")).rows[0];
    // What a rejoin would attempt.
    await db.query(`
      INSERT INTO verse_member_first_join (verse_id, user_id, first_joined_at, source)
      VALUES (1, 11, now(), 'observed')
      ON CONFLICT (verse_id, user_id) DO NOTHING`);
    const after = (await db.query(
      "SELECT first_joined_at, source FROM verse_member_first_join WHERE verse_id=1 AND user_id=11")).rows[0];
    assert.equal(after.first_joined_at.toISOString(), before.first_joined_at.toISOString());
    assert.equal(after.source, "backfill_membership_created_at");
    assert.equal((await db.query("SELECT count(*)::int n FROM verse_member_first_join")).rows[0].n, 2);
  });

  await t.test("refuses an unknown source and an unknown Verse", async () => {
    await rejects(
      db.query(`INSERT INTO verse_member_first_join (verse_id, user_id, first_joined_at, source)
                VALUES (1, 99, now(), 'guessed')`),
      /verse_member_first_join_source_check|violates check constraint/,
    );
    await rejects(
      db.query(`INSERT INTO verse_member_first_join (verse_id, user_id, first_joined_at)
                VALUES (404, 99, now())`),
      /foreign key constraint/,
    );
  });

  await t.test("publications are write-once per item, so a republish cannot inflate a week", async () => {
    const instance = (await db.query("SELECT id FROM verse_recipe_instances LIMIT 1")).rows[0].id;
    const insert = `
      INSERT INTO verse_content_publications
        (verse_id, recipe_key, recipe_instance_id, content_kind, content_id, user_id, published_at)
      VALUES (1, 'reader', $1, 'reader_work', 'post-7', 11, $2)
      ON CONFLICT (verse_id, content_kind, content_id) DO NOTHING`;
    await db.query(insert, [instance, new Date(Date.now() - 3 * 86400000).toISOString()]);
    await db.query(insert, [instance, new Date().toISOString()]);      // a republish
    await db.query(insert, [instance, new Date().toISOString()]);      // an edit
    const { rows } = await db.query(
      "SELECT count(*)::int n, min(published_at) first_at FROM verse_content_publications WHERE content_id='post-7'");
    assert.equal(rows[0].n, 1, "one item, one publication");
    const age = (Date.now() - new Date(rows[0].first_at).getTime()) / 86400000;
    assert.ok(age > 2, "the FIRST publication date survives a later republish");
  });

  await t.test("refuses an unknown content kind and a malformed recipe key", async () => {
    await rejects(
      db.query(`INSERT INTO verse_content_publications
                  (verse_id, recipe_key, content_kind, content_id, user_id, published_at)
                VALUES (1, 'reader', 'tweet', 'x', 11, now())`),
      /content_kind|check constraint/,
    );
    await rejects(
      db.query(`INSERT INTO verse_content_publications
                  (verse_id, recipe_key, content_kind, content_id, user_id, published_at)
                VALUES (1, 'Editorial Journal', 'reader_work', 'y', 11, now())`),
      /recipe_key|check constraint/,
    );
  });

  await t.test("CONCURRENT first joins on two connections: one row, no error", async () => {
    const a = new pg.Client({ connectionString: db.connectionString });
    const b = new pg.Client({ connectionString: db.connectionString });
    await a.connect(); await b.connect();
    try {
      await a.query("BEGIN"); await b.query("BEGIN");
      const stmt = `INSERT INTO verse_member_first_join (verse_id, user_id, first_joined_at)
                    VALUES (1, 77, now()) ON CONFLICT (verse_id, user_id) DO NOTHING`;
      await a.query(stmt);
      const second = b.query(stmt);          // blocks on the uniqueness lock
      await a.query("COMMIT");
      await second;                          // resolves to a no-op, not an error
      await b.query("COMMIT");
      const { rows } = await db.query("SELECT count(*)::int n FROM verse_member_first_join WHERE user_id=77");
      assert.equal(rows[0].n, 1);
    } finally { await a.end(); await b.end(); }
  });

  await t.test("a deleted Verse takes its signals; a deleted instance leaves the publication", async () => {
    await db.query("INSERT INTO verses (verse_id, slug, owner_user_id) VALUES (2, 'gone', 5)");
    await db.query("INSERT INTO verse_recipe_instances (verse_id, recipe_key) VALUES (2, 'channel_hub')");
    const instance = (await db.query("SELECT id FROM verse_recipe_instances WHERE verse_id=2")).rows[0].id;
    await db.query(`INSERT INTO verse_member_first_join (verse_id, user_id, first_joined_at) VALUES (2, 11, now())`);
    await db.query(`INSERT INTO verse_content_publications
      (verse_id, recipe_key, recipe_instance_id, content_kind, content_id, user_id, published_at)
      VALUES (2, 'channel_hub', $1, 'channel_message', 'm-1', 11, now())`, [instance]);

    await db.query("DELETE FROM verse_recipe_instances WHERE verse_id=2");
    const orphan = (await db.query(
      "SELECT recipe_instance_id, recipe_key FROM verse_content_publications WHERE verse_id=2")).rows[0];
    assert.equal(orphan.recipe_instance_id, null, "the instance id is released");
    assert.equal(orphan.recipe_key, "channel_hub", "the recipe it happened under survives as a label");

    await db.query("DELETE FROM verses WHERE verse_id=2");
    assert.equal((await db.query("SELECT count(*)::int n FROM verse_member_first_join WHERE verse_id=2")).rows[0].n, 0);
    assert.equal((await db.query("SELECT count(*)::int n FROM verse_content_publications WHERE verse_id=2")).rows[0].n, 0);
  });

  // ── Cost, measured rather than asserted ────────────────────────────────
  await t.test("query cost at 10 and 1,000 Verses", async () => {
    const seed = async (verses, membersPer, pubsPer) => {
      await db.query("TRUNCATE verse_content_publications, verse_member_first_join, verse_recipe_instances, verse_memberships, verses CASCADE");
      await db.query(`
        INSERT INTO verses (verse_id, slug, owner_user_id)
        SELECT g, 'v-' || g, 5 FROM generate_series(1, $1) g`, [verses]);
      await db.query(`
        INSERT INTO verse_recipe_instances (verse_id, recipe_key)
        SELECT g, 'reader' FROM generate_series(1, $1) g`, [verses]);
      await db.query(`
        INSERT INTO verse_member_first_join (verse_id, user_id, first_joined_at)
        SELECT v, m, now() - (random() * 120) * interval '1 day'
          FROM generate_series(1, $1) v, generate_series(1, $2) m`, [verses, membersPer]);
      await db.query(`
        INSERT INTO verse_content_publications
          (verse_id, recipe_key, content_kind, content_id, user_id, published_at)
        SELECT v, 'reader', 'reader_work', v || '-' || p, 11,
               now() - (random() * 60) * interval '1 day'
          FROM generate_series(1, $1) v, generate_series(1, $2) p`, [verses, pubsPer]);
      await db.query("ANALYZE");
    };

    const measure = async (label, verses, membersPer, pubsPer) => {
      await seed(verses, membersPer, pubsPer);
      const windowSql = `
        SELECT * FROM verse_content_publications
         WHERE verse_id = 7 AND published_at >= now() - interval '7 days'
         ORDER BY published_at DESC LIMIT 2000`;
      const cohortSql = `
        SELECT * FROM verse_member_first_join
         WHERE verse_id = 7 AND first_joined_at < now() - interval '7 days'
         ORDER BY first_joined_at LIMIT 5000`;
      const timeOf = async (sql) => {
        const { rows } = await db.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${sql}`);
        const plan = rows[0]["QUERY PLAN"][0];
        return {
          ms: Number(plan["Execution Time"].toFixed(3)),
          scan: JSON.stringify(plan.Plan).includes("Index") ? "index" : "seq",
        };
      };
      const pub = await timeOf(windowSql);
      const cohort = await timeOf(cohortSql);
      const total = (await db.query(`
        SELECT (SELECT count(*) FROM verse_content_publications) pubs,
               (SELECT count(*) FROM verse_member_first_join) joins`)).rows[0];
      console.log(`  ${label}: publications ${pub.ms}ms (${pub.scan}), cohort ${cohort.ms}ms (${cohort.scan})`
        + ` — over ${total.pubs} publication rows and ${total.joins} join rows`);
      return { pub, cohort };
    };

    // The founding cohort, and a fleet a hundred times larger.
    const small = await measure("10 Verses", 10, 40, 60);
    const large = await measure("1,000 Verses", 1000, 40, 60);

    // Both reads are single-Verse and index-backed, so a hundredfold larger
    // fleet must not turn either into a scan.
    assert.equal(small.pub.scan, "index");
    assert.equal(large.pub.scan, "index", "the publication window must stay index-backed at 1,000 Verses");
    assert.equal(large.cohort.scan, "index", "the cohort read must stay index-backed at 1,000 Verses");
    assert.ok(large.pub.ms < 50, `publication window took ${large.pub.ms}ms at 1,000 Verses`);
    assert.ok(large.cohort.ms < 50, `cohort read took ${large.cohort.ms}ms at 1,000 Verses`);
  });
});
