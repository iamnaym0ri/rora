// Migration 45 (round 2.2.6 S-04) on a disposable PostgreSQL 17: withhold_media_object_v1, the Cloudflare notice
// withhold. The tables it writes are migration 24's shapes (the object fence and its append-only events) and the
// durable CDN invalidation counter (enqueue_media_invalidation_v1). Synthetic rows only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.rollback.sql");
const box = await startDisposablePostgres("cloudflare-notice-withhold", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
let checks = 0;
const check = async (name, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${name}\n`); };
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
const refused = async (sql, args, pattern) => {
  let error; try { await db.query(sql, args); } catch (e) { error = e; }
  await db.query("ROLLBACK").catch(() => {}); assert.match(String(error?.message || ""), pattern);
};
const ACTOR = "cloudflare_notice:11111111-1111-4111-8111-111111111111";
const withhold = (key, sha = null, actor = ACTOR, bucket = "rora-media") => db.query("SELECT withhold_media_object_v1($1,$2,$3,$4) v", [bucket, key, sha, actor]).then((r) => r.rows[0].v);
try {
  await db.connect();
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE TABLE public.media_object_withholds (bucket text NOT NULL, object_key text NOT NULL,
      reason text NOT NULL DEFAULT 'known_content_match' CHECK (reason IN ('known_content_match')),
      content_sha256 text CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[a-f0-9]{64}$'),
      withheld_at timestamptz NOT NULL DEFAULT clock_timestamp(), released_at timestamptz, released_by text, release_note text,
      PRIMARY KEY (bucket, object_key),
      CONSTRAINT media_object_withholds_release_shape CHECK ((released_at IS NULL) = (released_by IS NULL) AND (released_at IS NULL) = (release_note IS NULL)));
    CREATE TABLE public.media_object_withhold_events (id bigserial PRIMARY KEY, bucket text NOT NULL, object_key text NOT NULL,
      event text NOT NULL CHECK (event IN ('withheld','released')), content_sha256 text CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[a-f0-9]{64}$'),
      actor text NOT NULL CHECK (length(btrim(actor)) BETWEEN 1 AND 120), note text CHECK (note IS NULL OR length(btrim(note)) BETWEEN 8 AND 300),
      at timestamptz NOT NULL DEFAULT clock_timestamp(), CONSTRAINT media_object_withhold_events_shape CHECK ((event = 'released') = (note IS NOT NULL)));
    CREATE FUNCTION public.media_object_withhold_events_append_only_v1() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'media_object_withhold_events is append-only' USING ERRCODE = '42501'; END $$;
    CREATE TRIGGER media_object_withhold_events_append_only BEFORE UPDATE OR DELETE ON public.media_object_withhold_events FOR EACH ROW EXECUTE FUNCTION public.media_object_withhold_events_append_only_v1();
    CREATE TABLE public.media_cache_invalidation (scope text PRIMARY KEY, generation bigint NOT NULL DEFAULT 0, updated_at timestamptz);
    INSERT INTO public.media_cache_invalidation (scope) VALUES ('media');
    CREATE FUNCTION public.enqueue_media_invalidation_v1() RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=public AS $$
      UPDATE media_cache_invalidation SET generation=generation+1, updated_at=clock_timestamp() WHERE scope='media' RETURNING generation $$;
    CREATE FUNCTION public.release_media_withhold_v1(p_bucket text, p_key text, p_note text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
    DECLARE n integer; BEGIN
      UPDATE public.media_object_withholds SET released_at = clock_timestamp(), released_by = current_user, release_note = btrim(p_note)
       WHERE bucket = p_bucket AND object_key = p_key AND released_at IS NULL;
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n = 1 THEN INSERT INTO public.media_object_withhold_events (bucket, object_key, event, actor, note) VALUES (p_bucket, p_key, 'released', current_user, btrim(p_note)); END IF;
      RETURN CASE WHEN n = 1 THEN 'released' ELSE 'not_withheld' END; END $$;
    ALTER TABLE public.media_object_withholds ENABLE ROW LEVEL SECURITY; ALTER TABLE public.media_object_withhold_events ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON public.media_object_withholds, public.media_object_withhold_events FROM PUBLIC, anon, authenticated, service_role;`);
  const generation = async () => Number((await one("SELECT generation FROM media_cache_invalidation")).generation);
  const events = async (key) => (await db.query("SELECT event, actor, content_sha256 FROM media_object_withhold_events WHERE object_key=$1 ORDER BY id", [key])).rows;

  await check("negative control: without migration 24's tables the migration refuses", async () => {
    await db.query("ALTER TABLE media_object_withhold_events RENAME TO events_away");
    await refused(migration, [], /migration_45_requires_migration_24/);
    await db.query("ALTER TABLE events_away RENAME TO media_object_withhold_events");
  });
  await check("applies; a notice withholds the object, records the event and enqueues the CDN invalidation", async () => {
    await db.query(migration);
    const before = await generation();
    assert.equal(await withhold("posts/77/a.png"), "withheld");
    const row = await one("SELECT * FROM media_object_withholds WHERE object_key='posts/77/a.png'");
    assert.equal(row.released_at, null); assert.equal(row.reason, "known_content_match");
    assert.deepEqual(await events("posts/77/a.png"), [{ event: "withheld", actor: ACTOR, content_sha256: null }]);
    assert.equal(await generation(), before + 1);
  });
  await check("a re-paste is idempotent: already_withheld, no second event, no second invalidation", async () => {
    const before = await generation();
    assert.equal(await withhold("posts/77/a.png", "a".repeat(64)), "already_withheld");
    assert.equal((await events("posts/77/a.png")).length, 1); assert.equal(await generation(), before);
  });
  await check("an object the operator released can be withheld again (a new notice), with the digest kept", async () => {
    assert.equal((await one("SELECT release_media_withhold_v1('rora-media','posts/77/a.png','fixture review released') v")).v, "released");
    assert.equal(await withhold("posts/77/a.png", "b".repeat(64)), "withheld");
    const row = await one("SELECT * FROM media_object_withholds WHERE object_key='posts/77/a.png'");
    assert.equal(row.released_at, null); assert.equal(row.release_note, null); assert.equal(row.content_sha256, "b".repeat(64));
    assert.deepEqual((await events("posts/77/a.png")).map((e) => e.event), ["withheld", "released", "withheld"]);
  });
  await check("refusals: the evidence bucket, an empty key, a bad digest, a malformed actor; nothing written", async () => {
    const before = (await one("SELECT count(*)::int n FROM media_object_withhold_events")).n;
    await refused("SELECT withhold_media_object_v1('child-safety-evidence','x.seal',NULL,$1)", [ACTOR], /media_withhold_target_invalid/);
    await refused("SELECT withhold_media_object_v1('rora-media','',NULL,$1)", [ACTOR], /media_withhold_target_invalid/);
    await refused("SELECT withhold_media_object_v1('rora-media','k','XYZ',$1)", [ACTOR], /media_withhold_digest_invalid/);
    await refused("SELECT withhold_media_object_v1('rora-media','k',NULL,'no actor shape')", [], /media_withhold_actor_invalid/);
    assert.equal((await one("SELECT count(*)::int n FROM media_object_withhold_events")).n, before);
  });
  await check("D-066-style runtime: service_role executes and the write lands; anon and authenticated cannot execute", async () => {
    for (const role of ["anon", "authenticated"]) assert.equal((await one("SELECT has_function_privilege($1,'withhold_media_object_v1(text,text,text,text)','EXECUTE') ok", [role])).ok, false);
    await db.query("BEGIN"); await db.query("SET LOCAL ROLE service_role");
    const v = (await one("SELECT withhold_media_object_v1('rora-media','posts/78/b.png',NULL,$1) v", [ACTOR])).v;
    await db.query("RESET ROLE");
    const n = (await one("SELECT count(*)::int n FROM media_object_withholds WHERE object_key='posts/78/b.png'")).n;
    await db.query("ROLLBACK");
    assert.equal(v, "withheld"); assert.equal(n, 1);
  });
  await check("rollback drops the function only; every withhold stays in force and every event stays", async () => {
    const kept = (await db.query("SELECT bucket, object_key, released_at FROM media_object_withholds ORDER BY 2")).rows;
    const evs = (await one("SELECT count(*)::int n FROM media_object_withhold_events")).n;
    await db.query(rollback);
    assert.equal((await one("SELECT count(*)::int n FROM pg_proc WHERE proname='withhold_media_object_v1'")).n, 0);
    assert.deepEqual((await db.query("SELECT bucket, object_key, released_at FROM media_object_withholds ORDER BY 2")).rows, kept);
    assert.equal((await one("SELECT count(*)::int n FROM media_object_withhold_events")).n, evs);
  });
  process.stdout.write(`${JSON.stringify({ pass: true, checks })}\n`);
} finally {
  await db.end().catch(() => {});
  await box.stop();
}
