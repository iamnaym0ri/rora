// PLATFORM-SWEEP migration 23 (release 2.2, CS6-PRESEND-1 part B): the L2 prescreen queue on a disposable
// postgres:17 with the EXACT migration and rollback files. Enqueue runs as service_role (the API); claim and finish
// as rora_media_worker (the worker). No production connection, no media, no provider.
//
//   node tests/mediaPrescreen.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-01_23_media_prescreen.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-01_23_media_prescreen.rollback.sql");
const sha = (n) => createHash("sha256").update(`fixture-${n}`).digest("hex");

const box = await startDisposablePostgres("media-prescreen", { image: "postgres:17" });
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
const later = "now() + interval '24 hours'";
const enqueue = (client, { owner = 30, n = 1, cls = "image", surface = "message_stage", expires = later } = {}) =>
  as(client, "service_role", `SELECT public.enqueue_media_prescreen_v1($1, $2, 'rora-media', $3, 'image/png', $4, $5, ${expires}) AS r`,
    [owner, sha(n), `main/messages/t/${owner}/staged-v1/op/${n}.png`, cls, surface]).then((r) => r.rows[0].r);
const claim = (client, limit = 5, classes = null, worker = "w1") =>
  as(client, "rora_media_worker", "SELECT j FROM public.claim_media_prescreen_v1($1, $2, $3::text[]) AS j", [worker, limit, classes]).then((r) => r.rows.map((x) => x.j));
const finish = (client, id, status, outcome, worker = "w1") =>
  as(client, "rora_media_worker", "SELECT public.finish_media_prescreen_v1($1, $2, $3, $4) AS r", [id, worker, status, outcome]).then((r) => r.rows[0].r);
const count = async (where = "true") => Number((await db.query(`SELECT count(*) n FROM public.media_prescreen_jobs WHERE ${where}`)).rows[0].n);

try {
  for (const c of clients) await c.connect();
  await db.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE ROLE rora_media_worker NOLOGIN; GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role, rora_media_worker;`);

  await step("apply: RLS table, no API role access, service_role SELECT+DELETE only, functions granted exactly", async () => {
    await db.query(MIGRATION);
    assert.equal((await db.query("SELECT relrowsecurity r FROM pg_class WHERE oid = 'public.media_prescreen_jobs'::regclass")).rows[0].r, true);
    for (const [role, priv, want] of [["service_role", "SELECT", true], ["service_role", "DELETE", true], ["service_role", "INSERT", false], ["service_role", "UPDATE", false],
      ["rora_media_worker", "SELECT", false], ["anon", "SELECT", false], ["authenticated", "SELECT", false]]) {
      assert.equal((await db.query("SELECT has_table_privilege($1, 'public.media_prescreen_jobs', $2) v", [role, priv])).rows[0].v, want, `${role} ${priv}`);
    }
    const fn = async (role, sig) => (await db.query("SELECT has_function_privilege($1, $2, 'EXECUTE') v", [role, sig])).rows[0].v;
    const E = "public.enqueue_media_prescreen_v1(bigint, text, text, text, text, text, text, timestamptz)";
    const C = "public.claim_media_prescreen_v1(text, integer, text[])";
    const F = "public.finish_media_prescreen_v1(bigint, text, text, text)";
    assert.deepEqual([await fn("service_role", E), await fn("rora_media_worker", E), await fn("anon", E), await fn("authenticated", E)], [true, false, false, false]);
    for (const sig of [C, F]) assert.deepEqual([await fn("rora_media_worker", sig), await fn("service_role", sig), await fn("anon", sig), await fn("authenticated", sig)], [true, true, false, false], sig);
  });

  await step("enqueue: queued once per (owner, sha256); the same bytes again is 'duplicate'; another owner gets its own job; an expired stage is 'skipped'; bad input is refused", async () => {
    assert.equal(await enqueue(a, { n: 1 }), "queued");
    assert.equal(await enqueue(a, { n: 1 }), "duplicate");
    assert.equal(await enqueue(a, { owner: 28, n: 1 }), "queued");
    assert.equal(await enqueue(a, { n: 2, expires: "now() - interval '1 second'" }), "skipped");
    assert.equal(await count(), 2);
    const bad = await settle(as(a, "service_role", "SELECT public.enqueue_media_prescreen_v1(30, 'nothex', 'b', 'k', 'image/png', 'image', 'message_stage', now() + interval '1 hour')"));
    assert.deepEqual({ code: bad.code, message: bad.message }, { code: "22023", message: "media_prescreen_invalid" });
    const cls = await settle(as(a, "service_role", `SELECT public.enqueue_media_prescreen_v1(30, '${sha(9)}', 'b', 'k', 'application/pdf', 'pdf', 'message_stage', now() + interval '1 hour')`));
    assert.equal(cls.code, "22023");
    const surface = await settle(as(a, "service_role", `SELECT public.enqueue_media_prescreen_v1(30, '${sha(9)}', 'b', 'k', 'image/png', 'image', 'showcase_work', now() + interval '1 hour')`));
    assert.equal(surface.code, "22023");
  });

  await step("no direct access: service_role cannot insert or update rows; the worker role cannot read the table", async () => {
    assert.equal((await settle(as(a, "service_role", `INSERT INTO public.media_prescreen_jobs (owner_user_id, sha256, bucket, object_key, mime_type, media_class, surface, stage_expires_at) VALUES (1, '${sha(5)}', 'b', 'k', 'image/png', 'image', 'message_stage', now())`))).code, "42501");
    assert.equal((await settle(as(a, "service_role", "UPDATE public.media_prescreen_jobs SET status = 'done'"))).code, "42501");
    assert.equal((await settle(as(a, "rora_media_worker", "SELECT count(*) FROM public.media_prescreen_jobs"))).code, "42501");
  });

  await step("claim: the worker gets the location, class and owner (never content), only for the asked classes; the job is claimed with attempt 1", async () => {
    await enqueue(a, { n: 3, cls: "video" });
    const video = await claim(a, 5, ["video"]);
    assert.deepEqual(video.map((j) => j.class), ["video"]);
    assert.deepEqual(Object.keys(video[0]).sort(), ["attempt", "bucket", "class", "createdAt", "jobId", "mime", "objectKey", "ownerUserId", "sha256", "surface"]);
    assert.equal(video[0].attempt, 1);
    const images = await claim(a, 5, ["image", "animated_image"]);
    assert.deepEqual(images.map((j) => [j.ownerUserId, j.sha256]).sort(), [[28, sha(1)], [30, sha(1)]].sort());
    assert.equal(await count("status = 'claimed'"), 3);
    assert.deepEqual(await claim(a, 5, null), []);
  });

  await step("two workers claiming at once never get the same job (SKIP LOCKED); a row one of them skipped stays queued and is claimed next, so all six are claimed exactly once", async () => {
    for (let n = 10; n < 16; n += 1) await enqueue(a, { n });
    const [x, y] = await Promise.all([claim(a, 3, ["image"], "wA"), claim(b, 3, ["image"], "wB")]);
    const first = [...x, ...y].map((j) => j.jobId);
    assert.equal(new Set(first).size, first.length, "no job is claimed twice");
    const rest = [];
    for (let i = 0; i < 3 && first.length + rest.length < 6; i += 1) rest.push(...(await claim(a, 3, ["image"], "wA")).map((j) => j.jobId));
    const all = [...first, ...rest];
    assert.equal(all.length, 6); assert.equal(new Set(all).size, 6);
    assert.equal(await count("status = 'queued'"), 0);
  });

  await step("finish: only the claiming worker records the end ('stale' for anyone else or a second time); done/failed/skipped carry a short outcome", async () => {
    const [job] = (await db.query("SELECT id, claimed_by FROM public.media_prescreen_jobs WHERE status = 'claimed' AND claimed_by = 'wA' ORDER BY id LIMIT 1")).rows;
    assert.equal(await finish(a, job.id, "done", "completed", "wB"), "stale");
    assert.equal(await finish(a, job.id, "done", "completed", "wA"), "recorded");
    assert.equal(await finish(a, job.id, "done", "completed", "wA"), "stale");
    const bad = await settle(finish(a, job.id, "released", null, "wA"));
    assert.equal(bad.code, "22023");
    assert.equal((await db.query("SELECT status, outcome, claimed_by, finished_at IS NOT NULL f FROM public.media_prescreen_jobs WHERE id = $1", [job.id])).rows[0].f, true);
  });

  await step("a stage that expires before its prescreen is skipped (stage_expired); a stale claim is re-queued, and after 3 attempts it fails; finished rows older than 7 days are pruned", async () => {
    await db.query("DELETE FROM public.media_prescreen_jobs");
    await enqueue(a, { n: 20 }); await enqueue(a, { n: 21 }); await enqueue(a, { n: 22 });
    await db.query(`UPDATE public.media_prescreen_jobs SET stage_expires_at = now() - interval '1 second' WHERE sha256 = '${sha(20)}'`);
    await db.query(`UPDATE public.media_prescreen_jobs SET status = 'claimed', claimed_by = 'gone', claimed_at = now() - interval '11 minutes', attempts = 1 WHERE sha256 = '${sha(21)}'`);
    await db.query(`UPDATE public.media_prescreen_jobs SET status = 'claimed', claimed_by = 'gone', claimed_at = now() - interval '11 minutes', attempts = 3 WHERE sha256 = '${sha(22)}'`);
    await db.query(`INSERT INTO public.media_prescreen_jobs (owner_user_id, sha256, bucket, object_key, mime_type, media_class, surface, stage_expires_at, status, finished_at, outcome)
      VALUES (30, '${sha(23)}', 'b', 'k', 'image/png', 'image', 'message_stage', now() + interval '1 hour', 'done', now() - interval '8 days', 'completed')`);
    const got = await claim(a, 5, null, "w2");
    const state = Object.fromEntries((await db.query("SELECT sha256, status, outcome FROM public.media_prescreen_jobs")).rows.map((r) => [r.sha256, [r.status, r.outcome]]));
    assert.deepEqual(state[sha(20)], ["skipped", "stage_expired"]);
    assert.deepEqual(state[sha(22)], ["failed", "claim_abandoned"]);
    assert.equal(state[sha(23)], undefined, "pruned after 7 days");
    assert.deepEqual(got.map((j) => j.sha256), [sha(21)]);
    assert.deepEqual(state[sha(21)], ["claimed", null]);
    assert.equal(got[0].attempt, 2);
  });

  await step("control: without the owner+sha key, the same stage bytes queue twice (the key is what makes one prescreen per owner and content)", async () => {
    await db.query("ALTER TABLE public.media_prescreen_jobs DROP CONSTRAINT media_prescreen_jobs_owner_sha_key");
    try {
      await db.query(`INSERT INTO public.media_prescreen_jobs (owner_user_id, sha256, bucket, object_key, mime_type, media_class, surface, stage_expires_at) VALUES (30, '${sha(30)}', 'b', 'k', 'image/png', 'image', 'message_stage', now() + interval '1 hour'), (30, '${sha(30)}', 'b', 'k2', 'image/png', 'image', 'message_stage', now() + interval '1 hour')`);
      assert.equal(await count(`sha256 = '${sha(30)}'`), 2);
    } finally {
      await db.query(`DELETE FROM public.media_prescreen_jobs WHERE sha256 = '${sha(30)}'`);
      await db.query("ALTER TABLE public.media_prescreen_jobs ADD CONSTRAINT media_prescreen_jobs_owner_sha_key UNIQUE (owner_user_id, sha256)");
    }
  });

  await step("rollback refuses while a job is claimed, and while an enqueue is in flight it waits at its lock, then refuses", async () => {
    const r = await settle(db.query(ROLLBACK));
    await db.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, false); assert.match(r.message, /queued or running/);
    await db.query("UPDATE public.media_prescreen_jobs SET status = 'done', finished_at = now(), claimed_at = NULL, claimed_by = NULL, outcome = 'completed' WHERE status IN ('queued', 'claimed')");
    await a.query("BEGIN; SET LOCAL ROLE service_role;");
    await a.query(`SELECT public.enqueue_media_prescreen_v1(30, '${sha(40)}', 'b', 'k', 'image/png', 'image', 'channel_hub', now() + interval '1 hour')`);
    const pid = (await b.query("SELECT pg_backend_pid() p")).rows[0].p;
    const pending = settle(b.query(ROLLBACK));
    for (let i = 0; i < 300; i += 1) { if ((await db.query("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND NOT granted) w", [pid])).rows[0].w) break; await new Promise((x) => setTimeout(x, 10)); }
    await a.query("COMMIT");
    const out = await pending;
    await b.query("ROLLBACK").catch(() => {});
    assert.equal(out.ok, false, "the rollback must refuse"); assert.match(out.message, /queued or running/);
  });

  await step("rollback with nothing in flight removes the table and functions; a second rollback refuses; forward works again", async () => {
    await db.query("UPDATE public.media_prescreen_jobs SET status = 'done', finished_at = now(), claimed_at = NULL, claimed_by = NULL WHERE status IN ('queued', 'claimed')");
    const r = await settle(db.query(ROLLBACK));
    assert.equal(r.ok, true, r.message);
    assert.equal((await db.query("SELECT to_regclass('public.media_prescreen_jobs') IS NULL g")).rows[0].g, true);
    assert.equal(Number((await db.query("SELECT count(*) n FROM pg_proc WHERE proname IN ('enqueue_media_prescreen_v1','claim_media_prescreen_v1','finish_media_prescreen_v1')")).rows[0].n), 0);
    const again = await settle(db.query(ROLLBACK)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(again.ok, false);
    const forward = await settle(db.query(MIGRATION));
    assert.equal(forward.ok, true, forward.message);
    const twice = await settle(db.query(MIGRATION)); await db.query("ROLLBACK").catch(() => {});
    assert.equal(twice.ok, false); assert.match(twice.message, /already exists/);
  });
} finally {
  for (const c of clients) { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
  await box.stop();
}
process.stdout.write(failures ? `\nmediaPrescreen.pgproof: ${failures} FAILED\n` : "\nmediaPrescreen.pgproof: all checks passed\n");
process.exit(failures ? 1 : 0);
