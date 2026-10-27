// VERSE-B6S2 CP-09 — Command Panel writes through the REAL route handlers on a
// disposable PostgreSQL 17 (docker, postgres:17), each write followed by a
// fresh read of the rows it changed.
//
// The shared service-role client (`shared/db.js` `supabase`) has its `from` and
// `rpc` pointed at tests/helpers/pgRestSubset.mjs, so every model the handlers
// call (verseModel, verseHubModel, configCoreModel, ownerAuditService) runs its
// own query against real rows. Only the auth and rate-limit middleware are
// skipped: each handler is the route's own last function, given a fixed
// `req.user`. Database functions are the repository's: the LIVE leave and
// rejoin functions (tests/fixtures/mainBatch5LivePersonaLifecycle.sql, read
// 2026-10-18), the live mutate_self_verse_membership_v1 (2026-08-06 authority
// migration), B6S2_2026-10-26_verse_custom_role_identity.sql and (turn 15)
// B6S2_2026-10-26_moderation_report_decision.sql.
//
//   L  Leave (S10): owner refused with no write; a member leaves → the persona
//      and membership rows read back dormant with purge_after = left + 30 days;
//      a second Leave refused with no write; the purge script's selection takes
//      the persona only after the window; rejoin through the live
//      ensure_self_verse_identity_v1 gets the same persona back, timer cleared.
//   A  Archive and restore (S23): a moderator refused with no write; the owner
//      archives → status reads back archived, everything else unchanged, one
//      audit row; enter afterwards refused for the owner and a member; the
//      archived list; restore → active and the slug resolves again; a repeated
//      restore is idempotent (no write).
//   I  Invites (CP-04, O3) through the routes' handlers: mint → the row stores
//      only the hash; the list never carries a token; a member is refused;
//      revoke reads back and repeats idempotently; another Verse's invite is 404.
//   M  Member actions (CP-04, O7) through moderateChannelHubMember: a timeout
//      reads back on the membership; a moderator can't act on a peer; a kick
//      reads back; a second kick of the departed member is member_not_active.
//   D  Decisions (CP-04 increment 2, android #812 R1/R3) through the moderation
//      router's own handlers, on the live report tables plus the repository's
//      2026-08-20 hardening and VERSE-B6 open-uniqueness migrations: a custom
//      role that may review is refused a decision with no write; a moderator's
//      decision reads back; the same decision again is `replayed`, writes
//      nothing and keeps who decided and when; an owner's note reads back in
//      that member's filtered history, and a moderator can't read it.
//   M5–M7, F, C, S (CP-09 write inventory, turn 9): end a timeout, ban and
//      unban read back on the membership; a member files a report about a
//      member through the route handler (the row reads back; the same report
//      again is the open duplicate, one row); the owner creates a room, renames
//      it, creates a channel, changes its policies and archives it, each read
//      back, and a moderator is refused with no write; the owner completes a
//      declared setup task (row reads back, repeat is one row), an undeclared
//      task and a member are refused with no write. Table shapes for rooms,
//      channels and setup tasks come from the models' own column lists, not
//      the live catalog.
//   R  Roles (CP-04): PUT /verses/:id/roles on the database function path: an
//      unconfirmed removal of a held role answers ROLE_IN_USE and changes
//      nothing; a confirmed one saves and clears the holder in place (other
//      metadata kept); GET /verses/:id/roles reads the result back.
//      SR-ROLES-CAS-01: a save from a stale `rolesRevision` is 409
//      REVISION_CONFLICT with no write; one from the current revision lands
//      through the function with p_expected_roles, and its answer's revision
//      equals the next GET's (the hash survives a real jsonb round-trip).
//   X  Channel access (CP-04, O9; SR-CP04-PG-ACCESS-01): a member requests
//      access to a restricted channel, the owner approves it through the
//      Stage 1 approve function (the grant and the approved request read back),
//      a resend is replayed, the exact grant read, a withdrawal (revoked reads
//      back; again is 404), a re-request declined and the decline replayed, and
//      a moderator refused at every step with no write. The request table is
//      the live shape; the grants table and approve function are sections 1–3
//      of VERSE_B6_2026-10-21_channel_access_grants.sql, verbatim.
//   G  CP09-SRV-GAPS-01 (turn 33): roster and member context per tier (no notes),
//      the role list's gate, role assignment through the HTTP schema, the queue's
//      target summary, mark reviewing, escalate (owner-only resolution) and
//      restricted channels, each read back from the database. G23 (turn 35):
//      the Hub fields the declared forms send (private room, channel slug,
//      kind, posting mode), read back field by field.
//   V  Verse-target reports (CP-04, O1/O2; SR-CP04-PG-VREPORT-01): a member of
//      a Reader and of a Showcase Verse reports the Verse itself through the
//      route (the row reads back, target_type verse); the same report is the
//      duplicate; a non-member is refused with no write.
//
// Run: node tests/verseB6S2CommandPanelWritesPgProof.mjs
// Evidence: docs/reports/verse-batch6/stage2/evidence/s2-cp09-panel-writes-pgproof.txt

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET ||= "b6s2-pgproof";
process.env.FRONTEND_URL ||= "https://app.rora.test";

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const LIFECYCLE_FNS = read("./fixtures/mainBatch5LivePersonaLifecycle.sql");
const AUTHORITY = read("../scripts/sql/2026-08-06_self_verse_membership_identity_authority.sql");
const ROLE_MIGRATION = read("../scripts/sql/B6S2_2026-10-26_verse_custom_role_identity.sql");
const PROTECTED_TOKENS = read("../scripts/sql/2026-09-13_protected_tokens.sql");
// The report tables' live shape, as the moderation-plane proof reproduces it from
// the production catalog, then the repository's migrations on top.
const PLANE_PROOF = read("./moderationPlaneHardeningPgProof.mjs");
const REPORTS_LIVE_SHAPE = PLANE_PROOF.slice(PLANE_PROOF.indexOf("const LIVE_SHAPE = `") + "const LIVE_SHAPE = `".length, PLANE_PROOF.indexOf("`;", PLANE_PROOF.indexOf("const LIVE_SHAPE = `")));
const REPORTS_HARDENING = read("../scripts/sql/2026-08-20_moderation_plane_hardening.sql");
// Migration #4 (iMac SR-EE2-02, #851): a decision and its history in one transaction.
const REPORT_DECISION = read("../scripts/sql/B6S2_2026-10-26_moderation_report_decision.sql");
const REPORTS_OPEN_UNIQUE = read("../scripts/sql/VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql");
const mutateStart = AUTHORITY.indexOf("CREATE OR REPLACE FUNCTION public.mutate_self_verse_membership_v1(");
const MUTATE_FN = AUTHORITY.slice(mutateStart, AUTHORITY.indexOf("$function$;", mutateStart) + "$function$;".length);

const { supabase } = await import("../shared/db.js");
const verseService = await import("../verseArch/verseService.js");
const verseHub = await import("../roraArch/services/verseHubService.js");
const verseModel = await import("../verseArch/verseModel.js");
const { default: lifecycleRouter } = await import("../verseArch/lifecycle/verseLifecycleRoutes.js");
const { default: rolesRouter } = await import("../verseArch/governance/verseRolesRoutes.js");
const { default: moderationRouter } = await import("../verseArch/moderationRoutes.js");

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });

const VERSE = 81, SLUG = "cp09hub", TEMPLATE = "cp09_hub";
const U = { OWNER: 7, MEMBER: 21, HELPER: 22, MOD: 23 };
const ROLES = [
  { id: "helper", label: "Helper", capabilities: ["verse.members.moderate"] },
  { id: "curator", label: "Curator", capabilities: ["verse.resources.manage"] },
];

// The route's own handler: the last function on the route, after requireAuth
// and the rate limiter.
function handlerOf(router, method, path) {
  const layer = router.stack.find((l) => l.route?.path === path && l.route.methods[method]);
  if (!layer) throw new Error(`no ${method} ${path}`);
  const stack = layer.route.stack;
  return stack[stack.length - 1].handle;
}
async function call(handler, { user, params = {}, body = {}, query = {} }) {
  const req = { user: user ? { id: user } : undefined, params, body, query, headers: {}, get: () => undefined, session: null };
  return await new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, locals: {}, headers: {},
      status(code) { this.statusCode = code; return this; },
      set(k, v) { this.headers[k] = v; return this; },
      setHeader(k, v) { this.headers[k] = v; },
      json(body) { resolve({ status: this.statusCode, body }); return this; },
      send(body) { resolve({ status: this.statusCode, body }); return this; },
      end() { resolve({ status: this.statusCode, body: null }); return this; },
    };
    Promise.resolve(handler(req, res, (err) => (err ? reject(err) : resolve({ status: "next" })))).catch(reject);
  });
}

const pgdb = await startDisposablePostgres("b6s2-cp09", { image: "postgres:17" });
const client = new pg.Client({
  connectionString: pgdb.connectionString,
  types: { getTypeParser: (oid, format) => (oid === 20 ? Number : oid === 1184 ? (v) => new Date(v).toISOString() : pg.types.getTypeParser(oid, format)) },
});
const log = [];
const writesIn = (from) => log.slice(from).filter((s) => s.op !== "select");
// CP-05 readiness (turn 23): the lifecycle answers (owner O6, LG-ALL-LIFE-01,
// LG-ALL-AUD-04) as contract fixtures, captured from the real handlers on this
// database. Times and trace ids are scrubbed; UPDATE_CONTRACT_FIXTURES=1 writes.
const LIFE_FIXTURES = [];
const lifecycleFixture = (name, route, note, resultState, res) => LIFE_FIXTURES.push({ name, route, note, resultState, res });
const scrubVolatile = (value) => JSON.parse(JSON.stringify(value)
  .replace(/"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})"/g, '"<time>"')
  .replace(/"tr_[^"]*"/g, '"<trace id>"'));
try {
  await client.connect();
  // SR-AD8-TEST-01: the leave function's 30 days are calendar days in the
  // session's time zone. PROOF_SESSION_TZ runs the whole proof in another zone
  // (e.g. America/Chicago, where 30 days from late October span the DST end).
  if (process.env.PROOF_SESSION_TZ) await client.query(`SELECT set_config('TimeZone', $1, false)`, [process.env.PROOF_SESSION_TZ]);
  await client.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE TABLE public.verses (verse_id bigint PRIMARY KEY, slug text, template_key text, is_predefined boolean DEFAULT false,
      owner_user_id bigint, visibility text, status text NOT NULL DEFAULT 'active', compiled_payload jsonb DEFAULT '{}',
      builder_config jsonb, payload_version integer, governance jsonb, founding_at timestamptz);
    CREATE TABLE public.verse_sub_accounts (id bigserial PRIMARY KEY, user_id bigint NOT NULL, versetype text NOT NULL, profiledata jsonb, acc_settings jsonb,
      is_default boolean DEFAULT false, is_pinned boolean DEFAULT false, display_slot integer, deactivated_at timestamptz, last_active_at timestamptz,
      created_at timestamptz DEFAULT now(), purge_after timestamptz, purged_at timestamptz, leave_reason text, show_backer_badge boolean NOT NULL DEFAULT true,
      verse_id bigint REFERENCES public.verses(verse_id) ON DELETE SET NULL);
    CREATE UNIQUE INDEX verse_sub_accounts_user_verse_uniq ON public.verse_sub_accounts(user_id, verse_id) WHERE verse_id IS NOT NULL;
    CREATE TABLE public.verse_memberships (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, user_id bigint NOT NULL, role text NOT NULL DEFAULT 'member',
      subaccount_id bigint REFERENCES public.verse_sub_accounts(id), status text NOT NULL DEFAULT 'active', joined_at timestamptz NOT NULL DEFAULT now(),
      created_at timestamptz NOT NULL DEFAULT now(), metadata jsonb NOT NULL DEFAULT '{}', UNIQUE(verse_id, user_id));
    CREATE TABLE public.verse_recipe_instances (id bigserial PRIMARY KEY, verse_id bigint, archetype_key text, recipe_key text, variant_key text,
      mode_key text, starter_key text, recipe_version text, catalog_version text, status text);
    CREATE TABLE public.verse_owner_audit_events (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, actor_user_id bigint, actor_subaccount_id bigint,
      action_type text NOT NULL, target_type text, target_id text, summary text, before_state jsonb, after_state jsonb, impact jsonb,
      metadata jsonb NOT NULL DEFAULT '{}', trace_id text, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.rora_main_settings (user_id bigint PRIMARY KEY, settings jsonb, updated_at timestamptz);
    CREATE TABLE public.verse_chat_rooms (id bigserial PRIMARY KEY, verse_id bigint, name text, topic text, is_private boolean DEFAULT false,
      created_by bigint, created_at timestamptz DEFAULT now(), status text DEFAULT 'active', sort_index int DEFAULT 0);
    CREATE TABLE public.verse_audit_events (id bigserial PRIMARY KEY, verse_id bigint, actor_user_id bigint, event_type text, entity_type text,
      entity_id text, summary text, metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz DEFAULT now());
    GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
  `);
  await client.query(LIFECYCLE_FNS);
  await client.query(MUTATE_FN);
  await client.query(ROLE_MIGRATION);
  // Invites: the original table, then the repository's protected-tokens migration (hash + tail).
  await client.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public; CREATE SCHEMA IF NOT EXISTS extensions;
    CREATE OR REPLACE FUNCTION extensions.digest(text, text) RETURNS bytea LANGUAGE sql IMMUTABLE AS $$ SELECT public.digest($1, $2) $$;
    CREATE TABLE public.email_verification_codes (id bigserial PRIMARY KEY, attempts int NOT NULL DEFAULT 0, max_attempts int NOT NULL DEFAULT 8, consumed_at timestamptz, expires_at timestamptz);
    CREATE TABLE public.verse_invites (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, created_by bigint NOT NULL, token text UNIQUE NOT NULL,
      expires_at timestamptz NOT NULL, max_uses int, use_count int NOT NULL DEFAULT 0, revoked_at timestamptz, created_at timestamptz DEFAULT now());
    CREATE TABLE public.rora (id bigint PRIMARY KEY, username text, name text);
  `);
  await client.query(PROTECTED_TOKENS);
  await client.query(REPORTS_LIVE_SHAPE);
  await client.query(REPORTS_HARDENING);
  await client.query(REPORTS_OPEN_UNIQUE);
  await client.query(REPORT_DECISION);
  // Rooms and channels: the columns verseModel selects and writes (VERSE_CHANNEL_SELECT_COLS).
  // The instance read (RECIPE_INSTANCE_SELECT_COLS) names more columns than L/A needed.
  await client.query(`
    ALTER TABLE public.verse_recipe_instances ADD COLUMN compiled_recipe_hash text, ADD COLUMN created_by bigint,
      ADD COLUMN created_at timestamptz DEFAULT now(), ADD COLUMN updated_at timestamptz, ADD COLUMN source_builder_config jsonb,
      ADD COLUMN compiled_recipe_snapshot jsonb, ADD COLUMN design_profile jsonb, ADD COLUMN runtime_flags jsonb, ADD COLUMN drift_state jsonb;
    CREATE TABLE public.verse_chat_channels (id bigserial PRIMARY KEY, room_id bigint NOT NULL REFERENCES public.verse_chat_rooms(id),
      verse_id bigint NOT NULL, slug text NOT NULL, name text, kind text NOT NULL DEFAULT 'text', topic text,
      write_policy text NOT NULL DEFAULT 'members', read_policy text NOT NULL DEFAULT 'members', posting_mode text NOT NULL DEFAULT 'free',
      sort_index int NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'active', created_by bigint, created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz, recipe_instance_id bigint, recipe_origin_key text, recipe_origin_kind text, UNIQUE (room_id, slug));
    CREATE TABLE public.verse_chat_room_members (id bigserial PRIMARY KEY, room_id bigint NOT NULL, user_id bigint NOT NULL,
      status text NOT NULL DEFAULT 'active', invited_by bigint, created_at timestamptz DEFAULT now(), UNIQUE (room_id, user_id));
    CREATE TABLE public.verse_channel_pins (id bigserial PRIMARY KEY, channel_id bigint NOT NULL, verse_id bigint NOT NULL, message_id text,
      kind text NOT NULL DEFAULT 'message', title text, body text, pinned_by bigint, pinned_at timestamptz NOT NULL DEFAULT now(), sort_index int DEFAULT 0);
    CREATE TABLE public.verse_setup_tasks (verse_id bigint NOT NULL, user_id bigint NOT NULL, task_key text NOT NULL,
      completed_at timestamptz NOT NULL, PRIMARY KEY (verse_id, user_id, task_key));
  `);
  await client.query("GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role");
  await client.query("GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role");
  await client.query(`INSERT INTO verses (verse_id, slug, template_key, owner_user_id, visibility, status, compiled_payload, governance) VALUES
    ($1, $2, $3, $4, 'public', 'active', '{"name":"CP09 Hub","manifest":{"recipe":{"key":"channel_hub"}}}', $5::jsonb)`,
  [VERSE, SLUG, TEMPLATE, U.OWNER, JSON.stringify({ roles: ROLES, moderation: { roraAssist: "off" } })]);
  await client.query(`INSERT INTO verse_recipe_instances (verse_id, archetype_key, recipe_key, status) VALUES ($1, 'community', 'channel_hub', 'active')`, [VERSE]);
  await client.query(`INSERT INTO verse_sub_accounts (id, user_id, versetype, verse_id, profiledata, acc_settings) VALUES
    (701, $1, $2, $3, '{"displayName":"Owner"}', '{}'), (721, $4, $2, $3, '{"displayName":"Leaver"}', '{"theme":"dark"}'),
    (722, $5, $2, $3, '{"displayName":"Helper"}', '{}'), (723, $6, $2, $3, '{"displayName":"Mod"}', '{}')`,
  [U.OWNER, TEMPLATE, VERSE, U.MEMBER, U.HELPER, U.MOD]);
  await client.query(`INSERT INTO verse_memberships (verse_id, user_id, role, subaccount_id, status, metadata) VALUES
    ($1, $2, 'owner', 701, 'active', '{}'), ($1, $3, 'member', 721, 'active', '{}'),
    ($1, $4, 'member', 722, 'active', '{"custom_role":"helper","mute_note":"owner-only note"}'), ($1, $5, 'mod', 723, 'active', '{}')`,
  [VERSE, U.OWNER, U.MEMBER, U.HELPER, U.MOD]);

  // X: the channel-access request table (live shape, as tests/verseB6ChannelGrants.pgproof.mjs
  // reproduces it), then sections 1–3 of the Stage 1 grants migration, verbatim.
  await client.query(`CREATE TABLE public.verse_channel_access_requests (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, channel_id bigint NOT NULL
      REFERENCES public.verse_chat_channels(id) ON DELETE CASCADE, user_id bigint NOT NULL, note text, status text NOT NULL DEFAULT 'pending',
      requested_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz, resolved_by bigint, recipe_instance_id uuid,
      CONSTRAINT verse_channel_access_requests_status_chk CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'denied'::text, 'cancelled'::text]))),
      CONSTRAINT verse_channel_access_requests_unique_open UNIQUE (channel_id, user_id, status));
    GRANT ALL ON public.verse_channel_access_requests TO service_role;`);
  const GRANTS_SQL = fs.readFileSync(new URL("../scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.sql", import.meta.url), "utf8");
  await client.query(GRANTS_SQL.slice(GRANTS_SQL.indexOf("-- 1. Grants"), GRANTS_SQL.indexOf("-- 4a.")));

  const db = createPgRestSubset(client, { log });
  supabase.from = (table) => db.from(table);
  supabase.rpc = (name, args) => db.rpc(name, args);

  const one = async (sql, params = []) => (await client.query(sql, params)).rows[0];
  const persona = (id) => one("SELECT id, deactivated_at, purge_after, purged_at, leave_reason, profiledata, acc_settings FROM verse_sub_accounts WHERE id = $1", [id]);
  const membership = (user) => one("SELECT id, status, role, subaccount_id, metadata FROM verse_memberships WHERE verse_id = $1 AND user_id = $2", [VERSE, user]);
  const snapshot = async () => JSON.stringify((await client.query(`SELECT
      (SELECT jsonb_agg(m ORDER BY id) FROM verse_memberships m) m, (SELECT jsonb_agg(s ORDER BY id) FROM verse_sub_accounts s) s,
      (SELECT to_jsonb(v) - 'status' FROM verses v WHERE verse_id = ${VERSE}) v`)).rows[0]);

  // ── L: Leave ─────────────────────────────────────────────────────────────
  let mark = log.length;
  const ownerLeave = await call(verseHub.leaveVerse, { user: U.OWNER, body: { verseId: VERSE } });
  check("L1 the owner can't leave: 403 VERSE_OWNER_CANNOT_LEAVE, no write", ownerLeave.status === 403
    && ownerLeave.body?.code === "VERSE_OWNER_CANNOT_LEAVE" && writesIn(mark).length === 0, JSON.stringify(ownerLeave.body));

  const before = await persona(721);
  const left = await call(verseHub.leaveVerse, { user: U.MEMBER, body: { verseId: VERSE, reason: "moving on" } });
  const afterLeave = await persona(721);
  const leftMembership = await membership(U.MEMBER);
  // SR-AD8-TEST-01 (iMac #860): the live function sets purge_after = now() + interval '30 days',
  // calendar days in the session's zone, so the elapsed hours are 720 in UTC (production's
  // session zone) and 719 or 721 across a DST change. Assert the calendar rule, in the same
  // session as the call, and report the hours and the zone.
  const window = await one(`SELECT purge_after = deactivated_at + interval '30 days' AS exact,
      extract(epoch FROM purge_after - deactivated_at) / 3600 AS hours, current_setting('TimeZone') AS zone
      FROM verse_sub_accounts WHERE id = 721`);
  check("L2 a member leaves: 200; the answer's purgeAfter / canRejoinBefore are the stored purge_after", left.status === 200
    && left.body.purgeAfter === afterLeave.purge_after && left.body.canRejoinBefore === afterLeave.purge_after, JSON.stringify(left.body));
  check("L3 fresh read: membership inactive; persona dormant with purge_after = left + exactly 30 days; reason kept", leftMembership.status === "inactive"
    && afterLeave.deactivated_at && window?.exact === true && afterLeave.leave_reason === "moving on" && afterLeave.purged_at === null,
  `30 calendar days: ${window?.exact}; ${Number(window?.hours)} h in session zone ${window?.zone}`);
  check("L4 the persona's profile and settings are kept while dormant", JSON.stringify(afterLeave.profiledata) === JSON.stringify(before.profiledata)
    && JSON.stringify(afterLeave.acc_settings) === JSON.stringify(before.acc_settings));

  mark = log.length;
  lifecycleFixture("lifecycle.leave.refused-owner", "POST /rora/main/verses/leave", "The owner can't leave their own Verse; nothing written.", "refused_permission", ownerLeave);
  lifecycleFixture("lifecycle.leave.confirmed", "POST /rora/main/verses/leave", "A member leaves: purgeAfter/canRejoinBefore are the stored purge_after (30 calendar days); the persona is kept until then.", "confirmed", left);
  const again = await call(verseHub.leaveVerse, { user: U.MEMBER, body: { verseId: VERSE } });
  lifecycleFixture("lifecycle.leave.already-left", "POST /rora/main/verses/leave", "Leave again after leaving: refused, nothing written.", "refused_invalid", again);
  check("L5 a second Leave: 400 VERSE_ALREADY_LEFT (SR-LIFE-CODE-01), no write", again.status === 400 && again.body?.code === "VERSE_ALREADY_LEFT"
    && writesIn(mark).length === 0, JSON.stringify(again.body));

  // scripts/purgeVerseSubaccounts.js: deactivated, not purged, purge_after < now.
  const purgeSel = (at) => client.query(`SELECT id FROM verse_sub_accounts WHERE deactivated_at IS NOT NULL AND purged_at IS NULL AND purge_after < $1::timestamptz`, [at]);
  const day29 = new Date(Date.parse(afterLeave.deactivated_at) + 29 * 24 * 3600 * 1000).toISOString();
  const day31 = new Date(Date.parse(afterLeave.deactivated_at) + 31 * 24 * 3600 * 1000).toISOString();
  check("L6 the purge script's selection: not on day 29, yes on day 31", (await purgeSel(day29)).rowCount === 0
    && (await purgeSel(day31)).rows.some((r) => Number(r.id) === 721));

  const rejoin = (await client.query(`SELECT * FROM ensure_self_verse_identity_v1($1, $2, $3, '{}'::jsonb, '{}'::jsonb)`, [U.MEMBER, VERSE, TEMPLATE])).rows[0];
  const back = await persona(721);
  check("L7 rejoin inside the window (live ensure_self_verse_identity_v1): the same persona 721, timer cleared, profile kept, membership active",
    Number(rejoin.id) === 721 && back.deactivated_at === null && back.purge_after === null && back.profiledata?.displayName === "Leaver"
    && (await membership(U.MEMBER)).status === "active");

  // ── A: Archive, enter after archive, restore ─────────────────────────────
  const archive = handlerOf(lifecycleRouter, "post", "/:id/archive");
  const restore = handlerOf(lifecycleRouter, "post", "/:id/restore");
  const archivedList = handlerOf(lifecycleRouter, "get", "/archived");
  const status = async () => (await one("SELECT status FROM verses WHERE verse_id = $1", [VERSE])).status;
  const audits = async () => (await client.query("SELECT action_type, actor_user_id, before_state, after_state FROM verse_owner_audit_events WHERE verse_id = $1 ORDER BY id", [VERSE])).rows;

  mark = log.length;
  const modArchive = await call(archive, { user: U.MOD, params: { id: String(VERSE) } });
  check("A1 a moderator can't archive: 403 not_verse_owner, no write, still active", modArchive.status === 403
    && modArchive.body?.code === "not_verse_owner" && writesIn(mark).length === 0 && await status() === "active", JSON.stringify(modArchive.body));

  const preArchive = await snapshot();
  const auditsBefore = (await audits()).length;
  const archived = await call(archive, { user: U.OWNER, params: { id: String(VERSE) } });
  check("A2 the owner archives: 200 archived (from active, changed); fresh read archived", archived.status === 200
    && archived.body.status === "archived" && archived.body.previousStatus === "active" && archived.body.changed === true
    && await status() === "archived", JSON.stringify(archived.body));
  check("A3 archive changes one column: memberships, personas and every other Verse column read back identical", await snapshot() === preArchive);
  const archiveAudit = (await audits()).slice(auditsBefore);
  check("A4 one owner audit row: active → archived, actor the owner", archiveAudit.length === 1 && archiveAudit[0].actor_user_id === U.OWNER
    && archiveAudit[0].before_state?.status === "active" && archiveAudit[0].after_state?.status === "archived", JSON.stringify(archiveAudit));

  mark = log.length;
  const enterOwner = await call(verseService.verse, { user: U.OWNER, params: { verseId: String(VERSE) }, body: { verseName: SLUG } });
  const enterMember = await call(verseService.verse, { user: U.HELPER, params: { verseId: String(VERSE) }, body: { verseName: SLUG } });
  check("A5 enter after archive is refused for the owner AND a member, with no write", enterOwner.status >= 400 && enterOwner.status < 500
    && enterMember.status === enterOwner.status && writesIn(mark).length === 0,
  `owner ${enterOwner.status} ${JSON.stringify(enterOwner.body?.error)}; member ${enterMember.status} ${JSON.stringify(enterMember.body?.error)}`);
  check("A6 the slug no longer resolves (routing excludes archived Verses)",
    await verseModel.resolveVerseIdByName(SLUG).then(() => false, () => true));

  const listOwner = await call(archivedList, { user: U.OWNER });
  const listMember = await call(archivedList, { user: U.HELPER });
  check("A7 the archived list: the owner sees it; a member's list is empty", listOwner.status === 200
    && listOwner.body.verses?.some((v) => v.verse_id === VERSE) && listMember.status === 200 && listMember.body.verses?.length === 0);

  const restored = await call(restore, { user: U.OWNER, params: { id: String(VERSE) } });
  check("A8 restore: 200 active (from archived); fresh read active; the slug resolves again", restored.status === 200
    && restored.body.status === "active" && restored.body.previousStatus === "archived" && await status() === "active"
    && Number(await verseModel.resolveVerseIdByName(SLUG)) === VERSE, JSON.stringify(restored.body));
  mark = log.length;
  lifecycleFixture("lifecycle.archive.refused-permission", "POST /verses/:id/archive", "A moderator tries to archive: owner only; nothing written.", "refused_permission", modArchive);
  lifecycleFixture("lifecycle.archive.confirmed", "POST /verses/:id/archive", "The owner archives: the Verse leaves routing and lists; members can't enter; it can be restored.", "confirmed", archived);
  lifecycleFixture("lifecycle.archived.list", "GET /verses/archived", "The owner's restorable list while archived.", "confirmed", listOwner);
  lifecycleFixture("lifecycle.restore.confirmed", "POST /verses/:id/restore", "The owner restores: active again, the slug resolves.", "confirmed", restored);
  const restoreAgain = await call(restore, { user: U.OWNER, params: { id: String(VERSE) } });
  lifecycleFixture("lifecycle.restore.unchanged", "POST /verses/:id/restore", "Restore again: idempotent (changed:false), nothing written.", "confirmed", restoreAgain);
  check("A9 a repeated restore is idempotent: 200 changed=false, no write, no second audit row", restoreAgain.status === 200
    && restoreAgain.body?.status === "active" && restoreAgain.body.changed === false && writesIn(mark).length === 0
    && (await audits()).filter((a) => a.action_type === "owner.lifecycle.restored").length === 1, JSON.stringify(restoreAgain.body));

  // ── R: Roles on the database function path ───────────────────────────────
  const putRoles = handlerOf(rolesRouter, "put", "/:id/roles");
  const getRoles = handlerOf(rolesRouter, "get", "/:id/roles");
  const governance = async () => (await one("SELECT governance FROM verses WHERE verse_id = $1", [VERSE])).governance;

  const govBefore = JSON.stringify(await governance());
  mark = log.length;
  const inUse = await call(putRoles, { user: U.OWNER, params: { id: String(VERSE) }, body: { roles: [ROLES[1]] } });
  check("R1 removing a held role unconfirmed: 409 ROLE_IN_USE (helper, 1 holder) through apply_verse_custom_roles_v1; nothing written",
    inUse.status === 409 && inUse.body?.code === "ROLE_IN_USE" && inUse.body.roles?.[0]?.id === "helper" && inUse.body.roles[0].holderCount === 1
    && JSON.stringify(await governance()) === govBefore && log.slice(mark).some((s) => s.rpc === "apply_verse_custom_roles_v1")
    && writesIn(mark).every((s) => s.rpc === "apply_verse_custom_roles_v1"), JSON.stringify(inUse.body));

  const removed = await call(putRoles, { user: U.OWNER, params: { id: String(VERSE) }, body: { roles: [ROLES[1]], removeRoleIds: ["helper"] } });
  const gov = await governance();
  const helper = await membership(U.HELPER);
  check("R2 confirmed: 200 completed, clearedHolders {helper: 1}", removed.status === 200 && removed.body.outcome?.state === "completed"
    && removed.body.clearedHolders?.helper === 1, JSON.stringify(removed.body));
  check("R3 fresh read: governance roles = [curator], other governance keys kept", gov.roles?.length === 1 && gov.roles[0].id === "curator"
    && gov.moderation?.roraAssist === "off");
  check("R4 fresh read: the holder stays an active member; custom_role cleared in place; the owner-only note kept",
    helper.status === "active" && helper.metadata.custom_role === undefined && helper.metadata.custom_role_previous === "helper"
    && helper.metadata.mute_note === "owner-only note" && helper.metadata.role_changed_by === U.OWNER, JSON.stringify(helper.metadata));
  const roleAudit = (await client.query(`SELECT action_type, actor_user_id, metadata FROM verse_owner_audit_events
    WHERE verse_id = $1 AND target_type = 'verse_roles' ORDER BY id`, [VERSE])).rows;
  check("R5 one owner audit row for the saved change (none for the refused one), naming the removed id and the cleared holder",
    roleAudit.length === 1 && roleAudit[0].actor_user_id === U.OWNER && roleAudit[0].metadata?.removed_role_ids?.[0] === "helper"
    && roleAudit[0].metadata?.cleared_holders?.helper === 1, JSON.stringify(roleAudit));

  const reread = await call(getRoles, { user: U.OWNER, params: { id: String(VERSE) } });
  check("R6 GET /roles reads back [curator] with a counted holderCount (0), not unknown", reread.status === 200
    && reread.body.roles?.length === 1 && reread.body.roles[0].id === "curator" && reread.body.roles[0].holderCount === 0, JSON.stringify(reread.body.roles));

  // SR-ROLES-CAS-01 on the same Verse: device A read `reread`; device B adds a role.
  const GREETER = { id: "greeter", label: "Greeter", capabilities: ["verse.members.view"] };
  const deviceB = await call(putRoles, { user: U.OWNER, params: { id: String(VERSE) }, body: { roles: [ROLES[1], GREETER] } });
  const govB = JSON.stringify(await governance());
  mark = log.length;
  const staleSave = await call(putRoles, { user: U.OWNER, params: { id: String(VERSE) },
    body: { roles: [{ ...ROLES[1], label: "Archivist" }], expectedRolesRevision: reread.body.rolesRevision } });
  check("R7 a save from device A's stale rolesRevision → 409 REVISION_CONFLICT with the current roles; no write statement; greeter kept",
    deviceB.status === 200 && staleSave.status === 409 && staleSave.body?.code === "REVISION_CONFLICT"
    && JSON.stringify(staleSave.body.roles.map((r) => r.id)) === JSON.stringify(["curator", "greeter"])
    && writesIn(mark).length === 0 && JSON.stringify(await governance()) === govB, JSON.stringify(staleSave.body));
  mark = log.length;
  const freshSave = await call(putRoles, { user: U.OWNER, params: { id: String(VERSE) },
    body: { roles: [{ ...ROLES[1], label: "Archivist" }, GREETER], expectedRolesRevision: staleSave.body.rolesRevision } });
  const afterFresh = await call(getRoles, { user: U.OWNER, params: { id: String(VERSE) } });
  const rpcCall = log.slice(mark).find((st) => st.rpc === "apply_verse_custom_roles_v1");
  check("R8 a save from the current revision lands through the function with p_expected_roles; its rolesRevision equals the next GET's",
    freshSave.status === 200 && (await governance()).roles?.[0]?.label === "Archivist"
    && JSON.stringify(rpcCall || {}).includes("p_expected_roles")
    && freshSave.body.rolesRevision === afterFresh.body.rolesRevision && afterFresh.body.rolesRevision !== staleSave.body.rolesRevision,
    JSON.stringify({ save: freshSave.body.rolesRevision, get: afterFresh.body.rolesRevision, rpc: rpcCall }));

  // ── I: invites (CP-04, O3) through the routes' own handlers ───────────────
  const { inviteTokenHash } = await import("../roraArch/contracts/inviteToken.js");
  const mint = await call(verseService.createVerseInvite, { user: U.OWNER, params: { id: String(VERSE) }, body: { expires_in_days: 7 } });
  const minted = mint.body?.token ? (await client.query("SELECT id, token, token_hash, token_tail, expires_at, revoked_at FROM verse_invites WHERE token_hash = $1", [inviteTokenHash(mint.body.token)])).rows[0] : null;
  check("I1 the owner mints an invite: 201 with the link; the row stores only the hash and tail (token NULL), expiring in ~7 days",
    mint.status === 201 && minted && minted.token === null && minted.token_tail && Math.abs(Date.parse(minted.expires_at) - Date.now() - 7 * 86400000) < 600000
    && String(mint.body.invite_url || "").endsWith(`/join/${mint.body.token}`), JSON.stringify({ status: mint.status, error: mint.body?.error, row: minted && { ...minted, token_hash: undefined } }));
  const listed = await call(verseService.listVerseInvites, { user: U.OWNER, params: { id: String(VERSE) } });
  check("I2 the owner's fresh list shows it, and carries no token or hash", listed.status === 200
    && listed.body.invites?.some((inv) => Number(inv.id) === Number(minted?.id)) && !JSON.stringify(listed.body).includes(mint.body?.token || "x-none")
    && !JSON.stringify(listed.body).includes(minted?.token_hash || "x-none"), JSON.stringify({ status: listed.status, n: listed.body.invites?.length }));
  mark = log.length;
  const memberMint = await call(verseService.createVerseInvite, { user: U.HELPER, params: { id: String(VERSE) }, body: {} });
  check("I3 a plain member can't mint: 403, no write", memberMint.status === 403 && writesIn(mark).length === 0, JSON.stringify(memberMint.body));
  const revoked = await call(verseService.revokeVerseInviteById, { user: U.OWNER, params: { id: String(VERSE), inviteId: String(minted?.id) } });
  const revokedRow = (await client.query("SELECT revoked_at FROM verse_invites WHERE id = $1", [minted?.id])).rows[0];
  mark = log.length;
  const revokedAgain = await call(verseService.revokeVerseInviteById, { user: U.OWNER, params: { id: String(VERSE), inviteId: String(minted?.id) } });
  check("I4 revoke: 200 and revoked_at reads back; revoking again is idempotent (already revoked, no write)", revoked.status === 200
    && revokedRow?.revoked_at && revokedAgain.status === 200 && revokedAgain.body.revoked === true && writesIn(mark).length === 0,
  JSON.stringify({ first: revoked.body?.message, again: revokedAgain.body?.message }));
  await client.query("INSERT INTO verses (verse_id, slug, template_key, owner_user_id, visibility, status, compiled_payload) VALUES (82, 'other', $1, 41, 'public', 'active', '{}')", [TEMPLATE]);
  const foreign = (await client.query("INSERT INTO verse_invites (verse_id, created_by, token_hash, token_tail, expires_at) VALUES (82, 41, 'h-foreign', 'tail', now() + interval '1 day') RETURNING id")).rows[0].id;
  mark = log.length;
  const crossVerse = await call(verseService.revokeVerseInviteById, { user: U.OWNER, params: { id: String(VERSE), inviteId: String(foreign) } });
  check("I5 an invite of another Verse can't be revoked from this one: 404, no write", crossVerse.status === 404 && writesIn(mark).length === 0
    && (await client.query("SELECT revoked_at FROM verse_invites WHERE id = $1", [foreign])).rows[0].revoked_at === null, JSON.stringify(crossVerse.body));

  // ── D: decisions (CP-04 increment 2, R1/R3) through the moderation router ─
  const patchReport = handlerOf(moderationRouter, "patch", "/:id/moderation/reports/:reportId");
  const listQueue = handlerOf(moderationRouter, "get", "/:id/moderation/reports");
  const addNote = handlerOf(moderationRouter, "post", "/:id/members/:subaccountId/notes");
  const readHistory = handlerOf(moderationRouter, "get", "/:id/audit/events");
  // A custom role that may read the queue and nothing more.
  await client.query(`UPDATE verses SET governance = jsonb_set(governance, '{roles}', (governance->'roles') || '[{"id":"reviewer","label":"Reviewer","capabilities":["verse.moderation.review"]}]'::jsonb) WHERE verse_id = $1`, [VERSE]);
  await client.query(`INSERT INTO verse_sub_accounts (id, user_id, versetype, verse_id, profiledata, acc_settings) VALUES (725, 25, $1, $2, '{"displayName":"Reviewer"}', '{}')`, [TEMPLATE, VERSE]);
  await client.query(`INSERT INTO verse_memberships (verse_id, user_id, role, subaccount_id, status, metadata) VALUES ($1, 25, 'member', 725, 'active', '{"custom_role":"reviewer"}')`, [VERSE]);
  const reportId = (await client.query(`INSERT INTO verse_moderation_reports (verse_id, target_type, reported_user_id, reporter_user_id, reporter_type, reason, status)
    VALUES ($1, 'user', $2, $3, 'user', 'harassment', 'open') RETURNING id`, [VERSE, U.HELPER, U.MEMBER])).rows[0].id;
  const reportRow = () => one("SELECT status, resolved_at, resolved_by, resolution_note, updated_at FROM verse_moderation_reports WHERE id = $1", [reportId]);
  const actionCount = async () => Number((await one("SELECT count(*)::int n FROM verse_moderation_actions WHERE report_id = $1", [reportId])).n);
  const params = { id: String(VERSE), reportId: String(reportId) };

  const reviewerQueue = await call(listQueue, { user: 25, params: { id: String(VERSE) } });
  check("D1 the review-only custom role reads the queue (200) and sees the report", reviewerQueue.status === 200
    && reviewerQueue.body.reports?.some((r) => Number(r.id) === Number(reportId)), JSON.stringify({ status: reviewerQueue.status, n: reviewerQueue.body.reports?.length }));
  const untouched = JSON.stringify(await reportRow());
  mark = log.length;
  const reviewerDecides = await call(patchReport, { user: 25, params, body: { status: "resolved" } });
  check("D2 it can't decide: 403 MODERATION_RESOLVE_REQUIRED, no write, the row reads back unchanged", reviewerDecides.status === 403
    && reviewerDecides.body.code === "MODERATION_RESOLVE_REQUIRED" && writesIn(mark).length === 0 && JSON.stringify(await reportRow()) === untouched
    && await actionCount() === 0, JSON.stringify(reviewerDecides.body));
  const decided = await call(patchReport, { user: U.MOD, params, body: { status: "resolved", resolution_note: "Spoke to them." } });
  const decidedRow = await reportRow();
  check("D3 the moderator resolves it: 200; the row reads back resolved, by the moderator, with the note; one action row", decided.status === 200
    && decidedRow.status === "resolved" && Number(decidedRow.resolved_by) === U.MOD && decidedRow.resolved_at && decidedRow.resolution_note === "Spoke to them."
    && await actionCount() === 1 && decided.body.replayed === undefined, JSON.stringify({ status: decided.status, row: decidedRow }));
  mark = log.length;
  const replay = await call(patchReport, { user: U.MOD, params, body: { status: "resolved", resolution_note: "Spoke to them." } });
  check("D4 the same decision again by the same moderator (a lost answer): 200 replayed, no write; who and when are kept; still one action row",
    replay.status === 200 && replay.body.replayed === true && writesIn(mark).length === 0 && JSON.stringify(await reportRow()) === JSON.stringify(decidedRow)
    && await actionCount() === 1, JSON.stringify({ status: replay.status, replayed: replay.body.replayed, writes: writesIn(mark).map((w) => w.table) }));
  mark = log.length;
  const otherOperator = await call(patchReport, { user: U.OWNER, params, body: { status: "resolved", resolution_note: "Spoke to them." } });
  check("D4b the same status from another person is not a replay of their decision: 409 REVISION_CONFLICT with the committed report, no write (iMac SR-EE2-02)",
    otherOperator.status === 409 && otherOperator.body.code === "REVISION_CONFLICT" && Number(otherOperator.body.report?.resolved_by) === U.MOD
    && writesIn(mark).length === 0 && JSON.stringify(await reportRow()) === JSON.stringify(decidedRow), JSON.stringify({ status: otherOperator.status, code: otherOperator.body.code }));
  const reopened = await call(patchReport, { user: U.MOD, params, body: { status: "reviewing" } });
  check("D5 a resolved report can't be reopened: 409 invalid_transition, the row unchanged", reopened.status === 409
    && reopened.body.reason === "invalid_transition" && (await reportRow()).status === "resolved", JSON.stringify(reopened.body));
  const note = await call(addNote, { user: U.OWNER, params: { id: String(VERSE), subaccountId: "722" }, body: { note: "Asked to keep posts on topic." } });
  await call(addNote, { user: U.OWNER, params: { id: String(VERSE), subaccountId: "725" }, body: { note: "Another member's note." } });
  const history = await call(readHistory, { user: U.OWNER, params: { id: String(VERSE) }, query: { subaccount_id: "722" } });
  check("D6 the owner's note is saved (201) and reads back in that member's history only; the page is complete", note.status === 201
    && history.status === 200 && history.body.events?.length >= 1 && history.body.events.every((e) => String(e.metadata?.target_subaccount_id) === "722")
    && history.body.events.some((e) => Number(e.id) === Number(note.body.auditEventId) && e.metadata.note === "Asked to keep posts on topic.")
    && history.body.complete === true, JSON.stringify({ note: note.status, n: history.body.events?.length, complete: history.body.complete, error: history.body.error }));
  const modHistory = await call(readHistory, { user: U.MOD, params: { id: String(VERSE) }, query: { subaccount_id: "722" } });
  mark = log.length;
  const modNote = await call(addNote, { user: U.MOD, params: { id: String(VERSE), subaccountId: "722" }, body: { note: "x" } });
  check("D7 notes and history are the owner's: a moderator can't read the history (403) or write a note (403, no write)",
    modHistory.status === 403 && modNote.status === 403 && writesIn(mark).length === 0, JSON.stringify({ history: modHistory.status, note: modNote.status }));

  // D8–D10 (iMac SR-EE2-01/02): the race on real SQL, and the resolve-only refusal.
  // Pause the delayed request after its report read returned; commit the rival
  // through the real handler; then let the delayed one write. The compare-and-set
  // is PostgreSQL's own (UPDATE … WHERE id = $1 AND status = $2).
  function pauseReportRead(id) {
    let reached, resume;
    const seen = new Promise((r) => { reached = r; });
    const release = new Promise((r) => { resume = r; });
    const baseFrom = supabase.from;
    let armed = true;
    supabase.from = (table) => {
      const q = baseFrom(table);
      if (table !== "verse_moderation_reports") return q;
      let writing = false;
      for (const verb of ["update", "insert", "delete", "upsert"]) {
        const original = q[verb]; q[verb] = (...args) => { writing = true; return original(...args); };
      }
      const read = q.maybeSingle;
      q.maybeSingle = async () => {
        const result = await read();
        if (!writing && armed && Number(result.data?.id) === Number(id)) { armed = false; reached(); await release; }
        return result;
      };
      return q;
    };
    return { seen, resume, restore: () => { supabase.from = baseFrom; } };
  }
  for (const delayed of ["resolved", "dismissed"]) {
    const raceId = (await client.query(`INSERT INTO verse_moderation_reports (verse_id, target_type, reported_user_id, reporter_user_id, reporter_type, reason, status)
      VALUES ($1, 'user', $2, $3, 'user', 'spam', 'open') RETURNING id`, [VERSE, U.MOD, 25])).rows[0].id;
    const raceParams = { id: String(VERSE), reportId: String(raceId) };
    const gate = pauseReportRead(raceId);
    const late = call(patchReport, { user: U.MOD, params: raceParams, body: { status: delayed } });
    await gate.seen;
    let winner;
    try { winner = await call(patchReport, { user: U.OWNER, params: raceParams, body: { status: "resolved" } }); } finally { gate.resume(); }
    const lateRes = await late; gate.restore();
    const raceRow = await one("SELECT status, resolved_by FROM verse_moderation_reports WHERE id = $1", [raceId]);
    const raceActions = (await client.query("SELECT action, actor_user_id FROM verse_moderation_actions WHERE report_id = $1", [raceId])).rows;
    check(`D${delayed === "resolved" ? 8 : 9} a delayed '${delayed}' after the owner's committed resolution: 409 REVISION_CONFLICT; the row reads back resolved by the owner with one action`,
      winner.status === 200 && lateRes.status === 409 && lateRes.body.code === "REVISION_CONFLICT" && raceRow.status === "resolved"
      && Number(raceRow.resolved_by) === U.OWNER && raceActions.length === 1 && Number(raceActions[0].actor_user_id) === U.OWNER,
      JSON.stringify({ winner: winner.status, late: lateRes.status, code: lateRes.body.code, row: raceRow, actions: raceActions.length }));
  }
  await client.query(`UPDATE verses SET governance = jsonb_set(governance, '{roles}', (governance->'roles') || '[{"id":"decider","label":"Decider","capabilities":["verse.moderation.resolve"]}]'::jsonb) WHERE verse_id = $1`, [VERSE]);
  await client.query("UPDATE verse_memberships SET metadata = '{\"custom_role\":\"decider\"}' WHERE verse_id = $1 AND user_id = 25", [VERSE]);
  const openId = (await client.query(`INSERT INTO verse_moderation_reports (verse_id, target_type, reported_user_id, reporter_user_id, reporter_type, reason, status)
    VALUES ($1, 'user', $2, $3, 'user', 'spam', 'open') RETURNING id`, [VERSE, U.MOD, U.HELPER])).rows[0].id;
  mark = log.length;
  const resolveOnly = await call(patchReport, { user: 25, params: { id: String(VERSE), reportId: String(openId) }, body: { status: "resolved" } });
  check("D10 a resolve-only custom role (no review) can't decide: 403 MODERATION_REVIEW_REQUIRED, no write", resolveOnly.status === 403
    && resolveOnly.body.code === "MODERATION_REVIEW_REQUIRED" && writesIn(mark).length === 0
    && (await one("SELECT status FROM verse_moderation_reports WHERE id = $1", [openId])).status === "open", JSON.stringify(resolveOnly.body));
  await client.query("UPDATE verse_memberships SET metadata = '{\"custom_role\":\"reviewer\"}' WHERE verse_id = $1 AND user_id = 25", [VERSE]);

  // ── M: member actions (CP-04, O7) through the moderation function ─────────
  const moderate = (actor, targetSub, body) => verseService.moderateChannelHubMember({ verseId: VERSE, actorUserId: actor, targetSubAccId: targetSub, action: body.action, payload: body });
  const auditCount = async (type) => Number((await one("SELECT count(*)::int n FROM verse_audit_events WHERE event_type = $1", [type])).n);
  const muted = await moderate(U.OWNER, 721, { action: "mute", durationMinutes: 30 });
  const mutedRow = await membership(U.MEMBER);
  check("M1 the owner times a member out: the membership reads back muted_until (~30 min) and stays active; one audit row",
    muted.ok !== false && mutedRow.status === "active" && Math.abs(Date.parse(mutedRow.metadata.muted_until) - Date.now() - 30 * 60000) < 120000
    && await auditCount("channel_hub_member.moderated") === 1, JSON.stringify({ code: muted.code, reason: muted.reason, metadata: mutedRow.metadata }));
  await client.query(`INSERT INTO verse_sub_accounts (id, user_id, versetype, verse_id, profiledata, acc_settings) VALUES (724, 24, $1, $2, '{}', '{}')`, [TEMPLATE, VERSE]);
  await client.query(`INSERT INTO verse_memberships (verse_id, user_id, role, subaccount_id, status, metadata) VALUES ($1, 24, 'mod', 724, 'active', '{}')`, [VERSE]);
  mark = log.length;
  const peer = await moderate(U.MOD, 724, { action: "kick" });
  check("M2 O7: a moderator acting on another moderator is refused 403 rank_peer_or_higher, with no write",
    peer.code === 403 && peer.reason === "rank_peer_or_higher" && writesIn(mark).length === 0 && (await membership(24)).status === "active", JSON.stringify(peer));
  const kicked = await moderate(U.OWNER, 721, { action: "kick" });
  const kickedRow = await membership(U.MEMBER);
  check("M3 the owner kicks the member: the membership reads back removed (not active)", kicked.ok !== false && kickedRow.status !== "active",
    JSON.stringify({ code: kicked.code, status: kickedRow.status }));
  mark = log.length;
  const kickAgain = await moderate(U.OWNER, 721, { action: "kick" });
  check("M4 kicking the departed member again: 400 member_not_active, no write", kickAgain.code === 400 && kickAgain.reason === "member_not_active"
    && writesIn(mark).length === 0, JSON.stringify(kickAgain));

  // ── M5–M7 (LG-ALL-members-06): end a timeout, ban, unban ─────────────────
  await moderate(U.OWNER, 722, { action: "mute", durationMinutes: 15 });
  const unmuted = await moderate(U.OWNER, 722, { action: "unmute" });
  const unmutedRow = await membership(U.HELPER);
  check("M5 the owner ends a timeout: muted_until/muted_by/muted_at are gone on a fresh read; the row's other metadata (R5's role history) stays",
    unmuted.ok !== false && unmutedRow.status === "active" && !("muted_until" in unmutedRow.metadata) && !("muted_by" in unmutedRow.metadata) && !("muted_at" in unmutedRow.metadata)
    && unmutedRow.metadata.custom_role_previous === "helper" && Number(unmutedRow.metadata.role_changed_by) === U.OWNER, JSON.stringify({ code: unmuted.code, metadata: unmutedRow.metadata }));
  const banned = await moderate(U.OWNER, 721, { action: "ban", note: "spam after warnings" });
  const bannedRow = await membership(U.MEMBER);
  check("M6 the owner bans the departed member: the membership reads back banned, with banned_by and the owner-only note",
    banned.ok !== false && bannedRow.status === "banned" && Number(bannedRow.metadata.banned_by) === U.OWNER && bannedRow.metadata.ban_note === "spam after warnings",
    JSON.stringify({ code: banned.code, status: bannedRow.status }));
  const unbanned = await moderate(U.OWNER, 721, { action: "unban" });
  const unbannedRow = await membership(U.MEMBER);
  check("M7 unban: the membership reads back active (as the handler documents), the ban fields gone, unbanned_by recorded",
    unbanned.ok !== false && unbannedRow.status === "active" && !("ban_note" in unbannedRow.metadata) && !("banned_by" in unbannedRow.metadata)
    && Number(unbannedRow.metadata.unbanned_by) === U.OWNER, JSON.stringify({ code: unbanned.code, status: unbannedRow.status, metadata: unbannedRow.metadata }));

  // ── F (LG-ALL-members-10): a member reports a member, through the route ─
  const fileReport = handlerOf(moderationRouter, "post", "/:id/moderation/reports");
  const reportBody = { target_type: "user", reported_user_id: U.HELPER, reason: "harassment", details: "Repeated insults in #general." };
  const filed = await call(fileReport, { user: 25, params: { id: String(VERSE) }, body: reportBody });
  const filedRows = (await client.query(`SELECT id, status, reporter_user_id, reported_user_id, reason, details FROM verse_moderation_reports
    WHERE verse_id = $1 AND reporter_user_id = 25 AND reported_user_id = $2`, [VERSE, U.HELPER])).rows;
  check("F1 a member reports a member: 201; the row reads back open, with the reporter, target, reason and details", filed.status === 201
    && filedRows.length === 1 && filedRows[0].status === "open" && filedRows[0].reason === "harassment" && filedRows[0].details === "Repeated insults in #general."
    && Number(filedRows[0].reporter_user_id) === 25 && Number(filedRows[0].reported_user_id) === U.HELPER && Number(filed.body.report?.id) === Number(filedRows[0].id),
    JSON.stringify({ status: filed.status, rows: filedRows.length }));
  const filedAgain = await call(fileReport, { user: 25, params: { id: String(VERSE) }, body: reportBody });
  const filedAfter = Number((await one(`SELECT count(*)::int n FROM verse_moderation_reports WHERE reporter_user_id = 25 AND reported_user_id = $1`, [U.HELPER])).n);
  check("F2 the same report again: 200 duplicate with the same report, still one row", filedAgain.status === 200 && filedAgain.body.duplicate === true
    && Number(filedAgain.body.report?.id) === Number(filedRows[0]?.id) && filedAfter === 1, JSON.stringify({ status: filedAgain.status, n: filedAfter }));

  // ── C (LG-C-recipe-01): rooms and channels, owner only ───────────────────
  const auditOf = async (type) => Number((await one("SELECT count(*)::int n FROM verse_audit_events WHERE verse_id = $1 AND event_type = $2", [VERSE, type])).n);
  const madeRoom = await call(verseService.createVerseRoomHandler, { user: U.OWNER, params: { id: String(VERSE) }, body: { name: "Events", topic: "Meetups and calls" } });
  const roomRow = madeRoom.body?.room ? await one("SELECT id, verse_id, name, topic, is_private, status, created_by FROM verse_chat_rooms WHERE id = $1", [madeRoom.body.room.id]) : null;
  check("C1 the owner creates a room: 201; the row reads back (name, topic, public, active, creator); one audit row", madeRoom.status === 201
    && roomRow?.name === "Events" && roomRow?.topic === "Meetups and calls" && roomRow?.is_private === false && roomRow?.status === "active"
    && Number(roomRow?.created_by) === U.OWNER && await auditOf("room.created") === 1, JSON.stringify({ status: madeRoom.status, row: roomRow }));
  const roomId = roomRow?.id;
  const renamed = await call(verseService.patchVerseRoomHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(roomId) }, body: { name: "Gatherings" } });
  const renamedRow = await one("SELECT name, topic FROM verse_chat_rooms WHERE id = $1", [roomId]);
  check("C2 the owner renames it: 200; the name reads back, the topic is kept", renamed.status === 200
    && renamedRow.name === "Gatherings" && renamedRow.topic === "Meetups and calls", JSON.stringify({ error: renamed.body?.error || null, row: renamedRow }));
  const madeChannel = await call(verseService.createVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(roomId) }, body: { slug: "meetups", name: "Meetups", topic: "Plans" } });
  const channelRow = madeChannel.body?.channel ? await one("SELECT id, room_id, verse_id, slug, name, read_policy, write_policy, posting_mode, status, recipe_instance_id, recipe_origin_kind FROM verse_chat_channels WHERE id = $1", [madeChannel.body.channel.id]) : null;
  const instanceId = (await one("SELECT id FROM verse_recipe_instances WHERE verse_id = $1 AND status = 'active'", [VERSE]))?.id;
  check("C3 the owner creates a channel in it: 201; the row reads back in that room with the default policies, stamped owner-created on the active instance", madeChannel.status === 201
    && Number(channelRow?.room_id) === Number(roomId) && channelRow?.slug === "meetups" && channelRow?.read_policy === "members" && channelRow?.status === "active"
    && channelRow?.recipe_origin_kind === "owner_created" && Number(channelRow?.recipe_instance_id) === Number(instanceId),
    JSON.stringify({ status: madeChannel.status, error: madeChannel.body?.error, row: channelRow }));
  const channelId = channelRow?.id;
  const policy = await call(verseService.patchVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), channelId: String(channelId) }, body: { write_policy: "mod", posting_mode: "announcements", topic: "Plans and dates" } });
  const policyRow = await one("SELECT write_policy, posting_mode, topic, read_policy FROM verse_chat_channels WHERE id = $1", [channelId]);
  check("C4 the owner changes who may post: 200; write_policy, posting_mode and topic read back, read_policy unchanged", policy.status === 200
    && policyRow.write_policy === "mod" && policyRow.posting_mode === "announcements" && policyRow.topic === "Plans and dates" && policyRow.read_policy === "members",
    JSON.stringify({ status: policy.status, error: policy.body?.error, row: policyRow }));
  const badPolicy = await call(verseService.patchVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), channelId: String(channelId) }, body: { write_policy: "everyone" } });
  check("C4b an unknown policy value is a 400 naming the field; the row is unchanged", badPolicy.status === 400
    && (await one("SELECT write_policy FROM verse_chat_channels WHERE id = $1", [channelId])).write_policy === "mod", JSON.stringify(badPolicy.body));
  mark = log.length;
  const modRoom = await call(verseService.createVerseRoomHandler, { user: U.MOD, params: { id: String(VERSE) }, body: { name: "Mods only" } });
  const modChannel = await call(verseService.patchVerseChannelHandler, { user: U.MOD, params: { id: String(VERSE), channelId: String(channelId) }, body: { write_policy: "members" } });
  check("C5 a moderator can't create a room or change a channel: 403 each, no write", modRoom.status === 403 && modChannel.status === 403
    && writesIn(mark).length === 0, JSON.stringify({ room: modRoom.status, channel: modChannel.status }));
  const archivedChannel = await call(verseService.archiveVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), channelId: String(channelId) } });
  check("C6 the owner archives the channel: 200; the row reads back archived (kept as history); one audit row", archivedChannel.status === 200
    && (await one("SELECT status FROM verse_chat_channels WHERE id = $1", [channelId])).status === "archived" && await auditOf("channel.archived") === 1,
    JSON.stringify({ status: archivedChannel.status, error: archivedChannel.body?.error }));

  // C7: archiving a room keeps one public room; then a real archive.
  mark = log.length;
  const lastPublic = await call(verseService.deleteVerseRoomHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(roomId) } });
  check("C7 archiving the only public room is refused (409), no write", lastPublic.status === 409 && writesIn(mark).length === 0
    && (await one("SELECT status FROM verse_chat_rooms WHERE id = $1", [roomId])).status === "active", JSON.stringify(lastPublic.body));
  const lounge = await call(verseService.createVerseRoomHandler, { user: U.OWNER, params: { id: String(VERSE) }, body: { name: "Lounge" } });
  const loungeId = lounge.body?.room?.id;
  const roomArchived = await call(verseService.deleteVerseRoomHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(roomId) } });
  check("C7 with another public room, the owner archives it: 200; the row reads back archived (kept)", roomArchived.status === 200
    && (await one("SELECT status FROM verse_chat_rooms WHERE id = $1", [roomId])).status === "archived", JSON.stringify(roomArchived.body?.error || null));

  // ── P (LG-ALL-SETUP-03): pins, owner only, through the shared chat authority ─
  const notice = await call(verseService.createVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(loungeId) }, body: { slug: "notice" } });
  const noticeId = notice.body?.channel?.id;
  const pinned = await call(verseService.createVerseChannelPinHandler, { user: U.OWNER, params: { id: String(VERSE), channelId: String(noticeId) },
    body: { kind: "note", title: "Welcome", body: "Read the house rules first." } });
  const pinRow = pinned.body?.pin ? await one("SELECT channel_id, verse_id, kind, title, body, pinned_by FROM verse_channel_pins WHERE id = $1", [pinned.body.pin.id]) : null;
  check("P1 the owner pins a note in a channel: 201; the pin reads back (channel, kind, title, body, pinner)", pinned.status === 201
    && Number(pinRow?.channel_id) === Number(noticeId) && pinRow?.kind === "note" && pinRow?.title === "Welcome" && pinRow?.body === "Read the house rules first."
    && Number(pinRow?.verse_id) === VERSE && Number(pinRow?.pinned_by) === U.OWNER,
    JSON.stringify({ status: pinned.status, error: pinned.body?.error, code: pinned.body?.code }));
  mark = log.length;
  const modPin = await call(verseService.createVerseChannelPinHandler, { user: U.MOD, params: { id: String(VERSE), channelId: String(noticeId) }, body: { kind: "note", body: "x" } });
  const emptyPin = await call(verseService.createVerseChannelPinHandler, { user: U.OWNER, params: { id: String(VERSE), channelId: String(noticeId) }, body: { kind: "message" } });
  check("P2 a moderator is refused (403) and an empty message pin is refused (400 PIN_EMPTY), no write", modPin.status === 403
    && emptyPin.status === 400 && emptyPin.body.code === "PIN_EMPTY" && writesIn(mark).length === 0, JSON.stringify({ mod: modPin.status, empty: emptyPin.status }));
  const unpinned = await call(verseService.deleteVerseChannelPinHandler, { user: U.OWNER, params: { id: String(VERSE), pinId: String(pinned.body?.pin?.id) } });
  check("P3 the owner removes the pin: 200; it is gone on a fresh read", unpinned.status === 200
    && !(await one("SELECT id FROM verse_channel_pins WHERE id = $1", [pinned.body?.pin?.id])), JSON.stringify(unpinned.body?.error || null));

  // ── S (LG-ALL-SETUP-01): setup tasks, owner only, declared tasks only ────
  await client.query(`UPDATE verses SET compiled_payload = jsonb_set(compiled_payload, '{manifest,recipe,firstRunTasks}', '[{"key":"create-first-channel"},{"key":"post-first"}]') WHERE verse_id = $1`, [VERSE]);
  const doneTask = (user, taskKey) => call(verseService.completeVerseSetupTaskHandler, { user, params: { id: String(VERSE), taskKey } });
  const done = await doneTask(U.OWNER, "create-first-channel");
  const taskRows = async () => (await client.query("SELECT user_id, task_key, completed_at FROM verse_setup_tasks WHERE verse_id = $1", [VERSE])).rows;
  const firstRows = await taskRows();
  check("S1 the owner completes a declared task: 200 persisted; the row reads back", done.status === 200 && done.body.persisted === true
    && firstRows.length === 1 && firstRows[0].task_key === "create-first-channel" && Number(firstRows[0].user_id) === U.OWNER, JSON.stringify({ status: done.status, rows: firstRows.length }));
  const doneAgain = await doneTask(U.OWNER, "create-first-channel");
  check("S2 completing it again is one row (upsert)", doneAgain.status === 200 && (await taskRows()).length === 1);
  mark = log.length;
  const unknownTask = await doneTask(U.OWNER, "choose-topics");
  const memberTask = await doneTask(25, "post-first");
  check("S3 an undeclared task (400 SETUP_TASK_UNKNOWN) and a member (403 NOT_VERSE_OWNER) are refused with no write",
    unknownTask.status === 400 && unknownTask.body.code === "SETUP_TASK_UNKNOWN" && memberTask.status === 403 && memberTask.body.code === "NOT_VERSE_OWNER"
    && writesIn(mark).length === 0 && (await taskRows()).length === 1, JSON.stringify({ unknown: unknownTask.status, member: memberTask.status }));
  // ── X (SR-CP04-PG-ACCESS-01): channel access, owner only (O9) ─────────────
  const xRoom = (await client.query(`INSERT INTO verse_chat_rooms (verse_id, name, is_private, status, created_by) VALUES ($1, 'Staff', false, 'active', $2) RETURNING id`, [VERSE, U.OWNER])).rows[0].id;
  const xChannel = (await client.query(`INSERT INTO verse_chat_channels (room_id, verse_id, slug, name, read_policy, write_policy, status, created_by)
    VALUES ($1, $2, 'backstage', 'Backstage', 'mod', 'mod', 'active', $3) RETURNING id`, [xRoom, VERSE, U.OWNER])).rows[0].id;
  const requester = U.HELPER;
  const requestRow = (id) => one("SELECT id, status, user_id, channel_id, resolved_by FROM verse_channel_access_requests WHERE id = $1", [id]);
  const grantRows = () => client.query("SELECT id, status, revoked_at, access_request_id, granted_by_user_id FROM verse_chat_channel_grants WHERE channel_id = $1 AND user_id = $2", [xChannel, requester]).then((r) => r.rows);
  const xParams = (extra = {}) => ({ id: String(VERSE), ...extra });
  check("X0 the requester is an active member and the channel is restricted (read_policy mod)", (await membership(requester))?.status === "active"
    && (await one("SELECT read_policy FROM verse_chat_channels WHERE id = $1", [xChannel])).read_policy === "mod");
  const asked = await call(verseService.createVerseChannelAccessRequestHandler, { user: requester, params: xParams({ channelId: String(xChannel) }), body: { note: "May I join backstage?" } });
  const askedRow = asked.body?.request ? await requestRow(asked.body.request.id) : null;
  check("X1 a member requests access: 201; the request reads back pending, theirs, on that channel", asked.status === 201 && askedRow?.status === "pending"
    && Number(askedRow.user_id) === requester && Number(askedRow.channel_id) === Number(xChannel), JSON.stringify(asked.body));
  mark = log.length;
  const askedTwice = await call(verseService.createVerseChannelAccessRequestHandler, { user: requester, params: xParams({ channelId: String(xChannel) }), body: {} });
  check("X2 a second request while one is pending: 409 REQUEST_PENDING; still one pending request", askedTwice.status === 409 && askedTwice.body?.code === "REQUEST_PENDING"
    && Number((await one("SELECT count(*)::int n FROM verse_channel_access_requests WHERE channel_id = $1 AND user_id = $2 AND status = 'pending'", [xChannel, requester])).n) === 1,
    JSON.stringify(askedTwice.body));
  const resolveAccess = verseService.resolveVerseChannelAccessRequestHandler;
  mark = log.length;
  const modApproves = await call(resolveAccess, { user: U.MOD, params: xParams({ requestId: String(askedRow?.id) }), body: { status: "approved" } });
  check("X3 a moderator can't decide (O9, owner only): 403, no write; still pending, no grant", modApproves.status === 403 && writesIn(mark).length === 0
    && (await requestRow(askedRow?.id))?.status === "pending" && (await grantRows()).length === 0, JSON.stringify(modApproves.body));
  const approved = await call(resolveAccess, { user: U.OWNER, params: xParams({ requestId: String(askedRow?.id) }), body: { status: "approved" } });
  const afterApprove = await requestRow(askedRow?.id);
  const grantsAfterApprove = await grantRows();
  check("X4 the owner approves (approve_channel_access_request_v1): 200 with an active grant; the request reads back approved by the owner; one grant row tied to the request; one audit row",
    approved.status === 200 && approved.body?.grant?.status === "active" && afterApprove?.status === "approved" && Number(afterApprove?.resolved_by) === U.OWNER
      && grantsAfterApprove.length === 1 && grantsAfterApprove[0].status === "active" && Number(grantsAfterApprove[0].access_request_id) === Number(askedRow?.id)
      && await auditOf("access_request.resolved") === 1, JSON.stringify({ body: approved.body, grants: grantsAfterApprove }));
  const approvedAgain = await call(resolveAccess, { user: U.OWNER, params: xParams({ requestId: String(askedRow?.id) }), body: { status: "approved" } });
  check("X5 the same approval again (a lost reply): 200 replayed with the same grant; still one grant, one audit row", approvedAgain.status === 200 && approvedAgain.body?.replayed === true
    && String(approvedAgain.body?.grant?.id) === String(grantsAfterApprove[0]?.id) && (await grantRows()).length === 1 && await auditOf("access_request.resolved") === 1,
    JSON.stringify(approvedAgain.body));
  const readGrant = verseService.readVerseChannelGrantHandler;
  const grantActive = await call(readGrant, { user: U.OWNER, params: xParams({ channelId: String(xChannel), userId: String(requester) }) });
  const modReads = await call(readGrant, { user: U.MOD, params: xParams({ channelId: String(xChannel), userId: String(requester) }) });
  check("X6 the exact grant read: active for the owner; a moderator is refused 403", grantActive.status === 200 && grantActive.body?.grant?.status === "active"
    && modReads.status === 403, JSON.stringify({ owner: grantActive.body?.grant, mod: modReads.status }));
  const withdraw = verseService.revokeVerseChannelGrantHandler;
  mark = log.length;
  const modWithdraws = await call(withdraw, { user: U.MOD, params: xParams({ channelId: String(xChannel), userId: String(requester) }) });
  check("X7 a moderator can't withdraw: 403, no write; the grant stays active", modWithdraws.status === 403 && writesIn(mark).length === 0
    && (await grantRows())[0]?.status === "active", JSON.stringify(modWithdraws.body));
  const withdrawn = await call(withdraw, { user: U.OWNER, params: xParams({ channelId: String(xChannel), userId: String(requester) }) });
  const grantAfterWithdraw = (await grantRows())[0];
  const grantRevoked = await call(readGrant, { user: U.OWNER, params: xParams({ channelId: String(xChannel), userId: String(requester) }) });
  check("X8 the owner withdraws: 200 revoked; the row reads back revoked with revoked_at (kept as history); the exact read says revoked; one audit row",
    withdrawn.status === 200 && withdrawn.body?.revoked === true && grantAfterWithdraw?.status === "revoked" && grantAfterWithdraw?.revoked_at !== null
      && grantRevoked.body?.grant?.status === "revoked" && await auditOf("channel_grant.revoked") === 1, JSON.stringify({ body: withdrawn.body, row: grantAfterWithdraw }));
  const beforeAgain = JSON.stringify(await grantRows());
  const withdrawnAgain = await call(withdraw, { user: U.OWNER, params: xParams({ channelId: String(xChannel), userId: String(requester) }) });
  check("X9 withdrawing again: 404 CHANNEL_GRANT_NOT_FOUND; the row reads back unchanged (its conditional update matched nothing); no second audit row",
    withdrawnAgain.status === 404 && withdrawnAgain.body?.code === "CHANNEL_GRANT_NOT_FOUND"
    && JSON.stringify(await grantRows()) === beforeAgain && await auditOf("channel_grant.revoked") === 1, JSON.stringify(withdrawnAgain.body));
  const reAsked = await call(verseService.createVerseChannelAccessRequestHandler, { user: requester, params: xParams({ channelId: String(xChannel) }), body: {} });
  const declined = await call(resolveAccess, { user: U.OWNER, params: xParams({ requestId: String(reAsked.body?.request?.id) }), body: { status: "denied" } });
  const declinedRow = await requestRow(reAsked.body?.request?.id);
  check("X10 a re-request after the withdrawal is declined: 200 denied by the owner; no grant becomes active", reAsked.status === 201 && declined.status === 200
    && declinedRow?.status === "denied" && Number(declinedRow?.resolved_by) === U.OWNER && (await grantRows()).every((g) => g.status === "revoked"),
    JSON.stringify({ asked: reAsked.status, declined: declined.body }));
  mark = log.length;
  const declinedAgain = await call(resolveAccess, { user: U.OWNER, params: xParams({ requestId: String(reAsked.body?.request?.id) }), body: { status: "denied" } });
  const approveDeclined = await call(resolveAccess, { user: U.OWNER, params: xParams({ requestId: String(reAsked.body?.request?.id) }), body: { status: "approved" } });
  check("X11 the same decline again: 200 replayed, no write; approving a declined request: 404 ACCESS_REQUEST_UNAVAILABLE, no grant",
    declinedAgain.status === 200 && declinedAgain.body?.replayed === true && approveDeclined.status === 404 && approveDeclined.body?.code === "ACCESS_REQUEST_UNAVAILABLE"
      && writesIn(mark).length === 0 && (await grantRows()).every((g) => g.status === "revoked"), JSON.stringify({ again: declinedAgain.body, approve: approveDeclined.body }));

  // ── V (SR-CP04-PG-VREPORT-01): a member reports a Reader or Showcase Verse ─
  for (const [verseId, recipeKey, slug, memberUser, sub] of [[91, "reader", "cp09reader", 26, 726], [92, "showcase_wall", "cp09wall", 27, 727]]) {
    await client.query(`INSERT INTO verses (verse_id, slug, template_key, owner_user_id, visibility, status, compiled_payload, governance) VALUES
      ($1, $2, $3, $4, 'public', 'active', $5::jsonb, '{}'::jsonb)`, [verseId, slug, `${slug}_t`, U.OWNER,
      JSON.stringify({ name: slug, manifest: { recipe: { key: recipeKey } } })]);
    await client.query(`INSERT INTO verse_recipe_instances (verse_id, archetype_key, recipe_key, status) VALUES ($1, $2, $3, 'active')`,
      [verseId, recipeKey === "reader" ? "editorial_journal" : "gallery_showcase", recipeKey]);
    await client.query(`INSERT INTO verse_sub_accounts (id, user_id, versetype, verse_id, profiledata, acc_settings) VALUES ($1, $2, $3, $4, '{"displayName":"Reader member"}', '{}')`,
      [sub, memberUser, `${slug}_t`, verseId]);
    await client.query(`INSERT INTO verse_memberships (verse_id, user_id, role, subaccount_id, status, metadata) VALUES ($1, $2, 'member', $3, 'active', '{}')`, [verseId, memberUser, sub]);
    const body = { target_type: "verse", reason: "spam", details: `This ${recipeKey} keeps advertising elsewhere.` };
    const rows = () => client.query(`SELECT id, status, target_type, reporter_user_id, reason FROM verse_moderation_reports WHERE verse_id = $1 AND target_type = 'verse'`, [verseId]).then((r) => r.rows);
    const filedVerse = await call(fileReport, { user: memberUser, params: { id: String(verseId) }, body });
    const afterFile = await rows();
    check(`V1 ${recipeKey}: a member reports the Verse itself through the route: 201; the row reads back open, target_type verse, by them`,
      filedVerse.status === 201 && afterFile.length === 1 && afterFile[0].status === "open" && afterFile[0].target_type === "verse"
        && Number(afterFile[0].reporter_user_id) === memberUser && Number(filedVerse.body?.report?.id) === Number(afterFile[0].id), JSON.stringify({ status: filedVerse.status, body: filedVerse.body }));
    const filedVerseAgain = await call(fileReport, { user: memberUser, params: { id: String(verseId) }, body });
    check(`V2 ${recipeKey}: the same report again is the duplicate; still one row`, filedVerseAgain.status === 200 && filedVerseAgain.body?.duplicate === true
      && (await rows()).length === 1, JSON.stringify(filedVerseAgain.body));
    mark = log.length;
    const outsider = await call(fileReport, { user: 99, params: { id: String(verseId) }, body });
    check(`V3 ${recipeKey}: a non-member is refused, with no write`, outsider.status >= 400 && outsider.status < 500 && writesIn(mark).length === 0
      && (await rows()).length === 1, `${outsider.status} ${JSON.stringify(outsider.body)}`);
  }

  // ── G (CP09-SRV-GAPS-01, turn 33): server links that were I or source-only ─
  // G1/G2 roster and member context (privacy), G3 the role list's gate, G4 role
  // assignment through the HTTP validation layer, G5 report target summaries,
  // G6 mark reviewing, G7 escalate (owner-only resolution), G8 restricted channels.
  const G = { MEMBER: 41, MUTED: 42, LEFT: 43, OUTSIDER: 44 };
  const gMutedUntil = new Date(Date.now() + 3600e3).toISOString();
  await client.query(`INSERT INTO verse_sub_accounts (id, user_id, versetype, verse_id, profiledata, acc_settings) VALUES
    (741, $1, $4, $5, '{"displayName":"G member"}', '{}'), (742, $2, $4, $5, '{"displayName":"G muted"}', '{}'),
    (743, $3, $4, $5, '{"displayName":"G left"}', '{}')`, [G.MEMBER, G.MUTED, G.LEFT, TEMPLATE, VERSE]);
  await client.query(`INSERT INTO verse_memberships (verse_id, user_id, role, subaccount_id, status, metadata) VALUES
    ($1, $2, 'member', 741, 'active', '{}'), ($1, $3, 'member', 742, 'active', $5::jsonb), ($1, $4, 'member', 743, 'left', '{}')`,
  [VERSE, G.MEMBER, G.MUTED, G.LEFT, JSON.stringify({ muted_until: gMutedUntil, muted_by: U.OWNER, mute_note: "G owner-only note", ban_note: "G never shown" })]);
  const roster = (user, query = {}) => call(verseService.listVerseMembershipsHandler, { user, params: { id: String(VERSE) }, query });
  const rosterIds = (r) => (r.body?.members || []).map((m) => Number(m.id));
  const rosterRow = (r, id) => (r.body?.members || []).find((m) => Number(m.id) === id);
  const noNotes = (r) => !/G owner-only note|G never shown|mute_note|ban_note/.test(JSON.stringify(r.body));
  mark = log.length;
  const ownerRoster = await roster(U.OWNER);
  const ownerHistory = await roster(U.OWNER, { include_historical: "true" });
  const modRoster = await roster(U.MOD);
  const memberRoster = await roster(G.MEMBER, { include_historical: "true" });
  const outsiderRoster = await roster(G.OUTSIDER);
  const leftRoster = await roster(G.LEFT);
  const rosterWrites = writesIn(mark).length;
  check("G1 roster: the owner's read lists the active members and not the departed one; with include_historical the owner also sees the departed member",
    ownerRoster.status === 200 && rosterIds(ownerRoster).includes(G.MEMBER) && rosterIds(ownerRoster).includes(G.MUTED) && !rosterIds(ownerRoster).includes(G.LEFT)
      && ownerHistory.status === 200 && ownerHistory.body.include_historical === true && rosterRow(ownerHistory, G.LEFT)?.status === "left",
    JSON.stringify({ owner: rosterIds(ownerRoster).length, history: rosterIds(ownerHistory).length }));
  check("G1 a member asking for history gets the active list only (history is the owner's); a non-member and a departed member are refused with no list; no read writes",
    memberRoster.status === 200 && memberRoster.body.include_historical === false && !rosterIds(memberRoster).includes(G.LEFT)
      && outsiderRoster.status === 403 && !outsiderRoster.body?.members && leftRoster.status === 403 && !leftRoster.body?.members && rosterWrites === 0,
    JSON.stringify({ member: memberRoster.status, outsider: outsiderRoster.status, left: leftRoster.status }));
  check("G2 member context: the owner and a moderator see the running timeout (restriction.mutedUntil); a member's read carries no restriction at all; no read carries the owner-only notes",
    rosterRow(ownerRoster, G.MUTED)?.restriction?.mutedUntil && rosterRow(modRoster, G.MUTED)?.restriction?.mutedUntil
      && (memberRoster.body?.members || []).every((m) => !("restriction" in m)) && rosterRow(ownerRoster, G.MEMBER)?.restriction === null
      && [ownerRoster, ownerHistory, modRoster, memberRoster].every(noNotes),
    JSON.stringify({ owner: rosterRow(ownerRoster, G.MUTED)?.restriction, mod: rosterRow(modRoster, G.MUTED)?.restriction }));

  const ownerRoles = await call(getRoles, { user: U.OWNER, params: { id: String(VERSE) } });
  const memberRoles = await call(getRoles, { user: G.MEMBER, params: { id: String(VERSE) } });
  const outsiderRoles = await call(getRoles, { user: G.OUTSIDER, params: { id: String(VERSE) } });
  check("G3 the role list's gate is verse.members.view: the owner and a member read it (the enter payload already carries governance roles); a non-member is refused with no roles",
    ownerRoles.status === 200 && Array.isArray(ownerRoles.body?.roles) && ownerRoles.body.roles.every((r) => Number.isInteger(r.holderCount))
      && memberRoles.status === 200 && outsiderRoles.status >= 400 && !outsiderRoles.body?.roles,
    JSON.stringify({ owner: ownerRoles.status, member: memberRoles.status, outsider: outsiderRoles.status }));

  // G4: the route's own handler, with its strict schema in front of the service.
  const assign = (user, sub, body) => call(verseService.moderateChannelHubMemberHandler, { user, params: { verseId: String(VERSE), subaccountId: String(sub) }, body });
  const gMember = () => membership(G.MEMBER);
  const beforeAssign = JSON.stringify(await gMember());
  mark = log.length;
  const modAssigns = await assign(U.MOD, 741, { action: "set_role", targetRole: "curator" });
  const badShape = await assign(U.OWNER, 741, { action: "set_role", targetRole: "Not An Id!" });
  const missing = await assign(U.OWNER, 741, { action: "set_role" });
  const unknownRole = await assign(U.OWNER, 741, { action: "set_role", targetRole: "ghost" });
  check("G4 refusals write nothing: a moderator assigning (403 owner_only), a malformed id and a missing targetRole (400 from the HTTP schema), an undefined role (400 unknown_role)",
    modAssigns.status === 403 && modAssigns.body?.reason === "owner_only" && badShape.status === 400 && missing.status === 400 && missing.body?.field === "targetRole"
      && unknownRole.status === 400 && unknownRole.body?.reason === "unknown_role" && writesIn(mark).length === 0 && JSON.stringify(await gMember()) === beforeAssign,
    JSON.stringify({ mod: modAssigns.body?.reason, shape: badShape.body?.reason, missing: missing.body?.field, unknown: unknownRole.body?.reason }));
  const assigned = await assign(U.OWNER, 741, { action: "set_role", targetRole: "curator" });
  const assignedRow = await gMember();
  const afterAssignRoster = rosterRow(await roster(U.OWNER), G.MEMBER);
  check("G4 the owner assigns the custom role: 200; the membership reads back role member with metadata.custom_role curator (who and when kept); the roster shows it",
    assigned.status === 200 && assignedRow.role === "member" && assignedRow.metadata?.custom_role === "curator" && Number(assignedRow.metadata?.role_changed_by) === U.OWNER
      && assignedRow.metadata?.role_changed_at && afterAssignRoster?.custom_role === "curator",
    JSON.stringify({ status: assigned.status, role: assignedRow.role, custom: assignedRow.metadata?.custom_role }));
  mark = log.length;
  const sameAgain = await assign(U.OWNER, 741, { action: "set_role", targetRole: "curator" });
  check("G4 the same assignment again: 400 role_unchanged, no write", sameAgain.status === 400 && sameAgain.body?.reason === "role_unchanged" && writesIn(mark).length === 0);
  const toMod = await assign(U.OWNER, 741, { action: "set_role", targetRole: "mod" });
  const toModRow = await gMember();
  check("G4 a built-in grade: the owner makes them a moderator; the role column reads mod and the custom role is cleared",
    toMod.status === 200 && toModRow.role === "mod" && !("custom_role" in (toModRow.metadata || {})) && toModRow.metadata?.custom_role_previous === "curator",
    JSON.stringify({ role: toModRow.role, metadata: toModRow.metadata }));

  // G5–G7: a fresh open report on a member, through the moderation router.
  const gReport = (await client.query(`INSERT INTO verse_moderation_reports (verse_id, target_type, reported_user_id, reporter_user_id, reporter_type, reason, details, status)
    VALUES ($1, 'user', $2, $3, 'user', 'harassment', 'Repeated insults in #general', 'open') RETURNING id`, [VERSE, G.MUTED, G.MEMBER])).rows[0].id;
  const gParams = { id: String(VERSE), reportId: String(gReport) };
  const gRow = () => one("SELECT status, resolved_at, resolved_by, resolution_note FROM verse_moderation_reports WHERE id = $1", [gReport]);
  const gActions = () => client.query("SELECT action AS action_type, from_status, to_status, actor_user_id FROM verse_moderation_actions WHERE report_id = $1 ORDER BY id", [gReport]).then((r) => r.rows);
  const gQueue = await call(listQueue, { user: U.MOD, params: { id: String(VERSE) } });
  const gQueued = (gQueue.body?.reports || []).find((r) => Number(r.id) === Number(gReport));
  check("G5 the queue's target summary: the moderator's read carries the report with its reason, details and a target summary, and no reporter id",
    gQueue.status === 200 && gQueued?.reason === "harassment" && gQueued?.details === "Repeated insults in #general" && gQueued?.target_summary
      && !("reporter_user_id" in gQueued), JSON.stringify(gQueued && { target_summary: gQueued.target_summary, keys: Object.keys(gQueued).sort() }));
  const reviewing = await call(patchReport, { user: U.MOD, params: gParams, body: { status: "reviewing" } });
  const reviewingRow = await gRow();
  check("G6 mark reviewing: 200; the row reads back reviewing, not resolved (no resolved_at/by); one status_changed action by the moderator",
    reviewing.status === 200 && reviewingRow.status === "reviewing" && reviewingRow.resolved_at === null && reviewingRow.resolved_by === null
      && JSON.stringify(await gActions()) === JSON.stringify([{ action_type: "status_changed", from_status: "open", to_status: "reviewing", actor_user_id: U.MOD }]),
    JSON.stringify({ status: reviewing.status, row: reviewingRow, actions: await gActions() }));
  const escalated = await call(patchReport, { user: U.MOD, params: gParams, body: { status: "escalated" } });
  const escalatedRow = await gRow();
  check("G7 escalate: the moderator escalates (200); the row reads back escalated; an escalated action row by the moderator",
    escalated.status === 200 && escalatedRow.status === "escalated" && (await gActions()).at(-1)?.action_type === "escalated" && Number((await gActions()).at(-1)?.actor_user_id) === U.MOD,
    JSON.stringify({ status: escalated.status, row: escalatedRow }));
  const escalatedBefore = JSON.stringify(await gRow());
  mark = log.length;
  const modResolvesEscalated = await call(patchReport, { user: U.MOD, params: gParams, body: { status: "resolved" } });
  check("G7 only the owner resolves an escalated report: the moderator's resolve is 403 with no write; the row reads back escalated",
    modResolvesEscalated.status === 403 && writesIn(mark).length === 0 && JSON.stringify(await gRow()) === escalatedBefore, JSON.stringify(modResolvesEscalated.body));
  const ownerResolves = await call(patchReport, { user: U.OWNER, params: gParams, body: { status: "resolved", resolution_note: "Handled by the owner." } });
  const ownerResolvedRow = await gRow();
  check("G7 the owner resolves it: 200; resolved by the owner with the note; three action rows (reviewing, escalated, resolved)",
    ownerResolves.status === 200 && ownerResolvedRow.status === "resolved" && Number(ownerResolvedRow.resolved_by) === U.OWNER
      && ownerResolvedRow.resolution_note === "Handled by the owner." && (await gActions()).length === 3, JSON.stringify(ownerResolvedRow));

  // G8: restricted channels, owner only, from the live channel rows.
  const restricted = handlerOf(moderationRouter, "get", "/:id/channels/restricted");
  const gArchived = (await client.query(`INSERT INTO verse_chat_channels (room_id, verse_id, slug, name, read_policy, write_policy, status, created_by)
    VALUES ($1, $2, 'gone-staff', 'Gone staff', 'mod', 'mod', 'archived', $3) RETURNING id`, [xRoom, VERSE, U.OWNER])).rows[0].id;
  const expectRestricted = (await client.query(`SELECT id FROM verse_chat_channels WHERE verse_id = $1 AND status = 'active'
    AND (read_policy <> 'members' OR write_policy <> 'members') ORDER BY id`, [VERSE])).rows.map((r) => Number(r.id));
  const ownerRestricted = await call(restricted, { user: U.OWNER, params: { id: String(VERSE) } });
  const modRestricted = await call(restricted, { user: U.MOD, params: { id: String(VERSE) } });
  const gotRestricted = (ownerRestricted.body?.channels || []).map((c) => Number(c.id)).sort((a, b) => a - b);
  check("G8 restricted channels: the owner's read lists exactly the active channels whose read or write policy is not the members baseline (an archived restricted one is not listed)",
    ownerRestricted.status === 200 && ownerRestricted.body.available === true && expectRestricted.length > 0 && !gotRestricted.includes(Number(gArchived))
      && JSON.stringify(gotRestricted) === JSON.stringify(expectRestricted) && ownerRestricted.body.channels.every((c) => c.read_policy && c.write_policy),
    JSON.stringify({ expected: expectRestricted, got: gotRestricted }));
  check("G8 a moderator is refused (403) with no channel list", modRestricted.status === 403 && !modRestricted.body?.channels, String(modRestricted.status));

  // G23 (CP09-SRV-GAPS-02, turn 35): the Hub fields the panel's declared forms
  // send, read back field by field. The bodies are the compiled declaration's
  // own submit mappings (owner:create-room maps isPrivate → is_private;
  // owner:create-channel sends slug, kind and posting_mode; owner:edit-channel
  // sends neither slug nor kind).
  const privateRoom = await call(verseService.createVerseRoomHandler, { user: U.OWNER, params: { id: String(VERSE) },
    body: { name: "G backstage", topic: "Staff only", is_private: true } });
  const privateRoomId = privateRoom.body?.room?.id;
  const privateRow = privateRoomId ? await one("SELECT name, topic, is_private, status FROM verse_chat_rooms WHERE id = $1", [privateRoomId]) : null;
  const ownerSeat = privateRoomId ? await one("SELECT status FROM verse_chat_room_members WHERE room_id = $1 AND user_id = $2", [privateRoomId, U.OWNER]) : null;
  check("G23 a private room: 201; the row reads back is_private true with its name and topic, and the owner holds an active seat in it",
    privateRoom.status === 201 && privateRow?.is_private === true && privateRow?.name === "G backstage" && privateRow?.topic === "Staff only" && ownerSeat?.status === "active",
    JSON.stringify({ status: privateRoom.status, row: privateRow, seat: ownerSeat }));
  const gChannel = await call(verseService.createVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(privateRoomId) },
    body: { slug: "g-rules", name: "Rules", kind: "rules", topic: "House rules", write_policy: "owner", read_policy: "members", posting_mode: "announcements" } });
  const gChannelId = gChannel.body?.channel?.id;
  const gChannelRow = () => one("SELECT slug, name, kind, topic, write_policy, read_policy, posting_mode FROM verse_chat_channels WHERE id = $1", [gChannelId]);
  const createdRow = gChannelId ? await gChannelRow() : null;
  check("G23 a channel with every declared field: 201; slug, kind, topic and the three policies read back exactly as sent",
    gChannel.status === 201 && JSON.stringify(createdRow) === JSON.stringify({ slug: "g-rules", name: "Rules", kind: "rules", topic: "House rules",
      write_policy: "owner", read_policy: "members", posting_mode: "announcements" }), JSON.stringify({ status: gChannel.status, row: createdRow }));
  const gEdit = await call(verseService.patchVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), channelId: String(gChannelId) },
    body: { name: "Rules and FAQ", posting_mode: "free", slug: "renamed", kind: "media" } });
  const editedRow = await gChannelRow();
  check("G23 the edit form's fields save (name, posting mode free); slug and kind are create-only and stay as created (the declared edit form never sends them)",
    gEdit.status === 200 && editedRow.name === "Rules and FAQ" && editedRow.posting_mode === "free" && editedRow.slug === "g-rules" && editedRow.kind === "rules",
    JSON.stringify({ status: gEdit.status, row: editedRow }));
  mark = log.length;
  const badPosting = await call(verseService.patchVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), channelId: String(gChannelId) },
    body: { posting_mode: "broadcast" } });
  check("G23 an unknown posting mode is refused by field (400), with no write; the row reads back unchanged",
    badPosting.status === 400 && writesIn(mark).length === 0 && JSON.stringify(await gChannelRow()) === JSON.stringify(editedRow), JSON.stringify(badPosting.body));

  // SR-CHANNEL-KIND-01 (turn 36): create checks the kind and the three policies
  // against their vocabularies before any write, refused by field.
  const channelCount = async () => Number((await one("SELECT count(*)::int n FROM verse_chat_channels WHERE room_id = $1", [privateRoomId])).n);
  const countBefore = await channelCount();
  mark = log.length;
  const badKind = await call(verseService.createVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(privateRoomId) },
    body: { slug: "g-voice", name: "Voice", kind: "voice" } });
  const badCreatePolicy = await call(verseService.createVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(privateRoomId) },
    body: { slug: "g-open", name: "Open", kind: "text", write_policy: "everyone" } });
  check("SR-CHANNEL-KIND-01 an unknown kind and an unknown policy on create are 400 CHANNEL_FIELD_INVALID naming the field, with no write and no new channel",
    badKind.status === 400 && badKind.body?.code === "CHANNEL_FIELD_INVALID" && badKind.body?.field === "kind"
      && badCreatePolicy.status === 400 && badCreatePolicy.body?.field === "write_policy"
      && writesIn(mark).length === 0 && await channelCount() === countBefore,
    JSON.stringify({ kind: badKind.body, policy: badCreatePolicy.body?.field }));
  const hubCompiler = createRequire(import.meta.url)("../verseArch/templateCompiler/index.cjs");
  const hubSel = hubCompiler.resolveRecipeSelection({ archetype: "chat_community", recipe: "channel_hub" }).resolved;
  const hubPayload = hubCompiler.compileVersePayload("aesthetic_club", { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" },
    name: "V", slug: "v", archetype: hubSel.archetype, recipe: hubSel.recipe, variant: hubSel.variant, mode: hubSel.mode, recipeStarter: hubSel.starter }, { verseId: 1 }).payload;
  const forms = [];
  (function walk(o) { if (o && typeof o === "object") { if (o.commandId === "owner:create-channel" && Array.isArray(o.fields)) forms.push(o); Object.values(o).forEach(walk); } })(hubPayload.manifest.runtime.commandPanel);
  const declaredKinds = (forms[0]?.fields || []).find((f) => f.key === "kind")?.options?.map((o) => o.value) || [];
  check("SR-CHANNEL-KIND-01 the server's kind vocabulary equals the declared create-channel form's options (no drift)",
    JSON.stringify(declaredKinds) === JSON.stringify([...verseModel.VERSE_CHANNEL_KINDS]), JSON.stringify({ declaredKinds, server: verseModel.VERSE_CHANNEL_KINDS }));

  // SR-CHANNEL-KIND-01 alias boundary (iMac #977): the value checked is the
  // value inserted. The live table's policy CHECKs are modelled, so a value
  // that slipped past the check would surface as a 500 here, as in production.
  await client.query(`ALTER TABLE verse_chat_channels
    ADD CONSTRAINT proof_write_policy_chk CHECK (write_policy IN ('members','mod','owner')),
    ADD CONSTRAINT proof_read_policy_chk CHECK (read_policy IN ('members','mod','owner')),
    ADD CONSTRAINT proof_posting_mode_chk CHECK (posting_mode IN ('free','announcements'))`);
  let aliasSeq = 0;
  const aliasCreate = (extra) => call(verseService.createVerseChannelHandler, { user: U.OWNER, params: { id: String(VERSE), roomId: String(privateRoomId) },
    body: { slug: `g-alias-${++aliasSeq}`, name: `Alias ${aliasSeq}`, kind: "text", ...extra } });
  const aliasRow = (res) => res.body?.channel?.id ? one("SELECT kind, write_policy, read_policy, posting_mode FROM verse_chat_channels WHERE id = $1", [res.body.channel.id]) : null;
  for (const [snake, camel, bad] of [["read_policy", "readPolicy", "everyone"], ["write_policy", "writePolicy", "everyone"], ["posting_mode", "postingMode", "broadcast"]]) {
    const before = await channelCount();
    mark = log.length;
    const res = await aliasCreate({ [snake]: "", [camel]: bad });
    check(`SR-CHANNEL-KIND-01 an empty ${snake} with an invalid ${camel} is 400 CHANNEL_FIELD_INVALID naming ${snake}, before any insert; no channel added`,
      res.status === 400 && res.body?.code === "CHANNEL_FIELD_INVALID" && res.body?.field === snake && writesIn(mark).length === 0 && await channelCount() === before,
      JSON.stringify({ status: res.status, body: res.body }));
  }
  const cases = [
    ["snake only", { read_policy: "mod" }, { read_policy: "mod" }],
    ["camel only", { writePolicy: "owner" }, { write_policy: "owner" }],
    ["both equal", { posting_mode: "announcements", postingMode: "announcements" }, { posting_mode: "announcements" }],
    ["both different (snake wins)", { read_policy: "members", readPolicy: "owner" }, { read_policy: "members" }],
    ["empty snake + valid camel", { posting_mode: "", postingMode: "announcements" }, { posting_mode: "announcements" }],
    ["empty alone (the default)", { write_policy: "", read_policy: null }, { write_policy: "members", read_policy: "members", posting_mode: "free" }],
  ];
  const caseResults = [];
  for (const [label, extra, expect] of cases) {
    const res = await aliasCreate(extra);
    const row = await aliasRow(res);
    caseResults.push({ label, status: res.status, ok: res.status === 201 && row && Object.entries(expect).every(([k, v]) => row[k] === v), row });
  }
  check("SR-CHANNEL-KIND-01 valid aliases and defaults store exactly the checked value: snake only, camel only, both equal, both different (snake wins), empty snake + valid camel, empty alone (default)",
    caseResults.every((c) => c.ok), JSON.stringify(caseResults.filter((c) => !c.ok).length ? caseResults : caseResults.map((c) => c.label)));
  const before2 = await channelCount();
  mark = log.length;
  const invalidSnake = await aliasCreate({ read_policy: "everyone", readPolicy: "mod" });
  check("SR-CHANNEL-KIND-01 an invalid snake key is refused even beside a valid alias (the snake key is the effective value): 400, no write",
    invalidSnake.status === 400 && invalidSnake.body?.field === "read_policy" && writesIn(mark).length === 0 && await channelCount() === before2, JSON.stringify(invalidSnake.body));

  // The lifecycle fixtures, compared with what was just answered.
  const fixtureDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../shared/contracts/verseCommandPanel/v1/fixtures");
  const drift = [];
  for (const { name, route, note, resultState, res } of LIFE_FIXTURES) {
    const text = `${JSON.stringify(scrubVolatile({ contract: "C6-S2-LIFE", route, case: note, resultState, status: res.status, body: res.body }), null, 2)}\n`;
    const file = path.join(fixtureDir, `${name}.json`);
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) drift.push(name);
  }
  check(`LF the ${LIFE_FIXTURES.length} lifecycle fixtures (C6-S2-LIFE) equal the real handlers' answers on this database`, LIFE_FIXTURES.length === 8 && drift.length === 0, drift.join(", "));
} catch (error) {
  check("proof ran to the end", false, error?.stack || String(error));
} finally {
  await client.end().catch(() => {});
  await pgdb.stop?.();
}

for (const r of results) process.stdout.write(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.detail ? `\n     ${r.detail}` : ""}\n`);
const failed = results.filter((r) => !r.ok).length;
process.stdout.write(`Command Panel writes PostgreSQL proof: ${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
