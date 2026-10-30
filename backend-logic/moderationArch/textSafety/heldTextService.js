/**
 * PS-SAFE-API-011, the hold tier (contract: docs/reports/platform-sweep-2026-10/
 * server/contracts/held-text-contract.json). A write whose text matches a
 * hold-tier term is not performed: the request is kept in public.held_texts
 * (migration 11), invisible to everyone but the sender, until a moderator
 * decides in the portal:
 *   - release: the original write is performed as the sender
 *     (heldTextRelease.js), through the route's own authority chain;
 *   - refuse: nothing is written.
 * Undecided after 14 days: expired (treated as refused). The sender is told
 * with a moderation_notice in the inbox. The text exists only while undecided;
 * the decision record is kept 1 year.
 */
import { createHash } from "node:crypto";
import { supabase } from "../../shared/db.js";
import { normalizeText } from "./textScreening.js";
import { logger } from "../../shared/logger.js";
import { RAW_BODY } from "../../middlewares/validate.js";

export const HELD_MESSAGE = "This message can't be sent until it's reviewed.";
export const GUIDELINES_PATH = "/community-guidelines";
/**
 * Set ONLY by heldTextRelease.js on its own synthetic request: the moderator
 * approved exactly this text (by digest) for exactly this surface. A plain
 * Symbol, not registered, so no request and no other module can produce it.
 */
export const HELD_TEXT_RELEASE = Symbol("rora.heldTextRelease");
export const RELEASE_CLAIM_STALE_MS = 10 * 60 * 1000;
export const DECISION_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
const UNDECIDED = ["held", "releasing"];
const DECIDED = ["released", "refused", "release_failed", "expired"];
const TABLE = "held_texts";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TARGET_ID = (value) => (value == null || value === "" ? null : String(value).slice(0, 120));

/** The place a held write belongs to, from the surface and the request (contract target types). */
export function heldTarget(surface, req) {
  const p = req.params || {}; const b = req.body || {};
  const edit = req.method !== "POST";
  switch (surface) {
    case "main_dm": return edit ? { type: "main_message", id: TARGET_ID(p.messageId) } : { type: "main_thread", id: TARGET_ID(b.threadId ?? b.thread_id) };
    case "verse_dm": return edit ? { type: "verse_dm_message", id: TARGET_ID(p.messageId) } : { type: "verse_dm_thread", id: TARGET_ID(b.threadId ?? b.conversationId ?? b.recipientUserId ?? p.operationId) };
    case "verse_chat": return { type: "verse_channel", id: TARGET_ID(b.channelId ?? b.channel_id ?? b.target?.channelId ?? b.target?.verseId) };
    case "main_comment": return { type: "post", id: TARGET_ID(p.postId) };
    case "verse_card_comment": return { type: "verse_card", id: TARGET_ID(p.verseId) };
    case "verse_comment": return { type: "verse_post", id: TARGET_ID(p.postId ?? p.id) };
    case "reader_comment": return { type: "reader_work", id: TARGET_ID(p.workId ?? p.postId ?? p.id) };
    case "showcase_comment": return { type: "showcase_work", id: TARGET_ID(p.workId ?? p.postId ?? p.id) };
    case "main_profile": return { type: "profile", id: TARGET_ID(req.user?.id) };
    case "verse_profile": return { type: "verse_profile", id: TARGET_ID(p.verseId ?? p.id ?? b.verseId) };
    default: return { type: null, id: null };
  }
}

/** The request's own operation key (Idempotency-Key header, route :operationId, or a body actionKey). */
export function operationKey(req) {
  const header = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "").trim();
  if (UUID.test(header)) return header.toLowerCase();
  if (UUID.test(String(req.params?.operationId || ""))) return String(req.params.operationId).toLowerCase();
  if (UUID.test(String(req.body?.actionKey || ""))) return String(req.body.actionKey).toLowerCase();
  return null;
}

/** A write can be held only when the request carries no uploaded file (attachments are not kept for review). */
export function holdable(req) {
  if (req.file) return false;
  if (Array.isArray(req.files)) return req.files.length === 0;
  if (req.files && typeof req.files === "object") return Object.values(req.files).every((v) => !v || (Array.isArray(v) && v.length === 0));
  return true;
}

export function textDigest(texts) {
  return createHash("sha256").update(JSON.stringify(texts.map((t) => normalizeText(t))), "utf8").digest("hex");
}

/**
 * Keep the write for review and answer with its held id. Receipt-first: a
 * retry with the same operation key returns the SAME held item. Throws on any
 * storage failure (the gate then refuses with 503: nothing is written).
 */
export async function holdRequest({ req, surface, texts, matched, versions }, { db = supabase } = {}) {
  const userId = Number(req.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw Object.assign(new Error("held_text_owner_required"), { code: "held_text_owner_required" });
  const target = heldTarget(surface, req);
  const key = operationKey(req);
  // Kept as sent, so the release replays the original request: the body
  // before validation replaced it (validate.js RAW_BODY), the path it was sent
  // to, and only the two headers a route reads for its own semantics.
  const routePath = String(req.route?.path || "");
  const baseUrl = String(req.baseUrl || "");
  const url = String(req.originalUrl || req.url || "").split("?")[0];
  const headers = {};
  const idempotency = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "").trim();
  if (UUID.test(idempotency)) headers["idempotency-key"] = idempotency;
  const client = String(req.get?.("X-Rora-Client") || req.headers?.["x-rora-client"] || "").trim();
  if (client && client.length <= 200) headers["x-rora-client"] = client;
  const row = {
    user_id: userId, surface, route_method: String(req.method || "POST").toUpperCase(),
    route_path: `${baseUrl}${routePath}`.slice(0, 200) || String(req.path || "/").slice(0, 200) || "/",
    kind: req.method === "POST" ? "create" : "edit",
    target_type: target.type, target_id: target.id, operation_key: key,
    request: { params: { ...(req.params || {}) }, body: (RAW_BODY in req ? req[RAW_BODY] : req.body) ?? null, text: texts.join("\n"),
      url, baseUrl, routePath, headers },
    text_digest: textDigest(texts), term_ids: [...matched], list_versions: [...versions], state: "held",
  };
  const { data, error } = await db.from(TABLE).insert(row).select("id, target_type, target_id").single();
  if (!error) return { heldId: data.id, target: { type: data.target_type, id: data.target_id } };
  if (String(error.code) === "23505" && key) {
    const { data: existing, error: readError } = await db.from(TABLE).select("id, target_type, target_id")
      .eq("user_id", userId).eq("surface", surface).eq("operation_key", key).maybeSingle();
    if (!readError && existing) return { heldId: existing.id, target: { type: existing.target_type, id: existing.target_id } };
  }
  throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
}

export function heldResponse(surface, held) {
  return { ok: true, code: "content_held", surface, held: true, heldId: held.heldId, target: held.target, message: HELD_MESSAGE, guidelinesPath: GUIDELINES_PATH };
}

/**
 * GET /rora/main/held-text: the caller's OWN items still undecided (at most 50,
 * newest first). A release in progress is still "held" from the sender's view.
 */
export async function listOwnHeldTexts({ userId, surface = null, targetType = null, targetId = null }, { db = supabase } = {}) {
  let query = db.from(TABLE).select("id, surface, target_type, target_id, kind, request, state, created_at")
    .eq("user_id", Number(userId)).in("state", UNDECIDED);
  if (surface) query = query.eq("surface", surface);
  if (targetType) query = query.eq("target_type", targetType);
  if (targetId) query = query.eq("target_id", String(targetId));
  const { data, error } = await query.order("created_at", { ascending: false }).limit(50);
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
  return (data || []).map((r) => ({ heldId: r.id, surface: r.surface, target: { type: r.target_type, id: r.target_id }, kind: r.kind,
    text: typeof r.request?.text === "string" ? r.request.text : "", state: "held", createdAt: r.created_at }));
}

/** The route handler for GET /rora/main/held-text (requireAuth and a rate limit run before it). */
export async function heldTextReadHandler(req, res, { db = supabase } = {}) {
  const shape = (v, re) => (v == null || v === "" ? null : (typeof v === "string" && re.test(v) ? v : undefined));
  const surface = shape(req.query?.surface, /^[a-z_]{1,40}$/);
  const targetType = shape(req.query?.targetType, /^[a-z_]{1,40}$/);
  const targetId = shape(req.query?.targetId, /^\S{1,120}$/);
  if ([surface, targetType, targetId].includes(undefined)) return res.status(400).json({ ok: false, code: "invalid_held_text_query" });
  res.set("Cache-Control", "no-store");
  try {
    return res.json({ ok: true, items: await listOwnHeldTexts({ userId: req.user.id, surface, targetType, targetId }, { db }) });
  } catch (err) {
    logger.error({ code: err?.code, context: "heldText.read" }, "Held texts unavailable");
    return res.status(503).json({ ok: false, code: "held_text_unavailable" });
  }
}

// ── Part 2: the moderator's decision, the sender's notice, expiry, retention ──

const iso = (ms) => new Date(ms).toISOString();
const detailCode = (value, fallback) => {
  const v = String(value || "").toLowerCase();
  return /^[a-z0-9_]{1,80}$/.test(v) ? v : fallback;
};
const failure = (code, status, extra = {}) => Object.assign(new Error(code), { code, status, ...extra });
const unavailable = (cause) => failure("held_text_unavailable", 503, { cause });
const DECIDED_COLUMNS = "id, user_id, surface, target_type, target_id, state, decision_detail, decided_at";
const CLAIM_COLUMNS = "id, user_id, surface, route_method, route_path, kind, target_type, target_id, operation_key, request, text_digest, state";

function decidedPatch(state, { actorId = null, detail, now }) {
  return { state, request: null, decided_at: iso(now), decided_by: actorId, decision_detail: detail,
    retain_until: iso(now + DECISION_RETENTION_MS), release_claimed_at: null, release_claimed_by: null };
}

async function currentState(db, heldId) {
  const { data, error } = await db.from(TABLE).select("id, state").eq("id", heldId).maybeSingle();
  if (error) throw unavailable(error);
  if (!data) throw failure("held_text_not_found", 404);
  return failure(data.state === "releasing" ? "held_text_release_in_progress" : "held_text_already_decided", 409);
}

/**
 * The portal queue: every undecided item, oldest first, with its text (the
 * moderator decides on the text; the privacy text says so). A release that
 * did not finish reads `releaseInDoubt`: the write may have happened, so only a
 * release (with the same operation id) may follow, never a refusal.
 */
export async function listHeldQueue({ limit = 50, now = Date.now() } = {}, { db = supabase } = {}) {
  const { data, error } = await db.from(TABLE)
    .select("id, user_id, surface, kind, target_type, target_id, request, term_ids, list_versions, state, created_at, expires_at, release_claimed_at")
    .in("state", UNDECIDED).order("created_at", { ascending: true }).limit(Math.min(Math.max(Number(limit) || 50, 1), 100));
  if (error) throw unavailable(error);
  return (data || []).map((r) => {
    const claimedAt = r.release_claimed_at ? Date.parse(r.release_claimed_at) : null;
    return {
      heldId: r.id, userId: r.user_id, surface: r.surface, kind: r.kind, target: { type: r.target_type, id: r.target_id },
      text: typeof r.request?.text === "string" ? r.request.text : "", termIds: r.term_ids || [], listVersions: r.list_versions || [],
      state: r.state, createdAt: r.created_at, expiresAt: r.expires_at,
      releaseRunning: r.state === "releasing" && claimedAt > now - RELEASE_CLAIM_STALE_MS,
      releaseInDoubt: r.state === "releasing" && claimedAt <= now - RELEASE_CLAIM_STALE_MS,
    };
  });
}

/** Refuse: nothing is written, the text is cleared, the sender is told. Only an item still held. */
export async function refuseHeldText({ heldId, actor, now = Date.now() }, { db = supabase, notify = notifySender } = {}) {
  if (!UUID.test(String(heldId || ""))) throw failure("held_text_not_found", 404);
  const { data, error } = await db.from(TABLE).update(decidedPatch("refused", { actorId: actor?.id ?? null, detail: "moderator_refused", now }))
    .eq("id", heldId).eq("state", "held").select(DECIDED_COLUMNS).maybeSingle();
  if (error) throw unavailable(error);
  if (!data) throw await currentState(db, heldId);
  return { heldId: data.id, state: data.state, detail: data.decision_detail, notice: await notify(data, { db }) };
}

/**
 * Release: claim the item (one release at a time; a claim older than 10
 * minutes is taken over), perform the original write as the sender
 * (`dispatch`, heldTextRelease.dispatchHeldRelease), then record the outcome:
 *   released        → state released;
 *   refused         → state release_failed (the route's own refusal; nothing written);
 *   retry (429/503) → back to held, nothing written: 503 held_text_release_retry;
 *   in doubt        → stays releasing: 409 held_text_release_in_doubt.
 * Every write after the claim is fenced on this claim, so a release that lost
 * its claim can never record an outcome.
 */
export async function releaseHeldText({ heldId, actor, now = Date.now() }, { db = supabase, dispatch, notify = notifySender } = {}) {
  if (!UUID.test(String(heldId || ""))) throw failure("held_text_not_found", 404);
  if (typeof dispatch !== "function") throw unavailable(new Error("release dispatcher missing"));
  const claimedAt = iso(now);
  const claim = { state: "releasing", release_claimed_at: claimedAt, release_claimed_by: actor?.id ?? null };
  let { data: row, error } = await db.from(TABLE).update(claim).eq("id", heldId).eq("state", "held").select(CLAIM_COLUMNS).maybeSingle();
  if (error) throw unavailable(error);
  if (!row) {
    ({ data: row, error } = await db.from(TABLE).update(claim).eq("id", heldId).eq("state", "releasing")
      .lt("release_claimed_at", iso(now - RELEASE_CLAIM_STALE_MS)).select(CLAIM_COLUMNS).maybeSingle());
    if (error) throw unavailable(error);
  }
  if (!row) throw await currentState(db, heldId);

  let outcome;
  try { outcome = await dispatch(row); }
  catch (err) {
    logger.error({ code: err?.code, heldId, context: "heldText.release" }, "Held-text release raised; outcome unknown");
    outcome = { kind: "in_doubt", code: "release_error" };
  }
  const fenced = (query) => query.eq("id", heldId).eq("state", "releasing").eq("release_claimed_at", claimedAt);
  if (outcome.kind === "released" || outcome.kind === "refused") {
    const state = outcome.kind === "released" ? "released" : "release_failed";
    const detail = outcome.kind === "released" ? "released" : detailCode(outcome.code, `http_${outcome.status}`);
    const { data, error: recordError } = await fenced(db.from(TABLE).update(decidedPatch(state, { actorId: actor?.id ?? null, detail, now: Date.now() })))
      .select(DECIDED_COLUMNS).maybeSingle();
    if (recordError || !data) {
      // The write's outcome is known but not recorded: the claim stays, so the
      // queue shows the item in doubt, and a later release answers from the
      // receipt (reliable routes) or repeats an idempotent edit.
      logger.error({ code: recordError?.code, heldId, state, context: "heldText.release" }, "Held-text release outcome could not be recorded");
      throw failure("held_text_outcome_unrecorded", 503, { outcome: state, detail });
    }
    return { heldId, state, detail, status: outcome.status, notice: await notify(data, { db }) };
  }
  if (outcome.kind === "retry") {
    const { error: backError } = await fenced(db.from(TABLE).update({ state: "held", release_claimed_at: null, release_claimed_by: null })).select("id").maybeSingle();
    if (backError) logger.error({ code: backError.code, heldId, context: "heldText.release" }, "Held-text claim not returned; it is taken over after its stale window");
    throw failure("held_text_release_retry", 503, { detail: detailCode(outcome.code, `http_${outcome.status}`) });
  }
  throw failure("held_text_release_in_doubt", 409, { detail: detailCode(outcome.code, "release_in_doubt") });
}

const NOTICE_RELEASED = "Your message was reviewed and sent.";
const NOTICE_REFUSED = "This message can't be sent. It doesn't meet the community guidelines.";
const NOTICE_REASON = { released: "released", refused: "moderator", release_failed: "release_failed", expired: "expired" };

/**
 * The sender's notice for a decided item: an inbox moderation_notice, once
 * (idempotency key per item and outcome), then notified_at. A notice that
 * cannot be written answers "pending" and the maintenance job sends it.
 */
export async function notifySender(row, { db = supabase, createEvent = null } = {}) {
  const released = row.state === "released";
  try {
    const create = createEvent || (await import("../../roraArch/models/inboxModel.js")).createInboxEvent;
    await create({
      userId: Number(row.user_id), actorId: null, eventType: "moderation_notice", status: "unread",
      message: released ? NOTICE_RELEASED : NOTICE_REFUSED,
      targetType: "held_text", targetId: row.id,
      navTarget: released && row.target_type && row.target_id ? { route: row.target_type, id: row.target_id } : {},
      actorUsername: "Rora Moderation", actorPfp: null, actorDisplayName: "Rora Moderation",
      actionPayload: { kind: released ? "held_text_released" : "held_text_refused", heldId: row.id, surface: row.surface,
        target: { type: row.target_type, id: row.target_id }, reason: NOTICE_REASON[row.state] || "refused",
        guidelinesPath: released ? null : GUIDELINES_PATH },
      idempotencyKey: `held_text_${row.id}_${row.state}`,
      bodyPreview: released ? NOTICE_RELEASED : NOTICE_REFUSED,
      focusTarget: null,
    });
  } catch (err) {
    logger.error({ code: err?.code, heldId: row.id, context: "heldText.notify" }, "Held-text notice not written; the maintenance job sends it");
    return "pending";
  }
  const { error } = await db.from(TABLE).update({ notified_at: new Date().toISOString() }).eq("id", row.id).is("notified_at", null);
  if (error) {
    logger.error({ code: error.code, heldId: row.id, context: "heldText.notify" }, "Held-text notice written but not marked; the job re-sends it idempotently");
    return "pending";
  }
  return "sent";
}

/**
 * essential.held_texts: (1) an item undecided past its 14 days expires
 * (treated as refused; the text is cleared; the sender is told); (2) a notice
 * that failed is sent again; (3) decision records past their year are
 * deleted. A release in doubt is never expired (only a moderator decides it).
 * No counts out; any failure fails the run (after trying the rest).
 */
export async function runHeldTextMaintenance({ now = Date.now(), batch = 100 } = {}, { db = supabase, notify = notifySender } = {}) {
  let pending = false;
  const { data: due, error } = await db.from(TABLE).select("id").eq("state", "held").lt("expires_at", iso(now))
    .order("expires_at", { ascending: true }).limit(batch);
  if (error) throw failure("held_text_maintenance_unreadable", 503);
  for (const { id } of due || []) {
    const { data, error: expireError } = await db.from(TABLE).update(decidedPatch("expired", { detail: "expired_after_14_days", now }))
      .eq("id", id).eq("state", "held").select(DECIDED_COLUMNS).maybeSingle();
    if (expireError) { pending = true; continue; }
    if (data && (await notify(data, { db })) !== "sent") pending = true;
  }
  const { data: unsent, error: unsentError } = await db.from(TABLE).select(DECIDED_COLUMNS).is("notified_at", null).in("state", DECIDED)
    .order("decided_at", { ascending: true }).limit(batch);
  if (unsentError) pending = true;
  for (const row of unsent || []) if ((await notify(row, { db })) !== "sent") pending = true;
  const { error: purgeError } = await db.from(TABLE).delete().lt("retain_until", iso(now));
  if (purgeError) pending = true;
  if (pending) throw failure("held_text_maintenance_pending", 503);
  return {};
}
