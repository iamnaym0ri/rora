// PLATFORM-SWEEP 26 (release 2.2.2; iMac review R1 / PS-FUNC-API-728): a composer stage has exactly one consuming
// parent, decided atomically with the parent insert. Disposable PostgreSQL 17. The REAL migration 26 and its
// rollback, the REAL shared finalizer (finalize_media_upload_reference_v1, its live definition from
// 2026-09-13_protected_conversations.sql) and real stage rows, inserts and transactions; the reference extraction
// (media_reference_row_v1 / media_reference_keys_v1) and the storage object table are narrow doubles. Every parent
// write runs as service_role, the API's runtime identity (D-066).
//   node tests/composerStageConsumers.pgproof.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-01_26_composer_stage_consumers.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-01_26_composer_stage_consumers.rollback.sql");
// Migration 47 (round 2.2.7, PS-FUNC-WEB-492): the API's owner-scoped read of a stage's consuming parent.
const M47 = SQL("PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.sql");
const M47_VERIFY = SQL("PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.verify.sql");
const M47_ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.rollback.sql");
const finalizerSource = SQL("2026-09-13_protected_conversations.sql");
const FINALIZER = /CREATE OR REPLACE FUNCTION public\.finalize_media_upload_reference_v1\(\)[\s\S]*?END \$function\$;/.exec(finalizerSource)?.[0];
if (!FINALIZER) throw new Error("finalizer definition not found");
const ME = 30;
const COMPOSER = (kind = "verse_post") => `${kind}-media-v1:${"a".repeat(64)}:image`;

const box = await startDisposablePostgres("composer-stage", { image: "postgres:17" });
const clients = Array.from({ length: 3 }, () => new pg.Client({ connectionString: box.connectionString }));
const [db, a, b] = clients;
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const settle = (p) => p.then((r) => ({ ok: true, r }), (e) => ({ ok: false, code: e.code, message: e.message }));
const count = async (sql, params = []) => Number((await db.query(sql, params)).rows[0].n);
let seq = 0;
async function stage({ intent = COMPOSER(), status = "stored", expires = "now() + interval '1 day'" } = {}) {
  seq += 1;
  const key = `verse/anime/posts/${ME}/obj-${seq}.png`;
  const id = (await db.query(`INSERT INTO public.media_upload_stages (request_key, bucket, object_key, owner_user_id, authority, intended_use,
    intended_audience, sha256, size_bytes, mime_type, status, expires_at) VALUES ($1, 'rora-media', $2, $3, 'owned', $4, 'owner', $5, 100,
    'image/png', $6, ${expires}) RETURNING id`, [`k-${seq}`, key, ME, intent, "b".repeat(64), status])).rows[0].id;
  await db.query("INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('rora-media', $1, '{\"size\": 100}')", [key]);
  return { id, key, media: [{ bucket: "rora-media", objectKey: key }] };
}
async function begin(client) { await client.query("BEGIN; SET LOCAL ROLE service_role;"); }
const post = (client, media, caption = "[sweep-test] post") =>
  client.query("INSERT INTO public.rora_posts (user_id, media, caption) VALUES ($1, $2, $3) RETURNING id", [ME, JSON.stringify(media), caption]).then((r) => r.rows[0].id);
const message = (client, media, content = "[sweep-test] message") =>
  client.query("INSERT INTO public.verse_chat_messages (sender_user, media, content) VALUES ($1, $2, $3) RETURNING id", [ME, JSON.stringify(media), content]).then((r) => r.rows[0].id);
async function commitOne(fn) { await begin(a); try { const id = await fn(a); await a.query("COMMIT"); return id; } catch (e) { await a.query("ROLLBACK"); throw e; } }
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
/** Two creates that both resolved the same stored stage: a inserts first (open), b inserts and waits, a commits. */
async function race(firstInsert, secondInsert, { firstRollsBack = false } = {}) {
  await begin(a); await begin(b);
  const first = await settle(firstInsert(a));
  const bWaits = await waitingOn(b);
  const second = settle(secondInsert(b));
  await bWaits();
  await a.query(firstRollsBack ? "ROLLBACK" : "COMMIT");
  const out = await second;
  await b.query(out.ok ? "COMMIT" : "ROLLBACK");
  return { first, second: out };
}

try {
  for (const c of clients) await c.connect();
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE SCHEMA storage; CREATE TABLE storage.objects (bucket_id text, name text, metadata jsonb);
    CREATE TABLE public.media_upload_stages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_key text NOT NULL UNIQUE, object_id uuid,
      bucket text NOT NULL, object_key text NOT NULL, owner_user_id bigint NOT NULL, authority text NOT NULL, intended_use text NOT NULL,
      intended_audience text NOT NULL, sha256 text NOT NULL, size_bytes bigint NOT NULL, mime_type text NOT NULL,
      status text NOT NULL DEFAULT 'reserved', expires_at timestamptz NOT NULL, published_at timestamptz);
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id bigint NOT NULL, media jsonb, caption text, deleted boolean DEFAULT false);
    CREATE TABLE public.verse_chat_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_user bigint NOT NULL, media jsonb, content text);
    -- Narrow reference doubles: the row's owner, its active flag and its media keys.
    CREATE FUNCTION public.media_reference_row_v1(p_table text, r jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS
      $$ SELECT jsonb_build_object('active', NOT coalesce((r->>'deleted')::boolean, false), 'owner', coalesce(r->>'user_id', r->>'sender_user'),
         'media', coalesce(r->'media', '[]'::jsonb)) $$;
    CREATE FUNCTION public.media_reference_keys_v1(p_value jsonb) RETURNS TABLE(bucket text, object_key text) LANGUAGE sql IMMUTABLE AS
      $$ SELECT e->>'bucket', e->>'objectKey' FROM jsonb_array_elements(coalesce(p_value, '[]'::jsonb)) e $$;
    CREATE FUNCTION public.protected_representation_only_v1(p_table text, p_old jsonb, p_new jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
    ${FINALIZER}
    CREATE TRIGGER media_upload_finalize AFTER INSERT OR UPDATE ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION public.finalize_media_upload_reference_v1();
    CREATE TRIGGER media_upload_finalize AFTER INSERT OR UPDATE ON public.verse_chat_messages FOR EACH ROW EXECUTE FUNCTION public.finalize_media_upload_reference_v1();
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.rora_posts, public.verse_chat_messages TO service_role;
    GRANT USAGE ON SEQUENCE public.rora_posts_id_seq TO service_role;`);

  await step("negative control (before 26): two creates that resolved one stored composer stage BOTH commit (R1 reproduced)", async () => {
    const s = await stage();
    const { first, second } = await race((c) => post(c, s.media), (c) => post(c, s.media));
    assert.equal(first.ok, true); assert.equal(second.ok, true, second.message);
    assert.equal(await count("SELECT count(*) n FROM public.rora_posts WHERE media @> $1::jsonb", [JSON.stringify(s.media)]), 2);
    await db.query("TRUNCATE public.rora_posts");
  });

  await step("apply 26: the table (RLS on, no API role privilege), the definer function (no API EXECUTE), two AFTER INSERT OR UPDATE row triggers", async () => {
    await db.query(MIGRATION);
    assert.equal((await db.query("SELECT relrowsecurity r FROM pg_class WHERE oid = 'public.composer_stage_consumers'::regclass")).rows[0].r, true);
    for (const role of ["anon", "authenticated", "service_role"]) for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"])
      assert.equal((await db.query("SELECT has_table_privilege($1, 'public.composer_stage_consumers', $2) v", [role, priv])).rows[0].v, false, `${role} ${priv}`);
    const fn = (await db.query("SELECT prosecdef d, proconfig c FROM pg_proc WHERE proname = 'composer_stage_single_parent_v1'")).rows[0];
    assert.equal(fn.d, true); assert.ok(fn.c.some((c) => c.startsWith("search_path=")));
    for (const role of ["anon", "authenticated", "service_role"])
      assert.equal((await db.query("SELECT has_function_privilege($1, 'public.composer_stage_single_parent_v1()', 'EXECUTE') v", [role])).rows[0].v, false, role);
    const tg = (await db.query(`SELECT tgrelid::regclass::text t, tgtype::int ty, tgenabled e FROM pg_trigger WHERE tgname = 'composer_stage_single_parent' ORDER BY 1`)).rows;
    assert.deepEqual(tg.map((r) => [r.t, r.ty, r.e]), [["rora_posts", 21, "O"], ["verse_chat_messages", 21, "O"]]);
  });

  await step("R1 fixed: of two racing creates on one stage, the first commits and the second is refused media_upload_already_used (nothing of it written)", async () => {
    const s = await stage();
    const { first, second } = await race((c) => post(c, s.media, "[sweep-test] A"), (c) => post(c, s.media, "[sweep-test] B"));
    assert.equal(first.ok, true);
    assert.equal(second.ok, false); assert.equal(second.code, "P0001"); assert.match(second.message, /media_upload_already_used/);
    assert.equal(await count("SELECT count(*) n FROM public.rora_posts WHERE media @> $1::jsonb", [JSON.stringify(s.media)]), 1);
    const holder = (await db.query("SELECT parent_table t, parent_id p FROM public.composer_stage_consumers WHERE stage_id = $1", [s.id])).rows;
    assert.deepEqual(holder, [{ t: "rora_posts", p: String(first.r) }]);
    assert.equal((await db.query("SELECT status FROM public.media_upload_stages WHERE id = $1", [s.id])).rows[0].status, "published");
  });

  await step("a later (non-racing) second parent is refused too, including an unkeyed create and another table", async () => {
    const s = await stage();
    await commitOne((c) => post(c, s.media));
    assert.match((await settle(commitOne((c) => post(c, s.media)))).message, /media_upload_already_used/);
    assert.match((await settle(commitOne((c) => message(c, s.media)))).message, /media_upload_already_used/);
    assert.equal(await count("SELECT count(*) n FROM public.verse_chat_messages WHERE media @> $1::jsonb", [JSON.stringify(s.media)]), 0);
  });

  await step("the first create rolls back: the stage stays stored and the racing second create becomes its one consumer", async () => {
    const s = await stage();
    const { first, second } = await race((c) => post(c, s.media, "[sweep-test] failed"), (c) => post(c, s.media, "[sweep-test] retry"), { firstRollsBack: true });
    assert.equal(first.ok, true); assert.equal(second.ok, true, second.message);
    const holder = (await db.query("SELECT parent_id p FROM public.composer_stage_consumers WHERE stage_id = $1", [s.id])).rows;
    assert.deepEqual(holder, [{ p: String(second.r) }]);
    assert.equal(await count("SELECT count(*) n FROM public.rora_posts WHERE caption = '[sweep-test] failed'"), 0);
  });

  await step("a failed insert (sequential) leaves nothing behind: a retry consumes the stage", async () => {
    const s = await stage();
    await begin(a); await post(a, s.media); await a.query("ROLLBACK");
    assert.equal(await count("SELECT count(*) n FROM public.composer_stage_consumers WHERE stage_id = $1", [s.id]), 0);
    assert.equal((await db.query("SELECT status FROM public.media_upload_stages WHERE id = $1", [s.id])).rows[0].status, "stored");
    assert.ok(await commitOne((c) => post(c, s.media)));
  });

  await step("the same parent passes: an edit of its caption and a re-save of the same media", async () => {
    const s = await stage();
    const id = await commitOne((c) => post(c, s.media));
    await commitOne((c) => c.query("UPDATE public.rora_posts SET caption = '[sweep-test] edited' WHERE id = $1", [id]));
    await commitOne((c) => c.query("UPDATE public.rora_posts SET media = $2 WHERE id = $1", [id, JSON.stringify(s.media)]));
    assert.equal(await count("SELECT count(*) n FROM public.composer_stage_consumers WHERE stage_id = $1", [s.id]), 1);
  });

  await step("room replacement: a replacement with its own stage commits; one reusing the original's stage is refused", async () => {
    const original = await stage({ intent: COMPOSER("verse_room") });
    const own = await stage({ intent: COMPOSER("verse_room") });
    await commitOne((c) => message(c, original.media, "[sweep-test] original"));
    assert.ok(await commitOne((c) => message(c, own.media, "[sweep-test] replacement")));
    assert.match((await settle(commitOne((c) => message(c, original.media, "[sweep-test] replacement 2")))).message, /media_upload_already_used/);
  });

  await step("unchanged scope: a multipart upload stage or a forward's server copy may be referenced by two parents (shared finalizer untouched)", async () => {
    for (const intent of ["verse/anime/posts/30", "main-attachment-v1:" + "c".repeat(64) + ":image"]) {
      const s = await stage({ intent });
      await commitOne((c) => post(c, s.media));
      assert.ok(await commitOne((c) => post(c, s.media)));
      assert.equal(await count("SELECT count(*) n FROM public.composer_stage_consumers WHERE stage_id = $1", [s.id]), 0);
    }
  });

  await step("the shared finalizer still refuses an expired stage first (no consumption recorded)", async () => {
    const s = await stage({ expires: "now() - interval '1 minute'" });
    assert.match((await settle(commitOne((c) => post(c, s.media)))).message, /media_upload_not_ready/);
    assert.equal(await count("SELECT count(*) n FROM public.composer_stage_consumers WHERE stage_id = $1", [s.id]), 0);
  });

  await step("D-066: service_role (the API) writes parents and the guard records consumption through its definer; no API role reads the table", async () => {
    assert.ok(await count("SELECT count(*) n FROM public.composer_stage_consumers") > 0);
    for (const role of ["anon", "authenticated", "service_role"]) {
      await db.query(`BEGIN; SET LOCAL ROLE ${role};`);
      const r = await settle(db.query("SELECT 1 FROM public.composer_stage_consumers LIMIT 0"));
      await db.query("ROLLBACK");
      assert.equal(r.code, "42501", role);
    }
  });

  await step("the stage's deletion cascades its consumption row", async () => {
    const s = await stage();
    const id = await commitOne((c) => post(c, s.media));
    await db.query("DELETE FROM public.rora_posts WHERE id = $1", [id]);
    await db.query("DELETE FROM public.media_upload_stages WHERE id = $1", [s.id]);
    assert.equal(await count("SELECT count(*) n FROM public.composer_stage_consumers WHERE stage_id = $1", [s.id]), 0);
  });

  // ── migration 47 (PS-FUNC-WEB-492) ──────────────────────────────────────────────────────────────────────────
  const requestKey = async (stageId) => (await db.query("SELECT request_key k FROM public.media_upload_stages WHERE id = $1", [stageId])).rows[0].k;
  const verify47 = async () => {
    const notices = []; const listen = (n) => notices.push(n.message); db.on("notice", listen);
    try { await db.query(M47_VERIFY); return notices.includes("migration_47_verify_passed") ? "passed" : notices.join("; "); }
    catch (e) { await db.query("ROLLBACK").catch(() => {}); return e.message; }
    finally { db.removeListener("notice", listen); }
  };
  const consumerRead = async (role, owner, keys) => {
    await db.query(`BEGIN; SET LOCAL ROLE ${role};`);
    try { return await settle(db.query("SELECT request_key, parent_table, parent_id FROM public.composer_stage_consumer_v1($1, $2) ORDER BY 1", [owner, keys])); }
    finally { await db.query("ROLLBACK"); }
  };

  await step("47 applies (one STABLE definer read, EXECUTE for service_role only), its verify passes, a second apply refuses", async () => {
    await db.query(M47);
    assert.equal(await verify47(), "passed");
    const again = await settle(db.query(M47));
    await db.query("ROLLBACK").catch(() => {});
    assert.match(again.message, /migration_47_already_applied/);
    for (const [role, expected] of [["anon", false], ["authenticated", false], ["service_role", true]])
      assert.equal((await db.query("SELECT has_function_privilege($1, 'public.composer_stage_consumer_v1(bigint, text[])', 'EXECUTE') v", [role])).rows[0].v, expected, role);
    assert.equal((await db.query("SELECT has_table_privilege('service_role', 'public.composer_stage_consumers', 'SELECT') v")).rows[0].v, false);
  });

  await step("47 D-066: service_role (the API) reads the ONE consuming post of its owner's stages, the same post for every file; an unconsumed stage has no row", async () => {
    const s1 = await stage(), s2 = await stage(), idle = await stage();
    const id = await commitOne((c) => post(c, [...s1.media, ...s2.media]));
    const keys = [await requestKey(s1.id), await requestKey(s2.id), await requestKey(idle.id)];
    const out = await consumerRead("service_role", ME, keys);
    assert.equal(out.ok, true, out.message);
    assert.deepEqual(out.r.rows.map((r) => [r.request_key, r.parent_table, r.parent_id]).sort(),
      [[keys[0], "rora_posts", String(id)], [keys[1], "rora_posts", String(id)]].sort());
  });

  await step("47 owner-scoped and bounded: another owner, a NULL or non-positive owner, no keys, NULL keys or more than 6 keys read nothing; anon and authenticated are refused", async () => {
    const s = await stage();
    await commitOne((c) => post(c, s.media));
    const key = await requestKey(s.id);
    assert.equal((await consumerRead("service_role", ME, [key])).r.rows.length, 1);
    for (const [owner, keys] of [[31, [key]], [null, [key]], [0, [key]], [-30, [key]], [ME, []], [ME, null], [ME, [key, "a", "b", "c", "d", "e", "f"]]]) {
      const out = await consumerRead("service_role", owner, keys);
      assert.equal(out.ok, true, out.message);
      assert.equal(out.r.rows.length, 0, JSON.stringify([owner, keys?.length]));
    }
    for (const role of ["anon", "authenticated"]) assert.equal((await consumerRead(role, ME, [key])).code, "42501", role);
  });

  await step("47 verify fails closed: PUBLIC EXECUTE, EXECUTE revoked from service_role, or a RESET search_path is refused; restored passes", async () => {
    const fn = "public.composer_stage_consumer_v1(bigint, text[])";
    await db.query(`GRANT EXECUTE ON FUNCTION ${fn} TO PUBLIC`);
    assert.match(await verify47(), /^migration_47_verify_execute$/);
    await db.query(`REVOKE EXECUTE ON FUNCTION ${fn} FROM PUBLIC`);
    await db.query(`REVOKE EXECUTE ON FUNCTION ${fn} FROM service_role`);
    assert.match(await verify47(), /^migration_47_verify_execute$/);
    await db.query(`GRANT EXECUTE ON FUNCTION ${fn} TO service_role`);
    await db.query(`ALTER FUNCTION ${fn} RESET search_path`);
    assert.match(await verify47(), /^migration_47_verify_function/);
    await db.query(`ALTER FUNCTION ${fn} SET search_path TO 'pg_catalog', 'public'`);
    assert.equal(await verify47(), "passed");
  });

  await step("47 rollback drops only the function (every consumer row stays); verify then refuses; re-apply passes; rolled back again for 26's steps", async () => {
    const before = await count("SELECT count(*) n FROM public.composer_stage_consumers");
    await db.query(M47_ROLLBACK);
    assert.equal((await db.query("SELECT to_regprocedure('public.composer_stage_consumer_v1(bigint, text[])') f")).rows[0].f, null);
    assert.equal(await count("SELECT count(*) n FROM public.composer_stage_consumers"), before);
    assert.match(await verify47(), /^migration_47_verify_function \(absent\)$/);
    await db.query(M47);
    assert.equal(await verify47(), "passed");
    await db.query(M47_ROLLBACK);
  });

  await step("rollback, lock-first: it waits for a consumption in flight, then keeps the table because it holds rows (guard removed)", async () => {
    const s = await stage();
    await begin(a); await post(a, s.media);
    const rbWaits = await waitingOn(b);
    const rb = settle(b.query(ROLLBACK));
    await rbWaits();
    await a.query("COMMIT");
    const out = await rb;
    assert.equal(out.ok, true, out.message);
    assert.equal((await db.query("SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'composer_stage_single_parent'")).rows[0].n, 0);
    assert.equal((await db.query("SELECT to_regprocedure('public.composer_stage_single_parent_v1()') IS NULL g")).rows[0].g, true);
    assert.equal((await db.query("SELECT to_regclass('public.composer_stage_consumers') IS NOT NULL k")).rows[0].k, true);
    assert.ok(await count("SELECT count(*) n FROM public.composer_stage_consumers WHERE stage_id = $1", [s.id]) === 1);
  });

  await step("forward again over the kept table, then an empty rollback drops it; a second rollback refuses; forward works again", async () => {
    await db.query(MIGRATION);
    assert.equal((await db.query("SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'composer_stage_single_parent'")).rows[0].n, 2);
    await db.query("DELETE FROM public.composer_stage_consumers");
    await db.query(ROLLBACK);
    assert.equal((await db.query("SELECT to_regclass('public.composer_stage_consumers') IS NULL g")).rows[0].g, true);
    assert.equal((await settle(db.query(ROLLBACK))).ok, false);
    await db.query("ROLLBACK").catch(() => {});
    await db.query(MIGRATION);
    assert.equal((await db.query("SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'composer_stage_single_parent'")).rows[0].n, 2);
    assert.equal((await settle(db.query(MIGRATION))).ok, false, "a double apply refuses");
    await db.query("ROLLBACK").catch(() => {});
  });
} finally {
  for (const c of clients) await c.end().catch(() => {});
  await box.stop();
}
process.stdout.write(failures ? `\ncomposerStageConsumers.pgproof: ${failures} FAILED\n` : "\ncomposerStageConsumers.pgproof: all checks passed\n");
process.exitCode = failures ? 1 : 0;
