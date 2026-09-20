// PLATFORM GROWTH ACTIVITY — proof against a disposable PostgreSQL 17.6.
//
//   node --test tests/platformGrowthActivity.pgproof.mjs
//
// Applies the real migration file to the tables it reads and proves the things
// production data cannot: that a day with several people is counted by PEOPLE
// and not by events, that "returning" and "new" split on when the account
// joined, that a window count is distinct across the window rather than a sum
// of its days, that a later pass with less evidence cannot shrink a number
// that was already true, and that a period still running is never reported as
// finished.
//
// The live-database script (`scripts/applyGrowthActivity.mjs verify`) proves
// the same functions against the real tables. This one proves the cases the
// real tables do not currently contain.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const activitySql = readFileSync(new URL("../scripts/sql/2026-09-20_platform_growth_activity.sql", import.meta.url), "utf8");

/** `YYYY-MM-DD`, n days before today in UTC — the same key the functions use. */
function dayKey(offset = 0) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

test("platform growth activity against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("growth-activity");
  t.after(() => db.stop());

  // The shape of what the migration reads, and nothing else.
  await db.query(`
    CREATE ROLE service_role NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE TABLE public.rora (id serial PRIMARY KEY, username text, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.verses (id serial PRIMARY KEY, verse_id integer, owner_user_id bigint, visibility text, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.session (sid varchar PRIMARY KEY, sess json NOT NULL, expire timestamp(6) NOT NULL);
    CREATE TABLE public.user_verse_activity_events (id serial PRIMARY KEY, user_id bigint, verse_key text, event_type text, surface text, context jsonb, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.verse_hub_events (id serial PRIMARY KEY, user_id bigint, verse_key text, event_type text, surface text, context jsonb, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.friend_activity_events (id serial PRIMARY KEY, friend_user_id bigint, actor_user_id bigint, event_type text, payload jsonb, created_at timestamptz NOT NULL DEFAULT now());
  `);

  // Five accounts. 1–3 are old; 4 joined today; 5 joined today and never came back.
  await db.query(`
    INSERT INTO public.rora (id, username, created_at) VALUES
      (1, 'old_a', now() - interval '90 days'),
      (2, 'old_b', now() - interval '60 days'),
      (3, 'old_c', now() - interval '45 days'),
      (4, 'new_today', (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') + interval '1 hour'),
      (5, 'new_silent', (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') + interval '2 hours');
    SELECT setval('rora_id_seq', 5);
  `);
  await db.query(activitySql);

  await t.test("a day is counted by people, not by how much they did", async () => {
    // Account 1 acts nine times today across all three sources; account 2 once.
    await db.query(`
      INSERT INTO public.user_verse_activity_events (user_id, created_at)
        SELECT 1, now() FROM generate_series(1, 5);
      INSERT INTO public.verse_hub_events (user_id, created_at)
        SELECT 1, now() FROM generate_series(1, 3);
      INSERT INTO public.friend_activity_events (friend_user_id, actor_user_id, created_at) VALUES (2, 1, now());
      INSERT INTO public.user_verse_activity_events (user_id, created_at) VALUES (2, now());
    `);
    const { rows } = await db.query("SELECT * FROM platform_activity_day_v1($1)", [dayKey(0)]);
    const day = rows[0];
    assert.equal(day.active_accounts, 2, "two people, not ten events");
    assert.equal(day.events, 10, "every recorded event still counts as traffic");
    assert.equal(day.returning_accounts, 2, "both joined before today");
    assert.equal(day.new_active_accounts, 0);
    assert.equal(day.accounts_total, 5);
  });

  await t.test("an account that joined today and used it counts as new, not returning", async () => {
    await db.query("INSERT INTO public.user_verse_activity_events (user_id, created_at) VALUES (4, now())");
    const { rows } = await db.query("SELECT * FROM platform_activity_day_v1($1)", [dayKey(0)]);
    const day = rows[0];
    assert.equal(day.active_accounts, 3);
    assert.equal(day.returning_accounts, 2);
    assert.equal(day.new_active_accounts, 1);
    // Account 5 joined today and did nothing: it exists, it is not active.
    assert.equal(day.accounts_total, 5);
  });

  await t.test("a window is distinct across it, not the sum of its days", async () => {
    // Account 3 acted on three separate days inside the last week.
    await db.query(`
      INSERT INTO public.user_verse_activity_events (user_id, created_at) VALUES
        (3, now() - interval '2 days'), (3, now() - interval '3 days'), (3, now() - interval '4 days');
    `);
    const { rows } = await db.query("SELECT * FROM platform_activity_day_v1($1)", [dayKey(0)]);
    const day = rows[0];
    // Three distinct accounts today, four across the week — account 3 appears
    // on three days and is still one account.
    assert.equal(day.active_accounts, 3);
    assert.equal(day.active_7d, 4);
    assert.ok(day.active_accounts <= day.active_7d && day.active_7d <= day.active_30d,
      `windows must be monotonic: ${day.active_accounts}/${day.active_7d}/${day.active_30d}`);
  });

  await t.test("inactive is the remainder and never goes below zero", async () => {
    const { rows } = await db.query("SELECT * FROM platform_activity_day_v1($1)", [dayKey(0)]);
    const day = rows[0];
    assert.equal(day.inactive_accounts, day.accounts_total - day.active_30d);
    assert.ok(day.inactive_accounts >= 0);

    // Everyone active, nobody inactive — and never a negative remainder.
    await db.query("INSERT INTO public.user_verse_activity_events (user_id, created_at) SELECT id, now() FROM public.rora");
    const { rows: all } = await db.query("SELECT * FROM platform_activity_day_v1($1)", [dayKey(0)]);
    assert.equal(all[0].active_accounts, 5);
    assert.equal(all[0].inactive_accounts, 0);
  });

  await t.test("a live session counts as use on its own, without any event", async () => {
    // A sixth account whose only evidence is a live session — the case the
    // event tables can never see: somebody who only reads.
    await db.query(`
      INSERT INTO public.rora (id, username, created_at) VALUES (6, 'reader', now() - interval '10 days');
      INSERT INTO public.session (sid, sess, expire) VALUES
        ('s1', json_build_object('v', 1, 'enc', 'sealed', 'user', json_build_object('id', '6'),
           'lastActivity', (extract(epoch from now()) * 1000)::bigint::text), now() + interval '30 days');
    `);
    const { rows } = await db.query("SELECT * FROM platform_activity_day_v1($1)", [dayKey(0)]);
    assert.equal(rows[0].active_accounts, 6);
    assert.equal(rows[0].from_sessions, 1, "the session is the only evidence for that account");
    assert.ok(rows[0].from_events >= 5);
  });

  await t.test("a malformed session is ignored rather than aborting the read", async () => {
    await db.query(`
      INSERT INTO public.session (sid, sess, expire) VALUES
        ('bad1', '{"v":1,"enc":"sealed","user":{"id":"not-a-number"},"lastActivity":"soon"}'::json, now() + interval '1 day'),
        ('bad2', '{"v":1,"enc":"sealed"}'::json, now() + interval '1 day'),
        ('expired', json_build_object('user', json_build_object('id', '1'),
           'lastActivity', (extract(epoch from now()) * 1000)::bigint::text), now() - interval '1 day');
    `);
    const { rows } = await db.query("SELECT * FROM platform_activity_day_v1($1)", [dayKey(0)]);
    assert.equal(rows[0].active_accounts, 6, "the malformed rows add nobody and break nothing");
  });

  await t.test("Verses are counted per day with a running total", async () => {
    await db.query(`
      INSERT INTO public.verses (owner_user_id, visibility, created_at) VALUES
        (1, 'public', now() - interval '5 days'), (1, 'private', now() - interval '5 days'),
        (2, 'public', now() - interval '1 day'), (3, 'public', now());
    `);
    const { rows } = await db.query("SELECT * FROM platform_growth_verses_v1($1, $2)", [dayKey(-6), dayKey(0)]);
    assert.equal(rows.length, 7, "one row per day, inclusive of both ends");
    assert.equal(rows.find((r) => r.day.toISOString().slice(0, 10) === dayKey(-5))?.new_verses, 2);
    assert.equal(rows.at(-1).new_verses, 1);
    assert.equal(rows.at(-1).total_verses, 4, "the running total ends at the live count");
    // Monotonic: a running total of things that only get created never falls.
    for (let i = 1; i < rows.length; i += 1) assert.ok(rows[i].total_verses >= rows[i - 1].total_verses);

    await assert.rejects(
      () => db.query("SELECT * FROM platform_growth_verses_v1($1, $2)", [dayKey(0), dayKey(-6)]),
      /invalid_range/,
    );
  });

  await t.test("the rollup writes a span, is idempotent, and never shrinks a measured window", async () => {
    const written = (await db.query("SELECT platform_activity_rollup_v1($1, $2) AS n", [dayKey(-6), dayKey(0)])).rows[0].n;
    assert.equal(written, 7);
    const first = (await db.query("SELECT * FROM platform_activity_daily WHERE day = $1", [dayKey(0)])).rows[0];
    assert.equal(first.active_accounts, 6);

    // Run it again with the evidence gone — the case a fortnight's retention
    // creates. The stored window counts must hold.
    await db.query("DELETE FROM public.user_verse_activity_events; DELETE FROM public.verse_hub_events; DELETE FROM public.friend_activity_events;");
    await db.query("SELECT platform_activity_rollup_v1($1, $2)", [dayKey(-6), dayKey(0)]);
    const second = (await db.query("SELECT * FROM platform_activity_daily WHERE day = $1", [dayKey(0)])).rows[0];
    assert.equal(second.active_7d, first.active_7d, "a later pass with less evidence must not lower a window count");
    assert.equal(second.active_30d, first.active_30d);
    assert.equal(second.events, first.events, "traffic already counted is not un-counted");
    assert.ok(second.inactive_accounts >= 0);

    await assert.rejects(() => db.query("SELECT platform_activity_rollup_v1($1, $2)", [dayKey(0), dayKey(-6)]), /invalid_range/);
  });

  await t.test("the screen payload marks the period still running, and counts each day once", async () => {
    const payload = (await db.query("SELECT platform_growth_activity_v1(30, 4, 3) AS p")).rows[0].p;
    assert.equal(payload.weekly.length, 4);
    assert.equal(payload.monthly.length, 3);

    const today = payload.today;
    assert.equal(String(payload.utcDay), dayKey(0));
    assert.ok(today.active_accounts >= 1);

    // The last bucket contains today and is therefore not finished.
    assert.equal(payload.weekly.at(-1).complete, false, "the week containing today has not finished");
    assert.equal(payload.monthly.at(-1).complete, false);
    for (const bucket of payload.weekly.slice(0, -1)) assert.equal(bucket.complete, true);

    // Today is both stored by the rollup and computed live; neither bucket nor
    // series may count it twice.
    for (const bucket of [...payload.weekly, ...payload.monthly]) {
      assert.ok(bucket.daysMeasured <= bucket.daysInSpan,
        `${bucket.weekStart || bucket.monthStart}: ${bucket.daysMeasured} measured of ${bucket.daysInSpan}`);
    }
    const days = payload.daily.map((d) => d.day);
    assert.equal(new Set(days).size, days.length, "no day appears twice in the series");
    assert.equal(days.filter((d) => d === dayKey(0)).length, 1);

    assert.equal(payload.verses.total, 4);
    assert.equal(payload.verses.public, 3);
    assert.equal(payload.rollup.daysStored, 7);
  });

  await t.test("a night the recorder missed is a gap, not a zero", async () => {
    await db.query("DELETE FROM platform_activity_daily WHERE day = $1", [dayKey(-3)]);
    const payload = (await db.query("SELECT platform_growth_activity_v1(30, 4, 3) AS p")).rows[0].p;
    const days = payload.daily.map((d) => d.day);
    assert.ok(!days.includes(dayKey(-3)), "the missing day is absent from the record, not present as zero");
    assert.equal(payload.rollup.daysStored, 6);
    // The recorder still reaches yesterday, so it is not reported as behind.
    assert.equal(payload.rollup.missingSinceLastRun, 0);

    // Now lose yesterday as well: the gap since the last written day is real.
    await db.query("DELETE FROM platform_activity_daily WHERE day >= $1", [dayKey(-1)]);
    const behind = (await db.query("SELECT platform_growth_activity_v1(30, 4, 3) AS p")).rows[0].p;
    assert.ok(behind.rollup.missingSinceLastRun >= 1, "a recorder that stopped is visible as missing days");
  });

  await t.test("the record holds counts only, and only service_role may read it", async () => {
    const { rows: columns } = await db.query(
      "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='platform_activity_daily'",
    );
    const identifying = columns.filter((c) => /user|account_id|email|name|id$/.test(c.column_name) && c.column_name !== "day");
    assert.deepEqual(identifying.map((c) => c.column_name), [], "the daily record must carry no account reference");
    for (const column of columns) {
      assert.ok(["integer", "date", "timestamp with time zone"].includes(column.data_type),
        `${column.column_name} is ${column.data_type}`);
    }

    const { rows: rls } = await db.query("SELECT relrowsecurity FROM pg_class WHERE oid = 'public.platform_activity_daily'::regclass");
    assert.equal(rls[0].relrowsecurity, true);
    for (const [role, expected] of [["service_role", true], ["anon", false], ["authenticated", false]]) {
      const { rows } = await db.query("SELECT has_table_privilege($1, 'public.platform_activity_daily', 'SELECT') AS can", [role]);
      assert.equal(rows[0].can, expected, `${role} SELECT`);
      const { rows: fn } = await db.query(
        "SELECT has_function_privilege($1, 'public.platform_growth_activity_v1(integer,integer,integer)', 'EXECUTE') AS can", [role]);
      assert.equal(fn[0].can, expected, `${role} EXECUTE`);
    }
  });

  await t.test("re-applying the migration changes nothing", async () => {
    const before = (await db.query("SELECT count(*)::int AS n FROM platform_activity_daily")).rows[0].n;
    await db.query(activitySql);
    const after = (await db.query("SELECT count(*)::int AS n FROM platform_activity_daily")).rows[0].n;
    assert.equal(after, before, "a re-application must not drop the record it already holds");
  });
});
