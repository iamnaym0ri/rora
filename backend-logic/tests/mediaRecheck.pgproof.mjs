// PLATFORM-SWEEP migration 24 (release 2.2, CS-6 item 5): the rolling re-check of stored media on a disposable
// postgres:17 with the EXACT migration and rollback files. The API's calls run as service_role; the switch as the
// database owner (the grant session). Stand-ins for the prerequisite tables carry the real column names. No
// production connection, no media bytes, no matcher.
//
//   node tests/mediaRecheck.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-01_24_media_recheck.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-01_24_media_recheck.rollback.sql");
const UNLOCKED_ROLLBACK = ROLLBACK.replace(/^LOCK TABLE [^;]*;/m, "-- (negative control: no lock)");
if (UNLOCKED_ROLLBACK === ROLLBACK || /IN ACCESS EXCLUSIVE MODE/.test(UNLOCKED_ROLLBACK)) throw new Error("negative control: the LOCK statement was not removed");
const BUCKETS = ["rora-media", "rora-resource-private"];

const box = await startDisposablePostgres("media-recheck", { image: "postgres:17" });
const clients = Array.from({ length: 3 }, () => new pg.Client({ connectionString: box.connectionString }));
const [db, a, b] = clients;
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const settle = (p) => p.then((r) => ({ ok: true, r }), (e) => ({ ok: false, code: e.code, message: e.message }));
async function as(client, role, sql, params = []) {
  await client.query(`BEGIN; SET LOCAL ROLE ${role};`);
  try { const r = await client.query(sql, params); await client.query("COMMIT"); return r; }
  catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; }
}
const tick = (client = a, worker = "api-1", buckets = BUCKETS) =>
  as(client, "service_role", "SELECT public.media_recheck_tick_v1($1::text[], $2) AS t", [buckets, worker]).then((r) => r.rows[0].t);
const finish = (key, outcome, cycle, worker = "api-1", bucket = "rora-media", client = a) =>
  as(client, "service_role", "SELECT public.finish_media_recheck_v1($1, $2, $3, $4, $5) AS r", [bucket, key, worker, cycle, outcome]).then((r) => r.rows[0].r);
const request = (key, bucket = "rora-media") =>
  as(a, "service_role", "SELECT public.request_media_recheck_v1($1, $2) AS r", [bucket, key]).then((r) => r.rows[0].r);
const status = () => as(a, "service_role", "SELECT public.media_recheck_status_v1() AS s").then((r) => r.rows[0].s);
const setMode = (mode, note = "owner grant 2.2 fixture note", extra = "") => db.query(`SELECT public.set_media_recheck_mode_v1($1, $2${extra}) AS r`, [mode, note]);
const object = (key, { bucket = "rora-media", age = "1 day", mime = "image/jpeg" } = {}) =>
  db.query("INSERT INTO storage.objects (bucket_id, name, created_at, metadata) VALUES ($1, $2, now() - $3::interval, $4)", [bucket, key, age, { mimetype: mime, size: 10 }]);
const ref = (key, table, owner, { active = true, id = key } = {}) =>
  db.query("INSERT INTO public.media_storage_references (bucket, object_key, source_table, source_id, owner_user_id, active) VALUES ('rora-media', $1, $2, $3, $4, $5)", [key, table, id, owner, active]);

try {
  for (const c of clients) await c.connect();
  await db.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE SCHEMA storage;
    CREATE TABLE storage.objects (id uuid DEFAULT gen_random_uuid(), bucket_id text NOT NULL, name text NOT NULL, created_at timestamptz DEFAULT now(), metadata jsonb, PRIMARY KEY (bucket_id, name));
    CREATE TABLE public.owned_media_objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket text NOT NULL, object_key text NOT NULL, owner_user_id bigint, deleted_at timestamptz, UNIQUE (bucket, object_key));
    CREATE TABLE public.media_storage_references (bucket text NOT NULL, object_key text NOT NULL, source_table text NOT NULL, source_id text NOT NULL, owner_user_id bigint, scope_id text, active boolean NOT NULL DEFAULT true, PRIMARY KEY (bucket, object_key, source_table, source_id));
    CREATE TABLE public.media_storage_fences (bucket text NOT NULL, object_key text NOT NULL, state text NOT NULL DEFAULT 'live', PRIMARY KEY (bucket, object_key));
    CREATE TABLE public.child_safety_preserved_media (case_reference text, bucket text, object_key text, preserved_at timestamptz DEFAULT now(), preserve_until timestamptz);
    CREATE TABLE public.media_invalidation_fixture (n integer NOT NULL); INSERT INTO public.media_invalidation_fixture VALUES (0);
    CREATE FUNCTION public.enqueue_media_invalidation_v1() RETURNS void LANGUAGE sql AS $$ UPDATE public.media_invalidation_fixture SET n = n + 1 $$;`);
  // The stored media: priorities, exclusions, owners and buckets the inventory must tell apart.
  await object("profile.jpg", { age: "90 days" }); await ref("profile.jpg", "user_profiles", 30);
  await db.query("INSERT INTO public.owned_media_objects (bucket, object_key, owner_user_id) VALUES ('rora-media', 'profile.jpg', 30)");
  await object("dm-recent.jpg", { age: "2 days" }); await ref("dm-recent.jpg", "main_messages", 28);
  await object("dm-old.jpg", { age: "60 days" }); await ref("dm-old.jpg", "main_messages", 28);
  await object("unreferenced.pdf", { age: "1 day", mime: "application/pdf" });
  await object("shared.jpg", { age: "3 days" }); await ref("shared.jpg", "rora_posts", 30, { id: "p1" }); await ref("shared.jpg", "rora_posts", 28, { id: "p2" });
  await object("removing.jpg"); await db.query("INSERT INTO public.media_storage_fences VALUES ('rora-media', 'removing.jpg', 'removing')");
  await object("deleted-record.jpg"); await db.query("INSERT INTO public.owned_media_objects (bucket, object_key, owner_user_id, deleted_at) VALUES ('rora-media', 'deleted-record.jpg', 30, now())");
  await object("deleted-post.jpg"); await ref("deleted-post.jpg", "rora_posts", 30, { active: false });
  await object("held.jpg"); await db.query("INSERT INTO public.child_safety_preserved_media (case_reference, bucket, object_key, preserve_until) VALUES ('CS-1', 'rora-media', 'held.jpg', now() + interval '1 year')");
  await object("hold-lapsed.jpg", { age: "200 days" }); await db.query("INSERT INTO public.child_safety_preserved_media (case_reference, bucket, object_key, preserve_until) VALUES ('CS-0', 'rora-media', 'hold-lapsed.jpg', now() - interval '1 day')");
  await object("resource.png", { bucket: "rora-resource-private", age: "5 days", mime: "image/png" });
  await object("evidence.seal", { bucket: "child-safety-evidence" });
  await object("other-bucket.jpg", { bucket: "not-a-media-bucket" });
  await object("folder/.emptyFolderPlaceholder");

  await step("apply: RLS tables no API role can read or write, API functions to service_role only, the switch to no API role; D-066 shape: service_role reads the status (off)", async () => {
    await db.query(MIGRATION);
    for (const t of ["media_recheck_control", "media_recheck_mode_log", "media_recheck_items", "media_object_withholds", "media_object_withhold_events"]) {
      assert.equal((await db.query("SELECT relrowsecurity r FROM pg_class WHERE oid = $1::regclass", [`public.${t}`])).rows[0].r, true, t);
      for (const role of ["service_role", "anon", "authenticated"]) for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        assert.equal((await db.query("SELECT has_table_privilege($1, $2, $3) v", [role, `public.${t}`, priv])).rows[0].v, false, `${role} ${priv} ${t}`);
      }
    }
    const fn = async (role, sig) => (await db.query("SELECT has_function_privilege($1, $2, 'EXECUTE') v", [role, sig])).rows[0].v;
    for (const sig of ["public.media_recheck_tick_v1(text[], text)", "public.finish_media_recheck_v1(text, text, text, integer, text, text)", "public.request_media_recheck_v1(text, text)", "public.media_recheck_status_v1()", "public.media_object_withholds_v1()"]) {
      assert.deepEqual([await fn("service_role", sig), await fn("anon", sig), await fn("authenticated", sig)], [true, false, false], sig);
    }
    for (const OWNER_ONLY of ["public.set_media_recheck_mode_v1(text, text, integer, interval)", "public.release_media_withhold_v1(text, text, text)"]) {
      assert.deepEqual([await fn("service_role", OWNER_ONLY), await fn("anon", OWNER_ONLY), await fn("authenticated", OWNER_ONLY)], [false, false, false], OWNER_ONLY);
    }
    const s = await status();
    assert.equal(s.mode, "off"); assert.equal(s.cycle, 0); assert.equal(Number(s.inventory), 0);
  });

  await step("OFF does nothing: a tick returns {mode:'off'}, adds no inventory and claims nothing; on-view is 'off'; the API role cannot flip the switch or write the control row", async () => {
    assert.deepEqual(await tick(), { mode: "off" });
    assert.equal(Number((await db.query("SELECT count(*) n FROM public.media_recheck_items")).rows[0].n), 0);
    assert.equal(await request("profile.jpg"), "off");
    assert.equal((await settle(as(a, "service_role", "SELECT public.set_media_recheck_mode_v1('on', 'api tries to switch on')"))).code, "42501");
    assert.equal((await settle(as(a, "service_role", "UPDATE public.media_recheck_control SET mode = 'on'"))).code, "42501");
    assert.equal((await db.query("SELECT mode FROM public.media_recheck_control")).rows[0].mode, "off");
  });

  await step("the switch (database owner): a note of 8..300 characters and a valid mode are required; each change is logged with the database user", async () => {
    assert.equal((await settle(setMode("on", "short"))).code, "22023");
    assert.equal((await settle(setMode("maybe"))).code, "22023");
    const on = (await setMode("on", "owner grant 2.2: first full pass approved, covers PS-U.05", ", 20")).rows[0].r;
    assert.deepEqual([on.mode, on.cycle, on.batchSize], ["on", 0, 20]);
    const log = (await db.query("SELECT mode, note, db_user FROM public.media_recheck_mode_log")).rows;
    assert.equal(log.length, 1); assert.equal(log[0].mode, "on"); assert.equal(log[0].db_user, "postgres");
  });

  let first;
  await step("first tick ON starts cycle 1, inventories only the API's media buckets, and claims in priority order (others can see > recent messages > older > unreferenced; newest first)", async () => {
    first = await tick();
    assert.equal(first.mode, "on"); assert.equal(first.cycle, 1);
    const keys = (await db.query("SELECT bucket || ':' || object_key k FROM public.media_recheck_items ORDER BY 1")).rows.map((r) => r.k);
    assert.ok(!keys.some((k) => k.startsWith("child-safety-evidence:") || k.startsWith("not-a-media-bucket:") || k.endsWith(".emptyFolderPlaceholder")), keys.join(","));
    assert.equal(keys.length, 11);
    assert.deepEqual(first.items.map((i) => i.objectKey), ["shared.jpg", "profile.jpg", "dm-recent.jpg", "dm-old.jpg", "unreferenced.pdf", "resource.png", "hold-lapsed.jpg"]);
  });

  await step("deleted and legally held media are excluded for the cycle and never handed out; a lapsed hold is not an exclusion", async () => {
    const rows = Object.fromEntries((await db.query("SELECT object_key, outcome, claimed_by FROM public.media_recheck_items")).rows.map((r) => [r.object_key, r]));
    for (const k of ["removing.jpg", "deleted-record.jpg", "deleted-post.jpg", "held.jpg"]) {
      assert.equal(rows[k].outcome, "excluded", k); assert.equal(rows[k].claimed_by, null, k);
    }
    assert.equal(rows["hold-lapsed.jpg"].claimed_by, "api-1");
  });

  await step("each claimed item carries location, mime, cycle and the owner: the object record's owner, else the only reference owner, else none (never a guess)", async () => {
    const by = Object.fromEntries(first.items.map((i) => [i.objectKey, i]));
    assert.equal(by["profile.jpg"].ownerUserId, 30);
    assert.equal(by["dm-recent.jpg"].ownerUserId, 28);
    assert.equal(by["shared.jpg"].ownerUserId, null);
    assert.equal(by["unreferenced.pdf"].mime, "application/pdf");
    assert.equal(by["profile.jpg"].surface, "user_profiles");
    assert.deepEqual(Object.keys(by["profile.jpg"]).sort(), ["attempt", "bucket", "cycle", "mime", "objectKey", "ownerUserId", "size", "surface", "viewed"]);
  });

  await step("finish: only the claiming worker records it ('stale' otherwise); held backs off; a match is never claimed again; clear completes the item", async () => {
    assert.equal(await finish("profile.jpg", "clear", 1, "api-2"), "stale");
    assert.equal(await finish("profile.jpg", "clear", 1), "recorded");
    assert.equal(await finish("profile.jpg", "clear", 1), "stale");
    assert.equal(await finish("dm-old.jpg", "match", 1), "recorded");
    assert.equal(await finish("dm-recent.jpg", "held", 1), "recorded");
    const held = (await db.query("SELECT next_attempt_at > now() + interval '4 minutes' later, claimed_by FROM public.media_recheck_items WHERE object_key = 'dm-recent.jpg'")).rows[0];
    assert.deepEqual(held, { later: true, claimed_by: null });
    assert.equal((await settle(finish("x", "maybe", 1))).code, "22023");
    for (const k of ["shared.jpg", "unreferenced.pdf", "hold-lapsed.jpg"]) assert.equal(await finish(k, "clear", 1), "recorded");
    assert.equal(await finish("resource.png", "refused", 1, "api-1", "rora-resource-private"), "recorded");
    const again = await tick();
    assert.deepEqual(again.items.map((i) => i.objectKey), [], "nothing due: the held one waits, the match is done");
  });

  await step("THE OBJECT FENCE: a match withholds the object in the same call (with its digest) and enqueues the CDN invalidation; the API reads only the active list; only the database owner releases it, with a note, and the record stays", async () => {
    const invalidations = async () => Number((await db.query("SELECT n FROM public.media_invalidation_fixture")).rows[0].n);
    let row = (await db.query("SELECT content_sha256, released_at FROM public.media_object_withholds WHERE object_key = 'dm-old.jpg'")).rows[0];
    assert.ok(row, "the match of dm-old.jpg withheld it"); assert.equal(row.released_at, null);
    assert.equal(await invalidations(), 1);
    // Review R1: ONE scalar envelope, complete and counted in the same snapshot.
    const list = async () => {
      const e = (await as(a, "service_role", "SELECT public.media_object_withholds_v1() AS e")).rows[0].e;
      assert.equal(e.contract, "media-withholds-v1"); assert.equal(e.complete, true); assert.equal(e.items.length, e.count);
      return e.items.map(([, key]) => key);
    };
    assert.deepEqual(await list(), ["dm-old.jpg"]);
    for (const k of ["profile.jpg", "shared.jpg", "unreferenced.pdf", "hold-lapsed.jpg", "dm-recent.jpg"]) assert.ok(!(await list()).includes(k), `${k}: a clear/held outcome withholds nothing`);
    assert.equal((await settle(as(a, "service_role", "SELECT * FROM public.media_object_withholds"))).code, "42501");
    assert.equal((await settle(as(a, "service_role", "SELECT public.release_media_withhold_v1('rora-media', 'dm-old.jpg', 'api tries to release')"))).code, "42501");
    assert.equal((await settle(db.query("SELECT public.release_media_withhold_v1('rora-media', 'dm-old.jpg', 'short')"))).code, "22023");
    assert.equal((await db.query("SELECT public.release_media_withhold_v1('rora-media', 'dm-old.jpg', 'operator reviewed: fixture release') r")).rows[0].r, "released");
    assert.deepEqual(await list(), []);
    assert.equal((await db.query("SELECT public.release_media_withhold_v1('rora-media', 'dm-old.jpg', 'operator reviewed: fixture release') r")).rows[0].r, "not_withheld");
    row = (await db.query("SELECT released_by, release_note FROM public.media_object_withholds WHERE object_key = 'dm-old.jpg'")).rows[0];
    assert.deepEqual(row, { released_by: "postgres", release_note: "operator reviewed: fixture release" });
    // A digest is recorded with the match, and a later match re-withholds a released object.
    await db.query("UPDATE public.media_recheck_items SET claimed_at = now(), claimed_by = 'api-1', checked_cycle = 0, outcome = NULL WHERE object_key = 'dm-old.jpg'");
    const digest = "b".repeat(64);
    assert.equal(await as(a, "service_role", "SELECT public.finish_media_recheck_v1('rora-media', 'dm-old.jpg', 'api-1', 1, 'match', $1) r", [digest]).then((r) => r.rows[0].r), "recorded");
    row = (await db.query("SELECT content_sha256, released_at, released_by FROM public.media_object_withholds WHERE object_key = 'dm-old.jpg'")).rows[0];
    assert.deepEqual(row, { content_sha256: digest, released_at: null, released_by: null });
    assert.deepEqual(await list(), ["dm-old.jpg"]);
    assert.equal(await invalidations(), 2);
    assert.equal((await settle(as(a, "service_role", "SELECT public.finish_media_recheck_v1('rora-media', 'x', 'api-1', 1, 'match', 'not-a-digest')"))).code, "22023");
  });

  await step("review R5: every withhold and release is an append-only event; two complete cycles keep both histories; no API role can read or rewrite them", async () => {
    // dm-old.jpg so far: withheld (match), released, withheld again (the step above). Release it again: a second full cycle.
    assert.equal((await db.query("SELECT public.release_media_withhold_v1('rora-media', 'dm-old.jpg', 'operator reviewed: second fixture release') r")).rows[0].r, "released");
    const events = (await db.query("SELECT event, content_sha256, actor, note FROM public.media_object_withhold_events WHERE object_key = 'dm-old.jpg' ORDER BY id")).rows;
    assert.deepEqual(events.map((e) => e.event), ["withheld", "released", "withheld", "released"]);
    assert.deepEqual(events.map((e) => e.actor), ["recheck:api-1", "postgres", "recheck:api-1", "postgres"]);
    assert.deepEqual(events.map((e) => e.note), [null, "operator reviewed: fixture release", null, "operator reviewed: second fixture release"]);
    assert.equal(events[2].content_sha256, "b".repeat(64));
    for (const sql of ["UPDATE public.media_object_withhold_events SET note = 'rewritten history' WHERE event = 'released'", "DELETE FROM public.media_object_withhold_events"]) {
      const owner = await settle(db.query(sql)); await db.query("ROLLBACK").catch(() => {});
      assert.equal(owner.ok, false); assert.equal(owner.code, "42501"); assert.match(owner.message, /append-only/);
    }
    for (const sql of ["SELECT * FROM public.media_object_withhold_events", "INSERT INTO public.media_object_withhold_events (bucket, object_key, event, actor) VALUES ('b', 'k', 'withheld', 'x')"]) {
      assert.equal((await settle(as(a, "service_role", sql))).code, "42501", sql);
    }
    assert.equal(Number((await db.query("SELECT count(*) n FROM public.media_object_withhold_events")).rows[0].n), 4, "the history is intact");
    // re-withhold for the steps that follow (the object stays a match)
    await db.query("UPDATE public.media_recheck_items SET claimed_at = now(), claimed_by = 'api-1', checked_cycle = 0, outcome = NULL WHERE object_key = 'dm-old.jpg'");
    await as(a, "service_role", "SELECT public.finish_media_recheck_v1('rora-media', 'dm-old.jpg', 'api-1', 1, 'match', $1)", ["b".repeat(64)]);
  });

  await step("review R1: over 10,000 active withholds the envelope says complete:false with no items (the API then refuses), never a partial list", async () => {
    await db.query("INSERT INTO public.media_object_withholds (bucket, object_key) SELECT 'rora-media', 'cap-' || g FROM generate_series(1, 10001) g");
    const e = (await as(a, "service_role", "SELECT public.media_object_withholds_v1() AS e")).rows[0].e;
    assert.deepEqual([e.complete, e.count, e.items.length], [false, 10002, 0]);
    await db.query("DELETE FROM public.media_object_withholds WHERE object_key LIKE 'cap-%'");
    const back = (await as(a, "service_role", "SELECT public.media_object_withholds_v1() AS e")).rows[0].e;
    assert.deepEqual([back.complete, back.count], [true, 1]);
  });

  await step("cycle: completes when nothing is due, rests for the minimum interval, then cycle 2 re-checks everything except a match", async () => {
    await db.query("UPDATE public.media_recheck_items SET next_attempt_at = now() WHERE object_key = 'dm-recent.jpg'");
    const t = await tick();
    assert.deepEqual(t.items.map((i) => i.objectKey), ["dm-recent.jpg"]);
    assert.equal(await finish("dm-recent.jpg", "clear", 1), "recorded");
    await tick();
    assert.ok((await status()).cycleCompletedAt, "cycle 1 completed");
    const resting = await tick();
    assert.equal(resting.cycle, 1); assert.deepEqual(resting.items, []);
    await db.query("UPDATE public.media_recheck_control SET cycle_started_at = now() - interval '8 days'");
    const second = await tick();
    assert.equal(second.cycle, 2);
    const keys = second.items.map((i) => i.objectKey);
    assert.ok(!keys.includes("dm-old.jpg"), "a match is never re-checked");
    assert.ok(keys.includes("profile.jpg") && keys.includes("removing.jpg") === false);
    for (const i of second.items) await finish(i.objectKey, "clear", 2, "api-1", i.bucket);
  });

  await step("re-check on view: an object opened before its check this cycle goes first; an unknown stored object is added; absent, evidence bucket and current answers are truthful", async () => {
    await db.query("UPDATE public.media_recheck_control SET cycle_started_at = now() - interval '8 days', cycle_completed_at = now()");
    assert.equal((await tick()).cycle, 3); // cycle 3 starts; its batch is released unfinished below
    await db.query("UPDATE public.media_recheck_items SET claimed_at = NULL, claimed_by = NULL, attempts = 0");
    await db.query("UPDATE public.media_recheck_control SET batch_size = 1");
    assert.equal(await request("unreferenced.pdf"), "queued");
    await object("new-upload.jpg", { age: "0 seconds" });
    assert.equal(await request("new-upload.jpg"), "queued");
    assert.equal(await request("absent.jpg"), "unknown");
    assert.equal(await request("evidence.seal", "child-safety-evidence"), "unknown");
    assert.equal(await request("dm-old.jpg"), "current", "a match is not re-queued by viewing");
    const next = await tick();
    assert.equal(next.items.length, 1); assert.equal(next.items[0].viewed, true);
    assert.ok(["unreferenced.pdf", "new-upload.jpg"].includes(next.items[0].objectKey));
    assert.equal(await finish(next.items[0].objectKey, "clear", next.cycle), "recorded");
    assert.equal(await request(next.items[0].objectKey), "current");
  });

  await step("deleted media leaves the inventory: an object removed from storage is forgotten on the next tick", async () => {
    await db.query("DELETE FROM storage.objects WHERE name = 'shared.jpg'");
    await tick();
    assert.equal(Number((await db.query("SELECT count(*) n FROM public.media_recheck_items WHERE object_key = 'shared.jpg'")).rows[0].n), 0);
  });

  await step("two API replicas ticking at once serialize on the control row and never claim the same object", async () => {
    await db.query("UPDATE public.media_recheck_items SET claimed_at = NULL, claimed_by = NULL WHERE claimed_by IS NOT NULL");
    await db.query("UPDATE public.media_recheck_control SET batch_size = 2");
    await a.query("BEGIN; SET LOCAL ROLE service_role;");
    const ta = (await a.query("SELECT public.media_recheck_tick_v1($1::text[], 'api-a') t", [BUCKETS])).rows[0].t;
    const pid = (await b.query("SELECT pg_backend_pid() p")).rows[0].p;
    const pending = settle(as(b, "service_role", "SELECT public.media_recheck_tick_v1($1::text[], 'api-b') t", [BUCKETS]));
    let waited = false;
    for (let i = 0; i < 300; i += 1) { if ((await db.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) w", [pid])).rows[0].w) { waited = true; break; } await new Promise((x) => setTimeout(x, 10)); }
    await a.query("COMMIT");
    const tb = (await pending).r.rows[0].t;
    assert.equal(waited, true, "the second tick waits for the first");
    const ka = ta.items.map((i) => i.objectKey), kb = tb.items.map((i) => i.objectKey);
    assert.ok(ka.length > 0); assert.equal(ka.filter((k) => kb.includes(k)).length, 0, `${ka} / ${kb}`);
  });

  await step("rollback refuses while ON, while a claim is in flight, and once the switch has been used (the off path is the switch; its log is kept)", async () => {
    let r = await settle(db.query(ROLLBACK)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, false); assert.match(r.message, /switch it off first/);
    await setMode("off", "fixture: stop the re-check");
    r = await settle(db.query(ROLLBACK)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, false); assert.match(r.message, /in flight/);
    await db.query("UPDATE public.media_recheck_items SET claimed_at = NULL, claimed_by = NULL");
    r = await settle(db.query(ROLLBACK)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, false); assert.match(r.message, /has been withheld/);
    // The fixture's own records, to reach the next guard (the event log is append-only even for the owner: the
    // fixture disables its trigger for this one cleanup).
    await db.query("DELETE FROM public.media_object_withholds; ALTER TABLE public.media_object_withhold_events DISABLE TRIGGER media_object_withhold_events_append_only; DELETE FROM public.media_object_withhold_events; ALTER TABLE public.media_object_withhold_events ENABLE TRIGGER media_object_withhold_events_append_only;"); 
    r = await settle(db.query(ROLLBACK)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, false); assert.match(r.message, /has been used/);
    assert.equal(Number((await db.query("SELECT count(*) n FROM public.media_recheck_mode_log")).rows[0].n), 2);
  });

  await step("before first use the rollback removes everything; a switch-on in flight makes it wait and refuse; without the lock (negative control) the owner's log row is lost", async () => {
    await db.query("DELETE FROM public.media_recheck_mode_log"); // the fixture's own rows: the state before any grant used the switch
    let r = await settle(db.query(ROLLBACK));
    assert.equal(r.ok, true, r.message);
    assert.equal((await db.query("SELECT to_regclass('public.media_recheck_items') IS NULL AND to_regclass('public.media_object_withholds') IS NULL g")).rows[0].g, true);
    assert.equal((await settle(db.query(ROLLBACK))).ok, false); await db.query("ROLLBACK").catch(() => {});
    for (const [file, lock] of [[ROLLBACK, true], [UNLOCKED_ROLLBACK, false]]) {
      await db.query(MIGRATION);
      await a.query("BEGIN");
      await a.query("SELECT public.set_media_recheck_mode_v1('off', 'owner grant note written while a rollback runs')");
      const pid = (await b.query("SELECT pg_backend_pid() p")).rows[0].p;
      const pending = settle(b.query(file));
      for (let i = 0; i < 300; i += 1) { if ((await db.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) w", [pid])).rows[0].w) break; await new Promise((x) => setTimeout(x, 10)); }
      await a.query("COMMIT");
      r = await pending; await b.query("ROLLBACK").catch(() => {});
      if (lock) {
        assert.equal(r.ok, false, "the locked rollback must refuse"); assert.match(r.message, /has been used/);
        assert.equal(Number((await db.query("SELECT count(*) n FROM public.media_recheck_mode_log")).rows[0].n), 1);
        await db.query("DELETE FROM public.media_recheck_mode_log"); await db.query(ROLLBACK);
      } else {
        assert.equal(r.ok, true, "control: the unlocked rollback passes its guard before the note commits");
        assert.equal((await db.query("SELECT to_regclass('public.media_recheck_mode_log') IS NULL g")).rows[0].g, true, "control: the committed log row is gone with the table");
      }
    }
    const forward = await settle(db.query(MIGRATION));
    assert.equal(forward.ok, true, forward.message);
    const twice = await settle(db.query(MIGRATION)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(twice.ok, false); assert.match(twice.message, /already exists/);
  });
} finally {
  for (const c of clients) { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
  await box.stop();
}
process.stdout.write(failures ? `\nmediaRecheck.pgproof: ${failures} FAILED\n` : "\nmediaRecheck.pgproof: all checks passed\n");
process.exit(failures ? 1 : 0);
