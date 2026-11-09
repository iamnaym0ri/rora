// PLATFORM-SWEEP round 2.2.8 "Pexels as posts" (owner 8 Nov 23:58Z): migrations 48 and 49 on a disposable
// PostgreSQL 17. The REAL migration 48/49 files (apply, verify, rollback) and the LIVE bodies of
// promote_seed_asset_to_post, toggle_like and account_is_hidden (tests/fixtures/pexelsAsPostsLive-2026-11-09.json,
// md5-checked against the catalog read). The tables carry the live columns, keys and foreign keys these functions
// touch (catalog read 9 Nov, evidence/round-228/live-read.json); create_verse_post is a narrow double with the live
// signature (it inserts the post row). Every API call runs as service_role, the API's runtime identity (D-066: no table
// is created; the functions run with the caller's rights). Proves:
//   * materialize race: two first promotions of one asset make ONE post; the second answers it with created=false;
//   * ensure_post_like_v1: a like, never an unlike; a concurrent double like inserts once and counts once;
//   * carry_seed_asset_likes_v1: one like per person dated at the first seed like; a hidden account, a person who
//     already likes the post, other event kinds and a not-yet-post asset are skipped;
//   * toggle_like (live) still likes AND unlikes a carried like;
//   * migration 49 carries every carryable like once, records itself and refuses a second run; its verify passes;
//     its rollback removes exactly the carried likes (a like made through the post route stays) and restores the counter;
//   * execute rights: service_role only (anon and authenticated get 42501), verify 48 fails closed before the apply
//     and after the rollback;
//   * migration 50 (iMac #2308, 779): promote + carry in ONE transaction: a carry that raises leaves no post, no link
//     and no like; the retry makes the post and carries; an existing post is never carried again (a later unlike
//     stays); two first uses through it make one post and carry once.
//   node tests/pexelsAsPosts.pgproof.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const M48 = SQL("PLATFORM_SWEEP_2026-11-09_48_post_like_functions.sql");
const M48_VERIFY = SQL("PLATFORM_SWEEP_2026-11-09_48_post_like_functions.verify.sql");
const M48_ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-09_48_post_like_functions.rollback.sql");
const M49 = SQL("PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover.sql");
const M49_VERIFY = SQL("PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover.verify.sql");
const M49_ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover.rollback.sql");
// Migration 50 (iMac #2308, 779): the post and its carry commit together.
const M50 = SQL("PLATFORM_SWEEP_2026-11-09_50_seed_promotion_with_likes.sql");
const M50_VERIFY = SQL("PLATFORM_SWEEP_2026-11-09_50_seed_promotion_with_likes.verify.sql");
const M50_ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-09_50_seed_promotion_with_likes.rollback.sql");
const LIVE = JSON.parse(readFileSync(new URL("./fixtures/pexelsAsPostsLive-2026-11-09.json", import.meta.url), "utf8"));
const md5 = (s) => createHash("md5").update(s).digest("hex");
for (const [name, want] of [["promote_seed_asset_to_post", "d97f63cd138d9c3814a245c1f5f9dd21"], ["toggle_like", "8e8d8352773db07c6bee24576e52cf35"],
  ["account_is_hidden", "cf7e8f77c138761f55fdcd4fb9c1ea26"]]) {
  assert.equal(md5(LIVE[name].sql), want, `${name}: the fixture is the live text`);
}

const box = await startDisposablePostgres("pexels-as-posts", { image: "postgres:17" });
const clients = Array.from({ length: 3 }, () => new pg.Client({ connectionString: box.connectionString }));
const [db, a, b] = clients;
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); await db.query("ROLLBACK").catch(() => {}); }
}
const settle = (p) => p.then((r) => ({ ok: true, r }), (e) => ({ ok: false, code: e.code, message: e.message }));
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const n = async (sql, params = []) => Number(Object.values((await db.query(sql, params)).rows[0])[0]);
async function waitingOn(client) {
  const pid = (await client.query("SELECT pg_backend_pid() AS p")).rows[0].p;
  return async () => {
    for (let i = 0; i < 300; i += 1) {
      if ((await db.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) AS w", [pid])).rows[0].w) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("never waited");
  };
}
const asApi = (client) => client.query("BEGIN; SET LOCAL ROLE service_role;");
const RORA = 1;
let assetSeq = 0;
async function newAsset({ eligible = true } = {}) {
  assetSeq += 1;
  return (await db.query(`INSERT INTO public.verse_seed_assets (source_platform, source_asset_id, status, moderation_status, feed_eligible, caption_raw)
    VALUES ('pexels', $1, 'processed', $2, $3, '[sweep-test] curated') RETURNING id`, [`p-${assetSeq}`, eligible ? "approved" : "blocked", eligible])).rows[0].id;
}
const promote = (client, assetId) => client.query(`SELECT * FROM public.promote_seed_asset_to_post($1, $2, 101, 'aesthetics', NULL,
  '[{"id":"seed","kind":"image","url":"https://images.pexels.com/photos/1/p.jpeg"}]'::jsonb, NULL, '{"contentOrigin":"seed_asset_promotion"}'::jsonb)`, [assetId, RORA])
  .then((r) => r.rows[0]);
async function promoted(assetId) { await asApi(db); const r = await promote(db, assetId); await db.query("COMMIT"); return Number(r.post_id); }
const promoteWithLikes = (client, assetId) => client.query(`SELECT * FROM public.promote_seed_asset_with_likes_v1($1, $2, 101, 'aesthetics', NULL,
  '[{"id":"seed","kind":"image","url":"https://images.pexels.com/photos/1/p.jpeg"}]'::jsonb, NULL, '{"contentOrigin":"seed_asset_promotion"}'::jsonb)`, [assetId, RORA])
  .then((r) => r.rows[0]);
const seedEvent = (assetId, sub, type, at) => db.query(`INSERT INTO public.verse_seed_asset_events (asset_id, subaccount_id, event_type, created_at)
  VALUES ($1, $2, $3, $4)`, [assetId, sub, type, at]);
const likeRows = (postId) => db.query("SELECT user_id::int, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS') at FROM public.rora_post_likes WHERE post_id = $1 ORDER BY user_id", [postId]).then((r) => r.rows);
const counter = (postId) => n("SELECT like_count FROM public.rora_posts WHERE id = $1", [postId]);

try {
  for (const c of clients) await c.connect();
  await db.query(`
    SET TIME ZONE 'UTC';
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, username text, eligibility_review_required boolean NOT NULL DEFAULT false);
    CREATE TABLE public.account_deletion_requests (cleanup_user_id bigint, status text);
    CREATE TABLE public.account_erasure_ledger (user_id bigint);
    CREATE TABLE public.account_restore_restrictions (user_id bigint);
    CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint REFERENCES public.rora(id), versetype text, verse_id text, deactivated_at timestamptz);
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id integer NOT NULL, verse_subaccount_id integer, post_type text NOT NULL DEFAULT 'post',
      text_content text, media jsonb, hashtags text[], visibility text NOT NULL DEFAULT 'public', metadata jsonb DEFAULT '{}'::jsonb,
      created_at timestamp DEFAULT CURRENT_TIMESTAMP, like_count bigint DEFAULT 0, verse_type text, verse_id text);
    CREATE TABLE public.rora_post_likes (post_id bigint NOT NULL REFERENCES public.rora_posts(id) ON DELETE CASCADE,
      user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE, created_at timestamptz DEFAULT now(),
      verse_subaccount_id integer REFERENCES public.verse_sub_accounts(id), PRIMARY KEY (post_id, user_id),
      CONSTRAINT uq_rora_post_likes_post_user UNIQUE (post_id, user_id));
    CREATE UNIQUE INDEX uq_post_likes_subaccount ON public.rora_post_likes (post_id, verse_subaccount_id) WHERE verse_subaccount_id IS NOT NULL;
    CREATE TABLE public.verse_seed_assets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), verse_type text NOT NULL DEFAULT 'aesthetics',
      source_platform text NOT NULL, source_asset_id text NOT NULL, status text NOT NULL DEFAULT 'discovered'
      CHECK (status = ANY (ARRAY['discovered','queued','processing','processed','error'])), moderation_status text NOT NULL DEFAULT 'approved'
      CHECK (moderation_status = ANY (ARRAY['approved','review','blocked'])), feed_eligible boolean NOT NULL DEFAULT false, caption_raw text,
      tags_raw text[] NOT NULL DEFAULT '{}', published_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
      promoted_post_id bigint REFERENCES public.rora_posts(id) ON DELETE SET NULL, UNIQUE (source_platform, source_asset_id));
    CREATE UNIQUE INDEX verse_seed_assets_promoted_post_id_uidx ON public.verse_seed_assets (promoted_post_id) WHERE promoted_post_id IS NOT NULL;
    CREATE TABLE public.verse_seed_asset_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), verse_type text NOT NULL DEFAULT 'aesthetics',
      asset_id uuid NOT NULL REFERENCES public.verse_seed_assets(id) ON DELETE CASCADE,
      subaccount_id bigint NOT NULL REFERENCES public.verse_sub_accounts(id) ON DELETE CASCADE,
      event_type text NOT NULL CHECK (event_type = ANY (ARRAY['view','open','like','save','hide','dismiss'])), event_value double precision,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now());
    ALTER TABLE public.rora_posts ENABLE ROW LEVEL SECURITY; ALTER TABLE public.rora_post_likes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.verse_seed_assets ENABLE ROW LEVEL SECURITY; ALTER TABLE public.verse_seed_asset_events ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
    GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO service_role;
    -- create_verse_post: the live signature (catalog read 9 Nov), SECURITY DEFINER, returning rora_posts; inserts the row.
    CREATE FUNCTION public.create_verse_post(p_user_id integer, p_verse_subaccount_id integer, p_verse_type text, p_verse_id text,
      p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb, p_content_family text DEFAULT NULL,
      p_layout_family text DEFAULT NULL, p_focus_mode text DEFAULT NULL, p_composition_mode text DEFAULT NULL, p_video_duration_class text DEFAULT NULL)
      RETURNS public.rora_posts LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
      INSERT INTO public.rora_posts (user_id, verse_subaccount_id, verse_type, verse_id, text_content, media, hashtags, visibility, metadata)
      VALUES (p_user_id, p_verse_subaccount_id, p_verse_type, p_verse_id, p_caption, p_media, p_hashtags, p_visibility, p_metadata) RETURNING * $$;
    INSERT INTO public.rora (id, username) VALUES (1, 'rora'), (11, 'u11'), (12, 'u12'), (13, 'u13'), (14, 'u14'), (15, 'u15');
    INSERT INTO public.verse_sub_accounts (id, user_id, versetype) VALUES (101, 1, 'aesthetics'), (111, 11, 'aesthetics'), (112, 11, 'aesthetic_club'),
      (121, 12, 'aesthetics'), (131, 13, 'aesthetics'), (141, 14, 'aesthetics'), (151, 15, 'aesthetics');
  `);
  for (const name of ["promote_seed_asset_to_post", "toggle_like", "account_is_hidden"]) await db.query(LIVE[name].sql);
  await db.query(`REVOKE ALL ON FUNCTION public.promote_seed_asset_to_post(uuid,bigint,bigint,text,text,jsonb,text[],jsonb) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.promote_seed_asset_to_post(uuid,bigint,bigint,text,text,jsonb,text[],jsonb) TO service_role;
    GRANT EXECUTE ON FUNCTION public.toggle_like(bigint,bigint), public.account_is_hidden(bigint) TO service_role;`);

  await step("verify 48 fails closed before the apply; migration 48 applies once and its verify passes", async () => {
    const before = await settle(db.query(M48_VERIFY));
    assert.equal(before.ok, false);
    assert.match(before.message, /migration_48_verify_absent/);
    await db.query("ROLLBACK").catch(() => {});
    await db.query(M48);
    const again = await settle(db.query(M48));
    assert.equal(again.ok, false);
    assert.match(again.message, /migration_48_already_applied/);
    await db.query("ROLLBACK").catch(() => {});
    await db.query(M48_VERIFY);
  });

  await step("execute rights: service_role only; anon and authenticated are refused (42501)", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const fn of ["SELECT * FROM public.ensure_post_like_v1(1, 11)", `SELECT public.carry_seed_asset_likes_v1('${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}')`]) {
        await db.query(`BEGIN; SET LOCAL ROLE ${role};`);
        const r = await settle(db.query(fn));
        await db.query("ROLLBACK");
        assert.equal(r.code, "42501", `${role}: ${fn}`);
      }
    }
  });

  await step("materialize race: two first promotions of one asset make ONE post; the second answers it with created=false", async () => {
    const assetId = await newAsset();
    await asApi(a); await asApi(b);
    const first = await promote(a, assetId);
    assert.equal(first.created, true);
    const bWaits = await waitingOn(b);
    const second = settle(promote(b, assetId));
    await bWaits();                     // the asset row is locked FOR UPDATE by the first
    await a.query("COMMIT");
    const out = await second;
    assert.equal(out.ok, true, out.message);
    await b.query("COMMIT");
    assert.deepEqual([Number(out.r.post_id), out.r.created], [Number(first.post_id), false]);
    assert.equal(await n("SELECT count(*) FROM public.rora_posts WHERE media->0->>'id' = 'seed' AND id = $1", [first.post_id]), 1);
    assert.equal(await n("SELECT count(*) FROM public.rora_posts"), 1);
    assert.equal(Number((await one("SELECT promoted_post_id FROM public.verse_seed_assets WHERE id = $1", [assetId])).promoted_post_id), Number(first.post_id));
    // One post per asset, one asset per post: a second asset cannot point at the same post.
    const other = await newAsset();
    const dup = await settle(db.query("UPDATE public.verse_seed_assets SET promoted_post_id = $1 WHERE id = $2", [first.post_id, other]));
    assert.equal(dup.code, "23505");
    // An asset that cannot be a post is refused and makes nothing.
    const blocked = await newAsset({ eligible: false });
    await asApi(db);
    const refused = await settle(promote(db, blocked));
    await db.query("ROLLBACK");
    assert.equal(refused.ok, false);
    assert.match(refused.message, /not eligible for promotion/);
    assert.equal(await n("SELECT count(*) FROM public.rora_posts"), 1);
  });

  await step("ensure_post_like_v1: a like, never an unlike; a concurrent double like inserts and counts once", async () => {
    const postId = await promoted(await newAsset());
    await asApi(db);
    assert.deepEqual((await db.query("SELECT * FROM public.ensure_post_like_v1($1, 11)", [postId])).rows[0], { liked: true, inserted: true });
    assert.deepEqual((await db.query("SELECT * FROM public.ensure_post_like_v1($1, 11)", [postId])).rows[0], { liked: true, inserted: false });
    await db.query("COMMIT");
    assert.equal(await n("SELECT count(*) FROM public.rora_post_likes WHERE post_id = $1", [postId]), 1);
    assert.equal(await counter(postId), 1);
    // Two at once (a double tap): the second waits on the first's row and inserts nothing.
    await asApi(a); await asApi(b);
    assert.equal((await a.query("SELECT * FROM public.ensure_post_like_v1($1, 12)", [postId])).rows[0].inserted, true);
    const bWaits = await waitingOn(b);
    const second = settle(b.query("SELECT * FROM public.ensure_post_like_v1($1, 12)", [postId]));
    await bWaits();
    await a.query("COMMIT");
    const out = await second;
    await b.query("COMMIT");
    assert.equal(out.ok, true, out.message);
    assert.equal(out.r.rows[0].inserted, false);
    assert.equal(await n("SELECT count(*) FROM public.rora_post_likes WHERE post_id = $1", [postId]), 2);
    assert.equal(await counter(postId), 2);
    // Invalid input is refused, never a like.
    await asApi(db);
    const bad = await settle(db.query("SELECT * FROM public.ensure_post_like_v1(0, 11)"));
    await db.query("ROLLBACK");
    assert.equal(bad.code, "22023");
  });

  await step("carry: one like per person at the first seed like; hidden, already-liked, other kinds and not-yet-post skipped", async () => {
    const assetId = await newAsset();
    const postId = await promoted(assetId);
    await seedEvent(assetId, 111, "like", "2026-05-02T00:00:00Z");      // u11 on its Aesthetic persona
    await seedEvent(assetId, 112, "like", "2026-05-01T00:00:00Z");      // u11 again on another persona: earlier
    await seedEvent(assetId, 121, "like", "2026-05-03T00:00:00Z");      // u12: pending deletion (hidden)
    await seedEvent(assetId, 131, "view", "2026-05-04T00:00:00Z");      // u13: not a like
    await seedEvent(assetId, 141, "like", "2026-05-05T00:00:00Z");      // u14: already likes the post
    await db.query("INSERT INTO public.account_deletion_requests (cleanup_user_id, status) VALUES (12, 'pending')");
    await asApi(db);
    await db.query("SELECT * FROM public.toggle_like($1, 14)", [postId]);
    await db.query("COMMIT");
    const u14before = (await likeRows(postId)).find((r) => r.user_id === 14);
    await asApi(db);
    assert.equal((await db.query("SELECT public.carry_seed_asset_likes_v1($1) n", [assetId])).rows[0].n, 1);
    await db.query("COMMIT");
    assert.deepEqual(await likeRows(postId), [{ user_id: 11, at: "2026-05-01T00:00:00" }, u14before]);
    assert.equal(await counter(postId), 2);
    // A second carry inserts nothing; an asset that is not a post yet carries nothing.
    const notYet = await newAsset();
    await seedEvent(notYet, 151, "like", "2026-05-06T00:00:00Z");
    await asApi(db);
    assert.equal((await db.query("SELECT public.carry_seed_asset_likes_v1($1) n", [assetId])).rows[0].n, 0);
    assert.equal((await db.query("SELECT public.carry_seed_asset_likes_v1($1) n", [notYet])).rows[0].n, 0);
    await db.query("COMMIT");
    assert.equal(await counter(postId), 2);
    // The live toggle_like unlikes a carried like and likes it again, like any like.
    await asApi(db);
    assert.equal((await db.query("SELECT * FROM public.toggle_like($1, 11)", [postId])).rows[0].liked, false);
    assert.equal((await db.query("SELECT * FROM public.toggle_like($1, 11)", [postId])).rows[0].liked, true);
    await db.query("COMMIT");
    assert.equal(await n("SELECT count(*) FROM public.rora_post_likes WHERE post_id = $1 AND user_id = 11", [postId]), 1);
    await db.query("DELETE FROM public.account_deletion_requests");
  });

  await step("migration 49: carries every carryable like once, records itself, refuses a second run; verify passes", async () => {
    await db.query("TRUNCATE public.verse_seed_asset_events, public.rora_post_likes");
    await db.query("UPDATE public.rora_posts SET like_count = 0");
    const x = await newAsset(); const y = await newAsset(); const z = await newAsset();
    const px = await promoted(x); const py = await promoted(y);
    await seedEvent(x, 111, "like", "2026-04-01T00:00:00Z");
    await seedEvent(x, 121, "like", "2026-04-02T00:00:00Z");
    await seedEvent(y, 131, "like", "2026-04-03T00:00:00Z");
    await seedEvent(y, 141, "hide", "2026-04-04T00:00:00Z");
    await seedEvent(z, 151, "like", "2026-04-05T00:00:00Z");           // z is not a post: nothing (no bulk backfill)
    const before = await settle(db.query(M49_VERIFY));
    assert.equal(before.ok, false);
    assert.match(before.message, /migration_49_verify_not_applied/);
    await db.query("ROLLBACK").catch(() => {});
    const postsBefore = await n("SELECT count(*) FROM public.rora_posts");
    await db.query(M49);
    assert.deepEqual((await likeRows(px)).map((r) => r.user_id), [11, 12]);
    assert.deepEqual((await likeRows(py)).map((r) => r.user_id), [13]);
    // No bulk materialization: the asset that is not a post stays one, and no post is created.
    assert.equal((await one("SELECT promoted_post_id IS NULL g FROM public.verse_seed_assets WHERE id = $1", [z])).g, true);
    assert.equal(await n("SELECT count(*) FROM public.rora_posts"), postsBefore);
    assert.equal(await n("SELECT count(*) FROM public.rora_post_likes WHERE user_id = 15"), 0);
    assert.equal(await counter(px), 2);
    assert.equal(await counter(py), 1);
    assert.match((await one("SELECT obj_description('public.carry_seed_asset_likes_v1(uuid)'::regprocedure, 'pg_proc') d")).d, /migration_49_applied .* assets=2 likes=3$/);
    const again = await settle(db.query(M49));
    assert.equal(again.ok, false);
    assert.match(again.message, /migration_49_already_applied/);
    await db.query("ROLLBACK").catch(() => {});
    await db.query(M49_VERIFY);
    // Verify fails closed when a carryable like is missing.
    await db.query("BEGIN");
    await db.query("DELETE FROM public.rora_post_likes WHERE post_id = $1 AND user_id = 13", [py]);
    const missing = await settle(db.query(M49_VERIFY.replace("BEGIN TRANSACTION READ ONLY;", "").replace(/ROLLBACK;\s*$/, "")));
    await db.query("ROLLBACK");
    assert.equal(missing.ok, false);
    assert.match(missing.message, /migration_49_verify_missing_likes \(1\)/);
  });

  await step("rollback 49 removes exactly the carried likes (a post-route like stays), restores the counter, allows a re-run", async () => {
    const px = Number((await one("SELECT promoted_post_id p FROM public.verse_seed_assets a WHERE EXISTS (SELECT 1 FROM public.verse_seed_asset_events e WHERE e.asset_id = a.id AND e.subaccount_id = 121)")).p);
    await asApi(db);
    await db.query("SELECT * FROM public.toggle_like($1, 11)", [px]);   // u11 removes the carried like...
    await db.query("SELECT * FROM public.toggle_like($1, 11)", [px]);   // ...and likes again through the post route (now)
    await db.query("SELECT * FROM public.toggle_like($1, 15)", [px]);   // u15 never seed-liked: an ordinary like
    await db.query("COMMIT");
    assert.equal(await counter(px), 3);
    await db.query(M49_ROLLBACK);
    assert.deepEqual((await likeRows(px)).map((r) => r.user_id), [11, 15]);  // u12's carried like is gone; u11's own and u15's stay
    assert.equal(await n("SELECT count(*) FROM public.rora_post_likes WHERE created_at < '2026-06-01'"), 0);
    assert.equal(await counter(px), 2);
    assert.doesNotMatch((await one("SELECT obj_description('public.carry_seed_asset_likes_v1(uuid)'::regprocedure, 'pg_proc') d")).d, /migration_49_applied/);
    await db.query(M49);                                               // re-run after a rollback
    assert.deepEqual((await likeRows(px)).map((r) => r.user_id), [11, 12, 15]);
    await db.query(M49_VERIFY);
  });

  await step("migration 50: verify fails closed before the apply; applies once; verify passes; anon/authenticated 42501", async () => {
    const before = await settle(db.query(M50_VERIFY));
    assert.equal(before.ok, false);
    assert.match(before.message, /migration_50_verify_absent/);
    await db.query("ROLLBACK").catch(() => {});
    await db.query(M50);
    const again = await settle(db.query(M50));
    assert.equal(again.ok, false);
    assert.match(again.message, /migration_50_already_applied/);
    await db.query("ROLLBACK").catch(() => {});
    await db.query(M50_VERIFY);
    const assetId = await newAsset();
    for (const role of ["anon", "authenticated"]) {
      await db.query(`BEGIN; SET LOCAL ROLE ${role};`);
      const r = await settle(promoteWithLikes(db, assetId));
      await db.query("ROLLBACK");
      assert.equal(r.code, "42501", role);
    }
  });

  await step("779: a carry that raises inside the first use commits NOTHING; the retry makes the post and carries", async () => {
    const assetId = await newAsset();
    await seedEvent(assetId, 111, "like", "2026-03-01T00:00:00Z");
    const postsBefore = await n("SELECT count(*) FROM public.rora_posts");
    // A transient failure inside the carry (its account check raises), as the API sees a dropped database call.
    await db.query(`CREATE OR REPLACE FUNCTION public.account_is_hidden(p_user_id bigint) RETURNS boolean LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'proof transient failure' USING ERRCODE = '08006'; END $$`);
    await asApi(db);
    const failed = await settle(promoteWithLikes(db, assetId));
    await db.query("ROLLBACK");
    assert.equal(failed.ok, false);
    assert.equal(failed.code, "08006");
    assert.equal(await n("SELECT count(*) FROM public.rora_posts"), postsBefore, "no post");
    assert.equal((await one("SELECT promoted_post_id IS NULL g FROM public.verse_seed_assets WHERE id = $1", [assetId])).g, true, "no link");
    await db.query(LIVE.account_is_hidden.sql);                          // the database is back
    await asApi(db);
    const made = await promoteWithLikes(db, assetId);
    await db.query("COMMIT");
    assert.deepEqual([made.created, made.carried], [true, 1]);
    const postId = Number(made.post_id);
    assert.deepEqual(await likeRows(postId), [{ user_id: 11, at: "2026-03-01T00:00:00" }]);
    assert.equal(await counter(postId), 1);
    // A later explicit unlike stays: the existing post is answered with created=false and never carried again.
    await asApi(db);
    assert.equal((await db.query("SELECT * FROM public.toggle_like($1, 11)", [postId])).rows[0].liked, false);
    const later = await promoteWithLikes(db, assetId);
    await db.query("COMMIT");
    assert.deepEqual([Number(later.post_id), later.created, later.carried], [postId, false, 0]);
    assert.deepEqual(await likeRows(postId), []);
    assert.equal(await counter(postId), 0);
  });

  await step("two first uses through migration 50 make ONE post and carry ONCE (the second waits on the row lock)", async () => {
    const assetId = await newAsset();
    await seedEvent(assetId, 121, "like", "2026-03-02T00:00:00Z");
    await seedEvent(assetId, 131, "like", "2026-03-03T00:00:00Z");
    await asApi(a); await asApi(b);
    const first = await promoteWithLikes(a, assetId);
    assert.deepEqual([first.created, first.carried], [true, 2]);
    const bWaits = await waitingOn(b);
    const second = settle(promoteWithLikes(b, assetId));
    await bWaits();
    await a.query("COMMIT");
    const out = await second;
    await b.query("COMMIT");
    assert.equal(out.ok, true, out.message);
    assert.deepEqual([Number(out.r.post_id), out.r.created, out.r.carried], [Number(first.post_id), false, 0]);
    assert.equal(await n("SELECT count(*) FROM public.verse_seed_assets WHERE promoted_post_id = $1", [first.post_id]), 1);
    assert.deepEqual((await likeRows(first.post_id)).map((r) => r.user_id), [12, 13]);
    assert.equal(await counter(first.post_id), 2);
  });

  await step("rollback 48 drops both functions (rollback 49 first, which needs neither); verify 48 then fails closed", async () => {
    await db.query(M49_ROLLBACK);
    await db.query(M50_ROLLBACK);
    const gone = await settle(db.query(M50_VERIFY));
    assert.equal(gone.ok, false);
    assert.match(gone.message, /migration_50_verify_absent/);
    await db.query("ROLLBACK").catch(() => {});
    await db.query(M48_ROLLBACK);
    assert.equal((await one("SELECT to_regprocedure('public.ensure_post_like_v1(bigint, bigint)') IS NULL AND to_regprocedure('public.carry_seed_asset_likes_v1(uuid)') IS NULL g")).g, true);
    const after = await settle(db.query(M48_VERIFY));
    assert.equal(after.ok, false);
    await db.query("ROLLBACK").catch(() => {});
    await db.query(M49_ROLLBACK);                                       // runs without the functions
    await db.query(M48);
    await db.query(M48_VERIFY);
    await db.query(M50);
    await db.query(M50_VERIFY);
  });
} finally {
  for (const c of clients) await c.end().catch(() => {});
  await box.stop();
}
process.stdout.write(failures ? `\npexelsAsPosts.pgproof: ${failures} FAILED\n` : "\npexelsAsPosts.pgproof: all checks passed\n");
process.exitCode = failures ? 1 : 0;
