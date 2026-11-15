// Release 2.2.19e (owner brief B3): both paths that give a Verse address back, on a disposable PostgreSQL 17, through
// the REAL address service (verseArch/lifecycle/verseAddressRelease.js) and the REAL migration 57 as the backend's
// runtime role (service_role) via tests/helpers/pgRestSubset.mjs. The `verses` table carries the live columns this
// touches and the live unique index on `slug`. Synthetic rows only.
//   1. failure path: a creation's own unfinished row is discarded and its address freed at once;
//   2. reclaim path: Assemble takes back an address held only by the caller's own unfinished row older than 10
//      minutes (or its own discarded row), and nobody else's;
//   plus migration 57's guards: only a discarded row is released; idempotent; concurrent releases agree; a squatted
//   tombstone still gets a unique one; client roles cannot call it; verify and rollback run clean.
//
//   node tests/release2219eVerseAddress.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-15_57_verse_address_release.sql");
const VERIFY = SQL("PLATFORM_SWEEP_2026-11-15_57_verse_address_release.verify.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-15_57_verse_address_release.rollback.sql");

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof";
// No `.env` may be read: shared/db.js calls dotenv.config() from the cwd.
process.chdir(mkdtempSync(path.join(os.tmpdir(), "rora-2219e-address-proof-")));
const { makeVerseAddressService, ADDRESS_RECLAIM_AFTER_MS } = await import("../verseArch/lifecycle/verseAddressRelease.js");

const box = await startDisposablePostgres("addr-2219e", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString });
const runtime = new pg.Client({ connectionString: box.connectionString });
const second = new pg.Client({ connectionString: box.connectionString });
const checks = [];
let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}

const OWNER = 900041;
const STRANGER = 900042;
const notices = [];
admin.on("notice", (n) => notices.push(n.message));

try {
  await admin.connect(); await runtime.connect(); await second.connect();
  await admin.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    -- The live columns this path reads or writes, and the live address index (idx_verses_slug_unique).
    CREATE TABLE public.verses (
      id serial PRIMARY KEY, verse_id integer NOT NULL UNIQUE, owner_user_id bigint, slug text NOT NULL,
      template_key text NOT NULL DEFAULT 'aesthetic_club', visibility text NOT NULL DEFAULT 'public',
      status text NOT NULL DEFAULT 'active', builder_config jsonb, is_predefined boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE UNIQUE INDEX idx_verses_slug_unique ON public.verses USING btree (slug);
    GRANT SELECT, INSERT, UPDATE ON public.verses TO service_role;
    GRANT USAGE ON SEQUENCE public.verses_id_seq TO service_role;`);

  await step("migration 57 applies (its pre- and postconditions pass) and only service_role may call it", async () => {
    await admin.query(MIGRATION);
    assert.ok(notices.includes("m57_ok"), JSON.stringify(notices));
    const fn = "public.release_verse_address_v1(bigint)";
    for (const [role, can] of [["service_role", true], ["anon", false], ["authenticated", false], ["public", false]]) {
      const q = role === "public"
        ? `SELECT coalesce(bool_or(a.grantee = 0), false) AS h FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = $1::regprocedure AND a.privilege_type = 'EXECUTE'`
        : `SELECT has_function_privilege('${role}', $1, 'EXECUTE') AS h`;
      assert.equal((await admin.query(q, [fn])).rows[0].h, can, role);
    }
    await assert.rejects(admin.query(MIGRATION), /m57_precondition: release_verse_address_v1 exists/);
    await admin.query("ROLLBACK"); // the refused second run left its BEGIN open
  });

  await runtime.query("SET ROLE service_role");
  await second.query("SET ROLE service_role");
  const db = createPgRestSubset(runtime);
  // The lifecycle authority's discard, as service_role: owner-gated, one status write.
  const discardVerse = async ({ verseId, actorUserId }) => {
    const r = await runtime.query("UPDATE public.verses SET status = 'discarded' WHERE verse_id = $1 AND owner_user_id = $2 RETURNING verse_id", [verseId, actorUserId]);
    return r.rowCount === 1 ? { ok: true } : { ok: false, code: "not_verse_owner" };
  };
  const audits = [];
  const svc = makeVerseAddressService({ client: db, discardVerse, recordAudit: async (e) => { audits.push(e); return null; }, logger: { info() {}, warn() {}, error() {} } });
  const insert = (verseId, slug, { owner = OWNER, status = "provisioning", minutesOld = 0, predefined = false } = {}) => admin.query(
    `INSERT INTO public.verses (verse_id, owner_user_id, slug, status, is_predefined, builder_config, created_at)
     VALUES ($1, $2, $3, $4, $5, jsonb_build_object('slug', $3::text), now() - make_interval(mins => $6))`,
    [verseId, owner, slug, status, predefined, minutesOld]);
  const row = async (verseId) => (await admin.query("SELECT verse_id, slug, status, builder_config->>'slug' AS chosen FROM public.verses WHERE verse_id = $1", [verseId])).rows[0];
  // A new Verse at the address, as createVerseInstance's insert does: the unique index is the judge.
  const createAt = (verseId, slug, owner = OWNER) => runtime.query("INSERT INTO public.verses (verse_id, owner_user_id, slug, status) VALUES ($1, $2, $3, 'provisioning')", [verseId, owner, slug]);

  await step("before: an unfinished row holds its address (the 15 Nov state), and a new Verse there is refused by the index", async () => {
    await insert(315, "ethereal", { minutesOld: 600 });
    await assert.rejects(createAt(900, "ethereal"), (e) => e.code === "23505");
    assert.deepEqual(await svc.availability("ethereal", STRANGER), { slug: "ethereal", available: false, state: "taken" });
  });

  await step("1. failure path: the creation's own row is discarded and its address freed at once; a retry creates the Verse", async () => {
    await insert(400, "quiet-archive", { minutesOld: 0 });
    const out = await svc.abandonUnfinishedVerse({ verseId: 400, actorUserId: OWNER, detail: "create:P0001" });
    assert.deepEqual(out, { attempted: true, discarded: true, addressReleased: true });
    assert.deepEqual(await row(400), { verse_id: 400, slug: "released--400", status: "discarded", chosen: "quiet-archive" });
    assert.equal((await svc.reclaimForAssemble("quiet-archive", OWNER)).ok, true);
    await createAt(401, "quiet-archive");
    assert.equal((await row(401)).slug, "quiet-archive");
    assert.deepEqual(audits.map((a) => [a.verseId, a.actionType, a.beforeState.slug, a.afterState.slug]), [[400, "owner.lifecycle.address_released", "quiet-archive", "released--400"]]);
  });

  await step("1b. a live Verse is never touched by the failure path", async () => {
    await insert(402, "live-gallery", { status: "active" });
    assert.deepEqual(await svc.abandonUnfinishedVerse({ verseId: 402, actorUserId: OWNER }), { attempted: false, discarded: false, addressReleased: false, status: "active" });
    assert.deepEqual(await row(402), { verse_id: 402, slug: "live-gallery", status: "active", chosen: "live-gallery" });
  });

  await step("2. reclaim path: nobody else can take back the owner's stuck address; the owner's Assemble does", async () => {
    assert.deepEqual(await svc.reclaimForAssemble("ethereal", STRANGER), { ok: false, code: "slug_taken" });
    assert.equal((await row(315)).status, "provisioning");
    assert.deepEqual(await svc.availability("ethereal", OWNER), { slug: "ethereal", available: true, state: "reclaimable" });
    assert.deepEqual(await svc.reclaimForAssemble("ethereal", OWNER), { ok: true, reclaimedVerseId: 315 });
    assert.deepEqual(await row(315), { verse_id: 315, slug: "released--315", status: "discarded", chosen: "ethereal" });
    await createAt(902, "ethereal");
    assert.deepEqual(await svc.availability("ethereal", OWNER), { slug: "ethereal", available: false, state: "taken" });
  });

  await step("2b. a fresh unfinished row (it may still be assembling) is not reclaimed, even by its owner", async () => {
    const fresh = Math.floor(ADDRESS_RECLAIM_AFTER_MS / 60_000) - 1;
    await insert(403, "still-building", { minutesOld: fresh });
    assert.deepEqual(await svc.reclaimForAssemble("still-building", OWNER), { ok: false, code: "slug_taken" });
    assert.equal((await row(403)).slug, "still-building");
  });

  await step("2c. the owner's own discarded row (an earlier reroll or failure) gives its address back too", async () => {
    await insert(404, "old-reroll", { status: "discarded", minutesOld: 3 });
    assert.deepEqual(await svc.reclaimForAssemble("old-reroll", OWNER), { ok: true, reclaimedVerseId: 404 });
    assert.equal((await row(404)).slug, "released--404");
  });

  await step("2d. an archived Verse (restorable) and a predefined one keep their addresses for everyone", async () => {
    await insert(405, "put-away", { status: "archived", minutesOld: 9999 });
    await insert(406, "fixture-verse", { status: "provisioning", minutesOld: 9999, predefined: true });
    assert.deepEqual(await svc.reclaimForAssemble("put-away", OWNER), { ok: false, code: "slug_taken" });
    assert.deepEqual(await svc.reclaimForAssemble("fixture-verse", OWNER), { ok: false, code: "slug_taken" });
  });

  await step("migration 57 refuses every status but discarded, and an unknown Verse, as the runtime role", async () => {
    for (const [id, status] of [[402, "active"], [405, "archived"], [403, "provisioning"]]) {
      await assert.rejects(runtime.query("SELECT public.release_verse_address_v1($1)", [id]), (e) => e.code === "P0001" && e.message === "verse_address_release_refused", status);
    }
    await assert.rejects(runtime.query("SELECT public.release_verse_address_v1(-1)"), (e) => e.code === "P0002");
    assert.deepEqual((await admin.query("SELECT slug FROM public.verses WHERE verse_id IN (402, 403, 405) ORDER BY verse_id")).rows.map((r) => r.slug), ["live-gallery", "still-building", "put-away"]);
  });

  await step("idempotent, and two concurrent releases of one row agree (one releases, the other sees it released)", async () => {
    assert.deepEqual((await runtime.query("SELECT public.release_verse_address_v1(315) AS r")).rows[0].r, { verseId: 315, released: false, previousSlug: "released--315", slug: "released--315" });
    await insert(407, "twin-release", { status: "discarded" });
    const [a, b] = await Promise.all([runtime, second].map((c) => c.query("SELECT public.release_verse_address_v1(407) AS r").then((r) => r.rows[0].r)));
    assert.deepEqual([a.released, b.released].sort(), [false, true]);
    assert.equal(a.slug, "released--407"); assert.equal(b.slug, "released--407");
  });

  await step("a squatted tombstone still yields a unique one; the API refuses addresses with `--` from 2.2.19e", async () => {
    await insert(408, "released--409", { status: "active" });
    await insert(409, "squatted", { status: "discarded" });
    const r = (await runtime.query("SELECT public.release_verse_address_v1(409) AS r")).rows[0].r;
    assert.equal(r.released, true);
    assert.match(r.slug, /^released--409-[0-9a-f]{8}$/);
    assert.deepEqual(await svc.availability("released--410", OWNER), { slug: "released--410", available: false, state: "reserved" });
  });

  await step("verify (as service_role, rolled back) passes, and the rollback removes only the function", async () => {
    notices.length = 0;
    await admin.query(VERIFY);
    assert.ok(notices.includes("migration_57_verify_ok"), JSON.stringify(notices));
    const before = (await admin.query("SELECT count(*)::int AS n, string_agg(slug, ',' ORDER BY verse_id) AS s FROM public.verses")).rows[0];
    await admin.query(ROLLBACK);
    assert.ok(notices.includes("m57_rollback_ok"), JSON.stringify(notices));
    assert.equal((await admin.query("SELECT to_regprocedure('public.release_verse_address_v1(bigint)') AS f")).rows[0].f, null);
    assert.deepEqual((await admin.query("SELECT count(*)::int AS n, string_agg(slug, ',' ORDER BY verse_id) AS s FROM public.verses")).rows[0], before);
    // With the function gone, a release fails closed: the address stays held and nothing throws.
    await insert(410, "after-rollback", { status: "discarded" });
    assert.deepEqual(await svc.releaseAddress(410), { ok: false, free: false, released: false, code: "42883" });
    assert.equal((await row(410)).slug, "after-rollback");
  });
} finally {
  await Promise.allSettled([admin.end(), runtime.end(), second.end()]);
  box.stop();
}

process.stdout.write(`\n${checks.length - failures}/${checks.length} checks passed\n`);
process.exit(failures ? 1 : 0);
