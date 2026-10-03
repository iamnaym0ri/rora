// Phase 8B R2, S1: live denial of ALREADY-CACHED public bytes, on the controlled
// test account `testing` (78): no friends, posts or media; profile visibility
// "friends" (restored at the end).
//
// Setup: 78's profile becomes public for the run and gets a synthetic grey PNG
// picture (public, edge-cacheable); a PRIVATE "[8B test]" text post exists only
// to satisfy the fence's post_id foreign key.
// Each class: warm the edge (HIT), make the authority change, poll anonymous GETs
// until the cached bytes stop being served, keep watching through the second
// purge pass (the bytes must not come back), check a conditional GET with the old
// ETag is not 304, then restore and re-warm.
//   A. byte fence: a media_content_restrictions row (mature) for the object
//   B. privacy change: profile visibility public -> friends (then back to public)
//   C. removal: the picture is removed from the profile (unbinding)
// End state: no picture, no post, no fence rows, visibility as before.
// Prints statuses, cache headers, timings and digest equality only.
//   node --env-file=<backend .env> liveCachedDenialProof.mjs
import crypto from "node:crypto";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-r2/backend-logic/scripts/intelligence/e2eSession.mjs";
const require = createRequire("/home/iamnaym0ri/projects/rora/backend-logic/package.json");
const pg = require("pg");

const API = "https://api.rorasocial.com", ORIGIN = "https://rorasocial.com", USER = 78;
const DB = process.env.DATABASE_URL, SECRET = process.env.SESSION_SECRET;
const WATCH_AFTER_DENIAL_S = 80, DENIAL_DEADLINE_S = 150, REPUBLISH_DEADLINE_S = 150;
const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const digest = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function greyPng(size = 256, value = 0x80) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size, value)]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function anon(url, extra = {}) {
  const res = await fetch(url, { headers: { origin: ORIGIN, ...extra }, redirect: "manual" });
  const body = Buffer.from(await res.arrayBuffer());
  return { status: res.status, cf: res.headers.get("cf-cache-status"), cacheControl: res.headers.get("cache-control"), etag: res.headers.get("etag"), digest: digest(body) };
}

const db = new pg.Client({ connectionString: DB, application_name: "rora_r2_cached_denial_proof" });
await db.connect();
const queue = async () => (await db.query("select generation::text g, processed_generation::text p from media_cache_invalidation where scope='media'")).rows[0];

let s = null, authed = null, postId = null, object = null, url = null, original = null, etag = null, fence = false;
const originalVisibility = (await db.query("select settings->'privacy'->>'profileVisibility' v from rora_main_settings where user_id = $1", [USER])).rows[0]?.v ?? null;
const results = {};

async function api(method, path, body, json = true) {
  const headers = { ...authed };
  if (json && body) headers["content-type"] = "application/json";
  return fetch(`${API}${path}`, { method, headers, body: json && body ? JSON.stringify(body) : body });
}
const setVisibility = async (value) => (await api("PATCH", "/rora/main/settings", { privacy: { profileVisibility: value } })).status;

async function warm(label) {
  const deadline = Date.now() + REPUBLISH_DEADLINE_S * 1000;
  let last = null;
  while (Date.now() < deadline) {
    last = await anon(url);
    if (last.status === 200 && (!original || last.digest === original) && /public/.test(last.cacheControl || "")) {
      original ??= last.digest; etag = last.etag ?? etag;
      await sleep(1200);
      const again = await anon(url);
      if (again.cf === "HIT" && again.digest === original) { out({ step: `${label}_warm`, status: again.status, cf: again.cf, cacheControl: again.cacheControl }); return true; }
    }
    await sleep(2000);
  }
  out({ step: `${label}_warm_failed`, status: last?.status, cf: last?.cf, cacheControl: last?.cacheControl });
  return false;
}

async function measureDenial(label, change) {
  const q0 = await queue();
  await change();
  const changedAt = Date.now();
  const q1 = await queue();
  let deniedAt = null, reServed = false, polls = 0, denialShapes = new Set(), lastServed = null;
  while (Date.now() - changedAt < (DENIAL_DEADLINE_S + WATCH_AFTER_DENIAL_S) * 1000) {
    const g = await anon(url); polls += 1;
    const t = Math.round((Date.now() - changedAt) / 100) / 10;
    const served = g.status === 200 && g.digest === original;
    if (served) { lastServed = { t, cf: g.cf }; if (deniedAt !== null) reServed = true; }
    else { denialShapes.add(`${g.status}/${g.cf}/${g.cacheControl}`); if (deniedAt === null) deniedAt = t; }
    if (deniedAt === null && t > DENIAL_DEADLINE_S) break;
    if (deniedAt !== null && t - deniedAt >= WATCH_AFTER_DENIAL_S) break;
    await sleep(1500);
  }
  const conditional = etag ? await anon(url, { "if-none-match": etag }) : null;
  const q2 = await queue();
  const r = {
    enqueued: BigInt(q1.g) > BigInt(q0.g), drained: BigInt(q2.p) >= BigInt(q1.g),
    deniedAfterSeconds: deniedAt, lastServedWhileStale: lastServed, servedAgainAfterDenial: reServed,
    denialShapes: [...denialShapes], polls,
    conditionalWithOldEtag: conditional ? { status: conditional.status, not304: conditional.status !== 304 } : "no etag",
  };
  results[label] = r;
  out({ step: `${label}_denial`, ...r });
  return r;
}

try {
  s = await mintSession({ userId: USER, connectionString: DB, secret: SECRET, ttlMs: 30 * 60 * 1000 });
  const { token } = await (await fetch(`${API}/rora/main/csrf`, { headers: { origin: ORIGIN, cookie: s.cookie } })).json();
  authed = { origin: ORIGIN, cookie: `${s.cookie}; XSRF-TOKEN=${token}`, "x-csrf-token": token };

  out({ step: "visibility_public", status: await setVisibility("public"), original: originalVisibility });
  const form = new FormData();
  form.append("pfp", new Blob([greyPng()], { type: "image/png" }), "r2-cached-denial.png");
  out({ step: "set_profile_picture", status: (await api("POST", "/rora/main/updateProfile", form, false)).status });
  const pfp = (await db.query("select profile_picture from user_profiles where user_id = $1", [USER])).rows[0]?.profile_picture;
  object = (await db.query("select bucket, object_key from owned_media_objects where owner_user_id = $1 and deleted_at is null order by created_at desc limit 1", [USER])).rows[0];
  if (!pfp || !object) throw new Error("uploaded picture not found");
  url = pfp.startsWith("http") ? pfp : `${API}${pfp}`;
  const postForm = new FormData();
  postForm.append("postType", "tweet");
  postForm.append("textContent", "[8B test] r2 cached-denial fixture (private, deleted after the probe)");
  postForm.append("visibility", "private");
  const created = await (await api("POST", "/rora/main/content/create", postForm, false)).json().catch(() => ({}));
  postId = Number(created?.id ?? created?.post?.id);
  out({ step: "private_anchor_post", ok: postId > 0 });
  if (!(postId > 0)) throw new Error("anchor post not created");

  // A. byte fence
  if (!(await warm("A_fence"))) throw new Error("edge did not cache the public picture");
  await measureDenial("A_fence", async () => {
    await db.query("insert into media_content_restrictions (bucket, object_key, classification, post_id) values ($1, $2, 'mature', $3)", [object.bucket, object.object_key, postId]);
    fence = true;
  });
  await db.query("delete from media_content_restrictions where bucket = $1 and object_key = $2 and post_id = $3", [object.bucket, object.object_key, postId]);
  fence = false;

  // B. privacy change
  if (!(await warm("B_privacy"))) throw new Error("public delivery did not return after the fence was released");
  results.A_fence.releaseRestoredPublicDelivery = true;
  await measureDenial("B_privacy", async () => { out({ step: "visibility_friends", status: await setVisibility("friends") }); });
  out({ step: "visibility_public_again", status: await setVisibility("public") });

  // C. removal
  if (!(await warm("C_removal"))) throw new Error("public delivery did not return after the privacy change was undone");
  results.B_privacy.undoRestoredPublicDelivery = true;
  await measureDenial("C_removal", async () => {
    const reset = new FormData(); reset.append("pfpUrl", "");
    out({ step: "picture_removed", status: (await api("POST", "/rora/main/updateProfile", reset, false)).status });
  });
} catch (error) {
  results.error = String(error?.message || error).slice(0, 200);
  out({ error: results.error });
} finally {
  try {
    if (fence && object && postId) await db.query("delete from media_content_restrictions where bucket = $1 and object_key = $2 and post_id = $3", [object.bucket, object.object_key, postId]);
    if (authed) {
      if (postId > 0) out({ step: "cleanup_delete_post", status: (await api("DELETE", `/rora/main/content/${postId}`)).status });
      const reset = new FormData(); reset.append("pfpUrl", "");
      out({ step: "cleanup_picture_none", status: (await api("POST", "/rora/main/updateProfile", reset, false)).status });
      if (originalVisibility) out({ step: "cleanup_visibility_restored", status: await setVisibility(originalVisibility), to: originalVisibility });
    }
  } catch (error) { out({ cleanupError: String(error?.message || error).slice(0, 120) }); }
  if (s) await dropSession({ sid: s.sid, connectionString: DB });
  const end = (await db.query(`select (select settings->'privacy'->>'profileVisibility' from rora_main_settings where user_id = $1) visibility,
      (select profile_picture is null from user_profiles where user_id = $1) no_picture,
      (select count(*)::int from rora_posts where user_id = $1) posts,
      (select count(*)::int from media_content_restrictions r join rora_posts p on p.id = r.post_id where p.user_id = $1) fence_rows`, [USER])).rows[0];
  out({ step: "end_state", ...end, visibilityRestored: end.visibility === originalVisibility, results });
  await db.end();
}
