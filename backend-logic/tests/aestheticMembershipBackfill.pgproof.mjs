// Proof for scripts/sql/PLATFORM_SWEEP_2026-11-12_aesthetic_membership_backfill.sql (+ .rollback.sql) on a disposable
// PostgreSQL 17 with the live shapes of the four tables it reads (12 Nov 2026 catalog: the two partial unique indexes on
// verse_sub_accounts, the (verse_id, user_id) unique constraint on verse_memberships).
//   node --test tests/aestheticMembershipBackfill.pgproof.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const sql = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8");
const APPLY = sql("PLATFORM_SWEEP_2026-11-12_aesthetic_membership_backfill.sql");
const ROLLBACK = sql("PLATFORM_SWEEP_2026-11-12_aesthetic_membership_backfill.rollback.sql");
let db;

const SCHEMA = `
CREATE TABLE public.rora (id integer PRIMARY KEY);
CREATE TABLE public.verses (verse_id bigint PRIMARY KEY, slug text, template_key text, is_predefined boolean, status text);
CREATE TABLE public.verse_sub_accounts (id bigserial PRIMARY KEY, user_id integer, versetype text, verse_id bigint,
  deactivated_at timestamptz, purged_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX verse_sub_accounts_legacy_unique ON public.verse_sub_accounts (user_id, versetype) WHERE verse_id IS NULL;
CREATE UNIQUE INDEX verse_sub_accounts_self_verse_unique ON public.verse_sub_accounts (user_id, verse_id) WHERE verse_id IS NOT NULL;
CREATE TABLE public.verse_memberships (id bigserial PRIMARY KEY, verse_id bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  user_id bigint NOT NULL, role text NOT NULL DEFAULT 'member', subaccount_id bigint REFERENCES public.verse_sub_accounts(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active', joined_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb, UNIQUE (verse_id, user_id));
INSERT INTO public.verses VALUES (1,'aesthetics','aesthetics',true,'active'), (2,'tech','tech',true,'active');
INSERT INTO public.rora SELECT generate_series(1, 9);
-- 1: stuck (the live shape since June) -> linked
-- 2: already a member (pre-June shape, verse_id 1 + membership) -> untouched
-- 3: stuck persona but LEFT membership -> untouched
-- 4: stuck persona but BANNED membership -> untouched
-- 5: deactivated persona, no membership -> untouched
-- 6: purged persona -> untouched
-- 7: stuck singular 'aesthetic' versetype -> linked
-- 8: tech persona only -> untouched
-- 9: stuck, membership in ANOTHER Verse only -> linked
INSERT INTO public.verse_sub_accounts (id, user_id, versetype, verse_id, deactivated_at, purged_at) VALUES
  (101,1,'aesthetics',NULL,NULL,NULL), (102,2,'aesthetics',1,NULL,NULL), (103,3,'aesthetics',NULL,NULL,NULL),
  (104,4,'aesthetics',NULL,NULL,NULL), (105,5,'aesthetics',NULL,now(),NULL), (106,6,'aesthetics',NULL,now(),now()),
  (107,7,'aesthetic',NULL,NULL,NULL), (108,8,'tech',NULL,NULL,NULL), (109,9,'aesthetics',NULL,NULL,NULL), (110,9,'tech',NULL,NULL,NULL);
INSERT INTO public.verse_memberships (verse_id, user_id, role, subaccount_id, status) VALUES
  (1,2,'member',102,'active'), (1,3,'member',NULL,'left'), (1,4,'member',NULL,'banned'), (2,9,'member',110,'active');
`;
const memberships = async () => (await db.query(
  "SELECT user_id, role, subaccount_id, status, metadata->>'backfill' AS tag FROM public.verse_memberships WHERE verse_id = 1 ORDER BY user_id")).rows;

before(async () => { db = await startDisposablePostgres("aesthetic-backfill", { image: "postgres:17" }); await db.query(SCHEMA); });
after(async () => { await db?.stop(); });

test("links exactly the stuck accounts, never a left/banned/deactivated/purged one", async () => {
  await db.query(APPLY);
  assert.deepEqual(await memberships(), [
    { user_id: "1", role: "member", subaccount_id: "101", status: "active", tag: "aesthetic-membership-2026-11-12" },
    { user_id: "2", role: "member", subaccount_id: "102", status: "active", tag: null },
    { user_id: "3", role: "member", subaccount_id: null, status: "left", tag: null },
    { user_id: "4", role: "member", subaccount_id: null, status: "banned", tag: null },
    { user_id: "7", role: "member", subaccount_id: "107", status: "active", tag: "aesthetic-membership-2026-11-12" },
    { user_id: "9", role: "member", subaccount_id: "109", status: "active", tag: "aesthetic-membership-2026-11-12" },
  ]);
  const personas = (await db.query("SELECT count(*)::int AS n FROM public.verse_sub_accounts")).rows[0].n;
  assert.equal(personas, 10, "no persona row is written");
});

test("a second run inserts nothing", async () => {
  const before = await memberships();
  await db.query(APPLY);
  assert.deepEqual(await memberships(), before);
});

test("identity drift on verse 1 refuses and changes nothing", async () => {
  await db.query("UPDATE public.verses SET slug = 'renamed' WHERE verse_id = 1");
  await assert.rejects(db.query(APPLY), /Aesthetic identity drift/);
  await db.query("ROLLBACK").catch(() => {});
  await db.query("UPDATE public.verses SET slug = 'aesthetics' WHERE verse_id = 1");
});

test("rollback removes exactly the tagged rows that still have the written shape", async () => {
  await db.query("UPDATE public.verse_memberships SET status = 'left' WHERE verse_id = 1 AND user_id = 9");
  await db.query(ROLLBACK);
  assert.deepEqual((await memberships()).map((m) => [m.user_id, m.status, m.tag]), [
    ["2", "active", null], ["3", "left", null], ["4", "banned", null],
    ["9", "left", "aesthetic-membership-2026-11-12"],
  ]);
});
