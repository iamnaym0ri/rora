/**
 * Phase 8B round 3: rehearsal of TRACK_B_2026-10-03_ban_hides_content.sql (and
 * its rollback), plus the Verse containment writer, on a FRESH clone of the
 * CURRENT-SCHEMA PROOF ENVIRONMENT (tests/helpers/currentSchemaProofDatabase.mjs).
 *
 *   sg docker -c "node tests/r3BanContentAndContainment.restore.mjs --state=/abs/state.json [--out=/abs/receipt.json] [--keep]"
 *
 * Proves, on the production schema brought to production's state (the round-2
 * migrations and the round-3 media byte-authority closure):
 *   1. the three functions the migration replaces carry production's md5s;
 *   2. BEFORE: a banned author's posts, comments, messages, profile, persona,
 *      resource and bytes are all still served (the gap the owner closed);
 *   3. the migration applies twice (idempotent); catalog and grants: the two
 *      predicates are EXECUTE for service_role only;
 *   4. AFTER, with the ban in force: every one of those is hidden or refused,
 *      a banned owner's self-Verse is unavailable, and an unbanned author's
 *      controls are untouched; the ban write enqueues the edge purge;
 *   5. a suspension: hidden before its end, shown after (no write needed), an
 *      unreadable end keeps it in force, an 'expired' lazy lift shows, lifting
 *      a ban shows; a non-ban profile state (soft_hidden) hides no content;
 *   6. runtime identity: PostgREST as service_role answers the predicates and
 *      the lifecycle filter; anon cannot execute them;
 *   7. the containment writer (verseContainmentService, the real module, over
 *      PostgREST): preview and quarantine succeed (they answered 503 in
 *      production on the missing verses.verse_name), the quarantined Verse's
 *      post bytes are refused (media closure), the apply enqueues a purge, and
 *      a Root lift restores;
 *   8. the rollback restores production's three md5s, drops the predicates and
 *      the gap returns; re-applying closes it again.
 *
 * The receipt (steps, pass/fail, md5s, timings; no secrets) goes to
 * docs/reports/phase8b-round3-server-device-support-2026-10-03-evidence/ban-and-containment-rehearsal.json.
 * The PostgREST container and the local proxy are always removed; the clone is
 * dropped unless --keep.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { clone, hs256 } from "./helpers/currentSchemaProofDatabase.mjs";

const require = createRequire(import.meta.url);
const pg = require("pg");
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
if (!String(opts.state || "").startsWith("/")) throw new Error("--state=/abs/state.json is required");
const state = JSON.parse(readFileSync(opts.state, "utf8"));
const DATABASE = "r3_ban_rehearsal";
const OUT = opts.out || fileURLToPath(new URL("../../docs/reports/phase8b-round3-server-device-support-2026-10-03-evidence/ban-and-containment-rehearsal.json", import.meta.url));
const sqlText = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const MIGRATION = "TRACK_B_2026-10-03_ban_hides_content.sql";
const ROLLBACK = "TRACK_B_2026-10-03_ban_hides_content.rollback.sql";
const PRODUCTION_STATE = [
  "TRACK_B_2026-10-03_media_invalidation_closure.sql",
  "TRACK_B_2026-10-03_push_session_ref.sql",
  "TRACK_B_2026-10-03_media_byte_authority_closure.sql",
];
// Production before this migration: md5(pg_get_functiondef(...)), read-only on 2026-10-03 after 18:23Z.
const PRODUCTION_MD5 = {
  "public.lifecycle_hidden_existing_subjects(text,text[])": "266564b8e73aec4e1454408dabd46182",
  "public.media_account_unavailable_v1(bigint)": "ce8d438ac29ffe5e8f0f6d938b3fedbd",
  "public.media_verse_is_available_v1(bigint)": "a2dd7cfe64b00fb92383e5a4e61b7c67",
};
const FUNCTIONS = Object.keys(PRODUCTION_MD5);

const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const psql = (sql) => docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", DATABASE, "-v", "ON_ERROR_STOP=1", "-q"], sql);
const restName = `${state.network}-r3-ban-rehearsal-rest`;

const receipt = {
  at: new Date().toISOString(), database: DATABASE, template: state.templates?.current, network: state.network,
  migration: { file: MIGRATION, sha256: sha256(sqlText(MIGRATION)) }, rollback: { file: ROLLBACK, sha256: sha256(sqlText(ROLLBACK)) },
  productionState: PRODUCTION_STATE.map((file) => ({ file, sha256: sha256(sqlText(file)) })),
  productionMd5BeforeMigration: PRODUCTION_MD5, md5: {}, steps: [],
};
let db;
async function step(name, fn) {
  const started = Date.now();
  try {
    const data = (await fn()) || {};
    receipt.steps.push({ name, pass: true, ms: Date.now() - started, ...data });
    console.log(JSON.stringify({ step: name, pass: true, ms: Date.now() - started }));
  } catch (error) {
    receipt.steps.push({ name, pass: false, ms: Date.now() - started, error: String(error?.message || error).slice(0, 600) });
    throw error;
  }
}
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const md5s = async () => Object.fromEntries(await Promise.all(FUNCTIONS.map(async (sig) => [sig,
  (await one("SELECT md5(pg_get_functiondef($1::regprocedure)) m", [sig])).m])));
const generation = async () => BigInt((await one("SELECT generation FROM media_cache_invalidation WHERE scope='media'")).generation);
const predicatesExist = async () => (await one(`SELECT to_regprocedure('public.account_is_banned_v1(bigint)') IS NOT NULL a,
  to_regprocedure('public.account_content_hidden_v1(bigint)') IS NOT NULL b`));

// ─── Fixture vocabulary (synthetic ids 997xx) ───────────────────────────────
const U = { BANNED: 99701, CLEAN: 99702, VIEWER: 99703, SUSP: 99704, SOFT: 99705 };
const V = { BANNED_SELF: 99711, CLEAN_SELF: 99712 };
const P = { BANNED_MAIN: 99751, CLEAN_MAIN: 99752, VIEWER_MAIN: 99753, BANNED_VERSE: 99754, CLEAN_VERSE: 99755, SUSP_MAIN: 99756, SOFT_MAIN: 99757 };
const pid = (user, verse) => 99700000 + (user - 99700) * 100 + (verse - 99700);
const STORAGE = "https://storage.rehearsal.invalid";
const O = {};
const allowed = async (label, viewer) => (await one("SELECT count(*)::int n FROM authorize_owned_media($1::uuid,$2::bigint)", [O[label].id, viewer])).n === 1;
const hidden = async (type, ids) => new Set((await db.query("SELECT subject_id FROM lifecycle_hidden_subjects($1,$2)", [type, ids.map(String)])).rows.map((r) => r.subject_id));
const verseAvailable = async (verseId) => (await one("SELECT media_verse_is_available_v1($1) a", [verseId])).a;
const C = {};

async function object(label, owner) {
  const id = randomUUID();
  const key = `r3-ban-rehearsal/${label}.jpg`;
  const url = `${STORAGE}/storage/v1/object/public/rora-media/${key}`;
  O[label] = { id, key, url };
  await db.query("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, provenance, legacy_urls) VALUES ($1,'rora-media',$2,$3,'upload',ARRAY[$4])", [id, key, owner, url]);
  return JSON.stringify([{ id: randomUUID(), kind: "image", url, storagePath: key, isCover: true }]);
}
async function post(id, { user, persona = null, verseId = null, verseType = null, label }) {
  await db.query(`INSERT INTO rora_posts(id, user_id, verse_subaccount_id, post_type, visibility, verse_type, verse_id, scope, metadata, media)
    VALUES ($1,$2,$3,'post','public',$4,$5,$6,'{}',$7)`, [id, user, persona, verseType, verseId, verseId == null ? "shell" : "verse", await object(label, user)]);
}

async function seed() {
  for (const [name, id] of Object.entries(U)) {
    await db.query("INSERT INTO rora(id, username, name, email, password, birth_date) VALUES ($1,$2,'R3 ban rehearsal',$3,'synthetic','1990-01-01')",
      [id, `r3-ban-${name.toLowerCase()}`, `r3-ban-${name.toLowerCase()}@example.invalid`]);
  }
  await db.query("INSERT INTO media_trusted_origins(origin, storage_origin, api_origin) VALUES ($1, true, false)", [STORAGE]);
  const verse = (id, owner) => db.query(
    "INSERT INTO verses(verse_id, owner_user_id, is_predefined, status, visibility, slug, compiled_payload, template_key) VALUES ($1,$2,false,'active','public',$3,'{}','aesthetic_club')",
    [id, owner, `r3-ban-${id}`]);
  await verse(V.BANNED_SELF, U.BANNED);
  await verse(V.CLEAN_SELF, U.CLEAN);
  const persona = (user, verseId) => db.query("INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings) VALUES ($1,$2,$3,'aesthetic_club','{}')",
    [pid(user, verseId), user, verseId]);
  const seat = (verseId, user, role) => db.query("INSERT INTO verse_memberships(verse_id, user_id, subaccount_id, role, status) VALUES ($1,$2,$3,$4,'active')",
    [verseId, user, pid(user, verseId), role]);
  await persona(U.BANNED, V.BANNED_SELF); await seat(V.BANNED_SELF, U.BANNED, "owner");
  await persona(U.CLEAN, V.CLEAN_SELF); await seat(V.CLEAN_SELF, U.CLEAN, "owner");

  // Main posts with pictures, a Verse post each, a profile picture, a DM.
  await post(P.BANNED_MAIN, { user: U.BANNED, label: "BANNED_MAIN" });
  await post(P.CLEAN_MAIN, { user: U.CLEAN, label: "CLEAN_MAIN" });
  await post(P.VIEWER_MAIN, { user: U.VIEWER, label: "VIEWER_MAIN" });
  await post(P.SUSP_MAIN, { user: U.SUSP, label: "SUSP_MAIN" });
  await post(P.SOFT_MAIN, { user: U.SOFT, label: "SOFT_MAIN" });
  await post(P.BANNED_VERSE, { user: U.BANNED, persona: pid(U.BANNED, V.BANNED_SELF), verseId: String(V.BANNED_SELF), verseType: "self_verse", label: "BANNED_VERSE" });
  await post(P.CLEAN_VERSE, { user: U.CLEAN, persona: pid(U.CLEAN, V.CLEAN_SELF), verseId: String(V.CLEAN_SELF), verseType: "self_verse", label: "CLEAN_VERSE" });
  await object("BANNED_PROFILE", U.BANNED);
  await db.query("INSERT INTO user_profiles(user_id, profile_picture) VALUES ($1,$2)", [U.BANNED, O.BANNED_PROFILE.url]);

  // Comments: the banned author on the viewer's post, the viewer on the banned author's post, a clean control.
  const comment = async (postId, user) => (await one("INSERT INTO rora_comments(post_id, user_id, text) VALUES ($1,$2,'synthetic') RETURNING id", [postId, user])).id;
  C.BANNED_ON_VIEWER = await comment(P.VIEWER_MAIN, U.BANNED);
  C.VIEWER_ON_BANNED = await comment(P.BANNED_MAIN, U.VIEWER);
  C.VIEWER_ON_CLEAN = await comment(P.CLEAN_MAIN, U.VIEWER);

  const thread = (await one("INSERT INTO main_message_threads(kind) VALUES ('dm') RETURNING id")).id;
  await db.query("INSERT INTO main_message_participants(thread_id, user_id) VALUES ($1,$2), ($1,$3)", [thread, U.BANNED, U.VIEWER]);
  C.BANNED_DM = (await one("INSERT INTO main_messages(thread_id, sender_id, body) VALUES ($1,$2,'synthetic') RETURNING id", [thread, U.BANNED])).id;
  C.VIEWER_DM = (await one("INSERT INTO main_messages(thread_id, sender_id, body) VALUES ($1,$2,'synthetic') RETURNING id", [thread, U.VIEWER])).id;

  C.BANNED_RESOURCE = randomUUID();
  await db.query(`INSERT INTO verse_resources(id, verse_id, resource_type, title, visibility, status, moderation_status, storage_bucket, storage_object_key, created_by_user_id, created_by_subaccount_id, storage_access_mode)
    VALUES ($1,$2,'image','Rehearsal resource','public','active','clean','rora-media','r3-ban-rehearsal/RES.jpg',$3,$4,'public')`, [C.BANNED_RESOURCE, V.CLEAN_SELF, U.BANNED, pid(U.CLEAN, V.CLEAN_SELF)]);

  O.ACCOUNT = (await one("INSERT INTO privileged_accounts(username, password_hash, totp_secret, tier) VALUES ('r3-ban-rehearsal','synthetic','synthetic','root') RETURNING id")).id;
  return { users: Object.keys(U).length, posts: Object.keys(P).length, objects: Object.keys(O).filter((k) => O[k]?.key).length };
}

const moderate = (user, visibility, metadata) => db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, origin_architecture, visibility_state, decision_state, owner_user_id, metadata)
  VALUES ('user_profile', $1, 'main', $2, $3, $4, $5)
  ON CONFLICT (subject_type, subject_id) DO UPDATE SET visibility_state = EXCLUDED.visibility_state, decision_state = EXCLUDED.decision_state, metadata = EXCLUDED.metadata, updated_at = now()`,
  [String(user), visibility, visibility === "visible" ? "clean" : "actioned", user, JSON.stringify(metadata || {})]);

/** What a banned author's content looks like to readers, as booleans (true = still visible/served). */
async function bannedSurface() {
  const posts = await hidden("post", [P.BANNED_MAIN, P.BANNED_VERSE, P.CLEAN_MAIN, P.CLEAN_VERSE]);
  const comments = await hidden("comment", [C.BANNED_ON_VIEWER, C.VIEWER_ON_BANNED, C.VIEWER_ON_CLEAN]);
  const dms = await hidden("main_dm_message", [C.BANNED_DM, C.VIEWER_DM]);
  const profiles = await hidden("user_profile", [U.BANNED, U.CLEAN]);
  const personas = await hidden("verse_profile", [pid(U.BANNED, V.BANNED_SELF), pid(U.CLEAN, V.CLEAN_SELF)]);
  const resources = await hidden("resource", [C.BANNED_RESOURCE]);
  return {
    bannedMainPost: !posts.has(String(P.BANNED_MAIN)), bannedVersePost: !posts.has(String(P.BANNED_VERSE)),
    bannedComment: !comments.has(String(C.BANNED_ON_VIEWER)), commentOnBannedPost: !comments.has(String(C.VIEWER_ON_BANNED)),
    bannedDm: !dms.has(String(C.BANNED_DM)), bannedProfile: !profiles.has(String(U.BANNED)),
    bannedPersona: !personas.has(String(pid(U.BANNED, V.BANNED_SELF))), bannedResource: !resources.has(String(C.BANNED_RESOURCE)),
    bannedMainBytesAnon: await allowed("BANNED_MAIN", null), bannedMainBytesViewer: await allowed("BANNED_MAIN", U.VIEWER),
    bannedProfileBytes: await allowed("BANNED_PROFILE", null), bannedVerseBytes: await allowed("BANNED_VERSE", null),
    bannedSelfVerseAvailable: await verseAvailable(V.BANNED_SELF),
    // Controls: an unbanned author and the viewer's own content never move.
    cleanMainPost: !posts.has(String(P.CLEAN_MAIN)), cleanVersePost: !posts.has(String(P.CLEAN_VERSE)),
    viewerCommentOnClean: !comments.has(String(C.VIEWER_ON_CLEAN)), viewerDm: !dms.has(String(C.VIEWER_DM)),
    cleanProfile: !profiles.has(String(U.CLEAN)), cleanPersona: !personas.has(String(pid(U.CLEAN, V.CLEAN_SELF))),
    cleanMainBytes: await allowed("CLEAN_MAIN", null), cleanVerseBytes: await allowed("CLEAN_VERSE", null),
    cleanSelfVerseAvailable: await verseAvailable(V.CLEAN_SELF),
  };
}
const ALL_VISIBLE = (s) => Object.values(s).every(Boolean);
const BANNED_KEYS = ["bannedMainPost", "bannedVersePost", "bannedComment", "commentOnBannedPost", "bannedDm", "bannedProfile", "bannedPersona",
  "bannedResource", "bannedMainBytesAnon", "bannedMainBytesViewer", "bannedProfileBytes", "bannedVerseBytes", "bannedSelfVerseAvailable"];
const CONTROL_KEYS = ["cleanMainPost", "cleanVersePost", "viewerCommentOnClean", "viewerDm", "cleanProfile", "cleanPersona", "cleanMainBytes", "cleanVerseBytes", "cleanSelfVerseAvailable"];
const assertClosed = (s, what) => {
  for (const k of BANNED_KEYS) assert.equal(s[k], false, `${what}: ${k} still visible`);
  for (const k of CONTROL_KEYS) assert.equal(s[k], true, `${what}: control ${k} moved`);
};
const susp = async () => !(await hidden("post", [P.SUSP_MAIN])).has(String(P.SUSP_MAIN));

let restUrl = null, proxy = null;
try {
  // ── 1. Fresh clone at production's state ──
  await step("fresh_clone_at_production_state", async () => {
    const cloned = await clone({ state: opts.state, template: "current", database: DATABASE });
    for (const file of PRODUCTION_STATE) psql(sqlText(file));
    db = new pg.Client({ host: state.host, user: "postgres", database: DATABASE, application_name: "r3_ban_rehearsal" });
    await db.connect();
    receipt.md5.previous = await md5s();
    assert.deepEqual(receipt.md5.previous, PRODUCTION_MD5, "the clone carries production's definitions");
    assert.deepEqual(await predicatesExist(), { a: false, b: false });
    return { template: cloned.template, applied: PRODUCTION_STATE, equalsProduction: true };
  });
  const seeded = await (async () => { let s; await step("seeded", async () => (s = await seed())); return s; })();

  // ── 2. Before: the gap, with a permanent ban in force ──
  await step("before_ban_hides_nothing", async () => {
    const g0 = await generation();
    await moderate(U.BANNED, "removed", { ban_type: "permanent" });
    const g1 = await generation();
    const s = await bannedSurface();
    assert.equal(ALL_VISIBLE(s), true, `before the migration everything stays visible: ${JSON.stringify(s)}`);
    return { banWriteEnqueuedPurge: g1 > g0, surface: s };
  });

  // ── 3. Apply, twice ──
  await step("apply_twice", async () => {
    psql(sqlText(MIGRATION));
    receipt.md5.afterApply = await md5s();
    psql(sqlText(MIGRATION));
    assert.deepEqual(await md5s(), receipt.md5.afterApply, "re-applying is a no-op");
    for (const sig of FUNCTIONS) assert.notEqual(receipt.md5.afterApply[sig], PRODUCTION_MD5[sig], `${sig} changed`);
    const defs = await one(`SELECT pg_get_functiondef('public.lifecycle_hidden_existing_subjects(text,text[])'::regprocedure) a,
      pg_get_functiondef('public.media_account_unavailable_v1(bigint)'::regprocedure) b, pg_get_functiondef('public.media_verse_is_available_v1(bigint)'::regprocedure) c`);
    assert.equal((defs.a.match(/account_is_hidden\(/g) || []).length, 0); assert.equal((defs.a.match(/account_content_hidden_v1\(/g) || []).length, 9);
    assert.match(defs.b, /account_content_hidden_v1\(p_user\)/); assert.match(defs.c, /account_content_hidden_v1\(v\.owner_user_id\)/);
    const grants = await one(`SELECT
      has_function_privilege('service_role','public.account_is_banned_v1(bigint)','EXECUTE') banned_service,
      has_function_privilege('anon','public.account_is_banned_v1(bigint)','EXECUTE') banned_anon,
      has_function_privilege('authenticated','public.account_is_banned_v1(bigint)','EXECUTE') banned_authenticated,
      has_function_privilege('service_role','public.account_content_hidden_v1(bigint)','EXECUTE') hidden_service,
      has_function_privilege('anon','public.account_content_hidden_v1(bigint)','EXECUTE') hidden_anon,
      has_function_privilege('authenticated','public.account_content_hidden_v1(bigint)','EXECUTE') hidden_authenticated,
      (SELECT md5(pg_get_functiondef('public.account_is_hidden(bigint)'::regprocedure))) account_is_hidden_md5`);
    assert.deepEqual({ ...grants, account_is_hidden_md5: undefined }, { banned_service: true, banned_anon: false, banned_authenticated: false,
      hidden_service: true, hidden_anon: false, hidden_authenticated: false, account_is_hidden_md5: undefined });
    const ready = await one("SELECT media_cache_runtime_ready_v1() ready, media_cache_runtime_missing_v1() missing");
    assert.equal(ready.ready, true);
    return { md5AfterApply: receipt.md5.afterApply, idempotent: true, grants, ready };
  });

  // ── 4. After: the ban hides everything of the account, and nothing else ──
  await step("ban_hides_existing_content", async () => {
    const s = await bannedSurface();
    assertClosed(s, "permanent ban");
    return { surface: s };
  });

  // ── 5. Suspensions, lifts and non-ban profile states ──
  await step("suspension_lift_and_non_ban_states", async () => {
    const out = {};
    const future = new Date(Date.now() + 3_600_000).toISOString(), past = new Date(Date.now() - 60_000).toISOString();
    await moderate(U.SUSP, "removed", { ban_type: "suspension", suspended_until: future });
    out.suspendedFutureVisible = await susp();
    await moderate(U.SUSP, "removed", { ban_type: "suspension", suspended_until: past });
    out.suspendedPastVisible = await susp();
    await moderate(U.SUSP, "removed", { ban_type: "suspension", suspended_until: "not-a-date" });
    out.suspendedUnreadableVisible = await susp();
    await moderate(U.SUSP, "removed", { ban_type: "suspension" });
    out.suspendedNoEndVisible = await susp();
    await moderate(U.SUSP, "visible", { ban_type: "expired", lifted_at: past });
    out.lazilyLiftedVisible = await susp();
    // The control plane's timed restriction writes the same shape with an extra kind.
    await moderate(U.SUSP, "removed", { ban_type: "suspension", restriction_kind: "temporary_access_block", suspended_until: future });
    out.controlPlaneRestrictionVisible = await susp();
    await moderate(U.SUSP, "visible", { ban_type: "suspension", restriction_kind: "temporary_access_block", suspended_until: future });
    out.liftedRestrictionVisible = await susp();
    await moderate(U.SOFT, "soft_hidden", {});
    out.softHiddenProfilePostsVisible = !(await hidden("post", [P.SOFT_MAIN])).has(String(P.SOFT_MAIN));
    assert.deepEqual(out, { suspendedFutureVisible: false, suspendedPastVisible: true, suspendedUnreadableVisible: false, suspendedNoEndVisible: false,
      lazilyLiftedVisible: true, controlPlaneRestrictionVisible: false, liftedRestrictionVisible: true, softHiddenProfilePostsVisible: true });
    // Lifting the permanent ban (lift-ban sets visibility back to visible, metadata unchanged) restores everything.
    await moderate(U.BANNED, "visible", { ban_type: "permanent" });
    const lifted = await bannedSurface();
    assert.equal(ALL_VISIBLE(lifted), true, `a lifted ban shows again: ${JSON.stringify(lifted)}`);
    await moderate(U.BANNED, "removed", { ban_type: "permanent" });
    return { ...out, liftedBanAllVisible: true };
  });

  // ── 6. Runtime identity through PostgREST, and the containment writer ──
  await step("runtime_identity_and_containment_writer", async () => {
    const secret = randomBytes(48).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const serviceKey = hs256({ role: "service_role", iat: now, exp: now + 3600 }, secret);
    const anonKey = hs256({ role: "anon", iat: now, exp: now + 3600 }, secret);
    try { docker(["rm", "-f", restName]); } catch { /* none left over */ }
    docker(["run", "-d", "--name", restName, "--network", state.network, "--label", "rora.restore=quarantine", "--memory=256m", "--cpus=1",
      "-e", `PGRST_DB_URI=postgres://authenticator@${state.host}:5432/${DATABASE}`, "-e", "PGRST_DB_SCHEMAS=public,graphql_public",
      "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000",
      "-e", "PGRST_DB_EXTRA_SEARCH_PATH=public", "postgrest/postgrest:v14.12"]);
    restUrl = `http://${JSON.parse(docker(["inspect", restName]))[0].NetworkSettings.Networks[state.network].IPAddress}:3000`;
    const until = Date.now() + 60_000;
    while (Date.now() < until) {
      try { if ((await fetch(`${restUrl}/`, { headers: { authorization: `Bearer ${serviceKey}` } })).ok) break; } catch { /* starting */ }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const rpc = async (fn, body, key) => {
      const response = await fetch(`${restUrl}/rpc/${fn}`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) });
      return { status: response.status, body: response.ok ? await response.json() : null };
    };
    const contentHidden = await rpc("account_content_hidden_v1", { p_user_id: U.BANNED }, serviceKey);
    const contentHiddenClean = await rpc("account_content_hidden_v1", { p_user_id: U.CLEAN }, serviceKey);
    const lifecycle = await rpc("lifecycle_hidden_subjects", { p_type: "post", p_ids: [String(P.BANNED_MAIN), String(P.CLEAN_MAIN)] }, serviceKey);
    const anonBanned = await rpc("account_is_banned_v1", { p_user_id: U.BANNED }, anonKey);
    const anonHidden = await rpc("account_content_hidden_v1", { p_user_id: U.BANNED }, anonKey);
    assert.deepEqual({ status: contentHidden.status, body: contentHidden.body }, { status: 200, body: true });
    assert.deepEqual({ status: contentHiddenClean.status, body: contentHiddenClean.body }, { status: 200, body: false });
    assert.equal(lifecycle.status, 200);
    assert.deepEqual(lifecycle.body.map((r) => r.subject_id), [String(P.BANNED_MAIN)]);
    assert.notEqual(anonBanned.status, 200); assert.notEqual(anonHidden.status, 200);

    // The containment writer, the real module, over this clone's PostgREST.
    proxy = http.createServer((req, res) => {
      const target = new URL(req.url.replace(/^\/rest\/v1/, "") || "/", restUrl);
      const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => { res.writeHead(answer.statusCode, answer.headers); answer.pipe(res); });
      upstream.on("error", (error) => { res.writeHead(502); res.end(String(error)); });
      req.pipe(upstream);
    });
    await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
    process.env.SUPABASE_URL = `http://127.0.0.1:${proxy.address().port}`;
    process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
    const { createContainmentService } = await import("../verseSupportArch/verseContainmentService.js");
    const { supabase } = await import("../shared/db.js");
    const service = createContainmentService({ db: supabase });
    const preview = await service.preview({ verseId: V.CLEAN_SELF, state: "quarantined", reason: "R3 rehearsal: containment writer on the production schema" });
    assert.equal(preview.verse.id, String(V.CLEAN_SELF)); assert.equal(preview.verse.name, `r3-ban-${V.CLEAN_SELF}`);
    const before = await allowed("CLEAN_VERSE", null);
    const g0 = await generation();
    const applied = await service.apply({ verseId: V.CLEAN_SELF, state: "quarantined", reason: "R3 rehearsal: containment writer on the production schema",
      accountId: O.ACCOUNT, actorTier: "root", correlationId: "r3-ban-rehearsal" });
    const g1 = await generation();
    const during = await allowed("CLEAN_VERSE", null);
    const events = (await one("SELECT count(*)::int n FROM verse_platform_containment_events WHERE verse_id=$1", [String(V.CLEAN_SELF)])).n;
    const lifted = await service.lift({ verseId: V.CLEAN_SELF, reason: "R3 rehearsal: lift", accountId: O.ACCOUNT, actorTier: "root", correlationId: "r3-ban-rehearsal" });
    const after = await allowed("CLEAN_VERSE", null);
    assert.equal(before, true); assert.equal(applied.state, "quarantined"); assert.equal(g1 > g0, true, "quarantine enqueues the purge");
    assert.equal(during, false, "quarantined Verse post bytes refused"); assert.equal(events >= 1, true); assert.equal(lifted.alreadyNormal, false); assert.equal(after, true);
    return { contentHiddenViaPostgrest: true, lifecycleViaPostgrest: true, anonRefused: { banned: anonBanned.status, contentHidden: anonHidden.status },
      containment: { previewName: "slug", applied: applied.state, purgeEnqueued: true, bytesDuringQuarantine: during, events, liftRestored: after } };
  });

  // ── 7. Rollback, then re-apply ──
  await step("rollback_restores_previous_definitions", async () => {
    psql(sqlText(ROLLBACK));
    const md5 = await md5s();
    assert.deepEqual(md5, PRODUCTION_MD5, "rollback restores production's definitions");
    assert.deepEqual(await predicatesExist(), { a: false, b: false });
    const s = await bannedSurface();
    assert.equal(ALL_VISIBLE(s), true, "the previous behaviour (gap) returns");
    assert.equal((await one("SELECT media_cache_runtime_ready_v1() r")).r, true);
    return { md5AfterRollback: md5, gapReturned: true };
  });
  await step("reapply_after_rollback", async () => {
    psql(sqlText(MIGRATION));
    receipt.md5.afterReapply = await md5s();
    assert.deepEqual(receipt.md5.afterReapply, receipt.md5.afterApply);
    assertClosed(await bannedSurface(), "re-applied");
    return { md5AfterReapply: receipt.md5.afterReapply, closedAgain: true };
  });
  receipt.seeded = seeded;
  receipt.result = "PASS";
} catch (error) {
  receipt.result = "FAIL";
  receipt.error = String(error?.message || error).slice(0, 800);
  console.error(JSON.stringify({ result: "FAIL", error: receipt.error }));
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => {});
  proxy?.close();
  try { docker(["rm", "-f", restName]); } catch { /* gone */ }
  if (!opts.keep) {
    try { docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", "postgres", "-q", "-c", `DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE);`]); receipt.cloneDropped = true; } catch { receipt.cloneDropped = false; }
  }
  receipt.finishedAt = new Date().toISOString();
  receipt.totalMs = Date.parse(receipt.finishedAt) - Date.parse(receipt.at);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(receipt, null, 1) + "\n");
  console.log(JSON.stringify({ result: receipt.result, receipt: OUT }));
  process.exit(process.exitCode || 0);
}
