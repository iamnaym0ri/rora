import crypto from "crypto";
import * as verseModel from "./verseModel.js";
import { createSubaccount } from "../shared/middleman.js";
import { uploadToBucket } from "../shared/mediaUpload.js";

const AESTHETIC_VERSE_TYPE = "aesthetics";
const GLOBAL_ROOM_KEYS = new Set(["aesthetic-global", "aesthetics-global"]);

const AESTHETICS = [
  { id: "grunge",  keywords: ["grunge","distressed","chains","punk","riot","rust","industrial","denim","garage","concrete"] },
  { id: "y2k",     keywords: ["y2k","chrome","cyber","bling","futuristic","2000","glossy","metallic"] },
  { id: "softgirl",keywords: ["softgirl","pastel","cozy","cute","gentle","minimal","makeup","bows","blush"] },
  { id: "scene",   keywords: ["scene","neon","emo","alt","myspace","hair","striped","rawr"] },
  { id: "pink",    keywords: ["pink","princess","barbie","gloss","sparkle","rosy"] },
  { id: "goth",    keywords: ["goth","black","dark","lace","vamp","cathedral","noir"] },
];

const AESTHETIC_IDS = AESTHETICS.map((a) => a.id);

const AESTHETIC_KW = AESTHETICS.map((a) => ({
  id: a.id,
  // split keywords into single tokens vs phrases
  tokens: new Set(
    (a.keywords || [])
      .filter((kw) => kw && !String(kw).includes(" "))
      .map((kw) => String(kw).toLowerCase())
  ),
  phrases: (a.keywords || [])
    .filter((kw) => kw && String(kw).includes(" "))
    .map((kw) => String(kw).toLowerCase()),
}));

//vector utilities functions
function emptyVec() {
  const v = {};
  for (const a of AESTHETICS) v[a.id] = 0;
  return v;
}

function normalizeVec(vec) {
  let sum = 0;
  for (const k of Object.keys(vec)) sum += Math.max(0, Number(vec[k] || 0));

  const out = {};
  if (sum <= 0) {
    for (const k of Object.keys(vec)) out[k] = 0;
    return out;
  }

  for (const k of Object.keys(vec)) {
    out[k] = Math.max(0, Number(vec[k] || 0)) / sum;
  }
  return out;
}


function dot(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    let s = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) s += (Number(a[i] || 0) * Number(b[i] || 0));
    return s;
  }

  let s = 0;
  for (const k of Object.keys(a || {})) {
    s += Number(a?.[k] || 0) * Number(b?.[k] || 0);
  }
  return s;
}

function topAesthetics(vec, n = 2) {
  return Object.entries(vec || {})
    .filter(([,v]) => Number(v) > 0)
    .sort((a,b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

function extractTextSignals(post) {
  if (!post) return "";

  const rawText =
    post.tweet ??
    post.text_content ??
    post.textContent ??
    post.caption ??
    post.text ??
    post.content ??
    post.body ??
    post.title ??
    "";

  const caption = String(rawText).toLowerCase();

  let hashtagsArr = [];
  if (Array.isArray(post.hashtags)) hashtagsArr = post.hashtags;
  else if (typeof post.hashtags === "string") hashtagsArr = post.hashtags.split(",");
  else if (Array.isArray(post.tags)) hashtagsArr = post.tags;
  else if (typeof post.tags === "string") hashtagsArr = post.tags.split(",");

  const hashtags = hashtagsArr
    .map((x) => String(x).trim().replace(/^#/, ""))
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const mediaHints = [];
  const media = post.media;

  if (typeof media === "string" && media) {
    mediaHints.push(media);
  } else if (Array.isArray(media)) {
    for (const m of media) {
      if (!m) continue;
      if (typeof m === "string") mediaHints.push(m);
      else if (typeof m === "object") {
        if (m.url) mediaHints.push(m.url);
        if (m.src) mediaHints.push(m.src);
        if (m.alt) mediaHints.push(m.alt);
      }
    }
  } else if (media && typeof media === "object") {
    if (media.url) mediaHints.push(media.url);
    if (media.src) mediaHints.push(media.src);
    if (media.alt) mediaHints.push(media.alt);
  }

  const mediaText = mediaHints
    .join(" ")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\w\s#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const meta = post.metadata && typeof post.metadata === "object" ? post.metadata : null;

  const metaHints = [];

  const vibeTags = meta?.vibeTags;
  if (Array.isArray(vibeTags)) {
    for (const t of vibeTags) {
      const s = String(t || "").trim();
      if (s) metaHints.push(s);
    }
  }

  const primary = meta?.primaryAesthetic;
  if (typeof primary === "string" && primary.trim()) {
    metaHints.push(primary.trim());
  }

  // optional: mood/location/style layout can be helpful signals
  const mood = meta?.mood;
  if (typeof mood === "string" && mood.trim()) metaHints.push(mood.trim());

  const location = meta?.location;
  if (typeof location === "string" && location.trim()) metaHints.push(location.trim());

  const layout = meta?.style?.layout;
  if (typeof layout === "string" && layout.trim()) metaHints.push(layout.trim());

  const metaText = metaHints
    .join(" ")
    .toLowerCase()
    .replace(/[^\w\s#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Return combined signals
  return `${caption} ${hashtags} ${mediaText} ${metaText}`.replace(/\s+/g, " ").trim();
}

function tokenizeSignals(text) {
  // keep # for hashtags; strip urls; normalize punctuation
  const clean = String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\w\s#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return { clean: "", tokens: new Set() };

  const tokens = new Set(
    clean
      .split(" ")
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => t.replace(/^#/, "")) // normalize hashtags
  );

  return { clean, tokens };
}

function computeAestheticVec(post) {
  const text = extractTextSignals(post);
  const v = emptyVec();
  if (!text) return v;

  const { clean, tokens } = tokenizeSignals(text);
  if (!clean) return v;

  let total = 0;

  for (const a of AESTHETIC_KW) {
    let score = 0;

    // token matches
    for (const kw of a.tokens) {
      if (tokens.has(kw)) score += 1;
    }

    // phrase matches (still includes, but fewer)
    for (const ph of a.phrases) {
      if (clean.includes(ph)) score += 1;
    }

    if (score > 0) {
      v[a.id] = score;
      total += score;
    }
  }

  // Guard: if barely any signal, don't normalize into fake certainty
  // return empty vec => post won't match any aesthetic filters and won't dominate similarity
  if (total < 1) return emptyVec();

  return normalizeVec(v);
}

// Embeddings worker 
// We keep embeddings in pgvector columns, but Node treats them as plain arrays/strings.
// The Python worker does heavy compute; Node only calls it for query/text embeddings and queues jobs.

const EMBED_WORKER_URL = process.env.EMBED_WORKER_URL || process.env.RORA_EMBED_WORKER_URL || "";
const EMBED_WORKER_TOKEN = process.env.EMBED_WORKER_TOKEN || "";

function toVectorLiteral(arr) {
  // Postgres pgvector literal format: '[0.1,0.2,...]'
  if (!Array.isArray(arr) || arr.length === 0) return null;
  // keep it compact but deterministic
  return "[" + arr.map(v => {
    const n = Number(v);
    if (!Number.isFinite(n)) return "0";
    // 6 decimals is plenty; CLIP embeddings are noisy anyway
    return n.toFixed(6);
  }).join(",") + "]";
}

function parseVectorLiteral(v) {
  // Supabase can return vector columns as "[...]" strings (or occasionally arrays)
  if (!v) return null;
  if (Array.isArray(v)) return v.map(Number);
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s.startsWith("[") || !s.endsWith("]")) return null;
  const body = s.slice(1, -1).trim();
  if (!body) return [];
  return body.split(",").map(x => Number(x.trim())).filter(n => Number.isFinite(n));
}

function l2Normalize(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return arr;
  let sum = 0;
  for (const x of arr) sum += x * x;
  const norm = Math.sqrt(sum) || 1;
  return arr.map(x => x / norm);
}

function blendEmb(oldEmb, targetEmb, alpha) {
  if (!Array.isArray(targetEmb) || targetEmb.length === 0) return oldEmb;

  const t = l2Normalize(targetEmb);
  const o = Array.isArray(oldEmb) && oldEmb.length === t.length ? oldEmb : null;
  if (!o) return t.slice();

  const sign = Number(alpha) < 0 ? -1 : 1;
  const a = Math.min(0.35, Math.abs(Number(alpha) || 0));
  const keep = 1 - a;

  const out = new Array(t.length);
  for (let i = 0; i < t.length; i++) out[i] = (o[i] * keep) + (t[i] * a * sign);
  return l2Normalize(out);
}

let _lastKickAt = 0;
const KICK_THROTTLE_MS = 30_000;

async function maybeKickEmbedWorker({ traceId, verseType } = {}) {
  if (!EMBED_WORKER_URL) return;

  const now = Date.now();
  if (now - _lastKickAt < KICK_THROTTLE_MS) return;
  _lastKickAt = now;

  try {
    const pending = await verseModel.countPendingEmbeddingJobs({ verseType });
    if (pending > 0) {
      // drain faster than 3-at-a-time
      triggerEmbedWorkerProcess({ maxJobs: 25, maxSeconds: 60, traceId });
    }
  } catch (e) {
    console.error("embed worker kicker error: ", e?.message || e);
  }
}

async function chunkedGetFeedPostFeatures(postIds, verseType, chunkSize = 500) {
  const out = [];
  for (let i = 0; i < postIds.length; i += chunkSize) {
    const slice = postIds.slice(i, i + chunkSize);
    const rows = await verseModel.getFeedPostFeatures(slice, verseType);
    if (Array.isArray(rows)) out.push(...rows);
  }
  return out;
}

async function mapLimit(items, limit, fn) {
  const arr = Array.isArray(items) ? items : [];
  const n = Math.max(1, Math.floor(limit || 1));

  let i = 0;
  const workers = new Array(Math.min(n, arr.length)).fill(0).map(async () => {
    while (i < arr.length) {
      const idx = i++;
      try { await fn(arr[idx], idx); } catch (_) {}
    }
  });

  await Promise.all(workers);
}

function sumPosAesthetic(vec) {
  let s = 0;
  for (const k of AESTHETIC_IDS) s += Math.max(0, Number(vec?.[k] || 0));
  return s;
}

function ensureNormalizedAestheticVec(vec) {
  const v = vec && typeof vec === "object" ? vec : emptyVec();
  const s = sumPosAesthetic(v);
  if (s <= 0) return emptyVec();
  // cheap “is it already normalized?” check (only 6 dims)
  if (s > 0.99 && s < 1.01) return v;
  return normalizeVec(v);
}

function dotAesthetic(a, b) {
  let s = 0;
  for (const k of AESTHETIC_IDS) s += Number(a?.[k] || 0) * Number(b?.[k] || 0);
  return s;
}

async function fetchWithTimeout(url, opts = {}, ms = 6000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ac.signal });
  } finally {
    clearTimeout(t);
  }
}

async function embedTextViaWorker(text, { traceId, timeoutMs = 6000 } = {}) {
  const q = String(text || "").trim();
  if (!q || !EMBED_WORKER_URL) return null;

  const url = EMBED_WORKER_URL.replace(/\/$/, "") + "/embed/text";

  try {
    const resp = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(EMBED_WORKER_TOKEN ? { Authorization: `Bearer ${EMBED_WORKER_TOKEN}` } : {}),
          ...(traceId ? { "X-Trace-Id": traceId } : {}),
        },
        body: JSON.stringify({ text: q }),
      },
      timeoutMs
    );

    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      console.warn("[embedTextViaWorker] non-OK:", resp.status, body?.slice?.(0, 200));
      return null;
    }

    const data = await resp.json().catch(() => null);
    const emb = data?.embedding;
    if (!Array.isArray(emb) || emb.length < 32) return null;
    return emb.map(Number);
  } catch (err) {
    // AbortController throws a DOMException named AbortError
    const name = err?.name || "";
    if (name === "AbortError") {
      console.warn("[embedTextViaWorker] timed out:", timeoutMs, "ms");
      return null;
    }

    console.warn("[embedTextViaWorker] failed:", err?.message || err);
    return null;
  }
}

async function triggerEmbedWorkerProcess({ maxJobs = 3, maxSeconds = 25, traceId } = {}) {
  if (!EMBED_WORKER_URL) {
    console.warn("[embedWorker] EMBED_WORKER_URL missing, cannot wake worker");
    return;
  }

  const base = EMBED_WORKER_URL.replace(/\/$/, "");
  const url = `${base}/process?max_jobs=${encodeURIComponent(maxJobs)}&max_seconds=${encodeURIComponent(maxSeconds)}`;

  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        ...(EMBED_WORKER_TOKEN ? { Authorization: `Bearer ${EMBED_WORKER_TOKEN}` } : {}),
        ...(traceId ? { "X-Trace-Id": traceId } : {}),
      },
    });

    const txt = await resp.text().catch(() => "");
    if (!resp.ok) {
      console.warn("[embedWorker] /process failed:", resp.status, txt.slice(0, 300));
      return;
    }

    console.log("[embedWorker] /process ok:", txt.slice(0, 300));
  } catch (e) {
    console.warn("[embedWorker] /process fetch error:", e?.message || e);
  }
}


//user taste update functions
function blendTaste(tasteVec, postVec, alpha) {
  const out = { ...(tasteVec || emptyVec()) };

  for (const k of AESTHETIC_IDS) {
    const tv = Number(out[k] || 0);
    const pv = Number(postVec?.[k] || 0);
    out[k] = tv + alpha * pv;
  }

  for (const k of AESTHETIC_IDS) if (out[k] < 0) out[k] = 0;

  const normed = normalizeVec(out);
  return normed && Object.values(normed).some((v) => v > 0) ? normed : emptyVec();
}


function eventAlpha(eventType, weight = 1) {
  const w = Math.max(0.25, Math.min(3, Number(weight) || 1)); // clamp

  // Magnitudes
  const base =
    eventType === "view" ? 0.05 :
    eventType === "open" ? 0.12 :
    eventType === "explore_pick" ? 0.10 :
    eventType === "like" ? 0.22 :
    eventType === "save" ? 0.28 :
    eventType === "comment" ? 0.25 :
    eventType === "dwell" ? 0.10 :
    eventType === "hide" ? 0.18 :         // magnitude for repel
    0.08;

  const a = Math.min(0.35, base * w);

  // Direction: hide is negative
  if (eventType === "hide") return -a;

  return a;
}

function uniqStrings(arr) {
  const set = new Set();
  for (const x of arr || []) {
    const s = String(x ?? "").trim();
    if (s) set.add(s);
  }
  return Array.from(set);
}

function sanitizeRooms(arr) {
  return uniqStrings(arr).filter((k) => !GLOBAL_ROOM_KEYS.has(k));
}

//Aesthetic posts heler functions
function safeJsonParse(str, fallback = {}) {
  try {
    return JSON.parse(str || "");
  } catch {
    return fallback;
  }
}

function normalizeHashtags(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((t) => String(t || "").replace(/^#/, "").trim())
    .filter(Boolean)
    .slice(0, 24);
}

function enforceSingleCover(media) {
  if (!Array.isArray(media) || media.length === 0) return media;
  if (!media.some((m) => m && typeof m === "object" && m.isCover)) media[0].isCover = true;

  let seen = false;
  for (const m of media) {
    if (!m || typeof m !== "object") continue;
    if (m.isCover && !seen) seen = true;
    else if (m.isCover && seen) m.isCover = false;
  }
  return media;
}

function getAuthIds(req) {
  // adjust to your auth shape
  const userId = req.user?.id || req.user?.user_id;
  const verseSubaccountId =
    req.user?.verse_subaccount_id ||
    req.user?.subaccount_id ||
    req.user?.active_subaccount_id;

  if (!userId) throw new Error("Missing userId (auth)");
  // verseSubaccountId might be null depending on your system; allow it if needed
  return { userId, verseSubaccountId: verseSubaccountId || null };
}

//Cursor helper functions
function encodeCursor(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
}

function decodeCursor(cur) {
  if (!cur) return null;
  try {
    const json = Buffer.from(String(cur), "base64url").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function b64urlEncode(obj) {
  const s = JSON.stringify(obj);
  return Buffer.from(s, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function b64urlDecode(str) {
  if (!str) return null;
  try {
    const b64 = String(str).replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const json = Buffer.from(b64 + pad, "base64").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// deterministic jitter in [0,1)
function stableUnitFloatFromString(s) {
  // FNV-1a-ish tiny hash -> [0,1)
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // unsigned -> [0,1)
  return (h >>> 0) / 4294967296;
}


//Error handling functions
function getTraceId(req, res) {
  // Prefer upstream IDs (CDN/proxy) if present
  const fromHeader =
    req.headers["x-request-id"] ||
    req.headers["x-correlation-id"] ||
    req.headers["x-amzn-trace-id"];

  if (fromHeader) return String(fromHeader);
  if (res?.locals?.traceId) return res.locals.traceId;

  const gen = `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  if (res?.locals) res.locals.traceId = gen;
  return gen;
}

function safeErr(err) {
  return {
    name: err?.name,
    message: err?.message,
    code: err?.code,
    status: err?.status,
    statusCode: err?.statusCode,
    details: err?.details,
    hint: err?.hint,
    stack: err?.stack,
  };
}

function logError({ traceId, where, req, extra, err }) {
  // One structured blob per failure → easy filtering in logs
  const payload = {
    level: "error",
    traceId,
    where,
    route: req?.originalUrl,
    method: req?.method,
    userId: req?.user?.id,
    extra: extra || {},
    err: safeErr(err),
    ts: new Date().toISOString(),
  };

  console.error("[verseService]", JSON.stringify(payload));
}

function sendError(res, traceId, status, publicMessage) {
  return res.status(status).json({
    error: publicMessage,
    traceId,
  });
}

function uniqBigints(arr) {
  return Array.from(
    new Set((arr || []).map((x) => Number(x)).filter((n) => Number.isFinite(n)))
  );
}

function summarizeThreadsForCache(threads) {
  return (threads || []).map((t) => ({
    id: t.id,
    title: t.title,
    isGroup: t.is_group,
    verseType: t.verse_type,
    updatedAt: t.updated_at,
    lastMessageText: t.last_message_text,
    lastMessageAt: t.last_message_at,
    lastSenderSubAccId: t.last_sender_subaccount_id,
  }));
}

async function tryUpdateDmCacheForUser({ userId, verseType, threads }) {
  try {
    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return null;

    const acc = subAcc.acc_settings || {};
    const nextAcc = { ...acc, dm_threads: summarizeThreadsForCache(threads) };

    return await verseModel.updateAccSettingsForUserVerse(userId, verseType, nextAcc);
  } catch (_) {
    // best-effort cache; never fail the request
    return null;
  }
}

async function ensureAestheticChatroomsInitialized(userId, traceId, reqForLog) {
  try {
    let subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    if (!subAcc) return null;

    const acc = subAcc.acc_settings || {};
    const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : null;

    if (!current) {
      const nextAcc = { ...acc, chatrooms: [] };
      subAcc = await verseModel.updateAccSettingsForUserVerse(
        userId,
        AESTHETIC_VERSE_TYPE,
        nextAcc
      );
    }

    return subAcc;
  } catch (err) {
    logError({
      traceId,
      where: "ensureAestheticChatroomsInitialized",
      req: reqForLog,
      extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
      err,
    });
    return null;
  }
}

async function buildMediaFromMetaAndFiles(mediaMeta = [], files = [], { folder } = {}) {
  const safeMeta = Array.isArray(mediaMeta) ? mediaMeta : [];
  const out = [];

  // existing meta items with URLs stay as-is
  for (const m of safeMeta) {
    if (m?.url && typeof m.url === "string") {
      out.push(m);
    }
  }

  const pendingMeta = safeMeta.filter(m => !m?.url);

  // any newly uploaded files become new media items
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const meta = pendingMeta[i] || {};
    const uploaded = await uploadToBucket({ file: f, folder });

    out.push({
      id: meta.id || crypto.randomUUID(),
      alt: meta.alt || "",
      kind: meta.kind || (f.mimetype?.startsWith("video") ? "video" : "image"),
      name: meta.name || f.originalname || "media",
      size: Number(meta.size || f.size || 0),
      isCover: !!meta.isCover,
      url: uploaded.publicUrl,
      storagePath: uploaded.objectKey,
    });
  }

  return enforceSingleCover(out);
}


//Export Functions 
export async function verse(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const user = req.user;
    const { verseId } = req.params;
    const { verseName } = req.body; // verseType
    const verseType = verseName;

    if (!user?.id) {
      // requireAuth should prevent this; still guard in prod.
      return sendError(res, traceId, 401, "Unauthorized");
    }

    if (!verseId || !verseType) {
      return res.status(400).json({
        error: "Missing verseId or verseName",
        traceId,
      });
    }

    //  Check sub-account
    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(user.id, verseType);
    } catch (err) {
      logError({
        traceId,
        where: "verse.fetchSubAccountUser",
        req,
        extra: { verseType, verseId },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load subaccount");
    }

    if (!subAcc) {
      let shellResponse;
      try {
        shellResponse = await createSubaccount({ user, verseType });
      } catch (err) {
        logError({
          traceId,
          where: "verse.createSubaccount",
          req,
          extra: { verseType, verseId, userId: user.id },
          err,
        });
        return sendError(res, traceId, 500, "createSubaccount threw an error");
      }

      if (!shellResponse?.succesful) {
        console.error("[verseService]", JSON.stringify({
          level: "error",
          traceId,
          where: "verse.createSubaccount.unsuccessful",
          route: req.originalUrl,
          method: req.method,
          userId: user.id,
          extra: { verseType, verseId, shellResponse },
          ts: new Date().toISOString(),
        }));
        return sendError(res, traceId, 500, "Subaccount creation failed");
      }

      try {
        subAcc = await verseModel.fetchSubAccountUser(user.id, verseType);
      } catch (err) {
        logError({
          traceId,
          where: "verse.fetchSubAccountUser.afterCreate",
          req,
          extra: { verseType, verseId },
          err,
        });
        return sendError(res, traceId, 500, "Failed to load subaccount after creation");
      }

      if (!subAcc) {
        console.error("[verseService]", JSON.stringify({
          level: "error",
          traceId,
          where: "verse.subAccMissingAfterCreate",
          route: req.originalUrl,
          method: req.method,
          userId: user.id,
          extra: { verseType, verseId },
          ts: new Date().toISOString(),
        }));
        return sendError(res, traceId, 500, "Subaccount created but not found");
      }
    }

    if (verseType === AESTHETIC_VERSE_TYPE) {
      subAcc = (await ensureAestheticChatroomsInitialized(user.id, traceId, req)) || subAcc;
    }

    // Fetch verse payload by ID (UNCHANGED)
    let versePayload;
    try {
      versePayload = await verseModel.fetchVersePayload(verseId);
    } catch (err) {
      logError({
        traceId,
        where: "verse.fetchVersePayload",
        req,
        extra: { verseId, verseType },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load verse payload");
    }

    return res.status(200).json({
      message: "Verse Payload Acquired!",
      subAcc,
      verse: versePayload,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "verse.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

export async function getVersePosts(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { verseId, verseType } = req.query;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    if (!verseId || !verseType) {
      return res.json({ posts: [], message: "Missing verseId or verseType", traceId });
    }

    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    } catch (err) {
      logError({
        traceId,
        where: "getVersePosts.fetchSubAccountUser",
        req,
        extra: { verseId, verseType },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load subaccount");
    }

    if (!subAcc) {
      return res.json({ posts: [], message: "No subaccount for this verse!", traceId });
    }

    let posts;
    try {
      posts = await verseModel.getVersePostsForSubaccount(userId, subAcc.id);
    } catch (err) {
      logError({
        traceId,
        where: "getVersePosts.getVersePostsForSubaccount",
        req,
        extra: { verseId, verseType, verseSubaccountId: subAcc.id },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load verse posts");
    }

    return res.json({ posts, traceId });
  } catch (err) {
    logError({ traceId, where: "getVersePosts.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

export async function resolveVerse(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const { verseName } = req.params;

    if (!verseName) {
      return res.status(400).json({ error: "Missing verseName", traceId });
    }

    try {
      const verseId = await verseModel.resolveVerseIdByName(verseName);
      return res.json({ verseId, traceId });
    } catch (err) {
      logError({
        traceId,
        where: "resolveVerse.resolveVerseIdByName",
        req,
        extra: { verseName },
        err,
      });
      return res.status(404).json({ error: "Verse not found", traceId });
    }
  } catch (err) {
    logError({ traceId, where: "resolveVerse.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/* WATCHLIST — SAFE STUB */
export async function getWatchlist(req, res) {
  const traceId = getTraceId(req, res);
  return res.json({ entries: [], traceId });
}

/* MESSAGING — SAFE STUB */
export async function getMessages(req, res) {
  const traceId = getTraceId(req, res);
  return res.json({ threads: [], traceId });
}

/* SET rooms array (Discover “Save”) */
export async function setAestheticChatrooms(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { rooms } = req.body;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");

    if (!Array.isArray(rooms)) {
      return res.status(400).json({ error: "rooms must be an array", traceId });
    }

    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    } catch (err) {
      logError({
        traceId,
        where: "setAestheticChatrooms.fetchSubAccountUser",
        req,
        extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load aesthetic subaccount");
    }

    if (!subAcc) {
      return res.status(404).json({ error: "No aesthetic subaccount found", traceId });
    }

    const nextRooms = sanitizeRooms(rooms);
    const nextAcc = {
      ...(subAcc.acc_settings || {}),
      chatrooms: nextRooms,
    };

    let updated;
    try {
      updated = await verseModel.updateAccSettingsForUserVerse(
        userId,
        AESTHETIC_VERSE_TYPE,
        nextAcc
      );
    } catch (err) {
      logError({
        traceId,
        where: "setAestheticChatrooms.updateAccSettingsForUserVerse",
        req,
        extra: { userId, verseType: AESTHETIC_VERSE_TYPE, nextRoomsCount: nextRooms.length },
        err,
      });
      return sendError(res, traceId, 500, "Failed to update chatrooms");
    }

    return res.json({ subAcc: updated, traceId });
  } catch (err) {
    logError({ traceId, where: "setAestheticChatrooms.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/* ADD single room */
export async function addAestheticChatroom(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { roomKey } = req.body;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!roomKey) return res.status(400).json({ error: "Missing roomKey", traceId });

    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    } catch (err) {
      logError({
        traceId,
        where: "addAestheticChatroom.fetchSubAccountUser",
        req,
        extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load aesthetic subaccount");
    }

    if (!subAcc) return res.status(404).json({ error: "No aesthetic subaccount found", traceId });

    const acc = subAcc.acc_settings || {};
    const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : [];
    const nextRooms = sanitizeRooms([...current, String(roomKey)]);

    const nextAcc = { ...acc, chatrooms: nextRooms };

    let updated;
    try {
      updated = await verseModel.updateAccSettingsForUserVerse(
        userId,
        AESTHETIC_VERSE_TYPE,
        nextAcc
      );
    } catch (err) {
      logError({
        traceId,
        where: "addAestheticChatroom.updateAccSettingsForUserVerse",
        req,
        extra: { userId, roomKey: String(roomKey), nextRoomsCount: nextRooms.length },
        err,
      });
      return sendError(res, traceId, 500, "Failed to add chatroom");
    }

    return res.json({ subAcc: updated, traceId });
  } catch (err) {
    logError({ traceId, where: "addAestheticChatroom.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/* REMOVE single room (cannot remove global) */
export async function removeAestheticChatroom(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { roomKey } = req.body;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!roomKey) return res.status(400).json({ error: "Missing roomKey", traceId });

    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, AESTHETIC_VERSE_TYPE);
    } catch (err) {
      logError({
        traceId,
        where: "removeAestheticChatroom.fetchSubAccountUser",
        req,
        extra: { userId, verseType: AESTHETIC_VERSE_TYPE },
        err,
      });
      return sendError(res, traceId, 500, "Failed to load aesthetic subaccount");
    }

    if (!subAcc) return res.status(404).json({ error: "No aesthetic subaccount found", traceId });

    const acc = subAcc.acc_settings || {};
    const current = Array.isArray(acc.chatrooms) ? acc.chatrooms : [];
    const nextRooms = sanitizeRooms(current.filter((r) => r !== roomKey));

    const nextAcc = { ...acc, chatrooms: nextRooms };

    let updated;
    try {
      updated = await verseModel.updateAccSettingsForUserVerse(
        userId,
        AESTHETIC_VERSE_TYPE,
        nextAcc
      );
    } catch (err) {
      logError({
        traceId,
        where: "removeAestheticChatroom.updateAccSettingsForUserVerse",
        req,
        extra: { userId, roomKey: String(roomKey), nextRoomsCount: nextRooms.length },
        err,
      });
      return sendError(res, traceId, 500, "Failed to remove chatroom");
    }

    return res.json({ subAcc: updated, traceId });
  } catch (err) {
    logError({ traceId, where: "removeAestheticChatroom.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

/**
 * GET /verses/dm/threads?verseType=aesthetics
 * Returns true thread list from tables (cache optional)
 */
export async function getDmThreads(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const threadIds = await verseModel.getDmMemberThreadIds({ subAccId: subAcc.id });
    const threads = await verseModel.getDmThreadsByIds({ threadIds, verseType, selfSubAccId: subAcc.id });

    // best-effort cache refresh
    await tryUpdateDmCacheForUser({ userId, verseType, threads });

    return res.json({ threads, subAccId: subAcc.id });
  } catch (err) {
    console.error("[getDmThreads] failed:", err);
    return res.status(500).json({ error: "Failed to load threads" });
  }
}

/**
 * POST /verses/dm/thread
 * body: { verseType, participantSubAccIds: [..], title?, isGroup? }
 */
export async function createDmThread(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, participantSubAccIds, title, isGroup } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const me = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const members = uniqBigints([me.id, ...(participantSubAccIds || [])]);
    if (members.length < 2 && !isGroup) {
      return res.status(400).json({ error: "DM requires at least 1 other participant" });
    }

    const thread = await verseModel.createDmThreadRow({
      verseType,
      isGroup: !!isGroup,
      title: title || null,
      createdBySubAccId: me.id,
    });

    await verseModel.addDmMembers({ threadId: thread.id, subAccIds: members });

    // cache refresh for creator (best-effort)
    const myThreadIds = await verseModel.getDmMemberThreadIds({ subAccId: me.id });
    const myThreads = await verseModel.getDmThreadsByIds({ threadIds: myThreadIds, verseType });
    await tryUpdateDmCacheForUser({ userId, verseType, threads: myThreads });

    return res.json({ thread });
  } catch (err) {
    console.error("[createDmThread] failed:", err);
    return res.status(500).json({ error: "Failed to create thread" });
  }
}

/**
 * GET /verses/dm/messages?verseType=aesthetics&threadId=...&limit=50&before=ISO
 */
export async function getDmMessages(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, threadId, limit, before } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!threadId) return res.status(400).json({ error: "Missing threadId" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const isMember = await verseModel.isSubAccMemberOfThread({
      threadId,
      subAccId: subAcc.id,
    });

    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    const messages = await verseModel.getDmMessages({
      threadId,
      limit: Math.min(Number(limit || 50), 100),
      before: before || null,
    });

    // return oldest->newest for UI
    return res.json({ messages: messages.slice().reverse() });
  } catch (err) {
    console.error("[getDmMessages] failed:", err);
    return res.status(500).json({ error: "Failed to load messages" });
  }
}

/**
 * POST /verses/dm/message
 * body: { verseType, threadId, content?, mediaUrl?, mediaType?, replyToMessageId? }
 */
export async function sendDmMessage(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, threadId, content, mediaUrl, mediaType, replyToMessageId } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!threadId) return res.status(400).json({ error: "Missing threadId" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const isMember = await verseModel.isSubAccMemberOfThread({
      threadId,
      subAccId: subAcc.id,
    });

    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    const trimmed = typeof content === "string" ? content.trim() : "";
    const hasText = !!trimmed;
    const hasMedia = !!mediaUrl;

    if (!hasText && !hasMedia) {
      return res.status(400).json({ error: "Message must include content or media" });
    }

    const msg = await verseModel.insertDmMessage({
      threadId,
      senderSubAccId: subAcc.id,
      content: hasText ? trimmed : null,
      mediaUrl: mediaUrl || null,
      mediaType: mediaType || null,
      replyToMessageId: replyToMessageId || null,
    });

    // denormalize thread sidebar fields
    await verseModel.touchDmThread({
      threadId,
      lastMessageText: hasText ? trimmed.slice(0, 280) : "[media]",
      lastSenderSubAccId: subAcc.id,
    });

    return res.json({ message: msg });
  } catch (err) {
    console.error("[sendDmMessage] failed:", err);
    return res.status(500).json({ error: "Failed to send message" });
  }
}

export async function searchVerseUsers(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, q, limit } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const query = String(q || "").trim();
    if (query.length < 1) return res.json({ users: [] });

    const users = await verseModel.searchSubAccounts({
      verseType,
      query,
      limit: Math.min(Number(limit || 8), 20),
      excludeUserId: userId,
    });

    // output sanitization
    const safe = (users || []).map((u) => ({
      id: u.id,
      versetype: u.versetype,
      profiledata: u.profiledata || {},
      followers_count: u.acc_settings?.followers_count ?? 0,
      following_count: u.acc_settings?.following_count ?? 0,
    }));

    return res.json({ users: safe });
  } catch (err) {
    console.error("[searchVerseUsers] failed:", err);
    return res.status(500).json({ error: "Failed to search users" });
  }
}

export async function getVerseUserProfile(req, res) {
  try {
    const userId = req.user?.id;
    const { subAccId } = req.params;
    const { verseType } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!subAccId) return res.status(400).json({ error: "Missing subAccId" });

    const me = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await verseModel.fetchSubAccountById({ subAccId });
    if (!target) return res.status(404).json({ error: "User not found" });

    // must be same verseType
    if (target.versetype !== verseType) {
      return res.status(400).json({ error: "User is not in this verseType" });
    }

    const meFollowing = Array.isArray(me.acc_settings?.following)
      ? me.acc_settings.following.map(String)
      : [];

    const isFollowing = meFollowing.includes(String(target.id));

    const dmThreadId = await verseModel.findDirectDmThreadIdBetweenRpc({
      verseType,
      meSubAccId: me.id,
      targetSubAccId: target.id,
    });

    return res.json({
      me: { id: me.id },
      user: {
        id: target.id,
        versetype: target.versetype,
        profiledata: target.profiledata || {},
        acc_settings: {
          followers_count: target.acc_settings?.followers_count ?? 0,
          following_count: target.acc_settings?.following_count ?? 0,
        },
      },
      isFollowing,
      dmThreadId,
    });
  } catch (err) {
    console.error("[getVerseUserProfile] failed:", err);
    return res.status(500).json({ error: "Failed to load profile" });
  }
}

export async function toggleFollowUser(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, targetSubAccId } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!targetSubAccId) return res.status(400).json({ error: "Missing targetSubAccId" });

    const me = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!me) return res.status(404).json({ error: "No subaccount found for verseType" });

    const target = await verseModel.fetchSubAccountById({ subAccId: targetSubAccId });
    if (!target) return res.status(404).json({ error: "Target not found" });
    if (String(target.id) === String(me.id)) return res.status(400).json({ error: "Cannot follow yourself" });
    if (target.versetype !== verseType) return res.status(400).json({ error: "Target not in this verseType" });

    const meAcc = me.acc_settings || {};
    const targetAcc = target.acc_settings || {};

    const following = Array.isArray(meAcc.following) ? meAcc.following.map(String) : [];
    const isFollowing = following.includes(String(target.id));

    const nextFollowing = isFollowing
      ? following.filter((x) => x !== String(target.id))
      : [...following, String(target.id)];

    const delta = isFollowing ? -1 : 1;

    const nextMeAcc = {
      ...meAcc,
      following: nextFollowing,
      following_count: Math.max(0, (meAcc.following_count ?? following.length) + delta),
    };

    const nextTargetAcc = {
      ...targetAcc,
      followers_count: Math.max(0, (targetAcc.followers_count ?? 0) + delta),
    };

    const updatedMe = await verseModel.updateAccSettingsForUserVerse(userId, verseType, nextMeAcc);
    const updatedTarget = await verseModel.updateAccSettingsForSubAccId(target.id, nextTargetAcc);

    return res.json({
      isFollowing: !isFollowing,
      me: { id: updatedMe.id, acc_settings: updatedMe.acc_settings },
      user: { id: updatedTarget.id, acc_settings: updatedTarget.acc_settings },
    });
  } catch (err) {
    console.error("[toggleFollowUser] failed:", err);
    return res.status(500).json({ error: "Failed to toggle follow" });
  }
}

export async function getChatMessages(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, channelKey, limit, before } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey) return res.status(400).json({ error: "Missing channelKey" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const messages = await verseModel.getRoomMessages({
      verseType,
      channelKey,
      limit: Math.min(Number(limit || 50), 100),
      before: before || null,
    });

    return res.json({ messages: messages.slice().reverse() });
  } catch (err) {
    console.error("[getChatMessages] failed:", err);
    return res.status(500).json({ error: "Failed to load messages" });
  }
}

export async function sendChatMessage(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, channelKey, content, replyToId } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey) return res.status(400).json({ error: "Missing channelKey" });

    const text = String(content || "").trim();
    if (!text) return res.status(400).json({ error: "Missing content" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const msg = await verseModel.sendRoomMessage({
      verseType,
      channelKey,
      senderSubAccId: subAcc.id,
      content: text,
      replyToId: replyToId || null,
    });

    return res.json({ message: msg });
  } catch (err) {
    console.error("[sendChatMessage] failed:", err);
    return res.status(500).json({ error: "Failed to send message" });
  }
}

export async function heartbeatChatPresence(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, channelKey } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey) return res.status(400).json({ error: "Missing channelKey" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    await verseModel.upsertChatPresence({ verseType, channelKey, subAccId: subAcc.id });
    return res.json({ ok: true });
  } catch (err) {
    console.error("[heartbeatChatPresence] failed:", err);
    return res.status(500).json({ error: "Failed to heartbeat presence" });
  }
}

export async function getActiveChatMembers(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType, channelKey, windowSec, limit } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!channelKey) return res.status(400).json({ error: "Missing channelKey" });

    const rows = await verseModel.getActiveChatMembers({
      verseType,
      channelKey,
      windowSec: Math.min(Math.max(Number(windowSec || 60), 10), 300),
      limit: Math.min(Number(limit || 50), 200),
    });

    const users = rows.map((u) => ({
      id: u.id,
      versetype: u.versetype,
      profiledata: u.profiledata || {},
      lastSeenAt: u.last_seen_at,
    }));

    return res.json({ users });
  } catch (err) {
    console.error("[getActiveChatMembers] failed:", err);
    return res.status(500).json({ error: "Failed to load active members" });
  }
}

export async function getFeed(req, res) {
  const traceId = (req.headers["x-request-id"] || `tr_${Date.now()}_${Math.random().toString(16).slice(2)}`).toString();

  try {
    const userId = req.user?.id;

    const {
      verseType,
      aestheticId,
      limit = 60,
      seedText,
      seedTags,
      excludeIds,
      cursor,
    } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    await maybeKickEmbedWorker({ traceId, verseType });

    const posts = await verseModel.getVersePostsForSubaccount(userId, subAcc.id);

    // --- excludes (early) ---
    const excludeSet = new Set(
      typeof excludeIds === "string"
        ? excludeIds.split(",").map((x) => String(x).trim()).filter(Boolean)
        : []
    );

    // --- seed parsing ---
    const seedTagsArr =
      typeof seedTags === "string"
        ? seedTags.split(",").map((s) => s.replace(/^#/, "").trim()).filter(Boolean)
        : [];

    const hasSeedSignals =
      (typeof seedText === "string" && seedText.trim().length > 0) ||
      seedTagsArr.length > 0;

    // --- keyword seed vec ---
    const MIN_POSTS_FOR_SEED = 25;
    let seedVec = null;
    let seedTop = null;

    if (hasSeedSignals && posts.length >= MIN_POSTS_FOR_SEED) {
      seedVec = computeAestheticVec({
        tweet: seedText || "",
        hashtags: seedTagsArr,
      });
      seedVec = ensureNormalizedAestheticVec(seedVec);
      seedTop = topAesthetics(seedVec, 3);
    }

    // --- CLIP seed embedding (for search ranking) ---
    let seedEmb = null;
    if (hasSeedSignals) {
      const q = [String(seedText || "").trim(), ...seedTagsArr.map((t) => `#${t}`)]
        .join(" ")
        .trim();
      seedEmb = await embedTextViaWorker(q, { traceId });
    }

    // --- user taste vectors ---
    const profile = await verseModel.getFeedUserProfile(subAcc.id, verseType);
    const tasteVec = ensureNormalizedAestheticVec(profile?.taste_vec || emptyVec());
    const tasteEmb = parseVectorLiteral(profile?.taste_emb) || null;

    // rank target: seedEmb if searching, else tasteEmb
    const queryEmbRaw = seedEmb || tasteEmb;
    const qEmb = queryEmbRaw ? l2Normalize(queryEmbRaw) : null;

    // precompute vec norms once
    const tasteVecNorm = tasteVec; // already normalized above
    const seedVecNorm = seedVec || null;

    // --- features cache (READ only; no write loop here) ---
    const postIds = posts.map((p) => p.id);
    const existing = await chunkedGetFeedPostFeatures(postIds, verseType);
    const byPostId = new Map(existing.map((r) => [String(r.post_id), r]));

    // cursor freeze
    const cur = b64urlDecode(cursor);
    const now = cur?.n ? Number(cur.n) : Date.now();

    // Build candidates with in-memory vec/top if missing (NO DB writes yet)
    const pendingBackfill = new Map(); // postId -> { vec, tops }
    let candidates = posts
      .filter((p) => !excludeSet.has(String(p.id)))
      .map((p) => {
        const key = String(p.id);
        const feat = byPostId.get(key);

        const hasVec = !!feat?.aesthetic_vec;
        const hasTop = Array.isArray(feat?.top_aesthetics) && feat.top_aesthetics.length > 0;

        const vec = ensureNormalizedAestheticVec(hasVec ? feat.aesthetic_vec : computeAestheticVec(p));
        const tops = hasTop ? feat.top_aesthetics : topAesthetics(vec, 3);

        // only mark for potential backfill if missing something
        if (!hasVec || !hasTop) {
          pendingBackfill.set(key, { vec, tops });
        }

        return { post: p, vec, feat: feat ? { ...feat, aesthetic_vec: vec, top_aesthetics: tops } : { aesthetic_vec: vec, top_aesthetics: tops } };
      });

    if (aestheticId) {
      candidates = candidates.filter((x) => Number(x.vec?.[aestheticId] || 0) > 0.05);
    }

    // --- scoring ---
    const scored = candidates.map(({ post, vec, feat }) => {
      let createdAtMs = new Date(post.created_at || post.createdAt || 0).getTime();

      if (!Number.isFinite(createdAtMs)) createdAtMs = now;

      const ageHrs = Math.max(0, (now - createdAtMs) / 36e5);
      const recency = Math.exp(-ageHrs / 48);

      const likeCount = Number(post.like_count || post.likes_count || 0);
      const pop = Math.log(1 + likeCount) / 5;

      // keyword similarities (NO normalizeVec calls inside loop)
      const simTasteKW = dotAesthetic(vec, tasteVecNorm);
      const simSeedKW = seedVecNorm ? dotAesthetic(vec, seedVecNorm) : 0;

      const simKW = seedVecNorm
        ? (0.72 * simSeedKW) + (0.28 * simTasteKW)
        : simTasteKW;

      // CLIP similarity (if we have both sides)
      const postEmb =
        parseVectorLiteral(feat?.img_emb) ||
        parseVectorLiteral(feat?.txt_emb) ||
        null;

      const pEmb = postEmb ? l2Normalize(postEmb) : null;

      const simEmb =
        qEmb && pEmb && qEmb.length === pEmb.length
          ? dot(qEmb, pEmb)
          : 0;

      const hasEmbSignals = !!(qEmb && pEmb && qEmb.length === pEmb.length);
      const sim = hasEmbSignals
        ? (0.74 * simEmb) + (0.26 * simKW)
        : simKW;

      const exploreJitter = seedVecNorm
        ? 0
        : (stableUnitFloatFromString(`${userId}:${post.id}`) * 0.03);

      const score = (0.58 * sim) + (0.25 * recency) + (0.14 * pop) + exploreJitter;

      const reasonTags =
        seedVecNorm
          ? seedTop
          : (feat?.top_aesthetics || topAesthetics(vec, 3));

      return { post, vec, feat, score, reasonTags, createdAtMs };
    });

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
      const ia = BigInt(String(a.post.id));
      const ib = BigInt(String(b.post.id));
      return ib > ia ? 1 : ib < ia ? -1 : 0;
    });

    // cursor gating
    let gated = scored;
    if (cur && typeof cur.s === "number" && typeof cur.t === "number" && cur.i != null) {
      const lastScore = Number(cur.s);
      const lastTime = Number(cur.t);
      const lastId = BigInt(String(cur.i));

      gated = scored.filter((x) => {
        const s = Number(x.score || 0);
        const t = Number(x.createdAtMs || 0);
        const i = BigInt(String(x.post.id));

        if (s < lastScore) return true;
        if (s > lastScore) return false;
        if (t < lastTime) return true;
        if (t > lastTime) return false;
        return i < lastId;
      });
    }

    const pageSize = Math.max(6, Math.min(96, Number(limit) || 60));
    const page = gated.slice(0, pageSize);

    let nextCursor = null;
    if (page.length === pageSize && gated.length > pageSize) {
      const last = page[page.length - 1];
      nextCursor = b64urlEncode({
        s: Number(last.score || 0),
        t: Number(last.createdAtMs || 0),
        i: String(last.post.id),
        n: now,
      });
    }

    // --- backfill only top-K (NOT whole corpus), concurrency-limited ---
    // This makes cold cache safe without turning getFeed into a migration job.
    const BACKFILL_K = Math.max(100, pageSize * 2);
    const backfillTargets = gated.slice(0, BACKFILL_K);

    const toUpsert = backfillTargets
      .map((x) => String(x.post.id))
      .filter((id) => pendingBackfill.has(id));

    await mapLimit(toUpsert, 8, async (id) => {
      const data = pendingBackfill.get(id);
      if (!data) return;

      const row = await verseModel.upsertFeedPostFeatures({
        postId: Number(id),
        verseType,
        aestheticVec: data.vec,
        topAesthetics: data.tops,
      });

      byPostId.set(String(id), row);
      pendingBackfill.delete(String(id));
    });

    const items = page.map(({ post, score, reasonTags }) => ({
      ...post,
      score,
      reasonTags,
    }));

    return res.json({
      items,
      nextCursor,
      meta: {
        seedApplied: Boolean(seedVecNorm),
        seedTop: seedTop || null,
        totalPosts: posts.length,
        clipApplied: Boolean(queryEmbRaw),
      },
    });
  } catch (err) {
    console.error("[getFeed] failed:", err);
    return res.status(500).json({ error: "Failed to fetch feed" });
  }
}

export async function logFeedEvent(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { verseType, postId, eventType, sessionId, weight, meta } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized", traceId });
    if (!verseType) return res.status(400).json({ error: "Missing verseType", traceId });
    if (!eventType) return res.status(400).json({ error: "Missing eventType", traceId });

    const isExplorePick = eventType === "explore_pick";

    if (!isExplorePick && !postId) {
      return res.status(400).json({ error: "Missing postId", traceId });
    }

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType", traceId });

    // event log 
    try {
      await verseModel.insertFeedEvent({
        subAccId: subAcc.id,
        verseType,
        postId: isExplorePick ? null : postId,
        sessionId,
        eventType,
        weight,
        meta,
      });
    } catch (e) {
      console.warn("[logFeedEvent] insertFeedEvent failed (continuing):", e?.message || e);
    }

    // taste update (keyword vec) 
    const profile = await verseModel.getFeedUserProfile(subAcc.id, verseType);
    const oldTaste = profile?.taste_vec || emptyVec();

    let targetVec = null;

    if (isExplorePick) {
      const seedText = typeof meta?.seedText === "string" ? meta.seedText : "";
      const seedTagsArr = Array.isArray(meta?.seedTags)
        ? meta.seedTags.map(String).map((s) => s.trim()).filter(Boolean)
        : (typeof meta?.seedTags === "string"
            ? meta.seedTags.split(",").map((s) => s.trim()).filter(Boolean)
            : []);

      const hasSignals = (seedText && seedText.trim().length > 0) || seedTagsArr.length > 0;
      if (hasSignals) {
        targetVec = computeAestheticVec({ text_content: seedText, hashtags: seedTagsArr });
      }
    } else {
      const feats = await verseModel.getFeedPostFeatures([postId], verseType);
      targetVec = feats?.[0]?.aesthetic_vec || null;

      if (!targetVec) {
        const post = await verseModel.getVersePostById({ userId, postId });
        if (post) {
          targetVec = computeAestheticVec(post);
          try {
            await verseModel.upsertFeedPostFeatures({ postId, verseType, aestheticVec: targetVec });
          } catch (_) {}
        }
      }

      if (!targetVec) targetVec = emptyVec();
    }

    if (!targetVec) {
      return res.json({ ok: true, traceId, tasteUpdated: false });
    }

    const alpha = eventAlpha(eventType, weight);
    const nextTaste = blendTaste(oldTaste, targetVec, alpha);

    await verseModel.upsertFeedUserProfile({
      subAccId: subAcc.id,
      verseType,
      tasteVec: nextTaste,
    });

    // embedding taste update 
    let tasteEmbUpdated = false;
    try {
      let targetEmb = null;

      if (isExplorePick) {
        const seedText = typeof meta?.seedText === "string" ? meta.seedText : "";
        const seedTagsArr = Array.isArray(meta?.seedTags)
          ? meta.seedTags.map(String).map((s) => s.trim()).filter(Boolean)
          : (typeof meta?.seedTags === "string"
              ? meta.seedTags.split(",").map((s) => s.trim()).filter(Boolean)
              : []);

        const q = [seedText, ...seedTagsArr.map((t) => `#${t}`)].join(" ").trim();
        if (q) targetEmb = await embedTextViaWorker(q, { traceId });
      } else {
        const feats = await verseModel.getFeedPostFeatures([postId], verseType);
        targetEmb =
          parseVectorLiteral(feats?.[0]?.img_emb) ||
          parseVectorLiteral(feats?.[0]?.txt_emb) ||
          null;
      }

      if (targetEmb) {
        const oldTasteEmb = parseVectorLiteral(profile?.taste_emb) || null;
        const nextTasteEmb = blendEmb(oldTasteEmb, targetEmb, alpha);
        const tasteEmbText = toVectorLiteral(nextTasteEmb);

        if (tasteEmbText) {
          await verseModel.upsertFeedUserTasteEmb({
            subAccId: subAcc.id,
            verseType,
            tasteEmbText,
          });
          tasteEmbUpdated = true;
        }
      }
    } catch (e) {
      console.warn("[logFeedEvent] embedding taste update failed (continuing):", e?.message || e);
    }

    return res.json({ ok: true, traceId, tasteUpdated: true, tasteEmbUpdated, alpha });
  } catch (err) {
    console.error("[logFeedEvent] failed:", err);
    return res.status(500).json({ error: "Failed to log event" });
  }
}

export async function getFeedItem(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { verseType, postId, relatedLimit = 24 } = req.query;

    // ---------- guards ----------
    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!verseType) return sendError(res, traceId, 400, "Missing verseType");
    if (!postId) return sendError(res, traceId, 400, "Missing postId");
    if (!/^\d+$/.test(String(postId))) return sendError(res, traceId, 400, "Invalid postId");

    // ---------- helpers ----------
    const pickCoverUrl = (p) => {
      const m = p?.media;
      if (!m) return null;

      let arr = m;
      if (typeof m === "string") {
        try { arr = JSON.parse(m); } catch { arr = null; }
      }
      if (!Array.isArray(arr) || arr.length === 0) return null;

      const cover = arr.find((x) => x?.isCover) || arr[0];
      return cover?.url || cover?.image || cover?.src || null;
    };

    const pickUserHandle = (p) =>
      p?.user_profile?.username ||
      p?.userProfile?.username ||
      p?.user_handle ||
      p?.userHandle ||
      "anon";

    const pickCaption = (p) =>
      p?.text_content ??
      p?.textContent ??
      p?.caption ??
      p?.text ??
      "";

    // ---------- 1) subaccount ----------
    let subAcc;
    try {
      subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    } catch (err) {
      logError({
        traceId,
        where: "getFeedItem.fetchSubAccountUser",
        req,
        extra: { userId, verseType },
        err,
      });
      return sendError(res, traceId, 500, "Failed to fetch subaccount");
    }

    if (!subAcc) {
      return sendError(res, traceId, 404, "No subaccount found for verseType");
    }

    // ---------- 2) posts list ----------
    let posts;
    try {
      posts = await verseModel.getVersePostsForSubaccount(userId, subAcc.id);
    } catch (err) {
      logError({
        traceId,
        where: "getFeedItem.getVersePostsForSubaccount",
        req,
        extra: { userId, verseType, subAccId: subAcc.id },
        err,
      });
      return sendError(res, traceId, 500, "Failed to fetch posts");
    }

    if (!Array.isArray(posts) || posts.length === 0) {
      return res.json({ post: null, breakdown: null, related: [], traceId });
    }

    const post = posts.find((p) => String(p.id) === String(postId));
    if (!post) return sendError(res, traceId, 404, "Post not found");

    // ---------- 3) likedByMe ----------
    let likedByMe = false;
    try {
      likedByMe = await verseModel.hasUserLikedPost(post.id, userId);
    } catch (err) {
      // not fatal, but log it so you can see it
      logError({
        traceId,
        where: "getFeedItem.hasUserLikedPost",
        req,
        extra: { userId, postId: post.id },
        err,
      });
      likedByMe = false;
    }

    // ---------- 4) breakdown features ----------
    let vec;
    let breakdown;
    try {
      const feats = await verseModel.getFeedPostFeatures([postId], verseType);
      vec = feats?.[0]?.aesthetic_vec || computeAestheticVec(post);
      const tops = topAesthetics(vec, 3);

      breakdown = {
        topAesthetics: tops,
        text:
          `Vibe read: ${tops.join(" • ")}.\n` +
          `This post leans ${Math.round((Number(vec[tops[0]] || 0) * 100))}% into ${tops[0]}.`,
      };
    } catch (err) {
      logError({
        traceId,
        where: "getFeedItem.breakdown",
        req,
        extra: { userId, verseType, postId },
        err,
      });
      // non-fatal, return post anyway
      breakdown = null;
      vec = computeAestheticVec(post);
    }

    // ---------- 5) related ----------
    let related = [];
    try {
      const ids = posts.map((p) => p.id);
      const allFeats = await verseModel.getFeedPostFeatures(ids, verseType);
      const featMap = new Map(allFeats.map((r) => [String(r.post_id), r.aesthetic_vec]));

      related = posts
        .filter((p) => String(p.id) !== String(postId))
        .map((p) => {
          const pv = featMap.get(String(p.id)) || computeAestheticVec(p);
          return { p, s: dot(normalizeVec(vec), normalizeVec(pv)) };
        })
        .sort((a, b) => b.s - a.s)
        .slice(0, Number(relatedLimit))
        .map(({ p }) => ({
          id: p.id,
          caption: pickCaption(p),
          image: pickCoverUrl(p),
          userHandle: pickUserHandle(p),
        }));
    } catch (err) {
      logError({
        traceId,
        where: "getFeedItem.related",
        req,
        extra: { userId, verseType, postId, relatedLimit, postsCount: posts.length },
        err,
      });
      related = [];
    }

    // ---------- 6) respond ----------
    const username = pickUserHandle(post);

    return res.json({
      traceId,
      post: {
        id: post.id,
        post_type: post.post_type || "post",

        // keep both variants because your normalize functions bounce between them
        text_content: post.text_content ?? null,
        caption: pickCaption(post),

        media: post.media ?? null,

        user_id: post.user_id ?? null,
        user_profile:
          post.user_profile ||
          post.userProfile ||
          { id: post.user_id ?? null, username, name: username, pfp: null },

        created_at: post.created_at || null,

        like_count: Number(post.like_count || 0),
        liked_by_me: !!likedByMe,

        comment_count: Number(post.comment_count || 0),

        // IMPORTANT: your DB column is view_count, not viewCount
        view_count: Number(post.view_count || 0),
      },
      breakdown,
      related,
    });
  } catch (err) {
    logError({ traceId, where: "getFeedItem.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to fetch item");
  }
}

export async function getSearchHistory(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType } = req.query;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    const rows = await verseModel.listSearchHistory(subAcc.id, verseType, 40);
    return res.json({ items: rows });
  } catch (err) {
    console.error("[getSearchHistory] failed:", err);
    return res.status(500).json({ error: "Failed to fetch search history" });
  }
}

export async function submitSearch(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { verseType, query } = req.body;

    if (!userId) return res.status(401).json({ error: "Unauthorized", traceId });
    if (!verseType) return res.status(400).json({ error: "Missing verseType", traceId });

    const q = String(query || "").trim();
    if (!q) return res.status(400).json({ error: "Missing query", traceId });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType", traceId });

    // --- vector build (reuse your existing helpers) ---
    const vec = computeAestheticVec({ tweet: q, hashtags: [] });
    const top = topAesthetics(vec, 3); // e.g. ["goth","grunge","scene"]
    const queryNorm = q.toLowerCase();

    // --- upsert history (manual so we can increment use_count) ---
    const existing = await verseModel.findSearchHistoryByNorm(subAcc.id, verseType, queryNorm);

    let entry;
    if (existing) {
      entry = await verseModel.updateSearchHistoryEntry(existing.id, {
        query_text: q,
        query_vec: vec,
        top_aesthetics: top,
        use_count: (existing.use_count || 1) + 1,
        last_used_at: new Date().toISOString(),
      });
    } else {
      entry = await verseModel.insertSearchHistoryEntry({
        sub_acc_id: subAcc.id,
        verse_type: verseType,
        query_text: q,
        query_vec: vec,
        top_aesthetics: top,
        use_count: 1,
        last_used_at: new Date().toISOString(),
      });
    }

    // --- adaptive taste update (keyword vec) ---
    const profile = await verseModel.getFeedUserProfile(subAcc.id, verseType);
    const oldTaste = profile?.taste_vec || emptyVec();

    const alpha = eventAlpha("search_submit", 1);
    const nextTaste = blendTaste(oldTaste, vec, alpha);

    await verseModel.upsertFeedUserProfile({
      subAccId: subAcc.id,
      verseType,
      tasteVec: nextTaste,
    });

    // --- embedding taste update (CLIP) ---
    let tasteEmbUpdated = false;
    try {
      // include top aesthetics as hashtags to “anchor” the embedding a bit
      const embQuery = [q, ...top.map((t) => `#${t}`)].join(" ").trim();

      const queryEmb = await embedTextViaWorker(embQuery, { traceId });
      if (queryEmb) {
        const oldTasteEmb = parseVectorLiteral(profile?.taste_emb) || null;
        const nextTasteEmb = blendEmb(oldTasteEmb, queryEmb, alpha);
        const tasteEmbText = toVectorLiteral(nextTasteEmb);

        if (tasteEmbText) {
          await verseModel.upsertFeedUserTasteEmb({
            subAccId: subAcc.id,
            verseType,
            tasteEmbText,
          });
          tasteEmbUpdated = true;
        }

        // best-effort: stash embedding in search history meta for debugging
        try {
          const metaPatch = { ...(entry?.meta || {}), query_emb: nextTasteEmb };
          await verseModel.updateSearchHistoryEntry(entry.id, { meta: metaPatch });
        } catch (_) {}
      }
    } catch (e) {
      console.warn("[submitSearch] embedding taste update failed (continuing):", e?.message || e);
    }

    return res.json({
      ok: true,
      traceId,
      entry: {
        id: entry.id,
        queryText: entry.query_text,
        useCount: entry.use_count,
        lastUsedAt: entry.last_used_at,
      },
      seed: {
        kind: "search",
        title: q,
        seedText: q,
        seedTags: top, // strongest keywords
        seedTop: top,
      },
      alpha,
      tasteEmbUpdated,
    });
  } catch (err) {
    console.error("[submitSearch] failed:", err);
    return res.status(500).json({ error: "Failed to submit search" });
  }
}

export async function deleteSearchHistory(req, res) {
  try {
    const userId = req.user?.id;
    const { verseType } = req.query;
    const { id } = req.params;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!verseType) return res.status(400).json({ error: "Missing verseType" });
    if (!id) return res.status(400).json({ error: "Missing id" });

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) return res.status(404).json({ error: "No subaccount found for verseType" });

    await verseModel.deleteSearchHistoryEntry(id, subAcc.id, verseType);
    return res.json({ ok: true });
  } catch (err) {
    console.error("[deleteSearchHistory] failed:", err);
    return res.status(500).json({ error: "Failed to delete search history entry" });
  }
}

export async function createAestheticPost(req, res) {
  try {
    const { userId } = getAuthIds(req);

    const traceId = getTraceId(req);

    const meta = safeJsonParse(req.body?.meta, {});

    const verseType = meta.verseType || "aesthetics";

    const subAcc = await verseModel.fetchSubAccountUser(userId, verseType);
    if (!subAcc) throw new Error("No subaccount found for verseType");

    const files = Array.isArray(req.files) ? req.files : [];
    const media = await buildMediaFromMetaAndFiles(meta.mediaMeta, files, {
      folder: `verse/${verseType}/posts/${userId}`,
    });

    const caption = String(meta.caption || "").trim();
    const hashtags = normalizeHashtags(meta.hashtags);

    if (!caption && media.length === 0) {
      throw new Error("Post must include media or caption.");
    }

    const post = await verseModel.createVersePost({
      userId,
      verseSubaccountId: subAcc.id, 
      verseType,
      verseId: meta.verseId || "aesthetics",
      caption,
      media,
      hashtags,
      visibility: meta.visibility || "public",
      metadata: {
        primaryAesthetic: meta.primaryAesthetic || null,
        vibeTags: Array.isArray(meta.vibeTags) ? meta.vibeTags.slice(0, 24) : [],
        style: meta.style || {},
        allowComments: meta.allowComments ?? true,
        allowRemix: meta.allowRemix ?? true,
        contentWarning: meta.contentWarning ?? false,
        seed: meta.seed || null,
      },
    });
    // Queue embeddings job + trigger worker (Option B: event-driven)
    try {
      const captionForEmb = [
        caption,
        ...(Array.isArray(hashtags) ? hashtags.map(h => `#${h}`) : []),
      ].join(" ").trim();

      await verseModel.upsertEmbeddingJob({
        postId: post.id,
        verseType,
        payload: { media, caption: captionForEmb },
        status: "pending",
      });

      triggerEmbedWorkerProcess({ maxJobs: 3, maxSeconds: 25, traceId });
    } catch (err) {
      console.warn("[createAestheticPost] enqueue embeddings failed:", err?.message || err);
    }



    res.json({ ok: true, postId: post.id, post });
  } catch (e) {
    console.error("createAestheticPost failed:", e);
    res.status(400).json({ ok: false, error: e.message || "create failed" });
  }
}

export async function updateAestheticPost(req, res) {
  try {
    const { userId } = getAuthIds(req);

    const meta = safeJsonParse(req.body?.meta, {});
    const verseType = meta.verseType || "aesthetics";
    const files = Array.isArray(req.files) ? req.files : [];

    const postIdRaw = meta.postId;
    if (postIdRaw == null) throw new Error("Missing postId");

    const postId = Number(postIdRaw);
    if (!Number.isFinite(postId) || postId <= 0) throw new Error("Invalid postId");

    const media = await buildMediaFromMetaAndFiles(meta.mediaMeta, files, {
      folder: `verse/${verseType}/posts/${userId}`,
    });

    const caption = String(meta.caption || "").trim();
    const hashtags = normalizeHashtags(meta.hashtags);

    const post = await verseModel.updateVersePost({
      userId,
      postId,
      caption,
      media,
      hashtags,
      visibility: meta.visibility || "public",
      metadata: {
        primaryAesthetic: meta.primaryAesthetic || null,
        vibeTags: Array.isArray(meta.vibeTags) ? meta.vibeTags.slice(0, 24) : [],
        style: meta.style || {},
        allowComments: meta.allowComments ?? true,
        allowRemix: meta.allowRemix ?? true,
        contentWarning: meta.contentWarning ?? false,
      },
    });

    return res.json({ ok: true, postId: post.id, post });
  } catch (e) {
    console.error("updateAestheticPost failed:", e);
    return res.status(400).json({ ok: false, error: e.message || "update failed" });
  }
}

export async function getAestheticPost(req, res) {
  try {
    const { userId } = getAuthIds(req);

    const postIdRaw = req.query?.postId;
    if (postIdRaw == null) throw new Error("Missing postId");
    if (!/^\d+$/.test(String(postIdRaw))) throw new Error("Invalid postId");

    const postId = Number(postIdRaw);
    if (!Number.isFinite(postId) || postId <= 0) throw new Error("Invalid postId");

    const post = await verseModel.getVersePost({ userId, postId });
    res.json({ ok: true, post });
  } catch (e) {
    console.error("getAestheticPost failed:", e);
    res.status(400).json({ ok: false, error: e.message || "get failed" });
  }
}

// like post, comment and retrive comments functions
export async function likeVersePost(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { postId } = req.params;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const payload = await verseModel.toggleLike({ postId, userId });
    // payload = { liked: boolean, like_count: number }

    return res.status(200).json({
      message: payload.liked ? "Post liked" : "Post unliked",
      payload,
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "likeVersePost.unhandled", req, err });
    return sendError(res, traceId, 500, "Failed to toggle like");
  }
}

export async function getVersePostComments(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { postId } = req.params;
    const verseType = req.query?.verseType; // frontend already sends it

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const comments = await verseModel.getInteractionsForPost({
      postId,
      scope: "verse",
      verseType, // optional but nice for validation
    });

    return res.json({ comments: comments || [], traceId });
  } catch (err) {
    logError({ traceId, where: "getVersePostComments.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}


export async function createVersePostComment(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { postId } = req.params;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const text = String(req.body?.text || "").trim();
    const parent_comment_id =
      req.body?.parent_comment_id == null ? null : String(req.body.parent_comment_id);

    if (!text) return res.status(400).json({ error: "Missing text", traceId });
    if (parent_comment_id !== null && !/^\d+$/.test(parent_comment_id)) {
      return res.status(400).json({ error: "Invalid parent_comment_id", traceId });
    }

    // Optional: enforce allowComments from metadata
    try {
      const raw = await verseModel.getVersePost({ userId, postId });
      const post = Array.isArray(raw) ? raw[0] : raw;

      let md = post?.metadata;
      if (typeof md === "string") {
        try { md = JSON.parse(md); } catch { md = {}; }
      }
      if (md?.allowComments === false) {
        return res.status(403).json({ error: "Comments disabled for this post", traceId });
      }
    } catch (_) {
      // if this check fails, don’t brick commenting. MVP life.
    }

    let item;
    try {
      const verseType = req.body?.verseType || req.query?.verseType || null;

      item = await verseModel.createInteraction({
        postId,
        userId,
        text,
        parent_comment_id: parent_comment_id === null ? null : parent_comment_id,
        scope: "verse",
        verseType,
      });
    } catch (err) {
      logError({
        traceId,
        where: "createVersePostComment.createInteraction",
        req,
        extra: { postId, userId },
        err,
      });
      return sendError(res, traceId, 500, "Failed to create comment");
    }

    return res.json({ comment: item, traceId });
  } catch (err) {
    logError({ traceId, where: "createVersePostComment.unhandled", req, err });
    return sendError(res, traceId, 500, "Internal server error");
  }
}

export async function viewVersePost(req, res) {
  const traceId = getTraceId(req, res);

  try {
    const userId = req.user?.id;
    const { postId } = req.params;

    if (!userId) return sendError(res, traceId, 401, "Unauthorized");
    if (!/^\d+$/.test(String(postId))) {
      return res.status(400).json({ error: "Invalid postId", traceId });
    }

    const payload = await verseModel.recordPostView({ postId, userId });
    // payload = { viewed: boolean, view_count: number }

    return res.json({
      ok: true,
      viewed: !!payload.viewed,
      viewCount: Number(payload.view_count || 0),
      traceId,
    });
  } catch (err) {
    logError({ traceId, where: "viewVersePost", req, err });
    return sendError(res, traceId, 500, "Failed to record view");
  }
}





