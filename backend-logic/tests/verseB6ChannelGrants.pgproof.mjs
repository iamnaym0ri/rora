// VERSE-B6 owner Q6, C6-CH-GRANT: the channel-grants migration, exercised ONLY
// on a disposable PostgreSQL 17 over the live table shapes and the live
// definitions of the two authorities it patches (captured read-only on
// 2026-10-21, tests/fixtures/verseB6LiveChannelAuthority.json; the attachment
// authority keeps its CRLF bytes, and both md5s are checked against production).
//
//   G0 the disposable functions are md5-identical to production
//   G1 the migration applies, twice (idempotent)
//   G2 catalog, RLS and grants; D-066: a read through the backend's runtime
//      identity (service_role); anon/authenticated see nothing; only the
//      approve function inserts
//   G3 approve: atomic, a committed retry answers already_approved, refusals
//      (not pending, foreign owner, former member, archived channel), two
//      concurrent approvals of one request
//   G4 revoke → re-request → re-approve re-activates the same grant; a second
//      denial no longer collides; one pending request per member and channel
//   G5 attachment write authority: grant admits (announcements included);
//      revoked, other-channel, non-member and private-room cases refuse
//   G6 channel attachment bytes: the patched clause, taken verbatim from the
//      patched authorize_owned_media_v4, admits a granted member and nobody
//      the grant should not admit
//   G7 account deletion (iMac #624 SR6-07): the LIVE purge's manifest loop,
//      run verbatim with the real manifest, deletes a deleted grantee's grants
//      and detaches a deleted former owner (after a transfer) from other
//      members' grants; every account column of the table is classified
//   G8 rollback restores both production md5s exactly, DROPS the grants table
//      (no account identifier outlives it), restores the old request key only
//      when history fits; re-apply works
//
//   node tests/verseB6ChannelGrants.pgproof.mjs [--image=postgres:17] [--out=/abs/receipt.json]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { assertManifestCoversSchema, flattenManifest } from "../roraArch/contracts/accountDeletion.js";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const live = JSON.parse(read("./fixtures/verseB6LiveChannelAuthority.json")).functions;
const ATTACH = "assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)";
const MEDIA = "authorize_owned_media_v4(uuid,bigint)";
const PURGE = "purge_account_database_v2(bigint,uuid,jsonb,text)";
const MIGRATION = "VERSE_B6_2026-10-21_channel_access_grants.sql";
const ROLLBACK = "VERSE_B6_2026-10-21_channel_access_grants.rollback.sql";
const migration = read(`../scripts/sql/${MIGRATION}`);
const rollback = read(`../scripts/sql/${ROLLBACK}`);

const db = await startDisposablePostgres("b6-grants", { dataTmpfsMb: 96, image: opts.image || "postgres:17" });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const connect = async () => { const c = new pg.Client({ connectionString: db.connectionString }); await c.connect(); return c; };
const errorOf = (promise) => promise.then(() => null, (error) => error);
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const md5Of = async (sig) => (await one(`SELECT md5(pg_get_functiondef('public.${sig}'::regprocedure)) AS m`)).m;
const asService = async (sql, params = []) => {
  const c = await connect();
  try { await c.query("SET ROLE service_role"); return await c.query(sql, params); } finally { await c.end(); }
};
const approve = (requestId, owner = 10, verse = 1) => asService(
  "SELECT * FROM public.approve_channel_access_request_v1($1, $2, $3)", [verse, requestId, owner]);
const request = async (channel, user, status = "pending") => Number((await one(
  "INSERT INTO public.verse_channel_access_requests (verse_id, channel_id, user_id, status) VALUES (1, $1, $2, $3) RETURNING id", [channel, user, status])).id);
const attach = (user, channel, room = 1, sub = null) => asService(
  "SELECT public.assert_channel_hub_attachment_write_authority($1, 1, $2, $3, $4)", [user, room, channel, sub ?? user + 1000]);
// IDs: owner 10; members 20 (member), 21 (member), 22 (mod); 30 = former member.
const CH = { announcements: 1, modOnly: 2, open: 3, ownerRead: 4, privateAnnouncements: 5, archived: 6 };

try {
  // ── Live shapes (read-only catalog, 2026-10-21), minimal columns ──────────
  // Supabase's roles and default privileges (ALL on new tables, sequences and
  // functions for anon, authenticated and service_role), so the migration's
  // REVOKE/GRANT is tested against what production would hand it.
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
    CREATE TABLE public.verses (verse_id integer PRIMARY KEY, owner_user_id bigint, status text, is_predefined boolean, visibility text);
    CREATE TABLE public.verse_recipe_instances (id uuid PRIMARY KEY, verse_id bigint, recipe_key text, status text);
    CREATE TABLE public.verse_chat_rooms (id bigserial PRIMARY KEY, verse_id integer, name text, is_private boolean, status text);
    CREATE TABLE public.verse_chat_channels (id bigserial PRIMARY KEY, room_id bigint REFERENCES public.verse_chat_rooms(id) ON DELETE CASCADE,
      verse_id integer REFERENCES public.verses(verse_id) ON DELETE CASCADE, slug text, write_policy text, read_policy text,
      posting_mode text, status text, recipe_instance_id uuid);
    CREATE TABLE public.verse_memberships (id bigserial PRIMARY KEY, verse_id bigint, user_id bigint, role text, subaccount_id bigint,
      status text, metadata jsonb DEFAULT '{}'::jsonb, UNIQUE (verse_id, user_id));
    CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint, verse_id bigint);
    CREATE TABLE public.verse_chat_room_members (id bigserial PRIMARY KEY, room_id bigint, user_id bigint, status text DEFAULT 'active', UNIQUE (room_id, user_id));
    CREATE TABLE public.verse_channel_access_requests (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, channel_id bigint NOT NULL
      REFERENCES public.verse_chat_channels(id) ON DELETE CASCADE, user_id bigint NOT NULL, note text, status text NOT NULL DEFAULT 'pending',
      requested_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz, resolved_by bigint, recipe_instance_id uuid,
      CONSTRAINT verse_channel_access_requests_status_chk CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'denied'::text, 'cancelled'::text]))),
      CONSTRAINT verse_channel_access_requests_unique_open UNIQUE (channel_id, user_id, status));
    ALTER TABLE public.verse_channel_access_requests ENABLE ROW LEVEL SECURITY;
    GRANT ALL ON public.verse_channel_access_requests TO anon, authenticated, service_role;
    CREATE TABLE public.owned_media_objects (id uuid, bucket text, object_key text, owner_user_id bigint, audience text,
      created_at timestamptz, deleted_at timestamptz, provenance text, legacy_urls text[]);`);
  await db.query(`INSERT INTO public.verses VALUES (1, 10, 'active', false, 'public'), (2, 99, 'active', false, 'public');
    INSERT INTO public.verse_recipe_instances VALUES ('00000000-0000-4000-8000-000000000001', 1, 'channel_hub', 'active');
    INSERT INTO public.verse_chat_rooms (id, verse_id, name, is_private, status) VALUES (1, 1, 'Lobby', false, 'active'), (2, 1, 'Back room', true, 'active');
    INSERT INTO public.verse_chat_channels (id, room_id, verse_id, slug, write_policy, read_policy, posting_mode, status) VALUES
      (1, 1, 1, 'news', 'owner', 'members', 'announcements', 'active'),
      (2, 1, 1, 'mods', 'mod', 'mod', 'free', 'active'),
      (3, 1, 1, 'general', 'members', 'members', 'free', 'active'),
      (4, 1, 1, 'owner-notes', 'owner', 'owner', 'free', 'active'),
      (5, 2, 1, 'back-news', 'owner', 'members', 'announcements', 'active'),
      (6, 1, 1, 'old', 'members', 'members', 'free', 'archived');
    INSERT INTO public.verse_memberships (verse_id, user_id, role, subaccount_id, status) VALUES
      (1, 10, 'owner', 1010, 'active'), (1, 20, 'member', 1020, 'active'), (1, 21, 'member', 1021, 'active'),
      (1, 22, 'mod', 1022, 'active'), (1, 30, 'member', 1030, 'left');
    INSERT INTO public.verse_sub_accounts VALUES (1010, 10, 1), (1020, 20, 1), (1021, 21, 1), (1022, 22, 1), (1030, 30, 1);`);
  for (const sig of [ATTACH, MEDIA]) await db.query(live[sig].definition);

  await check("G0 the disposable authorities are md5-identical to production (the attachment one with its CRLF bytes)", async () => {
    assert.equal(await md5Of(ATTACH), live[ATTACH].md5);
    assert.equal(await md5Of(MEDIA), live[MEDIA].md5);
  });

  await check("G1 the migration applies, then applies again without change (idempotent)", async () => {
    await db.query(migration);
    const once = { a: await md5Of(ATTACH), m: await md5Of(MEDIA) };
    await db.query(migration);
    assert.deepEqual({ a: await md5Of(ATTACH), m: await md5Of(MEDIA) }, once);
    assert.notEqual(once.a, live[ATTACH].md5);
    assert.notEqual(once.m, live[MEDIA].md5);
    const def = (await one(`SELECT pg_get_functiondef('public.${ATTACH}'::regprocedure) AS d`)).d;
    assert.equal((def.match(/verse_chat_channel_grants/g) || []).length, 1);
    assert.ok(def.includes("\r\n"), "the CRLF body survives the patch");
  });

  await check("G2 catalog, RLS and grants; D-066 runtime read as service_role; anon/authenticated see nothing; only the function inserts", async () => {
    const rls = await one("SELECT relrowsecurity FROM pg_class WHERE oid = 'public.verse_chat_channel_grants'::regclass");
    assert.equal(rls.relrowsecurity, true);
    const privileges = (await db.query(`SELECT grantee, string_agg(privilege_type, ',' ORDER BY privilege_type) p FROM information_schema.role_table_grants
      WHERE table_name = 'verse_chat_channel_grants' AND grantee IN ('anon', 'authenticated', 'service_role') GROUP BY grantee`)).rows;
    assert.deepEqual(privileges, [{ grantee: "service_role", p: "SELECT,UPDATE" }]);
    const exec = (await db.query(`SELECT r.rolname FROM pg_roles r WHERE has_function_privilege(r.rolname, 'public.approve_channel_access_request_v1(integer,bigint,bigint)', 'EXECUTE')
      AND r.rolname IN ('anon', 'authenticated', 'service_role') ORDER BY 1`)).rows.map((r) => r.rolname);
    assert.deepEqual(exec, ["service_role"]);
    const runtime = await asService("SELECT count(*)::int n FROM public.verse_chat_channel_grants");
    assert.equal(runtime.rows[0].n, 0);
    assert.equal((await errorOf(asService("INSERT INTO public.verse_chat_channel_grants (verse_id, channel_id, user_id, granted_by_user_id) VALUES (1, 1, 20, 10)")))?.code, "42501");
    const anon = await connect();
    try {
      await anon.query("SET ROLE anon");
      assert.equal((await errorOf(anon.query("SELECT * FROM public.verse_chat_channel_grants")))?.code, "42501");
    } finally { await anon.end(); }
    const keys = (await db.query(`SELECT conname FROM pg_constraint WHERE conrelid = 'public.verse_chat_channel_grants'::regclass ORDER BY 1`)).rows.map((r) => r.conname);
    assert.deepEqual(keys, ["verse_chat_channel_grants_access_request_id_fkey", "verse_chat_channel_grants_channel_id_fkey",
      "verse_chat_channel_grants_channel_user_key", "verse_chat_channel_grants_pkey", "verse_chat_channel_grants_revoked_shape",
      "verse_chat_channel_grants_status_check", "verse_chat_channel_grants_verse_id_fkey"]);
  });

  await check("G3 approve is atomic; a committed retry answers already_approved; the refusals hold; two concurrent approvals of one request grant once", async () => {
    const r1 = await request(CH.announcements, 20);
    const first = (await approve(r1)).rows[0];
    assert.equal(first.outcome, "approved");
    assert.equal((await one("SELECT status FROM public.verse_channel_access_requests WHERE id = $1", [r1])).status, "approved");
    const grant = await one("SELECT * FROM public.verse_chat_channel_grants WHERE id = $1", [first.grant_id]);
    assert.deepEqual([grant.verse_id, Number(grant.channel_id), Number(grant.user_id), Number(grant.granted_by_user_id), Number(grant.access_request_id), grant.status],
      [1, CH.announcements, 20, 10, r1, "active"]);
    const retry = (await approve(r1)).rows[0];
    assert.deepEqual([retry.outcome, String(retry.grant_id)], ["already_approved", String(first.grant_id)]);
    const refused = async (requestId, owner, verse) => assert.match((await errorOf(approve(requestId, owner, verse)))?.message || "", /access_request_unavailable/);
    const denied = await request(CH.modOnly, 21, "denied");
    await refused(denied);
    const foreign = await request(CH.modOnly, 21);
    await refused(foreign, 99);          // not the owner
    await refused(foreign, 10, 2);       // another Verse's id
    const former = await request(CH.modOnly, 30);
    await refused(former);               // left the Verse
    const archived = await request(CH.archived, 21);
    await refused(archived);             // channel archived
    assert.equal(Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants")).n), 1);
    // Two owners' taps on one request at once: the row lock serializes them.
    const twin = await request(CH.ownerRead, 21);
    const [a, b] = await Promise.all([approve(twin), approve(twin)]);
    assert.deepEqual([a.rows[0].outcome, b.rows[0].outcome].sort(), ["already_approved", "approved"]);
    assert.equal(Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants WHERE channel_id = $1", [CH.ownerRead])).n), 1);
  });

  await check("G4 revoke → re-request → re-approve re-activates the same grant; repeated denials don't collide; one pending per member and channel", async () => {
    const before = await one("SELECT id FROM public.verse_chat_channel_grants WHERE channel_id = $1 AND user_id = 20", [CH.announcements]);
    await asService("UPDATE public.verse_chat_channel_grants SET status = 'revoked', revoked_at = now(), revoked_by_user_id = 10 WHERE channel_id = $1 AND user_id = 20", [CH.announcements]);
    assert.equal((await errorOf(db.query("UPDATE public.verse_chat_channel_grants SET revoked_at = NULL WHERE id = $1", [before.id])))?.code, "23514");
    const again = await request(CH.announcements, 20);
    assert.equal((await errorOf(request(CH.announcements, 20)))?.code, "23505");   // one pending
    const re = (await approve(again)).rows[0];
    assert.equal(String(re.grant_id), String(before.id));
    const row = await one("SELECT status, revoked_at, access_request_id FROM public.verse_chat_channel_grants WHERE id = $1", [before.id]);
    assert.deepEqual([row.status, row.revoked_at, Number(row.access_request_id)], ["active", null, again]);
    await request(CH.modOnly, 22, "denied");
    await request(CH.modOnly, 22, "denied");                          // was a 23505 under the old key
    assert.equal(Number((await one("SELECT count(*) n FROM public.verse_channel_access_requests WHERE user_id = 20 AND channel_id = $1 AND status = 'approved'", [CH.announcements])).n), 2);
  });

  await check("G5 attachment write authority: an active grant admits (announcements, owner-write); revoked, other-channel, non-member and private-room cases refuse", async () => {
    const denied = async (...args) => assert.match((await errorOf(attach(...args)))?.message || "", /channel_hub_attachment_authority_denied/);
    await attach(20, CH.announcements);                    // granted (re-activated in G4)
    await denied(21, CH.announcements);                    // no grant
    await attach(21, CH.ownerRead);                        // granted in G3 (owner-write channel)
    await asService("UPDATE public.verse_chat_channel_grants SET status = 'revoked', revoked_at = now(), revoked_by_user_id = 10 WHERE channel_id = $1 AND user_id = 21", [CH.ownerRead]);
    await denied(21, CH.ownerRead);                        // revoked
    await denied(20, CH.modOnly);                          // grant is per channel
    await attach(22, CH.modOnly);                          // a mod needs no grant
    await db.query("INSERT INTO public.verse_chat_channel_grants (verse_id, channel_id, user_id, granted_by_user_id) VALUES (1, $1, 30, 10)", [CH.announcements]);
    await denied(30, CH.announcements);                    // former member: membership still required
    await db.query("INSERT INTO public.verse_chat_channel_grants (verse_id, channel_id, user_id, granted_by_user_id) VALUES (1, $1, 20, 10)", [CH.privateAnnouncements]);
    await denied(20, CH.privateAnnouncements, 2);          // private room without admission
    await db.query("INSERT INTO public.verse_chat_room_members (room_id, user_id) VALUES (2, 20)");
    await attach(20, CH.privateAnnouncements, 2);          // admitted to the room + granted
  });

  await check("G6 channel attachment bytes: the patched clause (verbatim from authorize_owned_media_v4) admits exactly the granted member", async () => {
    const def = (await one(`SELECT pg_get_functiondef('public.${MEDIA}'::regprocedure) AS d`)).d;
    const start = def.indexOf("allowed:=allowed OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id");
    const marker = def.indexOf("/* VERSE-B6 C6-CH-GRANT */", start);
    assert.ok(start > 0 && marker > start, "the patched channel clause is where the anchor was");
    const end = def.indexOf(";", marker);
    const clause = def.slice(start + "allowed:=allowed OR ".length, end).replace(/\bp_viewer\b/g, "$7::bigint");
    const allowed = async (viewer, channel) => {
      const c = await one(`SELECT c.id channel_id, c.room_id, c.read_policy, room.is_private, v.verse_id, v.owner_user_id
        FROM public.verse_chat_channels c JOIN public.verse_chat_rooms room ON room.id = c.room_id JOIN public.verses v ON v.verse_id = c.verse_id WHERE c.id = $1`, [channel]);
      return (await one(`SELECT ${clause} AS ok FROM (SELECT $1::bigint channel_id, $2::bigint room_id, $3::text read_policy, $4::boolean is_private,
        $5::integer verse_id, $6::bigint owner_user_id) r`, [c.channel_id, c.room_id, c.read_policy, c.is_private, c.verse_id, c.owner_user_id, viewer])).ok;
    };
    assert.equal(await allowed(21, CH.modOnly), false);    // member, mod-read channel
    await db.query("INSERT INTO public.verse_chat_channel_grants (verse_id, channel_id, user_id, granted_by_user_id) VALUES (1, $1, 21, 10)", [CH.modOnly]);
    assert.equal(await allowed(21, CH.modOnly), true);     // granted
    assert.equal(await allowed(21, CH.ownerRead), false);  // revoked in G5
    assert.equal(await allowed(20, CH.ownerRead), false);  // never granted
    assert.equal(await allowed(30, CH.announcements), false); // former member with a stale grant: refused
    assert.equal(await allowed(20, CH.privateAnnouncements), true);    // admitted + granted
    await db.query("DELETE FROM public.verse_chat_room_members WHERE room_id = 2 AND user_id = 20");
    assert.equal(await allowed(20, CH.privateAnnouncements), false);   // private room still decides
    assert.equal(await allowed(10, CH.ownerRead), true);   // the owner, unchanged
    assert.equal(await allowed(22, CH.modOnly), true);     // a mod, unchanged
  });

  await check("G7 account deletion: the live purge loop with the real manifest deletes a grantee's grants and detaches a former owner from others' grants; every account column is classified", async () => {
    const definition = live[PURGE].definition;
    const from = definition.indexOf(" FOR e IN SELECT value FROM jsonb_array_elements(p_manifest)");
    const to = definition.indexOf(" END LOOP;", from) + " END LOOP;".length;
    assert.ok(from > 0 && to > from, "the manifest loop is in the live purge definition");
    const loop = definition.slice(from, to);
    // The real manifest's entries for this table (only it exists here).
    const manifest = flattenManifest().filter((entry) => entry.table === "verse_chat_channel_grants");
    assert.deepEqual(manifest.map((e) => `${e.column}:${e.disposition}`).sort(),
      ["granted_by_user_id:anonymise", "revoked_by_user_id:anonymise", "user_id:purge"]);
    const accountColumns = (await db.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'verse_chat_channel_grants'
      AND column_name IN ('user_id', 'granted_by_user_id', 'revoked_by_user_id', 'granted_by', 'revoked_by') ORDER BY 1`)).rows.map((r) => r.column_name);
    assert.deepEqual(accountColumns, ["granted_by_user_id", "revoked_by_user_id", "user_id"]);
    assert.equal(assertManifestCoversSchema([{ table: "verse_chat_channel_grants", columns: accountColumns }]).ok, true);
    // No account FK: the purge's FK census needs no entry (and none exists).
    const fks = (await db.query(`SELECT confrelid::regclass::text t FROM pg_constraint WHERE conrelid = 'public.verse_chat_channel_grants'::regclass AND contype = 'f' ORDER BY 1`)).rows.map((r) => r.t);
    assert.deepEqual(fks, ["verse_channel_access_requests", "verse_chat_channels", "verses"]);
    const purge = (uid) => db.query(`DO $purge$ DECLARE e jsonb; n int; report jsonb := '[]'::jsonb; uid bigint := ${Number(uid)};
      p_manifest jsonb := '${JSON.stringify(manifest)}'::jsonb; BEGIN ${loop} END $purge$;`);
    const rowsWith = async (uid) => Number((await one(`SELECT count(*) n FROM public.verse_chat_channel_grants
      WHERE user_id = $1 OR granted_by_user_id = $1 OR revoked_by_user_id = $1`, [uid])).n);
    // Recipient: member 21 deletes their account; their grants go, others stay.
    const before = Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants")).n);
    const own21 = Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants WHERE user_id = 21")).n);
    assert.ok(own21 > 0);
    await purge(21);
    assert.equal(await rowsWith(21), 0);
    assert.equal(Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants")).n), before - own21);
    // Former owner: the Verse moves to owner 99; owner 10, who granted and
    // withdrew grants, then deletes their account. The members' grants stay,
    // without owner 10's id; a revoked grant stays revoked.
    // Owner 10 withdraws former member 30's grant (so both actor columns hold 10).
    await asService("UPDATE public.verse_chat_channel_grants SET status = 'revoked', revoked_at = now(), revoked_by_user_id = 10 WHERE user_id = 30 AND channel_id = $1", [CH.announcements]);
    await db.query("UPDATE public.verses SET owner_user_id = 99 WHERE verse_id = 1");
    const remaining = Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants")).n);
    assert.ok(Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants WHERE granted_by_user_id = 10")).n) > 0);
    assert.ok(Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants WHERE revoked_by_user_id = 10")).n) > 0);
    await purge(10);
    assert.equal(await rowsWith(10), 0);
    assert.equal(Number((await one("SELECT count(*) n FROM public.verse_chat_channel_grants")).n), remaining);
    const shape = await one(`SELECT count(*) FILTER (WHERE status = 'revoked' AND revoked_at IS NOT NULL) revoked,
      count(*) FILTER (WHERE status = 'active') active FROM public.verse_chat_channel_grants`);
    assert.ok(Number(shape.revoked) > 0 && Number(shape.active) > 0);
    // A detached grant still admits its holder (member 20's announcements grant).
    await attach(20, CH.announcements);
    await db.query("UPDATE public.verses SET owner_user_id = 10 WHERE verse_id = 1");
  });

  await check("G8 rollback restores both production md5s exactly, drops the grants table (no account id outlives it), keeps the one-pending index while history needs it; re-apply works", async () => {
    const notices = [];
    const c = await connect();
    try {
      c.on("notice", (n) => notices.push(n.message));
      await c.query(rollback);
    } finally { await c.end(); }
    assert.equal(await md5Of(ATTACH), live[ATTACH].md5);
    assert.equal(await md5Of(MEDIA), live[MEDIA].md5);
    assert.equal((await one("SELECT to_regprocedure('public.approve_channel_access_request_v1(integer,bigint,bigint)') AS f")).f, null);
    assert.equal((await one("SELECT to_regclass('public.verse_chat_channel_grants') AS t")).t, null);
    // History has two denials and two approvals for one member and channel.
    assert.ok(notices.some((n) => /one-pending index is kept/.test(n)), notices.join(" | "));
    assert.equal(Number((await one("SELECT count(*) n FROM pg_indexes WHERE indexname = 'verse_channel_access_requests_one_pending'")).n), 1);
    // With history that fits, the old key comes back.
    await db.query("DELETE FROM public.verse_channel_access_requests WHERE id NOT IN (SELECT min(id) FROM public.verse_channel_access_requests GROUP BY channel_id, user_id, status)");
    await db.query(rollback);
    assert.equal(Number((await one("SELECT count(*) n FROM pg_constraint WHERE conname = 'verse_channel_access_requests_unique_open'")).n), 1);
    await db.query(migration);
    assert.notEqual(await md5Of(ATTACH), live[ATTACH].md5);
    assert.equal((await approve(await request(CH.open, 21))).rows[0].outcome, "approved");
  });

  const receipt = {
    proof: "tests/verseB6ChannelGrants.pgproof.mjs", ranAt: new Date().toISOString(),
    server: (await one("SHOW server_version")).server_version, image: opts.image || "postgres:17",
    migration: { file: MIGRATION, sha256: sha256(migration) }, rollback: { file: ROLLBACK, sha256: sha256(rollback) },
    liveFunctionMd5: { [ATTACH]: live[ATTACH].md5, [MEDIA]: live[MEDIA].md5, [PURGE]: live[PURGE].md5 }, cells,
  };
  if (opts.out) writeFileSync(opts.out, `${JSON.stringify(receipt, null, 2)}\n`);
  process.stdout.write(`ALL ${cells.length} CELLS PASS on PostgreSQL ${receipt.server}; migration sha256 ${receipt.migration.sha256}\n`);
} finally {
  db.stop();
}
