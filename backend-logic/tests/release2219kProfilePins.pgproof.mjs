// Release 2.2.19k S2 (owner brief P1–P4): pinned profile Verse posts, on a disposable PostgreSQL 17, through the REAL
// API module (roraArch/services/profileVersePins.js) and the REAL migration 61 as the backend's runtime role
// (service_role) via tests/helpers/pgRestSubset.mjs. The publication table, its identity guard and its sync trigger
// are the live ones: the proof runs scripts/sql/2026-08-24_profile_verse_publications.sql itself, on a `verses` and
// `rora` carrying the columns it reads. Supabase's default privileges are reproduced, so the grants are measured
// against what a new table would otherwise get. Synthetic rows only.
//   - the limit of 3, including two concurrent pins racing for the 3rd slot and a burst of six;
//   - owner-only and published-only; unpin is idempotent and only ever removes the caller's own pin;
//   - every auto-drop: the publication leaves 'published' or is deleted, the Verse leaves 'active', either owner
//     changes, the live ownership-transfer and erasure statements, a deleted account or Verse;
//   - client roles are refused everything; the runtime role writes only through the function;
//   - verify passes (rolled back, nothing persists) and the rollback removes exactly what 61 added.
//
//   node tests/release2219kProfilePins.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";
import { makeProfileVersePins } from "../roraArch/services/profileVersePins.js";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const PUBLICATIONS = SQL("2026-08-24_profile_verse_publications.sql");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-19_61_profile_verse_pins.sql");
const VERIFY = SQL("PLATFORM_SWEEP_2026-11-19_61_profile_verse_pins.verify.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-19_61_profile_verse_pins.rollback.sql");

const box = await startDisposablePostgres("pins-2219k", { image: "postgres:17" });
const connect = async (role = null) => {
  const client = new pg.Client({ connectionString: box.connectionString });
  await client.connect();
  // A failing step must fail, never hang the proof on a lock it left behind.
  await client.query("SET lock_timeout = '20s'");
  if (role) await client.query(`SET ROLE ${role}`);
  return client;
};
const checks = [];
let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.stack || e.message}\n`); }
}

const A = 501; // the owner
const B = 502; // another owner
const C = 503; // a recipient / third account
const D = 504; // an owner who never pins (the verify's live-shaped candidate)
const notices = [];
const clients = [];

try {
  const admin = await connect();
  clients.push(admin);
  admin.on("notice", (n) => notices.push(n.message));
  await admin.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    -- Supabase's default privileges: every new table and function in public is granted to all three API roles.
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, username text NOT NULL);
    -- The live columns the publication authority and migration 61 read or write.
    CREATE TABLE public.verses (
      id serial PRIMARY KEY, verse_id integer NOT NULL UNIQUE, owner_user_id bigint, slug text NOT NULL,
      visibility text NOT NULL DEFAULT 'public', status text NOT NULL DEFAULT 'active',
      is_predefined boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
    CREATE FUNCTION public.get_app_user_id() RETURNS bigint LANGUAGE sql STABLE AS 'SELECT NULL::bigint';`);
  await admin.query(PUBLICATIONS); // the live publication table, guard, sync trigger and grants
  await admin.query(`INSERT INTO public.rora (id, username) VALUES (${A}, 'owner'), (${B}, 'other'), (${C}, 'recipient'), (${D}, 'quiet')`);

  const verse = (verseId, owner, { status = "active", visibility = "public", predefined = false } = {}) => admin.query(
    "INSERT INTO public.verses (verse_id, owner_user_id, slug, status, visibility, is_predefined) VALUES ($1, $2, $3, $4, $5, $6)",
    [verseId, owner, `v-${verseId}`, status, visibility, predefined]);
  // The sync trigger publishes every owned, non-predefined Verse.
  for (const id of [11, 12, 13, 14, 15, 16, 18, 19, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49]) await verse(id, A);
  await verse(17, A, { status: "provisioning" });
  await verse(21, B);
  await verse(30, A, { predefined: true });
  for (const id of [61, 62, 63, 64, 65, 66]) await verse(id, C);
  await verse(71, D);

  const catalog = async () => (await admin.query(`
    SELECT 'table ' || c.relname || ' ' || coalesce(c.relacl::text, '') AS x FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
    UNION ALL SELECT 'function ' || p.oid::regprocedure::text || ' ' || coalesce(p.proacl::text, '') FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
    UNION ALL SELECT 'trigger ' || t.tgname || ' on ' || t.tgrelid::regclass::text FROM pg_trigger t WHERE NOT t.tgisinternal
    ORDER BY 1`)).rows.map((r) => r.x);
  const data = async () => (await admin.query(`
    SELECT (SELECT string_agg(verse_id || ':' || owner_user_id || ':' || status || ':' || audience, ',' ORDER BY verse_id) FROM public.profile_verse_publications) AS publications,
           (SELECT string_agg(verse_id || ':' || coalesce(owner_user_id::text, '-') || ':' || status, ',' ORDER BY verse_id) FROM public.verses) AS verses`)).rows[0];
  const before = await catalog();

  await step("migration 61 applies (pre- and postconditions pass); a second run is refused by its precondition", async () => {
    await admin.query(MIGRATION);
    assert.ok(notices.includes("m61_ok"), JSON.stringify(notices));
    await assert.rejects(admin.query(MIGRATION), /m61_precondition: profile_verse_pins exists/);
    await admin.query("ROLLBACK"); // the refused second run left its BEGIN open
  });

  await step("grants: RLS on with no policy; service_role holds SELECT only; anon/authenticated/PUBLIC nothing (despite the default privileges)", async () => {
    assert.equal((await admin.query("SELECT relrowsecurity AS r FROM pg_class WHERE oid = 'public.profile_verse_pins'::regclass")).rows[0].r, true);
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM pg_policies WHERE tablename = 'profile_verse_pins'")).rows[0].n, 0);
    const acl = (await admin.query(`SELECT coalesce(r.rolname, 'PUBLIC') AS grantee, a.privilege_type AS priv
      FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a LEFT JOIN pg_roles r ON r.oid = a.grantee
      WHERE c.oid = 'public.profile_verse_pins'::regclass AND coalesce(r.rolname, 'PUBLIC') <> current_user ORDER BY 1, 2`)).rows.map((r) => `${r.grantee}:${r.priv}`);
    assert.deepEqual(acl, ["service_role:SELECT"]);
    for (const fn of ["public.pin_profile_verse_v1(bigint,integer)", "public.unpin_profile_verse_v1(bigint,integer)", "public.profile_verse_pins_v1(bigint)",
      "public.profile_verse_pin_guard()", "public.drop_profile_verse_pin_v1()"]) {
      const callable = fn.endsWith("_v1(bigint,integer)") || fn.endsWith("pins_v1(bigint)");
      const grantees = (await admin.query(`SELECT coalesce(string_agg(coalesce(r.rolname, 'PUBLIC'), ',' ORDER BY 1), '') AS g
        FROM pg_proc p CROSS JOIN LATERAL aclexplode(p.proacl) a LEFT JOIN pg_roles r ON r.oid = a.grantee
        WHERE p.oid = $1::regprocedure AND a.privilege_type = 'EXECUTE' AND coalesce(r.rolname, 'PUBLIC') <> current_user`, [fn])).rows[0].g;
      assert.equal(grantees, callable ? "service_role" : "", fn);
    }
  });

  await step("verify (as service_role, rolled back) passes with no pins at all; nothing persists", async () => {
    const snapshot = await data();
    notices.length = 0;
    await admin.query(VERIFY);
    assert.ok(notices.includes("migration_61_verify_ok"), JSON.stringify(notices));
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.profile_verse_pins")).rows[0].n, 0);
    assert.deepEqual(await data(), snapshot);
  });

  const runtime = await connect("service_role");
  clients.push(runtime);
  const pins = makeProfileVersePins({ client: createPgRestSubset(runtime) });
  const pinOf = (owner, verseId) => pins.changePin({ ownerUserId: owner, verseId, pin: true });
  const unpinOf = (owner, verseId) => pins.changePin({ ownerUserId: owner, verseId, pin: false });
  const pinned = async (owner = null) => (await admin.query(`SELECT k.verse_id FROM public.profile_verse_pins k
    JOIN public.profile_verse_publications p USING (verse_id) WHERE $1::bigint IS NULL OR p.owner_user_id = $1 ORDER BY 1`, [owner])).rows.map((r) => r.verse_id);
  const clearPins = () => admin.query("DELETE FROM public.profile_verse_pins");

  await step("pin through the API module: pins answer newest Verse first as strings; re-pinning is idempotent; reads back", async () => {
    assert.deepEqual(await pinOf(A, 11), { ok: true, pinned: true, changed: true, pins: ["11"] });
    assert.deepEqual(await pinOf(A, 13), { ok: true, pinned: true, changed: true, pins: ["13", "11"] });
    assert.deepEqual(await pinOf(A, 12), { ok: true, pinned: true, changed: true, pins: ["13", "12", "11"] });
    assert.deepEqual(await pinOf(A, 12), { ok: true, pinned: true, changed: false, pins: ["13", "12", "11"] });
    const read = await pins.readPins(A);
    assert.deepEqual(read.map((p) => p.verseId), [13, 12, 11]);
    for (const p of read) assert.match(p.pinnedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    assert.deepEqual(await pins.readPins(B), []);
  });

  await step("the limit: a 4th pin is PIN_LIMIT_REACHED and writes nothing; a pinned Verse still re-pins", async () => {
    assert.deepEqual(await pinOf(A, 14), { ok: false, code: "PIN_LIMIT_REACHED" });
    assert.deepEqual(await pinned(A), [11, 12, 13]);
    assert.equal((await pinOf(A, 11)).ok, true);
    // Each owner has their own three.
    assert.deepEqual(await pinOf(B, 21), { ok: true, pinned: true, changed: true, pins: ["21"] });
  });

  await step("race: two concurrent pins for the 3rd slot; the second waits on the owner's lock, then is refused", async () => {
    await unpinOf(A, 11);
    assert.deepEqual(await pinned(A), [12, 13]);
    const first = await connect("service_role");
    const second = await connect("service_role");
    clients.push(first, second);
    const secondPid = (await second.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    await first.query("BEGIN");
    const a = (await first.query("SELECT public.pin_profile_verse_v1($1, 14) AS r", [A])).rows[0].r;
    assert.equal(a.ok, true);
    const racing = second.query("SELECT public.pin_profile_verse_v1($1, 15) AS r", [A]);
    let waited = null;
    try {
      for (let i = 0; i < 100 && !waited; i += 1) {
        const row = (await admin.query("SELECT state, wait_event_type, wait_event FROM pg_stat_activity WHERE pid = $1", [secondPid])).rows[0];
        if (row?.wait_event_type === "Lock") waited = row.wait_event;
        else if (row?.state === "idle") break; // it did not wait at all
        else await new Promise((resolve) => setTimeout(resolve, 50));
      }
    } finally {
      await first.query("COMMIT"); // never leave the first pin's locks held, whatever happened
    }
    const b = (await racing).rows[0].r;
    assert.equal(waited, "advisory", "the second pin must have waited on the owner's advisory lock");
    assert.deepEqual({ ok: b.ok, code: b.code, pins: b.pins }, { ok: false, code: "PIN_LIMIT_REACHED", pins: [14, 13, 12] });
    assert.deepEqual(await pinned(A), [12, 13, 14]);
  });

  await step("burst: six pins at once from six connections, through the API module: exactly three win", async () => {
    await clearPins();
    const pool = await Promise.all([1, 2, 3, 4, 5, 6].map(() => connect("service_role")));
    clients.push(...pool);
    const outcomes = await Promise.all(pool.map((c, i) => makeProfileVersePins({ client: createPgRestSubset(c) })
      .changePin({ ownerUserId: A, verseId: 40 + i, pin: true })));
    assert.equal(outcomes.filter((o) => o.ok).length, 3, JSON.stringify(outcomes));
    assert.equal(outcomes.filter((o) => o.code === "PIN_LIMIT_REACHED").length, 3, JSON.stringify(outcomes));
    assert.equal((await pinned(A)).length, 3);
  });

  await step("the guard holds the limit for any writer: the table owner's direct 4th insert is refused", async () => {
    await assert.rejects(admin.query("INSERT INTO public.profile_verse_pins (verse_id) VALUES (49)"), /profile_verse_pin_limit/);
    assert.equal((await pinned(A)).length, 3);
    await clearPins();
    await admin.query("INSERT INTO public.profile_verse_pins (verse_id) VALUES (11)");
    await assert.rejects(admin.query("UPDATE public.profile_verse_pins SET verse_id = 12 WHERE verse_id = 11"), /profile_verse_pin_immutable/);
    await assert.rejects(admin.query("INSERT INTO public.profile_verse_pins (verse_id) VALUES (17)"), (e) => /profile_verse_pin_not_published|foreign key/.test(e.message));
  });

  await step("the guard refuses a pin under a later snapshot (REPEATABLE READ), which could miss a concurrent pin", async () => {
    await clearPins();
    await runtime.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    await assert.rejects(runtime.query("SELECT public.pin_profile_verse_v1($1, 11)", [A]), /profile_verse_pin_requires_read_committed/);
    await runtime.query("ROLLBACK");
    assert.deepEqual(await pinned(), []);
  });

  await step("owner-only and published-only: each refusal writes nothing", async () => {
    await admin.query("UPDATE public.profile_verse_publications SET status = 'archived' WHERE verse_id = 16");
    for (const [owner, verseId, code] of [
      [B, 11, "NOT_OWNER"], // A's Verse
      [A, 21, "NOT_OWNER"], // B's Verse
      [A, 9999, "NOT_PUBLISHED"], // no such Verse
      [A, 30, "NOT_PUBLISHED"], // predefined: no publication
      [A, 16, "NOT_PUBLISHED"], // archived on the profile
      [A, 17, "NOT_PUBLISHED"], // an unfinished Verse
    ]) {
      assert.deepEqual(await pinOf(owner, verseId), { ok: false, code }, `${owner}/${verseId}`);
    }
    assert.deepEqual(await pinOf(A, 0), { ok: false, code: "NOT_PUBLISHED" });
    assert.deepEqual(await pinned(), []);
    await admin.query("UPDATE public.profile_verse_publications SET status = 'published' WHERE verse_id = 16");
  });

  await step("unpin is idempotent and only ever removes the caller's own pin", async () => {
    await pinOf(A, 11);
    assert.deepEqual(await unpinOf(B, 11), { ok: true, pinned: false, changed: false, pins: [] });
    assert.deepEqual(await pinned(A), [11]);
    assert.deepEqual(await unpinOf(A, 11), { ok: true, pinned: false, changed: true, pins: [] });
    assert.deepEqual(await unpinOf(A, 11), { ok: true, pinned: false, changed: false, pins: [] });
    assert.deepEqual(await unpinOf(A, 9999), { ok: true, pinned: false, changed: false, pins: [] });
  });

  // Each auto-drop: pin, act as the code path does, then the pin is gone and its slot is free.
  const dropCase = (name, verseId, act, { owner = A } = {}) => step(`auto-drop: ${name}`, async () => {
    await clearPins();
    assert.equal((await pinOf(owner, verseId)).ok, true);
    await act();
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.profile_verse_pins WHERE verse_id = $1", [verseId])).rows[0].n, 0);
  });
  await dropCase("the owner archives the post (PATCH publication status, as service_role)", 12,
    () => runtime.query("UPDATE public.profile_verse_publications SET status = 'archived' WHERE verse_id = 12 AND owner_user_id = $1", [A]));
  await dropCase("the owner removes the post from the profile (status removed)", 13,
    () => runtime.query("UPDATE public.profile_verse_publications SET status = 'removed' WHERE verse_id = 13"));
  await dropCase("the publication row is deleted (CASCADE)", 14,
    () => runtime.query("DELETE FROM public.profile_verse_publications WHERE verse_id = 14"));
  await dropCase("the Verse is archived (verses.status, as service_role)", 15,
    () => runtime.query("UPDATE public.verses SET status = 'archived' WHERE verse_id = 15"));
  await dropCase("the Verse is discarded", 16,
    () => runtime.query("UPDATE public.verses SET status = 'discarded' WHERE verse_id = 16"));
  await dropCase("the publication's owner changes (the live identity guard forbids this today; disabled for this case only)", 18, async () => {
    await admin.query("ALTER TABLE public.profile_verse_publications DISABLE TRIGGER profile_verse_publication_guard");
    try { await admin.query(`UPDATE public.profile_verse_publications SET owner_user_id = ${C} WHERE verse_id = 18`); }
    finally { await admin.query("ALTER TABLE public.profile_verse_publications ENABLE TRIGGER profile_verse_publication_guard"); }
  });
  await dropCase("the Verse's owner changes while its publication stays (sync trigger held off for this case only)", 19, async () => {
    await admin.query("ALTER TABLE public.verses DISABLE TRIGGER profile_verse_publication_sync");
    try { await admin.query(`UPDATE public.verses SET owner_user_id = ${C} WHERE verse_id = 19`); }
    finally { await admin.query("ALTER TABLE public.verses ENABLE TRIGGER profile_verse_publication_sync"); }
    assert.equal((await admin.query("SELECT owner_user_id FROM public.profile_verse_publications WHERE verse_id = 19")).rows[0].owner_user_id, String(A));
  });
  await dropCase("ownership transfer, as the live offer statement does it (delete the publication, move the Verse)", 11, async () => {
    await admin.query(`BEGIN; DELETE FROM public.profile_verse_publications WHERE verse_id = ANY('{11}'::int[]);
      UPDATE public.verses SET owner_user_id = ${C} WHERE verse_id = 11; COMMIT;`);
    // The sync trigger republished it for the recipient, unpinned.
    assert.equal((await admin.query("SELECT owner_user_id FROM public.profile_verse_publications WHERE verse_id = 11")).rows[0].owner_user_id, String(C));
    assert.deepEqual(await pins.readPins(C), []);
  });
  await dropCase("account erasure, as the live erasure statements do it", 21, () => admin.query(`BEGIN;
      DELETE FROM public.profile_verse_publications WHERE owner_user_id = ${B};
      UPDATE public.verses SET owner_user_id = NULL, status = 'archived' WHERE owner_user_id = ${B} AND NOT is_predefined; COMMIT;`), { owner: B });
  await dropCase("the account row is deleted (CASCADE through the publication)", 61,
    () => admin.query(`DELETE FROM public.rora WHERE id = ${C}`), { owner: C });
  await dropCase("the Verse row is deleted (CASCADE through the publication)", 40,
    () => admin.query("DELETE FROM public.verses WHERE verse_id = 40"));

  await step("a dropped pin does not come back when the post or Verse returns, and its slot is free", async () => {
    await admin.query("UPDATE public.profile_verse_publications SET status = 'published' WHERE verse_id IN (12, 13)");
    await admin.query("UPDATE public.verses SET status = 'active' WHERE verse_id IN (15, 16)");
    assert.deepEqual(await pinned(), []);
    for (const id of [12, 13, 15]) assert.equal((await pinOf(A, id)).ok, true);
    assert.deepEqual(await pinned(A), [12, 13, 15]);
  });

  await step("unrelated updates keep the pin: audience, visibility, a status rewrite to the same value", async () => {
    await runtime.query("UPDATE public.profile_verse_publications SET audience = 'friends', follows_verse_visibility = false WHERE verse_id = 12");
    await runtime.query("UPDATE public.verses SET visibility = 'invite_only' WHERE verse_id = 13");
    await runtime.query("UPDATE public.verses SET status = 'active' WHERE verse_id = 15");
    await runtime.query("UPDATE public.profile_verse_publications SET status = 'published' WHERE verse_id = 15");
    assert.deepEqual(await pinned(A), [12, 13, 15]);
  });

  await step("client roles are refused: anon and authenticated can neither read nor write pins nor call the functions", async () => {
    for (const role of ["anon", "authenticated"]) {
      const c = await connect(role);
      clients.push(c);
      for (const sql of [
        "SELECT * FROM public.profile_verse_pins",
        "INSERT INTO public.profile_verse_pins (verse_id) VALUES (41)",
        "DELETE FROM public.profile_verse_pins",
        `SELECT public.pin_profile_verse_v1(${A}, 41)`,
        `SELECT public.unpin_profile_verse_v1(${A}, 12)`,
        `SELECT * FROM public.profile_verse_pins_v1(${A})`,
      ]) await assert.rejects(c.query(sql), (e) => e.code === "42501", `${role}: ${sql}`);
    }
    // The runtime role reads, and writes only through the functions.
    for (const sql of ["INSERT INTO public.profile_verse_pins (verse_id) VALUES (41)", "DELETE FROM public.profile_verse_pins",
      "UPDATE public.profile_verse_pins SET pinned_at = now()", "TRUNCATE public.profile_verse_pins"]) {
      await assert.rejects(runtime.query(sql), (e) => e.code === "42501", sql);
    }
    assert.equal((await runtime.query("SELECT count(*)::int AS n FROM public.profile_verse_pins")).rows[0].n, 3);
    assert.deepEqual(await pinned(A), [12, 13, 15]);
  });

  await step("verify (as service_role, rolled back) passes with live-shaped data and pins; nothing persists", async () => {
    const snapshot = await data();
    const held = await pinned();
    notices.length = 0;
    await admin.query(VERIFY);
    assert.ok(notices.includes("migration_61_verify_ok"), JSON.stringify(notices));
    assert.deepEqual(await data(), snapshot);
    assert.deepEqual(await pinned(), held);
  });

  await step("the rollback removes exactly what 61 added (catalog identical to before), keeps every other row, and re-applies", async () => {
    const snapshot = await data();
    notices.length = 0;
    await admin.query(ROLLBACK);
    assert.ok(notices.includes("m61_rollback_ok"), JSON.stringify(notices));
    assert.deepEqual(await catalog(), before);
    assert.deepEqual(await data(), snapshot);
    // Without migration 61 the API reads no pins (fail soft) and a pin change fails loudly (500), never a false success.
    assert.deepEqual(await pins.readPins(A), []);
    await assert.rejects(pinOf(A, 12), (e) => e.code === "42883");
    await assert.rejects(admin.query(ROLLBACK), /m61_rollback_precondition/);
    await admin.query("ROLLBACK");
    await admin.query(MIGRATION);
    await admin.query(ROLLBACK);
    assert.deepEqual(await catalog(), before);
  });
} finally {
  await Promise.allSettled(clients.map((c) => c.end()));
  box.stop();
}

process.stdout.write(`\n${checks.length - failures}/${checks.length} checks passed\n`);
process.exit(failures ? 1 : 0);
