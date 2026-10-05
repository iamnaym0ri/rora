/**
 * Phase 8B follow-up (coordinator brief §5.2 and §5.3) — the two moderator
 * tools, proven on the PRODUCTION SCHEMA through the real code: a fresh clone
 * of the current-schema proof environment (tests/helpers/
 * currentSchemaProofDatabase.mjs) brought to production's state, its own
 * PostgREST, the real privilege router behind its real session and CSRF
 * middleware, the real media gateway, the real read paths and the real Verse
 * edit handler. Storage is a local stand-in that serves fixture bytes to the
 * service role only.
 *
 *   sg docker -c "node tests/moderatorReview.pgproof.mjs --state=/abs/state.json \
 *     [--code=/abs/backend-logic] [--schema=new|old] [--database=modr_review_x] [--out=/abs/receipt.json] [--keep]"
 *
 * --code    the backend-logic tree under test (default: this one). Every
 *           system-under-test module is imported from it, so the same cells run
 *           against the old code (a detached worktree of the base) and the new.
 * --schema  new: production's state + TRACK_B_2026-10-03_enforced_classification_
 *           writer.sql (applied twice; catalog, grants, rollback and re-apply
 *           are proven at the end). old: production's state only.
 *
 * Every cell states the NEW expected behaviour; on the old code/schema the
 * cells that capture the two gaps fail, which is the point of running both.
 *
 * Cells:
 *   B   the ordinary gateway before anything: quarantined bytes refused to
 *       everyone, the author included (unchanged by this work)
 *   R   §5.3 review path: assigned/open review → bytes (private, no-store,
 *       same-origin, audited once per window with retention); unrelated mod,
 *       closed item, no item, resolved report, someone else's appeal,
 *       child-safety material, ordinary user, author of another post,
 *       unauthenticated, expired session → refused; a decision or a
 *       reassignment ends access at once; the portal descriptor carries no key
 *   C   §5.2 classification: the writer, its audit and retention, the fence
 *       and purge, every read path and the bytes for minor/anonymous/adult; a
 *       mod cannot lower (route and database floor); an author edit cannot lower
 *       or drop it (real Verse edit handler and the update RPC); approval does
 *       not unrestrict; prohibited reaches nobody; admin restore; the author's
 *       warning stays distinct
 *   M   (schema=new) idempotent apply, catalog and grants, PostgREST identity,
 *       rollback (the gap returns) and re-apply
 *
 * The receipt carries ids, statuses, booleans and counts only: no object key
 * of a real account (all fixtures are synthetic), no token, no secret.
 */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { clone, hs256 } from "./helpers/currentSchemaProofDatabase.mjs";

const require = createRequire(import.meta.url);
const pg = require("pg");
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
if (!String(opts.state || "").startsWith("/")) throw new Error("--state=/abs/state.json is required");
const HERE = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CODE = path.resolve(opts.code || HERE);
const SCHEMA = opts.schema === "old" ? "old" : "new";
const DATABASE = opts.database || `modr_review_${SCHEMA}`;
if (!/^modr_[a-z0-9_]{3,40}$/.test(DATABASE)) throw new Error("--database must be a modr_ working database");
const OUT = opts.out || path.join(HERE, "../docs/reports/phase8b-followup-moderator-tools-2026-10-03-evidence", `moderator-review-${SCHEMA}-schema.json`);
const state = JSON.parse(readFileSync(opts.state, "utf8"));
const sqlText = (name) => readFileSync(path.join(HERE, "scripts/sql", name), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const MIGRATION = "TRACK_B_2026-10-03_enforced_classification_writer.sql";
const ROLLBACK = "TRACK_B_2026-10-03_enforced_classification_writer.rollback.sql";
const PRODUCTION_STATE = [
  "TRACK_B_2026-10-03_media_invalidation_closure.sql",
  "TRACK_B_2026-10-03_push_session_ref.sql",
  "TRACK_B_2026-10-03_media_byte_authority_closure.sql",
  "TRACK_B_2026-10-03_ban_hides_content.sql",
];
const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const psql = (sql) => docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", DATABASE, "-v", "ON_ERROR_STOP=1", "-q"], sql);
const git = (args) => { try { return execFileSync("git", ["-C", CODE, ...args], { encoding: "utf8" }).trim(); } catch { return null; } };
const codeImport = (rel) => import(pathToFileURL(path.join(CODE, rel)).href);
const codeRequire = createRequire(path.join(CODE, "package.json"));
const restName = `${state.network}-${DATABASE.replace(/_/g, "-")}-rest`;

const receipt = {
  at: new Date().toISOString(), database: DATABASE, template: state.templates?.current,
  code: { path: CODE === HERE ? "this branch" : "other tree", head: git(["rev-parse", "HEAD"]), dirtyFiles: (git(["status", "--porcelain"]) || "").split("\n").filter(Boolean).length },
  schema: SCHEMA,
  migration: { file: MIGRATION, sha256: sha256(sqlText(MIGRATION)), applied: SCHEMA === "new" },
  rollback: { file: ROLLBACK, sha256: sha256(sqlText(ROLLBACK)) },
  productionState: PRODUCTION_STATE.map((file) => ({ file, sha256: sha256(sqlText(file)) })),
  steps: [], cells: [],
};
let db;
const q = (sql, params = []) => db.query(sql, params);
const one = async (sql, params = []) => (await q(sql, params)).rows[0];

async function step(name, fn) {
  const started = Date.now();
  try {
    const data = (await fn()) || {};
    receipt.steps.push({ name, pass: true, ms: Date.now() - started, ...data });
  } catch (error) {
    receipt.steps.push({ name, pass: false, ms: Date.now() - started, error: String(error?.message || error).slice(0, 500) });
    throw error;
  }
}
async function cell(id, title, expected, observe) {
  let observed;
  let error = null;
  try { observed = await observe(); } catch (e) { error = String(e?.message || e).slice(0, 300); }
  const pass = error === null && isDeepStrictEqual(observed, expected);
  receipt.cells.push({ id, title, pass, expected, observed: error === null ? observed : { error } });
  console.log(JSON.stringify({ cell: id, pass }));
  return error === null ? observed : undefined;
}

// ─── Fixture vocabulary (synthetic ids 998xx) ───────────────────────────────
const U = { AUTHOR: 99801, ADULT: 99802, MINOR: 99803, OTHER: 99804 };
const P = {
  MAIN: 99851, VERSE: 99852, VERSE_SQL: 99853, HELD_MATURE: 99854, PROHIB: 99855, WARN: 99856,
  HELD: 99861, ASSIGNED: 99862, CLOSED: 99863, NONE: 99864, REPORTED: 99865, APPEAL: 99866, CSAM: 99867, QUARV: 99868, OTHER: 99869, VIDEO: 99870,
};
const VQ = 99871;
const PERSONA = { PREDEF: 9980101, VQ: 9980171 };
const PRIV = { MOD_A: randomUUID(), MOD_B: randomUUID(), ADMIN: randomUUID(), ROOT: randomUUID() };
const TIER = { MOD_A: "mod", MOD_B: "mod", ADMIN: "admin", ROOT: "root" };
const SESSION = {};
const CSRF = randomBytes(24).toString("base64url");
const STORAGE_ORIGIN = "https://storage.modr-proof.invalid";
const PORTAL = "/p/modr-proof";
const O = {};
const STORE = new Map();
const storageHits = new Map();
let serviceKey, anonKey, restUrl, supabaseServer, appServer, appOrigin;
const M = {};

async function object(label, owner, type = "image/png", size = 96) {
  const id = randomUUID();
  const key = `modr-proof/${label.toLowerCase()}.${type === "video/mp4" ? "mp4" : "png"}`;
  const url = `${STORAGE_ORIGIN}/storage/v1/object/public/rora-media/${key}`;
  const bytes = type === "video/mp4" ? randomBytes(size) : Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(size)]);
  O[label] = { id, key, url, bytes, type };
  STORE.set(`rora-media/${key}`, { bytes, type, etag: `"${sha256(bytes.toString("base64")).slice(0, 16)}"`, lastModified: new Date(Date.now() - 3600_000).toUTCString() });
  await q("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, provenance, legacy_urls) VALUES ($1,'rora-media',$2,$3,'upload',ARRAY[$4])", [id, key, owner, url]);
}
async function mainPost(id, user, label, { visibility = "public", metadata = {} } = {}) {
  await object(label, user);
  await q(`INSERT INTO rora_posts(id, user_id, post_type, visibility, scope, metadata, media) VALUES ($1,$2,'post',$3,'shell',$4,$5)`, [id, user, visibility,
    JSON.stringify({ contentPolicy: { allowLikes: true, allowComments: true, replyPermission: "everyone" }, storageObjects: [{ bucket: "rora-media", objectKey: O[label].key, type: O[label].type }], ...metadata }),
    JSON.stringify({ visualMedia: [O[label].url], caption: null })]);
}
async function versePost(id, user, label, { persona = PERSONA.PREDEF, verseId = null, verseType = "aesthetics", metadata = {}, type = "image/png", size } = {}) {
  await object(label, user, type, size);
  await q(`INSERT INTO rora_posts(id, user_id, verse_subaccount_id, post_type, visibility, verse_type, verse_id, scope, metadata, media)
    VALUES ($1,$2,$3,'post','public',$4,$5,'verse',$6,$7)`, [id, user, persona, verseType, verseId,
    JSON.stringify({ primaryAesthetic: null, vibeTags: [], style: {}, allowComments: true, allowRemix: true, contentWarning: false, ...metadata }),
    JSON.stringify([{ id: randomUUID(), kind: type.startsWith("video") ? "video" : "image", url: O[label].url, storagePath: O[label].key, isCover: true }])]);
}
const modState = (id, visibility, decision, { reasons = [], assignedTo = null, actionedBy = null, origin = "main" } = {}) => q(
  `INSERT INTO moderation_subject_state(subject_type, subject_id, origin_architecture, owner_user_id, visibility_state, decision_state, reason_codes, assigned_to, actioned_by)
   VALUES ('post',$1,$2,$3,$4,$5,$6,$7,$8)`, [String(id), origin, U.AUTHOR, visibility, decision, JSON.stringify(reasons), assignedTo, actionedBy]);

async function seed() {
  const birth = { [U.AUTHOR]: "1990-01-01", [U.ADULT]: "1995-05-05", [U.MINOR]: "2010-06-01", [U.OTHER]: "1988-08-08" };
  for (const [id, date] of Object.entries(birth)) {
    await q("INSERT INTO rora(id, username, name, email, password, birth_date) VALUES ($1,$2,'Moderator review fixture',$3,'synthetic',$4)",
      [Number(id), `modr-proof-${id}`, `modr-proof-${id}@example.invalid`, date]);
  }
  await q("INSERT INTO media_trusted_origins(origin, storage_origin, api_origin) VALUES ($1, true, false) ON CONFLICT DO NOTHING", [STORAGE_ORIGIN]);
  for (const [name, id] of Object.entries(PRIV)) {
    await q("INSERT INTO privileged_accounts(id, username, password_hash, totp_secret, tier) VALUES ($1,$2,'synthetic','synthetic',$3)", [id, `modr-proof-${name.toLowerCase()}`, TIER[name]]);
    const token = randomBytes(32).toString("base64url");
    const sessionId = randomUUID();
    await q("INSERT INTO privileged_sessions(id, account_id, session_token_hash, tier_at_creation, expires_at) VALUES ($1,$2,$3,$4, now() + interval '1 hour')",
      [sessionId, id, sha256(token), TIER[name]]);
    SESSION[name] = { token, id: sessionId };
  }
  const expired = randomBytes(32).toString("base64url");
  await q("INSERT INTO privileged_sessions(id, account_id, session_token_hash, tier_at_creation, expires_at) VALUES ($1,$2,$3,'mod', now() - interval '1 minute')",
    [randomUUID(), PRIV.MOD_A, sha256(expired)]);
  SESSION.EXPIRED = { token: expired };

  // A predefined-Verse persona for the author, and a quarantined self-Verse.
  await q("INSERT INTO verse_sub_accounts(id, user_id, versetype, acc_settings) VALUES ($1,$2,'aesthetics','{}')", [PERSONA.PREDEF, U.AUTHOR]);
  await q("INSERT INTO verses(verse_id, owner_user_id, is_predefined, status, visibility, slug, compiled_payload, template_key) VALUES ($1,$2,false,'active','public','modr-proof-vq','{}','aesthetic_club')", [VQ, U.OTHER]);
  await q("INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings) VALUES ($1,$2,$3,'aesthetic_club','{}')", [PERSONA.VQ, U.AUTHOR, VQ]);
  await q("INSERT INTO verse_memberships(verse_id, user_id, subaccount_id, role, status) VALUES ($1,$2,$3,'member','active')", [VQ, U.AUTHOR, PERSONA.VQ]);

  await mainPost(P.MAIN, U.AUTHOR, "MAIN");
  await versePost(P.VERSE, U.AUTHOR, "VERSE");
  await versePost(P.VERSE_SQL, U.AUTHOR, "VERSE_SQL");
  await mainPost(P.HELD_MATURE, U.AUTHOR, "HELD_MATURE");
  await mainPost(P.PROHIB, U.AUTHOR, "PROHIB");
  await mainPost(P.WARN, U.AUTHOR, "WARN", { metadata: { contentWarning: true } });
  await mainPost(P.HELD, U.AUTHOR, "HELD");
  await mainPost(P.ASSIGNED, U.AUTHOR, "ASSIGNED");
  await mainPost(P.CLOSED, U.AUTHOR, "CLOSED");
  await mainPost(P.NONE, U.AUTHOR, "NONE");
  await mainPost(P.REPORTED, U.AUTHOR, "REPORTED", { visibility: "followers" });
  await mainPost(P.APPEAL, U.AUTHOR, "APPEAL");
  await mainPost(P.CSAM, U.AUTHOR, "CSAM");
  await versePost(P.QUARV, U.AUTHOR, "QUARV", { persona: PERSONA.VQ, verseId: String(VQ), verseType: "self_verse" });
  await mainPost(P.OTHER, U.OTHER, "OTHER");
  await versePost(P.VIDEO, U.AUTHOR, "VIDEO", { type: "video/mp4", size: 4096 });

  await modState(P.HELD, "quarantined", "pending_review");
  await modState(P.ASSIGNED, "quarantined", "pending_review", { assignedTo: PRIV.MOD_B });
  await modState(P.CLOSED, "visible", "clean");
  await modState(P.REPORTED, "visible", "clean");
  await modState(P.APPEAL, "removed", "actioned", { actionedBy: PRIV.MOD_A });
  await modState(P.CSAM, "quarantined", "pending_review", { reasons: ["csam"] });
  await modState(P.QUARV, "visible", "clean", { origin: "verse" });
  await modState(P.HELD_MATURE, "quarantined", "pending_review");
  await modState(P.VIDEO, "quarantined", "pending_review", { origin: "verse" });
  for (const id of [P.MAIN, P.PROHIB, P.WARN, P.VERSE, P.VERSE_SQL]) await modState(id, "visible", "clean", { origin: [P.VERSE, P.VERSE_SQL].includes(id) ? "verse" : "main" });

  await q("INSERT INTO content_reports(reporter_user_id, subject_type, subject_id, origin_architecture, reason_code, status) VALUES ($1,'post',$2,'main','other','open'), ($1,'post',$3,'verse','other','open')",
    [U.ADULT, String(P.REPORTED), String(P.QUARV)]);
  receipt.appealId = (await one(`INSERT INTO appeal_submissions(appellant_user_id, subject_type, subject_id, original_decision, original_reason_codes, appellant_statement, status)
    VALUES ($1,'post',$2,'removed','[]','synthetic appeal','open') RETURNING id`, [U.AUTHOR, String(P.APPEAL)])).id;
  await q("INSERT INTO verse_platform_containment(verse_id, state, reason, applied_by_account_id, applied_by_tier) VALUES ($1,'quarantined','moderator review proof: quarantined Verse',$2,'root')", [VQ, PRIV.ROOT]);
  return { users: Object.keys(U).length, posts: Object.keys(P).length, objects: Object.keys(O).length, privileged: Object.keys(PRIV).length };
}

// ─── HTTP ───────────────────────────────────────────────────────────────────
async function request(method, url, { cookies = {}, headers = {}, body } = {}) {
  const cookie = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; ");
  const res = await fetch(`${appOrigin}${url}`, { method, redirect: "manual",
    headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined });
  const buf = Buffer.from(await res.arrayBuffer());
  let json = null;
  try { json = JSON.parse(buf.toString("utf8")); } catch { /* bytes */ }
  return { status: res.status, headers: Object.fromEntries(res.headers), buf, json };
}
const as = (who) => ({ cookies: { priv_session: SESSION[who].token, priv_csrf: CSRF }, headers: { "x-priv-csrf-token": CSRF } });
const portal = (method, url, who, body) => request(method, `${PORTAL}${url}`, { ...as(who), body });
// As an <img>/<video> element asks for it, so the production request classifier
// (privPortalRequestClass) decides it exactly as it would in the portal.
const MEDIA_FETCH = { accept: "image/avif,image/webp,image/*,*/*;q=0.8", "sec-fetch-dest": "image", "sec-fetch-mode": "no-cors" };
const review = (who, id, index = 0, extra = {}) => {
  const base = who ? as(who) : { cookies: {}, headers: {} };
  return request("GET", `${PORTAL}/queue/item/post/${id}/media/${index}`, { cookies: base.cookies, headers: { ...MEDIA_FETCH, ...base.headers, ...(extra.headers || {}) } });
};
const classify = (who, id, classification, extra = {}) => portal("POST", "/actions/classify", who, { subjectType: "post", subjectId: String(id), classification, ...extra });
const ref = (label) => M.refs.mintObjectReference({ bucket: "rora-media", objectKey: O[label].key });
const gateway = (label, user = null) => request("GET", `/media/v1/o/${ref(label)}`, { headers: user ? { "x-proof-user": String(user) } : {} });
const delivery = (r) => (r.status === 200 ? (String(r.headers["cache-control"] || "").startsWith("public") ? "public" : "private") : String(r.status));

// ─── DB observations ────────────────────────────────────────────────────────
const stored = async (id) => (await one("SELECT metadata FROM rora_posts WHERE id=$1", [id])).metadata || {};
const enforced = async (id) => (await stored(id)).contentClassification ?? null;
const fence = async (id) => (await q("SELECT classification FROM media_content_restrictions WHERE post_id=$1 ORDER BY object_key", [id])).rows.map((r) => r.classification);
const generation = async () => BigInt((await one("SELECT generation FROM media_cache_invalidation WHERE scope='media'")).generation);
const auditRows = async (action, target, actor = null) => (await q(`SELECT a.id, a.actor_account_id, a.actor_tier, a.payload, a.session_id, c.purpose, c.state,
  extract(epoch FROM (c.expires_at - a.created_at))::int / 86400 AS retention_days, extract(epoch FROM (c.review_due_at - a.created_at))::int / 86400 AS review_days
  FROM privilege_audit_log a LEFT JOIN admin_record_controls c ON c.record_kind='audit' AND c.record_key=a.id::text
  WHERE a.action_type=$1 AND a.target_id=$2 AND ($3::uuid IS NULL OR a.actor_account_id=$3) ORDER BY a.created_at`, [action, target, actor])).rows;
async function viewerReq(uid) {
  if (uid == null) return {};
  const { data, error } = await M.db.supabase.from("rora").select(M.age.AGE_STATUS_COLUMNS).eq("id", uid).single();
  if (error) throw error;
  return { viewerEligibility: M.eligibility.viewerEligibility(data) };
}
async function listAccess(id, uid) {
  const { items } = await M.access.applyContentAccess([{ id }], await viewerReq(uid));
  const item = items[0] || {};
  return item.restricted ? `restricted:${item.restrictedReason}` : `allowed:${item.sensitive ? "blurred" : "clear"}`;
}
async function singleAccess(id, uid) {
  const { item } = await M.access.guardSingleContent({ id }, await viewerReq(uid));
  return item ? "allowed" : "refused";
}
const visible = async (id, uid) => (await M.mainAccess.visiblePostReferences([id], uid)).has(String(id));
async function authorEdit(id, label, { contentWarning = false } = {}) {
  const res = { statusCode: 200, headersSent: false, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (value) => { res.body = value; res.headersSent = true; return res; };
  res.setHeader = () => {}; res.getHeader = () => undefined; res.set = () => res;
  const meta = { postId: id, caption: "edited by its author", visibility: "public", contentWarning, primaryAesthetic: null, vibeTags: [],
    mediaMeta: [{ id: randomUUID(), kind: "image", url: O[label].url, storagePath: O[label].key, isCover: true }] };
  const req = { body: { meta: JSON.stringify(meta) }, files: [], params: {}, query: {}, headers: {}, get: () => null,
    user: { id: U.AUTHOR }, session: { user: { id: U.AUTHOR } },
    verseCtx: { userId: U.AUTHOR, verseType: "aesthetics", verseId: null, subaccount: { id: PERSONA.PREDEF, user_id: U.AUTHOR, versetype: "aesthetics" } } };
  await M.verse.updateAestheticPost(req, res);
  return res.statusCode;
}
async function seedClassificationBySql(id, value) {
  // What a moderator's decision leaves behind, written by hand (the old code has
  // no writer). The setting is the one the database writer uses; on the old
  // schema it means nothing.
  await q("BEGIN");
  await q("SELECT set_config('rora.enforced_classification_writer','moderation',true)");
  await q("UPDATE rora_posts SET metadata = jsonb_set(metadata,'{contentClassification}',to_jsonb($2::text)) WHERE id=$1", [id, value]);
  await q("COMMIT");
  const row = await one("SELECT id, media, metadata FROM rora_posts WHERE id=$1", [id]);
  return M.restrictions.recordPostMediaRestriction(id, M.eligibility.classifyContent(row.metadata).effective, row);
}
async function rpc(fn, body, key = serviceKey) {
  const response = await fetch(`${restUrl}/rpc/${fn}`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const text = await response.text();
  let parsed = null; try { parsed = JSON.parse(text); } catch { /* text */ }
  return { status: response.status, body: parsed };
}
const writerMd5 = async () => (await one(`SELECT
  (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='set_post_content_classification_v1') writer,
  (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='guard_enforced_classification_v1') guard,
  (SELECT md5(pg_get_functiondef('public.update_verse_post(integer,bigint,text,jsonb,text[],text,jsonb,text,text,text,text,text)'::regprocedure))) update_verse_post,
  (SELECT count(*)::int FROM pg_trigger WHERE tgrelid='public.rora_posts'::regclass AND tgname='rora_posts_enforced_classification' AND tgenabled<>'D') trigger`));
async function waitFor(check, timeoutMs = 30_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) { try { if (await check()) return true; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 300)); }
  return false;
}

// ─── Run ────────────────────────────────────────────────────────────────────
try {
  await step("fresh_clone_at_production_state", async () => {
    const cloned = await clone({ state: opts.state, template: "current", database: DATABASE });
    for (const file of PRODUCTION_STATE) psql(sqlText(file));
    db = new pg.Client({ host: state.host, user: "postgres", database: DATABASE, application_name: DATABASE });
    await db.connect();
    const before = await writerMd5();
    receipt.updateVersePostMd5 = before.update_verse_post;
    if (before.writer || before.guard || before.trigger) throw new Error("the clone already carries the writer");
    if (SCHEMA === "new") {
      psql(sqlText(MIGRATION));
      receipt.afterFirstApply = await writerMd5();
      psql(sqlText(MIGRATION));
      receipt.afterSecondApply = await writerMd5();
    }
    return { template: cloned.template, applied: [...PRODUCTION_STATE, ...(SCHEMA === "new" ? [`${MIGRATION} (twice)`] : [])] };
  });

  await step("postgrest_storage_and_app", async () => {
    const secret = randomBytes(48).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    serviceKey = hs256({ role: "service_role", iat: now, exp: now + 7200 }, secret);
    anonKey = hs256({ role: "anon", iat: now, exp: now + 7200 }, secret);
    try { docker(["rm", "-f", restName]); } catch { /* none left over */ }
    docker(["run", "-d", "--name", restName, "--network", state.network, "--label", "rora.restore=quarantine", "--memory=256m", "--cpus=1",
      "-e", `PGRST_DB_URI=postgres://authenticator@${state.host}:5432/${DATABASE}`, "-e", "PGRST_DB_SCHEMAS=public,graphql_public",
      "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000",
      "-e", "PGRST_DB_EXTRA_SEARCH_PATH=public", "postgrest/postgrest:v14.12"]);
    restUrl = `http://${JSON.parse(docker(["inspect", restName]))[0].NetworkSettings.Networks[state.network].IPAddress}:3000`;
    if (!await waitFor(async () => (await fetch(`${restUrl}/`, { headers: { authorization: `Bearer ${serviceKey}` } })).ok, 60_000)) throw new Error("PostgREST did not start");

    // PostgREST behind /rest/v1, and a Storage stand-in behind /storage/v1/object
    // that answers the service role only (as the real one would for this path).
    supabaseServer = http.createServer((req, res) => {
      if (req.url.startsWith("/rest/v1")) {
        const target = new URL(req.url.replace(/^\/rest\/v1/, "") || "/", restUrl);
        const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => { res.writeHead(answer.statusCode, answer.headers); answer.pipe(res); });
        upstream.on("error", (error) => { res.writeHead(502); res.end(String(error)); });
        req.pipe(upstream);
        return;
      }
      const match = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(req.url.split("?")[0]);
      if (!match || req.headers.authorization !== `Bearer ${serviceKey}`) { res.writeHead(400, { "content-type": "application/json" }); res.end("{}"); return; }
      const key = `${decodeURIComponent(match[1])}/${match[2].split("/").map(decodeURIComponent).join("/")}`;
      const object = STORE.get(key);
      if (!object) { res.writeHead(400, { "content-type": "application/json" }); res.end("{}"); return; }
      storageHits.set(key, (storageHits.get(key) || 0) + 1);
      const headers = { "content-type": object.type, etag: object.etag, "last-modified": object.lastModified, "accept-ranges": "bytes" };
      const range = /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range || ""));
      if (range) {
        const start = Number(range[1]); const end = range[2] === "" ? object.bytes.length - 1 : Math.min(Number(range[2]), object.bytes.length - 1);
        res.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${object.bytes.length}`, "content-length": String(end - start + 1) });
        res.end(req.method === "HEAD" ? undefined : object.bytes.subarray(start, end + 1));
        return;
      }
      res.writeHead(200, { ...headers, "content-length": String(object.bytes.length) });
      res.end(req.method === "HEAD" ? undefined : object.bytes);
    });
    await new Promise((resolve) => supabaseServer.listen(0, "127.0.0.1", resolve));
    Object.assign(process.env, {
      SUPABASE_URL: `http://127.0.0.1:${supabaseServer.address().port}`, SUPABASE_SERVICE_ROLE_KEY: serviceKey,
      LOG_LEVEL: "silent", NODE_ENV: "test", SUPABASE_MEDIA_BUCKET: "rora-media",
      RORA_PUBLIC_MEDIA_ORIGIN: "https://api.modr-proof.invalid", RORA_TRUSTED_STORAGE_ORIGINS: STORAGE_ORIGIN,
      RORA_MEDIA_REFERENCE_SECRET: randomBytes(32).toString("base64url"), PRIV_PORTAL_TOKEN: "modr-proof",
      RORA_VERIFIER_KEY_ACTIVE: "proof", RORA_VERIFIER_KEY_PROOF: randomBytes(32).toString("base64"),
    });
    for (const name of ["REDIS_URL", "RORA_REALTIME_ENABLED", "CLOUDFLARE_PURGE_TOKEN", "CLOUDFLARE_ZONE_ID", "RORA_SAFETY_SYSTEM_ACTOR_ID", "GOOGLE_VISION_API_KEY", "OPENAI_API_KEY"]) delete process.env[name];

    const seeded = await seed();
    Object.assign(M, {
      router: (await codeImport("moderationArch/privilege/privilegeRouter.js")).default,
      media: await codeImport("mediaArch/mediaRouter.js"),
      refs: await codeImport("mediaArch/mediaReference.js"),
      restrictions: await codeImport("mediaArch/mediaRestrictions.js"),
      access: await codeImport("roraArch/services/contentAccessService.js"),
      mainAccess: await codeImport("roraArch/services/mainPostAccess.js"),
      eligibility: await codeImport("roraArch/contracts/contentEligibility.js"),
      age: await codeImport("roraArch/contracts/ageRepresentation.js"),
      verse: await codeImport("verseArch/verseService.js"),
      db: await codeImport("shared/db.js"),
    });
    const express = codeRequire("express");
    const cookieParser = codeRequire("cookie-parser");
    // The production order (server.js, routes.js): JSON, cookies, the public
    // media gateway, the session, the session-aware gateway, then the portal
    // through its real mount (request classifier + route allowlist).
    const { attachPrivPortal } = await codeImport("moderationArch/privilege/privPortalMount.js");
    const app = express();
    app.use(express.json({ limit: "2mb" }));
    app.use(cookieParser());
    M.media.mountPublicMediaGateway(app);
    // Stands in for express-session: an ordinary member's session, by header.
    app.use((req, _res, next) => { const uid = Number(req.get("x-proof-user") || 0); req.session = uid ? { user: { id: uid } } : {}; next(); });
    M.media.mountMediaGateway(app);
    attachPrivPortal(app, { portalBasePath: PORTAL, distDir: path.join(CODE, "priv-portal-dist"), router: M.router });
    app.use("/p", (_req, res) => res.status(404).json({ error: "Not found" }));
    app.use((_req, res) => res.status(404).json({ error: "no_route" }));
    appServer = http.createServer(app);
    await new Promise((resolve) => appServer.listen(0, "127.0.0.1", resolve));
    appOrigin = `http://127.0.0.1:${appServer.address().port}`;
    return seeded;
  });

  // ─── B: the ordinary gateway, before anything ─────────────────────────────
  await cell("B1", "a public post's image is public on the ordinary gateway (control)", "public", async () => delivery(await gateway("MAIN")));
  await cell("B2", "the ordinary gateway refuses a quarantined post's bytes to everyone, the author included",
    { anonymous: "404", author: "404", adult: "404", otherAuthor: "404" },
    async () => ({ anonymous: delivery(await gateway("HELD")), author: delivery(await gateway("HELD", U.AUTHOR)),
      adult: delivery(await gateway("HELD", U.ADULT)), otherAuthor: delivery(await gateway("HELD", U.OTHER)) }));
  await cell("B3", "a quarantined Verse's post bytes are refused on the gateway", { anonymous: "404", author: "404" },
    async () => ({ anonymous: delivery(await gateway("QUARV")), author: delivery(await gateway("QUARV", U.AUTHOR)) }));

  // ─── R: §5.3 the review path ──────────────────────────────────────────────
  await cell("R1", "an unassigned open queue item: the moderator gets the bytes, private and unshareable",
    { status: 200, sameBytes: true, cacheControl: "private, no-store, max-age=0, must-revalidate", corp: "same-origin", varyCookie: true, referrer: "no-referrer", setCookie: false },
    async () => {
      const r = await review("MOD_A", P.HELD);
      return { status: r.status, sameBytes: r.buf.equals(O.HELD.bytes), cacheControl: r.headers["cache-control"], corp: r.headers["cross-origin-resource-policy"],
        varyCookie: /cookie/i.test(r.headers.vary || ""), referrer: r.headers["referrer-policy"], setCookie: "set-cookie" in r.headers };
    });
  await cell("R1b", "who/what/when is recorded once, before the bytes, without the key, under the 30-day accountability rule",
    { rows: 1, actor: PRIV.MOD_A, tier: "mod", session: true, basis: "queue", objectIndex: 0, decisionState: "pending_review", keyInRow: false, purpose: "security_accountability", state: "restricted", retentionDays: 30, reviewDays: 14 },
    async () => {
      const rows = await auditRows("subject_media_reviewed", `post:${P.HELD}`);
      const row = rows[0] || {};
      return { rows: rows.length, actor: row.actor_account_id, tier: row.actor_tier, session: row.session_id === SESSION.MOD_A.id, basis: row.payload?.basis,
        objectIndex: row.payload?.objectIndex, decisionState: row.payload?.decisionState, keyInRow: JSON.stringify(row).includes(O.HELD.key),
        purpose: row.purpose, state: row.state, retentionDays: row.retention_days, reviewDays: row.review_days };
    });
  await cell("R2", "the same session, object and window: bytes again, no second row", { status: 200, rows: 1 },
    async () => ({ status: (await review("MOD_A", P.HELD)).status, rows: (await auditRows("subject_media_reviewed", `post:${P.HELD}`)).length }));
  await cell("R3", "video seeking works (Range → 206) on the review path", { status: 206, length: 10, contentRange: `bytes 0-9/${4096}` },
    async () => { const r = await review("MOD_A", P.VIDEO, 0, { headers: { range: "bytes=0-9" } }); return { status: r.status, length: r.buf.length, contentRange: r.headers["content-range"] }; });
  await cell("R4", "an item assigned to another moderator is theirs alone", { unrelatedMod: 404, assignee: 200 },
    async () => ({ unrelatedMod: (await review("MOD_A", P.ASSIGNED)).status, assignee: (await review("MOD_B", P.ASSIGNED)).status }));
  await cell("R5", "a closed item (cleared, no open report) gets nothing", 404, async () => (await review("MOD_A", P.CLOSED)).status);
  await cell("R6", "a subject nobody is reviewing gets nothing", 404, async () => (await review("MOD_A", P.NONE)).status);
  await cell("R7", "an open report is review work, also for a private-audience post; resolving it ends access",
    { open: 200, gatewayAnonymous: "404", gatewayAdult: "404", resolved: 404 },
    async () => {
      const open = (await review("MOD_A", P.REPORTED)).status;
      const out = { open, gatewayAnonymous: delivery(await gateway("REPORTED")), gatewayAdult: delivery(await gateway("REPORTED", U.ADULT)) };
      await q("UPDATE content_reports SET status='resolved_no_action', resolved_at=now() WHERE subject_id=$1", [String(P.REPORTED)]);
      return { ...out, resolved: (await review("MOD_A", P.REPORTED)).status };
    });
  await cell("R8", "an open appeal: the deciding mod and an admin may review, another mod may not", { decidingMod: 200, otherMod: 404, admin: 200 },
    async () => ({ decidingMod: (await review("MOD_A", P.APPEAL)).status, otherMod: (await review("MOD_B", P.APPEAL)).status, admin: (await review("ADMIN", P.APPEAL)).status }));
  await cell("R9", "child-safety material is never served, at any tier", { mod: 404, admin: 404, root: 404 },
    async () => ({ mod: (await review("MOD_A", P.CSAM)).status, admin: (await review("ADMIN", P.CSAM)).status, root: (await review("ROOT", P.CSAM)).status }));
  await cell("R10", "a post in a quarantined Verse, under open review: the moderator sees it, the gateway still refuses", { review: 200, gateway: "404" },
    async () => ({ review: (await review("MOD_A", P.QUARV)).status, gateway: delivery(await gateway("QUARV")) }));
  await cell("R11", "only the subject's own objects, only known subjects", { badIndex: 404, malformedId: 404, unknownType: 404 },
    async () => ({ badIndex: (await review("MOD_A", P.HELD, 5)).status,
      malformedId: (await request("GET", `${PORTAL}/queue/item/post/abc/media/0`, as("MOD_A"))).status,
      unknownType: (await request("GET", `${PORTAL}/queue/item/verse/1/media/0`, as("MOD_A"))).status }));
  await cell("R12", "no privileged session, no bytes: ordinary member, its author, another author, nobody, an expired session",
    { author: 401, otherAuthor: 401, adult: 401, unauthenticated: 401, expired: 401 },
    async () => ({
      author: (await review(null, P.HELD, 0, { headers: { "x-proof-user": String(U.AUTHOR) } })).status,
      otherAuthor: (await review(null, P.HELD, 0, { headers: { "x-proof-user": String(U.OTHER) } })).status,
      adult: (await review(null, P.HELD, 0, { headers: { "x-proof-user": String(U.ADULT) } })).status,
      unauthenticated: (await review(null, P.HELD)).status,
      expired: (await request("GET", `${PORTAL}/queue/item/post/${P.HELD}/media/0`, { cookies: { priv_session: SESSION.EXPIRED.token } })).status,
    }));
  await cell("R13", "the portal detail lists review paths and kinds for the assignee, never a key; others get the reason",
    { assignee: { available: true, basis: "queue", items: [{ index: 0, kind: "image", path: `/queue/item/post/${P.ASSIGNED}/media/0` }], keyInPayload: false }, other: { available: false, reason: "assigned_elsewhere" } },
    async () => {
      const mine = await portal("GET", `/queue/item/post/${P.ASSIGNED}`, "MOD_B");
      const theirs = await portal("GET", `/queue/item/post/${P.ASSIGNED}`, "MOD_A");
      const mr = mine.json?.mediaReview || {};
      return { assignee: { available: mr.available, basis: mr.basis, items: mr.items, keyInPayload: JSON.stringify(mr).includes(O.ASSIGNED.key) },
        other: { available: theirs.json?.mediaReview?.available, reason: theirs.json?.mediaReview?.reason } };
    });
  await cell("R14", "the appeal detail offers review paths to an operator who may action the appeal", { available: true, basis: "appeal", items: 1 },
    async () => { const r = await portal("GET", `/appeals/${receipt.appealId}`, "ADMIN"); return { available: r.json?.mediaReview?.available, basis: r.json?.mediaReview?.basis, items: r.json?.mediaReview?.items?.length }; });
  await cell("R15", "refusals after the tier gate leave a denial record", { assignedElsewhere: true, childSafety: true },
    async () => {
      const reasons = async () => (await q("SELECT payload FROM privilege_audit_log WHERE action_type='permission_denied' AND payload->>'action'='review_subject_media'")).rows.map((r) => r.payload.reason);
      await waitFor(async () => { const r = await reasons(); return r.includes("assigned_elsewhere") && r.includes("child_safety_bytes_withheld"); }, 5_000);
      const rows = await reasons();
      return { assignedElsewhere: rows.includes("assigned_elsewhere"), childSafety: rows.includes("child_safety_bytes_withheld") };
    });
  await cell("R16", "a decision ends access at once (clearing the held item)", { before: 200, cleared: 200, after: 404 },
    async () => {
      const before = (await review("MOD_A", P.HELD)).status;
      const cleared = (await portal("POST", "/actions/clear", "MOD_A", { subjectType: "post", subjectId: String(P.HELD), note: "proof" })).status;
      return { before, cleared, after: (await review("MOD_A", P.HELD)).status };
    });
  await cell("R17", "a reassignment ends access at once", { before: 200, assigned: 200, formerReviewer: 404, newAssignee: 200 },
    async () => {
      const before = (await review("MOD_A", P.VIDEO)).status;
      const assigned = (await portal("POST", "/queue/assign", "ADMIN", { items: [{ subjectType: "post", subjectId: String(P.VIDEO) }], assigneeAccountId: PRIV.MOD_B })).status;
      return { before, assigned, formerReviewer: (await review("MOD_A", P.VIDEO)).status, newAssignee: (await review("MOD_B", P.VIDEO)).status };
    });
  await cell("R18", "Storage was asked only for objects a review was allowed to serve", { csam: 0, closed: 0, none: 0, assignedToOther: true },
    async () => ({ csam: storageHits.get(`rora-media/${O.CSAM.key}`) || 0, closed: storageHits.get(`rora-media/${O.CLOSED.key}`) || 0,
      none: storageHits.get(`rora-media/${O.NONE.key}`) || 0, assignedToOther: (storageHits.get(`rora-media/${O.ASSIGNED.key}`) || 0) === 1 }));

  // ─── C: §5.2 the enforced classification ──────────────────────────────────
  await cell("C0", "before: no enforced classification and no fence on the control post", { enforced: null, fence: [] },
    async () => ({ enforced: await enforced(P.MAIN), fence: await fence(P.MAIN) }));
  const g0 = await generation().catch(() => null);
  await cell("C1", "a moderator classifies a post mature: stored, fenced, purge enqueued, audited in the same transaction",
    { status: 200, changed: true, enforced: "mature", effective: "mature", authorWarning: false, fenceOk: true, storedEnforced: "mature", storedWarning: null, fence: ["mature"],
      purgeEnqueued: true, event: { event_type: "reviewed", actor_type: "mod", new: "mature" }, audit: { rows: 1, newClassification: "mature", lowered: false, purpose: "security_accountability", retentionDays: 30 } },
    async () => {
      const r = await classify("MOD_A", P.MAIN, "mature", { reasonCodes: ["adult_policy_violation"], note: "proof: adult-only" });
      const meta = await stored(P.MAIN);
      const event = await one("SELECT event_type, actor_type, new_state->>'contentClassification' AS new FROM moderation_events WHERE subject_type='post' AND subject_id=$1 AND event_type='reviewed' ORDER BY created_at DESC LIMIT 1", [String(P.MAIN)]);
      const audits = await auditRows("content_classified", `post:${P.MAIN}`);
      return { status: r.status, changed: r.json?.changed, enforced: r.json?.enforced, effective: r.json?.effective, authorWarning: r.json?.authorWarning, fenceOk: r.json?.fence?.ok,
        storedEnforced: meta.contentClassification ?? null, storedWarning: meta.contentWarning ?? null, fence: await fence(P.MAIN),
        purgeEnqueued: g0 !== null && (await generation()) > g0, event: event || null,
        audit: { rows: audits.length, newClassification: audits[0]?.payload?.newClassification, lowered: audits[0]?.payload?.lowered, purpose: audits[0]?.purpose, retentionDays: audits[0]?.retention_days } };
    });
  await cell("C2", "every read path follows it: a minor and an anonymous reader are refused, an adult gets it blurred",
    { list: { minor: "restricted:under_18", anonymous: "restricted:anonymous", adult: "allowed:blurred" }, single: { minor: "refused", anonymous: "refused", adult: "allowed" },
      references: { minor: false, adult: true, author: true } },
    async () => ({
      list: { minor: await listAccess(P.MAIN, U.MINOR), anonymous: await listAccess(P.MAIN, null), adult: await listAccess(P.MAIN, U.ADULT) },
      single: { minor: await singleAccess(P.MAIN, U.MINOR), anonymous: await singleAccess(P.MAIN, null), adult: await singleAccess(P.MAIN, U.ADULT) },
      references: { minor: await visible(P.MAIN, U.MINOR), adult: await visible(P.MAIN, U.ADULT), author: await visible(P.MAIN, U.AUTHOR) },
    }));
  await cell("C3", "and the bytes: off the public path, refused to a minor, private to an adult",
    { anonymous: "404", minor: "404", adult: "private", adultNoStore: true },
    async () => { const adult = await gateway("MAIN", U.ADULT); return { anonymous: delivery(await gateway("MAIN")), minor: delivery(await gateway("MAIN", U.MINOR)),
      adult: delivery(adult), adultNoStore: /no-store/.test(adult.headers["cache-control"] || "") }; });
  await cell("C4", "a moderator cannot lower it (tier gate, recorded without the raw client address); nothing changes",
    { status: 403, enforced: "mature", fence: ["mature"], denialRecorded: true, rawAddressInPayload: false },
    async () => {
      const r = await classify("MOD_A", P.MAIN, "general");
      // The tier gate records refusals fire-and-forget; give the row a moment.
      const sql = "SELECT payload FROM privilege_audit_log WHERE action_type='permission_denied' AND actor_account_id=$1 AND payload->>'action'='declassify_content'";
      const denialRecorded = await waitFor(async () => (await q(sql, [PRIV.MOD_A])).rowCount >= 1, 5_000);
      const payloads = (await q(sql, [PRIV.MOD_A])).rows.map((row) => row.payload);
      return { status: r.status, enforced: await enforced(P.MAIN), fence: await fence(P.MAIN), denialRecorded,
        rawAddressInPayload: payloads.some((payload) => "ipAddress" in payload) };
    });
  await cell("C5", "the database floor refuses a mod's lowering on its own", "classification_lowering_requires_admin",
    async () => { const r = await rpc("set_post_content_classification_v1", { p_post_id: P.MAIN, p_classification: "general", p_actor: PRIV.MOD_A, p_session: SESSION.MOD_A.id });
      return r.status >= 400 ? (String(r.body?.message || "").match(/classification_lowering_requires_admin|moderator_session_required|Could not find/)?.[0] || `status ${r.status}`) : "accepted"; });
  await cell("C6a", "an author's Verse edit (the real edit handler) cannot drop or lower a moderator's classification",
    { classified: 200, edit: 200, enforced: "mature", authorWarning: false, fence: ["mature"], minor: "refused" },
    async () => {
      const classified = (await classify("MOD_A", P.VERSE, "mature")).status;
      const edit = await authorEdit(P.VERSE, "VERSE", { contentWarning: false });
      const meta = await stored(P.VERSE);
      return { classified, edit, enforced: meta.contentClassification ?? null, authorWarning: meta.contentWarning ?? null, fence: await fence(P.VERSE), minor: await singleAccess(P.VERSE, U.MINOR) };
    });
  await cell("C6b", "the same, for a classification already stored (independent of the writer): the edit keeps it and its fence",
    { seededFence: true, edit: 200, enforced: "mature", fence: ["mature"], anonymousGateway: "404", minor: "refused" },
    async () => {
      const seeded = await seedClassificationBySql(P.VERSE_SQL, "mature");
      const edit = await authorEdit(P.VERSE_SQL, "VERSE_SQL", { contentWarning: false });
      return { seededFence: seeded?.ok === true && seeded?.restricted === 1, edit, enforced: await enforced(P.VERSE_SQL), fence: await fence(P.VERSE_SQL),
        anonymousGateway: delivery(await gateway("VERSE_SQL")), minor: await singleAccess(P.VERSE_SQL, U.MINOR) };
    });
  await cell("C7", "the update RPC itself (as the backend calls it) cannot lower or drop it", { lowerStatus: 200, lowerAttempt: "mature", dropStatus: 200, dropAttempt: "mature" },
    async () => {
      const lower = await rpc("update_verse_post", { p_user_id: U.AUTHOR, p_post_id: P.VERSE_SQL, p_caption: "x", p_media: null, p_hashtags: null, p_visibility: null,
        p_metadata: { contentWarning: false, contentClassification: "general" } });
      const lowerAttempt = await enforced(P.VERSE_SQL);
      await seedClassificationBySql(P.VERSE_SQL, "mature");
      const drop = await rpc("update_verse_post", { p_user_id: U.AUTHOR, p_post_id: P.VERSE_SQL, p_caption: "y", p_media: null, p_hashtags: null, p_visibility: null, p_metadata: { contentWarning: false } });
      return { lowerStatus: lower.status, lowerAttempt, dropStatus: drop.status, dropAttempt: await enforced(P.VERSE_SQL) };
    });
  await cell("C8", "approving a held post does not make its mature media reach a minor",
    { classified: 200, cleared: 200, state: { visibility_state: "visible", decision_state: "clean" }, minorSingle: "refused", minorBytes: "404", anonymousBytes: "404", adultBytes: "private" },
    async () => {
      const classified = (await classify("MOD_A", P.HELD_MATURE, "mature")).status;
      const cleared = (await portal("POST", "/actions/clear", "MOD_A", { subjectType: "post", subjectId: String(P.HELD_MATURE) })).status;
      return { classified, cleared, state: await one("SELECT visibility_state, decision_state FROM moderation_subject_state WHERE subject_type='post' AND subject_id=$1", [String(P.HELD_MATURE)]),
        minorSingle: await singleAccess(P.HELD_MATURE, U.MINOR), minorBytes: delivery(await gateway("HELD_MATURE", U.MINOR)),
        anonymousBytes: delivery(await gateway("HELD_MATURE")), adultBytes: delivery(await gateway("HELD_MATURE", U.ADULT)) };
    });
  await cell("C9", "prohibited reaches nobody, adults and the author included", { status: 200, adultSingle: "refused", adultBytes: "404", authorReference: false, fence: ["prohibited"] },
    async () => {
      const r = await classify("MOD_B", P.PROHIB, "prohibited");
      return { status: r.status, adultSingle: await singleAccess(P.PROHIB, U.ADULT), adultBytes: delivery(await gateway("PROHIB", U.ADULT)),
        authorReference: await visible(P.PROHIB, U.AUTHOR), fence: await fence(P.PROHIB) };
    });
  const g1 = await generation().catch(() => null);
  await cell("C10", "an admin restores after review: lowered, unfenced, purge enqueued, public again, audited as a lowering",
    { status: 200, lowered: true, enforced: "general", fence: [], purgeEnqueued: true, anonymous: "public", audit: { tier: "admin", lowered: true, previous: "mature" } },
    async () => {
      const r = await classify("ADMIN", P.MAIN, "general", { note: "restored after review" });
      const audits = await auditRows("content_classified", `post:${P.MAIN}`, PRIV.ADMIN);
      return { status: r.status, lowered: r.json?.lowered, enforced: await enforced(P.MAIN), fence: await fence(P.MAIN), purgeEnqueued: g1 !== null && (await generation()) > g1,
        anonymous: delivery(await gateway("MAIN")), audit: { tier: audits[0]?.actor_tier, lowered: audits[0]?.payload?.lowered, previous: audits[0]?.payload?.previousClassification } };
    });
  await cell("C11", "the author's own warning stays the author's: an enforced general does not unfence it",
    { status: 200, authorWarning: true, enforced: "general", effective: "mature", fence: ["mature"], minor: "refused", storedWarning: true },
    async () => {
      const r = await classify("ADMIN", P.WARN, "general");
      return { status: r.status, authorWarning: r.json?.authorWarning, enforced: r.json?.enforced, effective: r.json?.effective, fence: await fence(P.WARN),
        minor: await singleAccess(P.WARN, U.MINOR), storedWarning: (await stored(P.WARN)).contentWarning ?? null };
    });
  await cell("C12", "the action takes posts and the three values only", { comment: 400, badValue: 400, missingPost: 404, badId: 400, badReason: 400 },
    async () => ({
      comment: (await portal("POST", "/actions/classify", "MOD_A", { subjectType: "comment", subjectId: "1", classification: "mature" })).status,
      badValue: (await classify("MOD_A", P.MAIN, "adult")).status,
      missingPost: (await classify("MOD_A", 1, "mature")).status,
      badId: (await classify("MOD_A", "1 OR 1=1", "mature")).status,
      badReason: (await classify("MOD_A", P.MAIN, "mature", { reasonCodes: ["nope"] })).status,
    }));
  await cell("C13", "the portal detail shows the two concepts apart", { authorWarning: false, enforced: "mature", effective: "mature" },
    async () => { const r = await portal("GET", `/queue/item/post/${P.HELD_MATURE}`, "MOD_A"); const c = r.json?.classification || {};
      return { authorWarning: c.authorWarning, enforced: c.enforced, effective: c.effective }; });

  // ─── M: the migration itself ──────────────────────────────────────────────
  if (SCHEMA === "new") {
    await cell("M1", "applying twice is a no-op; update_verse_post is untouched", { sameAfterSecondApply: true, trigger: 1, updateVersePostUnchanged: true },
      async () => ({ sameAfterSecondApply: isDeepStrictEqual(receipt.afterFirstApply, receipt.afterSecondApply), trigger: receipt.afterSecondApply.trigger,
        updateVersePostUnchanged: receipt.afterSecondApply.update_verse_post === receipt.updateVersePostMd5 }));
    await cell("M2", "catalog and grants: the writer is service_role only, the guard is not callable",
      { writerService: true, writerAnon: false, writerAuthenticated: false, guardService: false, definer: true },
      async () => one(`SELECT
        has_function_privilege('service_role','public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)','EXECUTE') "writerService",
        has_function_privilege('anon','public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)','EXECUTE') "writerAnon",
        has_function_privilege('authenticated','public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)','EXECUTE') "writerAuthenticated",
        has_function_privilege('service_role','public.guard_enforced_classification_v1()','EXECUTE') "guardService",
        (SELECT prosecdef FROM pg_proc WHERE oid='public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)'::regprocedure) definer`));
    await cell("M3", "runtime identity: PostgREST as anon cannot call the writer (the backend's service role did, above)", { anonRefused: true },
      async () => { const r = await rpc("set_post_content_classification_v1", { p_post_id: P.MAIN, p_classification: "mature", p_actor: PRIV.ROOT, p_session: SESSION.ROOT.id }, anonKey); return { anonRefused: r.status >= 400 }; });
    await cell("M4", "rollback removes exactly the writer and the guard; the gap returns; the classify action fails closed (503)",
      { writer: null, guard: null, trigger: 0, updateVersePostUnchanged: true, classify: 503, dropAttempt: null, readersStillHonour: "refused" },
      async () => {
        psql(sqlText(ROLLBACK));
        const after = await writerMd5();
        await waitFor(async () => (await rpc("set_post_content_classification_v1", { p_post_id: 0, p_classification: "x", p_actor: PRIV.ROOT, p_session: SESSION.ROOT.id })).status === 404);
        const classifyStatus = (await classify("ROOT", P.OTHER, "mature")).status;
        await seedClassificationBySql(P.VERSE_SQL, "mature");
        await rpc("update_verse_post", { p_user_id: U.AUTHOR, p_post_id: P.VERSE_SQL, p_caption: "z", p_media: null, p_hashtags: null, p_visibility: null, p_metadata: { contentWarning: false } });
        return { writer: after.writer, guard: after.guard, trigger: after.trigger, updateVersePostUnchanged: after.update_verse_post === receipt.updateVersePostMd5,
          classify: classifyStatus, dropAttempt: await enforced(P.VERSE_SQL), readersStillHonour: await singleAccess(P.PROHIB, U.ADULT) };
      });
    await cell("M5", "re-applying restores the writer and the guard", { writer: true, guard: true, trigger: 1, classify: 200 },
      async () => {
        psql(sqlText(MIGRATION));
        const after = await writerMd5();
        await waitFor(async () => (await rpc("set_post_content_classification_v1", { p_post_id: 0, p_classification: "x", p_actor: PRIV.ROOT, p_session: SESSION.ROOT.id })).status !== 404);
        return { writer: after.writer === receipt.afterFirstApply.writer, guard: after.guard === receipt.afterFirstApply.guard, trigger: after.trigger,
          classify: (await classify("ROOT", P.OTHER, "mature")).status };
      });
  }
  receipt.result = receipt.cells.every((c) => c.pass) ? "PASS" : "FAIL";
} catch (error) {
  receipt.result = "ERROR";
  receipt.error = String(error?.message || error).slice(0, 800);
  console.error(JSON.stringify({ result: "ERROR", error: receipt.error }));
} finally {
  receipt.summary = { cells: receipt.cells.length, pass: receipt.cells.filter((c) => c.pass).length, fail: receipt.cells.filter((c) => !c.pass).map((c) => c.id) };
  await db?.end().catch(() => {});
  appServer?.close(); supabaseServer?.close();
  try { docker(["rm", "-f", restName]); receipt.restRemoved = true; } catch { receipt.restRemoved = false; }
  if (!opts.keep) {
    try { docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", "postgres", "-q", "-c", `DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE);`]); receipt.cloneDropped = true; } catch { receipt.cloneDropped = false; }
  }
  receipt.finishedAt = new Date().toISOString();
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(receipt, null, 1) + "\n");
  console.log(JSON.stringify({ result: receipt.result, summary: receipt.summary, receipt: OUT }));
  process.exit(receipt.result === "PASS" ? 0 : 1);
}
