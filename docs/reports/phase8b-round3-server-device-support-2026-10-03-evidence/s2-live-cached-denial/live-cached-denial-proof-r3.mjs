// Phase 8B R3, S2: live denial of ALREADY-CACHED public bytes, on a dedicated
// "[8B test]" Main post with one synthetic image (adapted from the round-2
// probe `live-cached-denial-proof.mjs`, which needed account 78 public and was
// correctly refused).
//
// Fixture: ONE new public Main post by --user (an owner-controlled, already
// public adult account), postType "post", one generated PNG, no mentions, no
// hashtags, caption CAPTION. The publication gate holds every image post until
// the embed worker's Vision pass releases it (~2 min in the 2026-09-30 run), so
// the probe waits for visible/clean before any edge test.
//
// Each class: wait for an idle invalidation queue (>= one scheduler tick), warm
// every URL/Origin variant to an actual edge HIT serving the fixture bytes,
// make the authority change, poll the edge until the cached bytes stop being
// served, keep watching through the worker's SECOND purge pass (>= 60 s after
// the first; the probe never calls a purge or a media RPC itself), then check
// HEAD / Range / old-ETag If-None-Match / If-Modified-Since / the by-id route,
// that denials are not cacheable, and (A, B) that the owner's private answer
// is never stored for anyone else.
//   A. byte fence: a media_content_restrictions row (mature) for the object,
//      post_id = the fixture (direct SQL, as round 2 did); then released.
//   B. post privacy: the FIXTURE ROW's own visibility public -> private
//      (direct SQL: Main has no post-edit route); then back to public.
//   C. removal: DELETE /rora/main/content/:postId (the normal route, which also
//      queues the object's Storage removal).
// End state: no fixture post, no fixture fence rows, the fixture object
// removed, the account's other posts/settings/relations unchanged (counts and
// digest equality only), the session row dropped, the queue drained.
//
// Prints statuses, cache headers, Age, timings, generations, counts, the post
// id and digest equality only. Never URLs, object keys, ETags, cookies, tokens.
//
//   node --env-file=<backend .env> live-cached-denial-proof-r3.mjs --user=54 --dry-run [--no-network] [--edge-preflight]
//   node --env-file=<backend .env> live-cached-denial-proof-r3.mjs --user=54 --execute [--allow-fanout] [--image=grey]
//
// --dry-run   read-only: one READ ONLY transaction (rolled back), no session,
//             no write. Network: GET /health only, plus 4 anonymous GETs of one
//             existing public object of --user with --edge-preflight (its
//             reference is minted in memory with the env's signing material and
//             never printed). --no-network skips both.
// --execute   the live probe (production writes on the fixture only). Refuses
//             unless --user is 28/30/54, adult, already public, not 78, with no
//             leftover fixture, a ready media runtime and a live moderation
//             scheduler. Takes ~15-20 min; Ctrl-C runs the same cleanup.
// --allow-fanout  required when --user has friends or push installations
//             (a post fans out friend-activity rows + realtime doorbells).
// Side effects whatever the account: every authority change is a namespace-wide
// /media/ purge (two passes), so every cached public image (the test phones'
// too) refills from origin after each; a queue pending > 2 min (likely during
// removal) makes the media scheduler email RORA_MEDIA_ALERT_EMAIL if configured.
import crypto from "node:crypto";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const WORKTREE = "/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic";
const E2E_SESSION = `${WORKTREE}/scripts/intelligence/e2eSession.mjs`;
const SESSION_STORE = `${WORKTREE}/roraArch/services/protectedSessionStore.js`;
const MEDIA_REFERENCE = `${WORKTREE}/mediaArch/mediaReference.js`;
const require = createRequire(`${WORKTREE}/package.json`);

export const API = "https://api.rorasocial.com";
export const SITE_ORIGIN = "https://rorasocial.com";
export const CAPTION = "[8B test] Cache denial fixture: a synthetic image, deleted after the probe.";
const MEDIA_PREFIX = "/media/v1/o/";
// The owner-controlled, already-public adult accounts named for this round.
// 78 (the declared 16-17 test account) is refused outright, whatever its state.
const ALLOWED_USERS = new Set([28, 30, 54]);
const REFUSED_USERS = new Set([78]);
const PHONE_ACCOUNTS = [28, 30];

const LIMIT_S = {
  release: 480, idle: 360, idleTick: 20, warm: 90,
  denialCap: 330, afterSecondPass: 20, afterDenial: 80, endState: 420,
};
const POLL_MS = 1000;
// A denial counts as purge-driven only if it lands this far inside the copy's
// remaining edge TTL; otherwise it may simply be expiry.
const TTL_MARGIN_S = 10;
const SESSION_TTL_MS = 60 * 60 * 1000;

const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let aborted = false;
async function pause(ms) {
  if (aborted) throw new Error("aborted");
  await sleep(ms);
  if (aborted) throw new Error("aborted");
}
export const digest = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const round1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
// node-postgres returns timestamptz as Date; Date.parse(Date) would drop the milliseconds.
export const toMs = (v) => (v instanceof Date ? v.getTime() : Date.parse(v));

// ─── Pure helpers (exported for an offline self-check) ─────────────────────

export function parseArgs(argv) {
  const args = {};
  for (const a of argv) {
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a);
    if (m) args[m[1]] = m[2] ?? true;
  }
  return args;
}

export function sMaxAge(cacheControl) {
  const m = /s-maxage=(\d+)/.exec(cacheControl || "");
  return m ? Number(m[1]) : null;
}

export function notCacheable(r) {
  return /no-store|private/.test(r?.cacheControl || "") && r?.cf !== "HIT";
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}
function png(width, height, colorType, rows) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = colorType;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr), pngChunk("IDAT", zlib.deflateSync(rows)), pngChunk("IEND", Buffer.alloc(0))]);
}
// The 2026-09-30 Phase 8A run used this generator (192x192 RGB gradient) and
// Vision returned "pass" (job done, hold released). A flat grey square is the
// round-2 fixture; Vision has not been observed on it, and an UNKNOWN
// likelihood is screened as "review" (the post would stay quarantined).
export function gradientPng(w = 192, h = 192, tint = 200) {
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    rows[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const i = y * (w * 3 + 1) + 1 + x * 3;
      rows[i] = 40 + x; rows[i + 1] = 90 + (y >> 1); rows[i + 2] = tint;
    }
  }
  return png(w, h, 2, rows);
}
export function greyPng(size = 256, value = 0x80) {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size, value)]);
  return png(size, size, 0, Buffer.concat(Array.from({ length: size }, () => row)));
}

// Every variant addresses the same object through the public gateway. Cloudflare
// keeps a separate copy per query string and (observed live) per Origin value,
// so each is warmed to its own HIT. The extension after the second dot is
// cosmetic (`parseObjectReference` discards it), so suffix variants are separate
// cache keys for the same bytes. `?v=` makes the gateway answer s-maxage=3600.
export function urlVariants(url, nonce) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.origin !== API || !u.pathname.startsWith(MEDIA_PREFIX) || u.search || u.hash) return null;
  const ref = u.pathname.slice(MEDIA_PREFIX.length);
  if (!ref || ref.includes("/")) return null;
  const first = ref.indexOf(".");
  if (first <= 0) return null;
  const second = ref.indexOf(".", first + 1);
  const base = second < 0 ? ref : ref.slice(0, second);
  const suffix = second < 0 ? "" : ref.slice(second);
  const at = (path, query = "") => `${API}${MEDIA_PREFIX}${path}${query}`;
  const site = { origin: SITE_ORIGIN };
  const list = [
    { name: "canonical/site-origin", url: at(ref), headers: site, primary: true },
    { name: "canonical/no-origin", url: at(ref), headers: {}, primary: true },
    { name: "canonical/android-origin", url: at(ref), headers: { origin: "https://localhost" } },
    { name: "canonical/ios-origin", url: at(ref), headers: { origin: "capacitor://localhost" } },
    { name: "versioned-v", url: at(ref, `?v=r3${nonce}`), headers: site, primary: true },
    { name: "query-variant", url: at(ref, `?r3=${nonce}`), headers: site },
    { name: "download-dl1", url: at(ref, "?dl=1"), headers: site },
    { name: "alt-suffix", url: at(`${base}${suffix === ".jpg" ? ".webp" : ".jpg"}`), headers: site },
  ];
  if (suffix) list.push({ name: "no-suffix", url: at(base), headers: site });
  return list;
}

// ─── Edge and API I/O (nothing sensitive is ever returned to a printer) ────

async function edge(url, headers = {}, method = "GET") {
  const started = Date.now();
  let res;
  try {
    res = await fetch(url, { method, headers, redirect: "manual", signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    return { status: 0, error: String(error?.name || "fetch_failed"), ms: Date.now() - started };
  }
  const body = method === "HEAD" ? Buffer.alloc(0) : Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
  const h = (n) => res.headers.get(n);
  const age = h("age");
  return {
    status: res.status, cf: h("cf-cache-status"), cacheControl: h("cache-control"),
    age: age == null ? null : Number(age), vary: h("vary"), etag: h("etag"), lastModified: h("last-modified"),
    setCookie: res.headers.has("set-cookie"), digest: digest(body), head16: digest(body.subarray(0, 16)), bytes: body.length, ms: Date.now() - started,
  };
}
// The printable part of an edge answer.
const shape = (r) => (r ? { status: r.status, cf: r.cf ?? null, cacheControl: r.cacheControl ?? null, age: r.age ?? null } : null);

// ─── Database ───────────────────────────────────────────────────────────────

async function queue(db) {
  return (await db.query(`select generation::text g, processed_generation::text p, claim_generation::text c,
      first_pass_at, next_attempt_at, attempts, last_error_code, updated_at, clock_timestamp() now
    from media_cache_invalidation where scope = 'media'`)).rows[0];
}
const queueIdle = (q) => Boolean(q) && BigInt(q.p) >= BigInt(q.g) && q.c == null && q.first_pass_at == null;
const queueShape = (q) => (q ? { generation: q.g, processed: q.p, claimGeneration: q.c, draining: q.first_pass_at != null, attempts: q.attempts, lastError: q.last_error_code } : null);

const ACCOUNT_SQL = `select r.id, r.age_band, r.is_minor, r.eligibility_review_required erq,
    public.account_is_hidden(r.id) hidden, public.media_account_unavailable_v1(r.id) media_unavailable,
    coalesce(s.settings->'privacy'->>'profileVisibility', p.privacy_settings->>'profileVisibility', 'public') profile_visibility,
    coalesce(s.settings->'privacy'->>'verseActivityVisibility', p.privacy_settings->>'verse_activity_visibility', 'friends') activity_rule,
    coalesce(s.settings->'notifications'->'push'->>'enabled', 'false') = 'true' push_enabled,
    (select count(*)::int from push_installations i where i.user_id = r.id and i.detached_at is null and i.disabled_at is null) push_installations,
    (select count(*)::int from friends a join friends b on b.user_id = a.friend_id and b.friend_id = a.user_id where a.user_id = r.id) mutual_friends,
    (select coalesce(array_agg(a.friend_id::int order by a.friend_id), '{}') from friends a join friends b on b.user_id = a.friend_id and b.friend_id = a.user_id
       where a.user_id = r.id and a.friend_id = any($3::bigint[])) phone_friends,
    exists(select 1 from legal_acceptance_events e join legal_current_documents c on c.singleton and e.terms_id = c.terms_id and e.privacy_id = c.privacy_id
       where e.user_id = r.id) legal_current,
    (r.birth_date is not null or r.birth_date_enc is not null) has_birthday,
    (select count(*)::int from rora_posts x where x.user_id = r.id) posts,
    (select count(*)::int from rora_posts x where x.user_id = r.id and x.verse_type is null) main_posts,
    (select count(*)::int from rora_posts x where x.user_id = r.id and x.media->>'caption' = $2) leftover_fixtures,
    (select count(*)::int from media_content_restrictions m join rora_posts x on x.id = m.post_id where x.user_id = r.id) fence_rows,
    (select count(*)::int from owned_media_objects o where o.owner_user_id = r.id and o.deleted_at is null) live_objects,
    (select count(*)::int from inbox_events ie where ie.user_id = r.id) inbox_events,
    (select count(*)::int from friend_activity_events fa where fa.actor_user_id = r.id) activity_rows_as_actor,
    md5(coalesce(s.settings::text, '')) settings_digest,
    md5(coalesce((to_jsonb(p) - 'updated_at')::text, '')) profile_digest
  from rora r left join rora_main_settings s on s.user_id = r.id left join user_profiles p on p.user_id = r.id
  where r.id = $1`;
async function accountFacts(db, user) {
  return (await db.query(ACCOUNT_SQL, [user, CAPTION, PHONE_ACCOUNTS])).rows[0] || null;
}
// Printable account facts: no digests, no settings content.
const accountShape = (a) => (a ? {
  ageBand: a.age_band, isMinor: a.is_minor, eligibilityReview: a.erq, hidden: a.hidden, mediaUnavailable: a.media_unavailable,
  profileVisibility: a.profile_visibility, activityRule: a.activity_rule, pushEnabled: a.push_enabled, pushInstallations: a.push_installations,
  mutualFriends: a.mutual_friends, phoneAccountsAmongFriends: a.phone_friends, legalCurrent: a.legal_current, hasBirthday: a.has_birthday,
  posts: a.posts, mainPosts: a.main_posts, leftoverFixtures: a.leftover_fixtures, fenceRows: a.fence_rows, liveObjects: a.live_objects,
} : null);

const PLATFORM_SQL = `select public.media_cache_runtime_ready_v1() ready, public.media_cache_runtime_missing_v1() missing,
    (select count(*)::int from moderation_policy_versions where is_active) active_policies,
    (select bool_or((policy_config->'classifiers'->>'mediaScanning') = 'true') from moderation_policy_versions where is_active) media_scanning,
    (select bool_or(position(lower(nullif(case when jsonb_typeof(e) = 'string' then e #>> '{}' else e->>'term' end, '')) in lower($1)) > 0)
       from moderation_policy_versions v, jsonb_array_elements(coalesce(v.policy_config->'textBlocklist', '[]'::jsonb)) e where v.is_active) caption_blocklisted,
    (select extract(epoch from clock_timestamp() - last_succeeded_at)::int from essential_worker_state where name = 'essential.moderation_media') moderation_scheduler_age_s,
    (select error_code from essential_worker_state where name = 'essential.moderation_media') moderation_scheduler_error,
    (select count(*)::int from moderation_media_jobs where status in ('pending', 'claimed')) media_job_backlog,
    (select count(*)::int from media_object_cleanup where completed_at is null) open_object_cleanups,
    (select count(*)::int from media_content_restrictions) fence_rows_total,
    (select jsonb_object_agg(relname, flags) from (
       select c.relname, jsonb_build_object(
         'authority', bool_or(fn.proname in ('media_authority_change_v2', 'media_invalidation_trigger_v1') and t.tgenabled <> 'D'),
         'publicationHold', bool_or(fn.proname = 'rora_post_publication_hold_v1' and t.tgenabled <> 'D')) flags
       from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_proc fn on fn.oid = t.tgfoid
       where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
         and c.relname in ('rora_posts', 'media_content_restrictions', 'moderation_subject_state', 'owned_media_objects')
       group by c.relname) x) triggers`;
async function platformFacts(db) {
  return (await db.query(PLATFORM_SQL, [CAPTION])).rows[0];
}

// Who a new Main post by `account` reaches, from the code paths
// (mainContentService.createContent): friend_activity_events rows + one realtime
// profile_activity doorbell per mutual friend when the activity rule allows
// friends; no inbox event and no push (no mention in CAPTION; friend activity is
// not a pushable inbox type); the publication hold and its release notify nobody.
function fanoutEstimate(a) {
  const reaches = ["friends", "public"].includes(String(a.activity_rule)) ? a.mutual_friends : 0;
  return {
    friendActivityRows: reaches, realtimeDoorbells: reaches,
    phoneAccountsReached: reaches ? a.phone_friends : [],
    inboxEvents: 0, pushes: 0, memberEmails: 0,
    pushCapableAccount: a.push_enabled && a.push_installations > 0,
    // Platform-wide, whichever account is used: every authority change below
    // (upload alias, hold, release, fence in/out, privacy out/in, delete,
    // object cleanup) is a namespace-wide /media/ purge, twice; and a queue
    // pending > 2 min (likely during removal) makes the media scheduler email
    // the operator address (RORA_MEDIA_ALERT_EMAIL), if configured.
    namespacePurgeCycles: "about 9 (each = first pass + second pass >= 60 s later)",
    operatorAlertEmail: "possible during setup, likely during removal",
  };
}

function blockersFor(user, a, platform, { allowFanout = false, needSecret = true } = {}) {
  const blockers = [];
  if (REFUSED_USERS.has(user)) blockers.push("refused_account");
  if (!ALLOWED_USERS.has(user)) blockers.push("not_an_owner_controlled_public_adult_account");
  if (!a) { blockers.push("account_missing"); return blockers; }
  if (a.is_minor !== false || ["13_15", "16_17"].includes(a.age_band)) blockers.push("not_adult");
  if (a.erq) blockers.push("eligibility_review_required");
  if (a.hidden || a.media_unavailable) blockers.push("account_hidden_or_unavailable");
  if (!["public", "everyone"].includes(a.profile_visibility)) blockers.push("profile_not_already_public");
  if (!a.legal_current || !a.has_birthday) blockers.push("requireAuth_would_refuse");
  if (a.leftover_fixtures > 0) blockers.push("leftover_fixture_post_exists");
  const f = fanoutEstimate(a);
  if (!allowFanout && (f.friendActivityRows > 0 || a.push_installations > 0)) blockers.push("fanout_needs_--allow-fanout");
  if (!platform.ready) blockers.push("media_runtime_not_ready");
  if (platform.active_policies !== 1) blockers.push("no_single_active_moderation_policy");
  if (platform.caption_blocklisted) blockers.push("caption_hits_text_blocklist");
  if (platform.media_scanning && (platform.moderation_scheduler_age_s == null || platform.moderation_scheduler_age_s > 300 || platform.moderation_scheduler_error))
    blockers.push("moderation_media_scheduler_not_healthy_post_would_stay_held");
  const t = platform.triggers || {};
  for (const name of ["rora_posts", "media_content_restrictions", "moderation_subject_state", "owned_media_objects"])
    if (!t[name]?.authority) blockers.push(`authority_trigger_missing:${name}`);
  if (!t.rora_posts?.publicationHold) blockers.push("publication_hold_trigger_missing");
  if (!process.env.DATABASE_URL) blockers.push("DATABASE_URL_missing");
  if (needSecret && !process.env.SESSION_SECRET) blockers.push("SESSION_SECRET_missing");
  return blockers;
}

// ─── Dry run ────────────────────────────────────────────────────────────────

async function dryRun(args, user) {
  const pgLib = require("pg");
  const db = new pgLib.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora_r3_cached_denial_dry_run", statement_timeout: 20_000 });
  out({ step: "dry_run_env", databaseUrl: Boolean(process.env.DATABASE_URL), sessionSecret: Boolean(process.env.SESSION_SECRET) });
  await db.connect();
  let a, platform, q, sample = null;
  try {
    await db.query("begin transaction read only");
    const t0 = Date.now();
    const now = (await db.query("select clock_timestamp() t")).rows[0].t;
    out({ step: "dry_run_db_clock", dbMinusLocalMs: toMs(now) - Math.round((t0 + Date.now()) / 2) });
    platform = await platformFacts(db);
    q = await queue(db);
    a = await accountFacts(db, user);
    if (args["edge-preflight"] && !args["no-network"]) {
      // One existing, anonymously public, unfenced object of the account that a
      // post or the profile currently references. Kept in memory, never printed.
      sample = (await db.query(`select o.bucket, o.object_key from owned_media_objects o
          where o.owner_user_id = $1 and o.deleted_at is null
            and exists (select 1 from media_storage_references s where s.bucket = o.bucket and s.object_key = o.object_key and s.active
                        and s.source_table in ('rora_posts', 'user_profiles'))
            and exists (select 1 from public.authorize_owned_media(o.id, null))
            and not exists (select 1 from media_content_restrictions r where r.bucket = o.bucket and r.object_key = o.object_key)
          order by o.created_at limit 1`, [user])).rows[0] || null;
    }
  } finally {
    await db.query("rollback").catch(() => {});
    await db.end();
  }
  out({ step: "dry_run_runtime", ready: platform.ready, missing: platform.missing, triggers: platform.triggers });
  out({ step: "dry_run_queue", ...queueShape(q), idle: queueIdle(q) });
  out({ step: "dry_run_moderation", activePolicies: platform.active_policies, mediaScanning: platform.media_scanning,
    captionBlocklisted: platform.caption_blocklisted, moderationSchedulerAgeS: platform.moderation_scheduler_age_s,
    moderationSchedulerError: platform.moderation_scheduler_error, mediaJobBacklog: platform.media_job_backlog,
    expectation: platform.media_scanning ? "image post is HELD (soft_hidden/pending_review) until the worker's Vision pass releases it" : "image post publishes at once" });
  out({ step: "dry_run_media_cleanup", openObjectCleanups: platform.open_object_cleanups, fenceRowsTotal: platform.fence_rows_total });
  out({ step: "dry_run_account", user, allowlisted: ALLOWED_USERS.has(user), ...accountShape(a) });
  if (a) out({ step: "dry_run_fanout", user, ...fanoutEstimate(a) });

  if (!args["no-network"]) {
    try {
      const res = await fetch(`${API}/health`, { signal: AbortSignal.timeout(15_000) });
      const body = await res.json().catch(() => ({}));
      out({ step: "dry_run_health", status: res.status, deployedSha: body?.deployedSha ?? null, checks: body?.checks ?? null });
    } catch (error) { out({ step: "dry_run_health", error: String(error?.name || "fetch_failed") }); }
    if (args["edge-preflight"]) {
      if (!sample) out({ step: "dry_run_edge_preflight", skipped: "no_public_object_for_account" });
      else if (!process.env.SESSION_SECRET) out({ step: "dry_run_edge_preflight", skipped: "no_signing_material" });
      else {
        const { mintObjectReference } = await import(MEDIA_REFERENCE);
        const ref = mintObjectReference({ bucket: sample.bucket, objectKey: sample.object_key });
        if (!ref) out({ step: "dry_run_edge_preflight", skipped: "not_addressable" });
        else {
          const url = `${API}${MEDIA_PREFIX}${ref}`;
          const rows = [];
          for (const [label, headers] of [["site-origin-1", { origin: SITE_ORIGIN }], ["site-origin-2", { origin: SITE_ORIGIN }], ["no-origin-1", {}], ["no-origin-2", {}]]) {
            const r = await edge(url, headers);
            rows.push({ label, ...shape(r), vary: r.vary, setCookie: r.setCookie });
          }
          out({ step: "dry_run_edge_preflight", rows, secondIsHit: { siteOrigin: rows[1].cf === "HIT", noOrigin: rows[3].cf === "HIT" } });
        }
      }
    }
  }
  const blockers = blockersFor(user, a, platform, { allowFanout: Boolean(args["allow-fanout"]) });
  if (!queueIdle(q)) blockers.push("queue_not_idle_now(the run waits for idle)");
  out({ step: "dry_run_verdict", user, readyToExecute: blockers.filter((b) => !b.startsWith("queue_not_idle")).length === 0, blockers });
}

// ─── Live run ───────────────────────────────────────────────────────────────

async function execute(args, user) {
  const pgLib = require("pg");
  const DB = process.env.DATABASE_URL, SECRET = process.env.SESSION_SECRET;
  const { mintSession, dropSession } = await import(E2E_SESSION);
  const db = new pgLib.Client({ connectionString: DB, application_name: "rora_r3_cached_denial_proof" });
  await db.connect();

  const image = args.image === "grey" ? greyPng() : gradientPng(192, 192, 180 + crypto.randomInt(0, 60));
  // What the gateway SERVES is the comparison point, not what was uploaded:
  // the upload pipeline re-encodes images, so the served bytes differ from the
  // generated PNG (the first live run failed every warm on exactly this). Both
  // digests are taken from the origin's first public answer after release.
  const uploadedDigest = digest(image);
  let fixtureDigest = null;
  let rangeDigest = null;
  const nonce = crypto.randomBytes(5).toString("hex");
  const results = {};
  const state = { s: null, authed: null, cookieOnly: null, postId: null, object: null, objectId: null, url: null,
    variants: null, etag: null, lastModified: null, fence: false, private: false, deleted: false, deletePath: null };

  const t0 = Date.now();
  const dbClock = toMs((await db.query("select clock_timestamp() t")).rows[0].t);
  out({ step: "clock", dbMinusLocalMs: dbClock - Math.round((t0 + Date.now()) / 2) });
  const platform = await platformFacts(db);
  const baseline = await accountFacts(db, user);
  const blockers = blockersFor(user, baseline, platform, { allowFanout: Boolean(args["allow-fanout"]) });
  out({ step: "preflight", user, account: accountShape(baseline), fanout: baseline ? fanoutEstimate(baseline) : null,
    runtime: { ready: platform.ready, missing: platform.missing }, mediaScanning: platform.media_scanning, blockers });
  if (blockers.length) { await db.end(); out({ step: "refused", blockers }); process.exitCode = 1; return; }

  const api = async (method, path, body, json = true) => {
    const headers = { ...state.authed };
    if (json && body) headers["content-type"] = "application/json";
    return fetch(`${API}${path}`, { method, headers, body: json && body ? JSON.stringify(body) : body, signal: AbortSignal.timeout(60_000) });
  };
  const fixtureRow = async () => (await db.query(`select p.visibility, p.verse_type is null main,
      p.media->'visualMedia'->>0 url, p.metadata->'storageObjects'->0->>'bucket' bucket, p.metadata->'storageObjects'->0->>'objectKey' object_key
    from rora_posts p where p.id = $1 and p.user_id = $2`, [state.postId, user])).rows[0] || null;
  const moderation = async () => {
    const st = (await db.query(`select visibility_state, decision_state, metadata->'publicationGate'->>'holdReason' hold_reason
      from moderation_subject_state where subject_type = 'post' and subject_id = $1`, [String(state.postId)])).rows[0] || null;
    const jobs = (await db.query(`select status, result->>'action' action, result->>'released' released, result->'reasonCodes' reasons
      from moderation_media_jobs where subject_type = 'post' and subject_id = $1 order by id`, [String(state.postId)])).rows;
    return { state: st, jobs };
  };
  const dbNow = async () => (await db.query("select clock_timestamp() t")).rows[0].t;

  async function waitIdle(label) {
    const deadline = Date.now() + LIMIT_S.idle * 1000;
    let since = null, q = null;
    while (Date.now() < deadline) {
      q = await queue(db);
      if (queueIdle(q)) { since ??= Date.now(); if (Date.now() - since >= LIMIT_S.idleTick * 1000) return q; }
      else since = null;
      await pause(2000);
    }
    out({ step: `${label}_queue_not_idle`, ...queueShape(q) });
    throw new Error(`${label}: invalidation queue did not become idle`);
  }

  const served = (r) => (r.status === 200 && r.digest === fixtureDigest) || (r.status === 206 && r.digest === rangeDigest) || r.status === 304;
  // The gateway's refusal is a 404 (MEDIA_NOT_FOUND, no-store). Anything else
  // that is not the fixture (a 403/429 challenge, a 5xx, a network error) is
  // inconclusive and never counted as a denial.
  const refused = (r) => r.status === 404 && !served(r);

  async function warmVariant(v) {
    const deadline = Date.now() + LIMIT_S.warm * 1000;
    let last = null;
    while (Date.now() < deadline) {
      last = await edge(v.url, v.headers);
      if (last.status === 200 && last.digest === fixtureDigest && /public/.test(last.cacheControl || "")) {
        if (v.name === "canonical/site-origin") { state.etag = last.etag ?? state.etag; state.lastModified = last.lastModified ?? state.lastModified; }
        if (last.cf === "HIT") return { ok: true, r: last };
        await pause(800);
        const again = await edge(v.url, v.headers);
        if (again.status === 200 && again.digest === fixtureDigest && again.cf === "HIT") return { ok: true, r: again };
        last = again;
      }
      await pause(1500);
    }
    return { ok: false, r: last };
  }
  async function warmAll(label) {
    const warmed = [], failed = [];
    for (const v of state.variants) {
      const w = await warmVariant(v);
      (w.ok ? warmed : failed).push({ v, r: w.r });
    }
    out({ step: `${label}_warm`, warmed: warmed.map((x) => ({ variant: x.v.name, ...shape(x.r) })), failed: failed.map((x) => ({ variant: x.v.name, ...shape(x.r) })) });
    return warmed.map((x) => x.v);
  }

  async function measure(label, change, { ownerCheck = true } = {}) {
    await waitIdle(label);
    const genAtWarm = (await queue(db)).g;
    let warmed = await warmAll(label);
    if ((await queue(db)).g !== genAtWarm) { out({ step: `${label}_purged_during_warm_rewarming` }); await waitIdle(label); warmed = await warmAll(`${label}_rewarm`); }
    if (!warmed.some((v) => v.primary)) throw new Error(`${label}: no primary variant reached an edge HIT`);

    // The last look before the change: every warmed variant must still be an
    // actual HIT with the fixture bytes. Its Age gives the TTL left, i.e. how
    // long the copy would have survived if no purge came (the outage bound).
    const pre = {};
    for (const v of warmed) {
      const r = await edge(v.url, v.headers);
      pre[v.name] = { hit: r.cf === "HIT" && r.status === 200 && r.digest === fixtureDigest, age: r.age, sMaxAge: sMaxAge(r.cacheControl),
        remainingTtlS: sMaxAge(r.cacheControl) != null && r.age != null ? sMaxAge(r.cacheControl) - r.age : null };
    }
    const canon = state.variants[0];
    const preConditional = state.etag ? await edge(canon.url, { ...canon.headers, "if-none-match": state.etag }) : null;
    const preRange = await edge(canon.url, { ...canon.headers, range: "bytes=0-15" });
    const preOwned = await edge(`${API}/media/owned/${state.objectId}`, { origin: SITE_ORIGIN });
    out({ step: `${label}_before_change`, hits: Object.fromEntries(Object.entries(pre).map(([k, x]) => [k, { hit: x.hit, age: x.age, remainingTtlS: x.remainingTtlS }])),
      conditionalOldEtag: shape(preConditional), range: shape(preRange), rangeServedFixture: preRange.status === 206 && preRange.digest === rangeDigest,
      byIdRoute: shape(preOwned), byIdServedFixture: preOwned.status === 200 && preOwned.digest === fixtureDigest });
    const polled = warmed.filter((v) => pre[v.name].hit);
    if (!polled.some((v) => v.primary)) throw new Error(`${label}: primary variants were not HITs immediately before the change`);

    // Both clocks are read at the instant the change starts; edge times are
    // local seconds from here, queue times are database seconds from here.
    const q0 = await queue(db);
    const changeDbStart = toMs(await dbNow());
    const changeLocal = Date.now();
    await change();
    const q1 = await queue(db);
    const target = BigInt(q1.g);
    const tLocal = () => (Date.now() - changeLocal) / 1000;
    const tDb = (ts) => (ts == null ? null : (toMs(ts) - changeDbStart) / 1000);

    // A brand-new cache key requested during the stale window: the origin
    // decides on current authority, so it must refuse even while older edge
    // copies of the same object are still being served.
    const late = await edge(`${canon.url.split("?")[0]}?late=${nonce}-${label}`, canon.headers);
    const lateFill = { ...shape(late), atSeconds: round1(tLocal()), servedFixture: served(late), refused: refused(late) };

    const per = Object.fromEntries(polled.map((v) => [v.name, { deniedAt: null, lastServed: null, reServed: false, shapes: new Set(), inconclusive: 0 }]));
    const cond = { staleWindow304: 0, last304At: null, after304: false, shapes: new Set() };
    const passes = { firstPurgeAfterChange: null, firstPassForTarget: null, secondPassForTarget: null, secondPassSeenAt: null, errors: new Set(),
      priorCycleDrainingAtChange: q0.first_pass_at != null || q0.c != null };
    let lastProcessed = BigInt(q1.p), cycle = 0;
    const cap = Math.min(LIMIT_S.denialCap, Math.max(60, ...polled.map((v) => (pre[v.name].remainingTtlS ?? 0) + 15)));
    // Not yet denied: primary variants every cycle, the rest every 2nd cycle.
    // Already denied: every 4th cycle, enough to catch a re-serve through the
    // second pass without sending a steady stream of origin 404s.
    const due = (v) => (per[v.name].deniedAt !== null ? cycle % 4 === 0 : v.primary || cycle % 2 === 0);
    while (true) {
      const list = polled.filter(due);
      for (const v of list) {
        const r = await edge(v.url, v.headers); const t = round1(tLocal()); const p = per[v.name];
        if (served(r)) { p.lastServed = { t, cf: r.cf, age: r.age }; if (p.deniedAt !== null) p.reServed = true; }
        else if (refused(r)) { p.shapes.add(`${r.status}/${r.cf}/${r.cacheControl}`); if (p.deniedAt === null) p.deniedAt = t; }
        else { p.inconclusive += 1; p.shapes.add(`inconclusive:${r.status}/${r.cf}`); }
      }
      if (cycle % 3 === 0 && state.etag) {
        for (const [name, headers] of [[canon.name, canon.headers], ["canonical/no-origin", {}]]) {
          const r = await edge(canon.url, { ...headers, "if-none-match": state.etag }); const t = round1(tLocal());
          if (r.status === 304) { if (per[name]?.deniedAt != null) cond.after304 = true; else { cond.staleWindow304 += 1; cond.last304At = t; } }
          else cond.shapes.add(`${r.status}/${r.cf}/${r.cacheControl}`);
        }
      }
      const q = await queue(db);
      if (q.last_error_code) passes.errors.add(q.last_error_code);
      if (q.first_pass_at && toMs(q.first_pass_at) >= changeDbStart && passes.firstPurgeAfterChange === null) passes.firstPurgeAfterChange = round1(tDb(q.first_pass_at));
      if (q.first_pass_at && q.c != null && BigInt(q.c) >= target && passes.firstPassForTarget === null) passes.firstPassForTarget = round1(tDb(q.first_pass_at));
      if (BigInt(q.p) > lastProcessed) {
        // finish_media_invalidation_v1 stamps next_attempt_at = clock_timestamp()
        // on a completed second pass; if a new cycle was already claimed, the
        // local observation time is the upper bound.
        const finished = q.c == null && q.first_pass_at == null ? round1(tDb(q.next_attempt_at)) : round1(tLocal());
        if (passes.firstPurgeAfterChange === null && finished >= 0) passes.firstPurgeAfterChange = finished;
        if (BigInt(q.p) >= target && passes.secondPassForTarget === null) { passes.secondPassForTarget = finished; passes.secondPassSeenAt = tLocal(); }
        lastProcessed = BigInt(q.p);
      }
      cycle += 1;
      const t = tLocal();
      const allDenied = polled.every((v) => per[v.name].deniedAt !== null);
      const lastDenial = Math.max(...polled.map((v) => per[v.name].deniedAt ?? 0));
      if (allDenied && passes.secondPassSeenAt !== null && t - passes.secondPassSeenAt >= LIMIT_S.afterSecondPass && t - lastDenial >= LIMIT_S.afterDenial) break;
      if (t > cap + (passes.secondPassSeenAt === null ? 120 : 0) || t > LIMIT_S.denialCap + 150) break;
      await pause(POLL_MS);
    }

    // After the watch: every variant twice (not served, not stored), then the
    // request forms that are not warmed copies of their own.
    const final = {};
    for (const v of polled) {
      const r1 = await edge(v.url, v.headers), r2 = await edge(v.url, v.headers);
      final[v.name] = { first: shape(r1), second: shape(r2), servedFixture: served(r1) || served(r2),
        refused404: refused(r1) && refused(r2), notCacheable: notCacheable(r1) && notCacheable(r2) };
    }
    // Request forms that were not warmed as copies of their own. Each must be
    // the gateway's 404 (never 200/206/304) and not cacheable.
    const head = await edge(canon.url, canon.headers, "HEAD");
    const range = await edge(canon.url, { ...canon.headers, range: "bytes=0-15" });
    const inm = state.etag ? await edge(canon.url, { ...canon.headers, "if-none-match": state.etag }) : null;
    const inmNoOrigin = state.etag ? await edge(canon.url, { "if-none-match": state.etag }) : null;
    const ims = state.lastModified ? await edge(canon.url, { ...canon.headers, "if-modified-since": state.lastModified }) : null;
    const owned = await edge(`${API}/media/owned/${state.objectId}`, { origin: SITE_ORIGIN });
    const check = (r) => ({ ...shape(r), ok: r.status === 404 && notCacheable(r) });
    const extra = {
      head: check(head), range: check(range),
      ifNoneMatchOldEtag: inm ? check(inm) : "no etag",
      ifNoneMatchOldEtagNoOrigin: inmNoOrigin ? check(inmNoOrigin) : "no etag",
      ifModifiedSince: ims ? check(ims) : "no last-modified",
      byIdRoute: { ...shape(owned), ok: owned.status === 404 },
    };
    // The owner's own answer is viewer-dependent: it must be private/no-store,
    // never a HIT, and must not reach the next anonymous request.
    let owner = null;
    if (ownerCheck && state.cookieOnly) {
      const o1 = await edge(canon.url, { ...canon.headers, cookie: state.cookieOnly });
      const a1 = await edge(canon.url, canon.headers);
      const o2 = await edge(canon.url, { ...canon.headers, cookie: state.cookieOnly });
      owner = { owner: { ...shape(o1), varyCookie: /cookie/i.test(o1.vary || ""), servedFixture: o1.status === 200 && o1.digest === fixtureDigest },
        anonymousRightAfter: { ...shape(a1), servedFixture: served(a1) }, ownerAgain: shape(o2),
        ok: !served(a1) && o1.cf !== "HIT" && o2.cf !== "HIT" && (o1.status !== 200 || /private/.test(o1.cacheControl || "") && /no-store/.test(o1.cacheControl || "")) };
    }
    const q2 = await queue(db);
    const variants = Object.fromEntries(polled.map((v) => {
      const p = per[v.name], ttl = pre[v.name].remainingTtlS;
      return [v.name, { deniedAfterSeconds: p.deniedAt, lastServedWhileStale: p.lastServed, servedAgainAfterDenial: p.reServed,
        denialShapes: [...p.shapes], inconclusivePolls: p.inconclusive, remainingTtlAtChangeS: ttl,
        deniedBeforeTtlExpiry: p.deniedAt !== null && ttl !== null && p.deniedAt + TTL_MARGIN_S < ttl }];
    }));
    const denials = polled.map((v) => per[v.name].deniedAt).filter((x) => x !== null);
    const r = {
      enqueued: target > BigInt(q0.g), generations: { before: q0.g, after: q1.g, processedAtEnd: q2.p }, drained: BigInt(q2.p) >= target,
      lateFillDuringStaleWindow: lateFill, variants,
      deniedAfterSeconds: { min: denials.length ? Math.min(...denials) : null, max: denials.length ? Math.max(...denials) : null },
      purge: { ...passes, errors: [...passes.errors], secondPassSeenAt: round1(passes.secondPassSeenAt),
        drainGapSeconds: passes.firstPassForTarget != null && passes.secondPassForTarget != null ? round1(passes.secondPassForTarget - passes.firstPassForTarget) : null,
        edgeDenialAfterFirstPurgeSeconds: passes.firstPurgeAfterChange != null && denials.length ? round1(Math.max(...denials) - passes.firstPurgeAfterChange) : null },
      conditionalOldEtag: { staleWindow304s: cond.staleWindow304, last304AtSeconds: cond.last304At, any304AfterDenial: cond.after304, denialShapes: [...cond.shapes] },
      afterWatch: final, extra, ownerCheck: owner,
    };
    r.pass = r.enqueued && r.drained && polled.length > 0 && polled.every((v) => variants[v.name].deniedAfterSeconds !== null && !variants[v.name].servedAgainAfterDenial)
      && polled.filter((v) => v.primary).every((v) => variants[v.name].deniedBeforeTtlExpiry)
      && !cond.after304 && !lateFill.servedFixture && Object.values(final).every((x) => !x.servedFixture && x.refused404 && x.notCacheable)
      && Object.values(extra).every((x) => typeof x === "string" || x.ok) && (owner == null || owner.ok)
      && r.purge.errors.length === 0 && r.purge.secondPassForTarget !== null
      && (r.purge.drainGapSeconds == null || r.purge.drainGapSeconds >= 60);
    results[label] = r;
    out({ step: `${label}_result`, ...r });
    return r;
  }

  async function republished(label) {
    await waitIdle(label);
    const canon = state.variants[0], noOrigin = state.variants[1];
    const a = await warmVariant(canon), b = await warmVariant(noOrigin);
    out({ step: `${label}_republished`, siteOrigin: shape(a.r), noOrigin: shape(b.r), ok: a.ok && b.ok });
    return a.ok && b.ok;
  }

  const onSignal = () => { if (aborted) process.exit(130); aborted = true; out({ step: "interrupt_cleanup_starting" }); };
  process.on("SIGINT", onSignal); process.on("SIGTERM", onSignal);

  try {
    await waitIdle("setup");
    state.s = await mintSession({ userId: user, connectionString: DB, secret: SECRET, ttlMs: SESSION_TTL_MS });
    const csrf = await fetch(`${API}/rora/main/csrf`, { headers: { origin: SITE_ORIGIN, cookie: state.s.cookie } });
    const { token } = await csrf.json();
    state.authed = { origin: SITE_ORIGIN, cookie: `${state.s.cookie}; XSRF-TOKEN=${token}`, "x-csrf-token": token };
    state.cookieOnly = state.s.cookie;
    out({ step: "session", csrfStatus: csrf.status, token: Boolean(token) });

    const form = new FormData();
    form.append("postType", "post");
    form.append("caption", CAPTION);
    form.append("visibility", "public");
    form.append("media", new Blob([image], { type: "image/png" }), "r3-cache-denial.png");
    const createdAt = Date.now();
    const create = await api("POST", "/rora/main/content/create", form, false);
    const created = await create.json().catch(() => ({}));
    state.postId = Number(created?.id ?? created?.post?.id ?? created?.postId) || null;
    out({ step: "fixture_created", status: create.status, postId: state.postId, deliveryReceipt: create.headers.has("x-rora-media-delivery"),
      imageBytes: image.length, image: args.image === "grey" ? "grey" : "gradient" });
    if (!create.ok || !state.postId) throw new Error("fixture post not created");

    const row = await fixtureRow();
    state.object = row?.bucket && row?.object_key ? { bucket: row.bucket, objectKey: row.object_key } : null;
    state.objectId = state.object ? (await db.query("select id from owned_media_objects where bucket = $1 and object_key = $2", [state.object.bucket, state.object.objectKey])).rows[0]?.id : null;
    state.url = row?.url ? (row.url.startsWith("http") ? row.url : `${API}${row.url}`) : null;
    state.variants = state.url ? urlVariants(state.url, nonce) : null;
    out({ step: "fixture_row", visibility: row?.visibility, main: row?.main, objectFound: Boolean(state.objectId), gatewayUrlShape: Boolean(state.variants) });
    if (!state.objectId || !state.variants) throw new Error("fixture object or gateway URL shape not found");

    const held = await edge(state.variants[0].url, state.variants[0].headers);
    out({ step: "anonymous_while_held", ...shape(held), servedWhileHeld: held.status === 200 }); // any bytes while held would be a leak

    let released = false, last = null;
    for (let i = 0; Date.now() - createdAt < LIMIT_S.release * 1000; i++) {
      last = await moderation();
      if (last.state?.visibility_state === "visible" && last.state?.decision_state === "clean") { released = true; break; }
      if (["quarantined", "removed"].includes(last.state?.visibility_state) || last.jobs.some((j) => j.status === "failed" || (j.status === "done" && j.action !== "pass"))) break;
      if (i % 10 === 0) out({ step: "waiting_for_release", elapsedS: Math.round((Date.now() - createdAt) / 1000), visibility: last.state?.visibility_state ?? null, jobs: last.jobs.map((j) => j.status) });
      await pause(3000);
    }
    out({ step: "release", released, afterSeconds: Math.round((Date.now() - createdAt) / 1000), state: last?.state ? { visibility: last.state.visibility_state, decision: last.state.decision_state, holdReason: last.state.hold_reason } : null,
      jobs: last?.jobs.map((j) => ({ status: j.status, action: j.action, reasons: j.reasons })) });
    if (!released) throw new Error("fixture not released by screening; it is not public (see the moderation queue)");

    // The served fixture: the canonical URL's first public 200 (MISS or HIT).
    {
      const canon = state.variants[0];
      const deadline = Date.now() + LIMIT_S.warm * 1000;
      let first = null;
      while (Date.now() < deadline) {
        first = await edge(canon.url, canon.headers);
        if (first.status === 200 && /public/.test(first.cacheControl || "") && first.bytes > 0) break;
        await pause(1500);
      }
      if (!(first?.status === 200 && first.bytes > 0)) throw new Error("the released fixture was never served publicly");
      fixtureDigest = first.digest;
      rangeDigest = first.head16;
      out({ step: "served_fixture_identified", status: first.status, cf: first.cf ?? null, bytes: first.bytes, reencodedOnUpload: first.digest !== uploadedDigest });
    }

    // A. byte fence
    await measure("A_fence", async () => {
      await db.query("insert into media_content_restrictions (bucket, object_key, classification, post_id) values ($1, $2, 'mature', $3)", [state.object.bucket, state.object.objectKey, state.postId]);
      state.fence = true;
    });
    // Every authority change starts from an idle queue that the scheduler has
    // seen idle (>= one 15 s tick), so no two drains chain into one pending
    // window longer than the 2-minute operator alert threshold.
    await waitIdle("A_fence_pre_release");
    const fenceReleased = await db.query("delete from media_content_restrictions where bucket = $1 and object_key = $2 and post_id = $3", [state.object.bucket, state.object.objectKey, state.postId]);
    state.fence = false;
    out({ step: "A_fence_released", rows: fenceReleased.rowCount });
    results.A_fence.releaseRestoredPublicDelivery = await republished("A_fence_release");

    // B. the fixture post's own visibility
    await measure("B_privacy", async () => {
      const u = await db.query("update rora_posts set visibility = 'private' where id = $1 and user_id = $2 and visibility = 'public'", [state.postId, user]);
      if (u.rowCount !== 1) throw new Error("fixture visibility was not public");
      state.private = true;
    });
    await waitIdle("B_privacy_pre_undo");
    const back = await db.query("update rora_posts set visibility = 'public' where id = $1 and user_id = $2 and visibility = 'private'", [state.postId, user]);
    state.private = false;
    out({ step: "B_privacy_restored", rows: back.rowCount });
    results.B_privacy.undoRestoredPublicDelivery = await republished("B_privacy_undo");

    // C. removal through the normal route
    await measure("C_removal", async () => {
      const del = await api("DELETE", `/rora/main/content/${state.postId}`);
      out({ step: "C_removal_delete", status: del.status, deliveryReceipt: del.headers.has("x-rora-media-delivery") });
      if (del.status !== 200) throw new Error("fixture delete refused");
      state.deleted = true; state.deletePath = "api";
    });
  } catch (error) {
    results.error = String(error?.message || error).slice(0, 200);
    out({ error: results.error });
    process.exitCode = 1;
  } finally {
    const cleanup = {};
    try {
      if (state.postId) {
        const fence = await db.query("delete from media_content_restrictions where post_id = $1", [state.postId]);
        cleanup.fenceRowsRemoved = fence.rowCount;
        const exists = (await db.query("select count(*)::int n from rora_posts where id = $1 and user_id = $2", [state.postId, user])).rows[0].n;
        if (exists && state.authed) {
          const del = await api("DELETE", `/rora/main/content/${state.postId}`).catch(() => ({ status: 0 }));
          cleanup.deleteViaApi = del.status;
          if (del.status === 200) state.deletePath ??= "api_cleanup";
        }
        const still = (await db.query("select count(*)::int n from rora_posts where id = $1 and user_id = $2", [state.postId, user])).rows[0].n;
        if (still) {
          // Same row, same owner, and only that row: the triggers still record
          // the authority change and queue the object's removal.
          const del = await db.query("delete from rora_posts where id = $1 and user_id = $2 and verse_type is null and media->>'caption' = $3", [state.postId, user, CAPTION]);
          cleanup.deleteViaSql = del.rowCount;
          state.deletePath ??= "sql_fallback";
        }
        // Friend-activity rows this fixture fanned out (none for an account
        // without friends). Only rows naming this post.
        const fa = await db.query(`delete from friend_activity_events where actor_user_id = $1 and event_type = 'friend_posted_main_content'
          and payload->>'postId' = $2`, [user, String(state.postId)]);
        cleanup.fixtureActivityRowsRemoved = fa.rowCount;
      }
    } catch (error) { cleanup.error = String(error?.message || error).slice(0, 120); }
    if (state.s) {
      try { await dropSession({ sid: state.s.sid, connectionString: DB }); cleanup.sessionDropped = true; }
      catch { cleanup.sessionDropped = false; }
    }
    out({ step: "cleanup", ...cleanup, deletePath: state.deletePath });

    // Let the removal finish on its own workers (object cleanup + both purge
    // passes), bounded; then verify with counts only.
    let end = null;
    const deadline = Date.now() + LIMIT_S.endState * 1000;
    while (state.postId && state.object) {
      end = (await db.query(`select
          (select count(*)::int from rora_posts where id = $1) post_rows,
          (select count(*)::int from media_content_restrictions where post_id = $1) fence_rows,
          (select deleted_at is not null from owned_media_objects where bucket = $2 and object_key = $3) object_deleted,
          (select state from media_storage_fences where bucket = $2 and object_key = $3) storage_fence,
          (select completed_at is not null from media_object_cleanup where bucket = $2 and object_key = $3) cleanup_completed,
          (select disposition from media_object_cleanup where bucket = $2 and object_key = $3) cleanup_disposition,
          (select last_error_code from media_object_cleanup where bucket = $2 and object_key = $3) cleanup_error`,
        [state.postId, state.object.bucket, state.object.objectKey])).rows[0];
      const q = await queue(db);
      if ((end.post_rows === 0 && end.cleanup_completed && queueIdle(q)) || Date.now() > deadline) { end.queue = queueShape(q); end.queueIdle = queueIdle(q); break; }
      await sleep(5000);
    }
    const after = await accountFacts(db, user);
    const residue = state.postId ? (await db.query(`select
        (select visibility_state || '/' || decision_state from moderation_subject_state where subject_type = 'post' and subject_id = $1) moderation_state,
        (select coalesce(jsonb_object_agg(event_type, n), '{}') from (select event_type, count(*)::int n from moderation_events where subject_type = 'post' and subject_id = $1 group by 1) e) moderation_events,
        (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*)::int n from moderation_media_jobs where subject_type = 'post' and subject_id = $1 group by 1) j) media_jobs`,
      [String(state.postId)])).rows[0] : null;
    let sessionRows = null;
    if (state.s) {
      const keys = [state.s.sid];
      try { const { sessionRowKey } = await import(SESSION_STORE); keys.push(sessionRowKey(state.s.sid)); } catch { /* plain key only */ }
      sessionRows = (await db.query("select count(*)::int n from session where sid = any($1)", [keys])).rows[0].n;
    }
    const same = (k) => (baseline && after ? baseline[k] === after[k] : null);
    const account = { postsUnchanged: same("posts"), mainPostsUnchanged: same("main_posts"), liveObjectsUnchanged: same("live_objects"),
      settingsUnchanged: same("settings_digest"), profileUnchanged: same("profile_digest"), friendsUnchanged: same("mutual_friends"),
      pushInstallationsUnchanged: same("push_installations"), inboxEventsUnchanged: same("inbox_events"),
      activityRowsAsActorUnchanged: same("activity_rows_as_actor"), accountFenceRows: after?.fence_rows ?? null, leftoverFixtures: after?.leftover_fixtures ?? null };
    const endOk = !state.postId || (end != null && end.post_rows === 0 && end.fence_rows === 0 && end.object_deleted === true
      && end.storage_fence === "removed" && end.cleanup_completed === true && end.queueIdle === true
      && Object.entries(account).every(([k, v]) => (k === "accountFenceRows" || k === "leftoverFixtures" ? v === 0 : v === true))
      && (sessionRows === null || sessionRows === 0));
    const verdicts = Object.fromEntries(Object.entries(results).filter(([, v]) => v && typeof v === "object").map(([k, v]) => [k, v.pass]));
    out({ step: "end_state", postId: state.postId, ok: endOk, fixture: end, sessionRows, account, residueByDesign: residue, verdicts, error: results.error ?? null });
    if (!endOk || results.error || Object.values(verdicts).some((v) => v !== true) || Object.keys(verdicts).length < 3) process.exitCode = 1;
    await db.end();
  }
}

// ─── Entry ─────────────────────────────────────────────────────────────────

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  const user = Number(args.user);
  const usage = "usage: node --env-file=<backend .env> live-cached-denial-proof-r3.mjs --user=<28|30|54> (--dry-run [--no-network] [--edge-preflight] | --execute [--allow-fanout] [--image=grey])";
  if (!Number.isSafeInteger(user) || user <= 0 || Boolean(args["dry-run"]) === Boolean(args.execute)) {
    console.error(usage);
    process.exitCode = 2;
  } else if (REFUSED_USERS.has(user)) {
    out({ step: "refused", reason: "account 78 is never used for this probe" });
    process.exitCode = 1;
  } else if (!process.env.DATABASE_URL) {
    out({ step: "refused", reason: "DATABASE_URL missing (run with --env-file)" });
    process.exitCode = 1;
  } else if (args["dry-run"]) {
    await dryRun(args, user);
  } else {
    await execute(args, user);
  }
}
