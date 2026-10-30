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
import { supabase } from "../../shared/db.js";
import { verifierDigest, parseVerifier, constantTimeEqual } from "../../shared/protectedData.js";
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
const DECIDED = ["released", "refused", "release_failed", "expired", "withdrawn"];
const TABLE = "held_texts";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TARGET_ID = (value) => (value == null || value === "" ? null : String(value).slice(0, 120));
const ID = TARGET_ID;

// ── The route table (the iMac's review of fc6c3cf7, H2/H3) ────────────────
//
// Every gated route, by its own surface, method and router path (32 on the
// real routers; heldTextRoutes.test.mjs proves the table covers them all):
//   target  — the place the held write belongs to, with the identity the
//             write acts on (an edit names the edited message or comment, a
//             create names the thread, post, work, channel or profile);
//   context — the identities a client needs to put the pending text back on
//             the right screen and a release needs to rebuild the request
//             (Verse id or predefined type, thread, post, work, comment, ...);
//   holdable — null, or why this request cannot be held (it is then refused);
//   stored  — the body the held write keeps (default: the body as sent).
// A gated route missing from the table is never held (refused instead).

/** The Verse a request addresses, picked as verseRuntimeContext does (params, query, body, meta). */
export function verseContextOf(req) {
  const p = req.params || {}, q = req.query || {}, b = req.body || {};
  const m = b.meta && typeof b.meta === "object" ? b.meta : {};
  const pick = (...values) => values.find((v) => v != null && v !== "");
  const verseType = pick(p.verseType, q.verseType, b.verseType, m.verseType);
  return { verseType: verseType == null ? null : String(verseType).trim().toLowerCase().slice(0, 50) || null, verseId: ID(pick(p.verseId, p.id, q.verseId, b.verseId, m.verseId)) };
}
/** A Verse profile is the Verse's own id, or its predefined type for a predefined Verse. */
const verseProfileId = (req) => { const c = verseContextOf(req); return c.verseId ?? (c.verseType ? `predefined:${c.verseType}` : null); };
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ""));
const p_ = (req) => req.params || {};
const b_ = (req) => req.body || {};

const mainCommentCreate = { target: (r) => ({ type: "post", id: ID(p_(r).postId) }), context: (r) => compact({ postId: ID(p_(r).postId), parentCommentId: ID(b_(r).parentCommentId ?? b_(r).parent_comment_id) }) };
const mainCommentEdit = { target: (r) => ({ type: "main_comment", id: ID(p_(r).commentId) }), context: (r) => compact({ postId: ID(p_(r).postId), commentId: ID(p_(r).commentId) }) };
const cardCreate = { target: (r) => ({ type: "verse_card", id: ID(p_(r).verseId) }), context: (r) => compact({ verseId: ID(p_(r).verseId), parentCommentId: ID(b_(r).parentCommentId) }) };
const cardEdit = { target: (r) => ({ type: "verse_card_comment", id: ID(p_(r).commentId) }), context: (r) => compact({ verseId: ID(p_(r).verseId), commentId: ID(p_(r).commentId) }) };
const mainDmSend = { target: (r) => ({ type: "main_thread", id: ID(b_(r).threadId) }), context: (r) => compact({ threadId: ID(b_(r).threadId), replyToMessageId: ID(b_(r).replyToMessageId) }) };
const lookInto = (staged) => ({ target: (r) => ({ type: "verse_dm_thread", id: ID(b_(r).threadId) }),
  context: (r) => compact({ verseKey: ID(b_(r).verseKey), verseId: ID(b_(r).verseId), threadId: ID(b_(r).threadId), replyToMessageId: ID(b_(r).replyToMessageId), operationId: staged ? ID(p_(r).operationId) : null }) });
const workCreate = (type) => ({ target: (r) => ({ type, id: ID(p_(r).workId) }), context: (r) => compact({ verseId: ID(p_(r).id), workId: ID(p_(r).workId), parentCommentId: ID(b_(r).parentCommentId) }) });
const workEdit = (type) => ({ target: (r) => ({ type, id: ID(p_(r).commentId) }), context: (r) => compact({ verseId: ID(p_(r).id), workId: ID(p_(r).workId), commentId: ID(p_(r).commentId) }) });
const verseCtx = (r) => compact(verseContextOf(r));
const chatLane = (r) => compact({ channelKey: ID(b_(r).channelKey), roomId: ID(b_(r).room_id), channelId: ID(b_(r).channel_id) });
const verseProfile = { target: (r) => ({ type: "verse_profile", id: verseProfileId(r) }), context: verseCtx };
const PROFILE_TEXT_KEYS = ["displayName", "username", "bio", "links"];

export const HELD_ROUTES = Object.freeze({
  "main_profile POST /updateProfile": { target: (r) => ({ type: "profile", id: ID(r.user?.id) }), context: () => ({}),
    // The profile form always resends the image URLs; a held save keeps only
    // the bio (and the user block the handler needs), so a later release can
    // never put back older images. An uploaded file is never held.
    stored: (body) => compact({ user: body?.user, bio: body?.bio }) },
  "main_comment POST /content/:postId/interaction": mainCommentCreate,
  "main_comment POST /posts/:postId/interaction": mainCommentCreate,
  "main_comment POST /feed/posts/:postId/interaction": mainCommentCreate,
  "main_comment PATCH /content/:postId/interactions/:commentId": mainCommentEdit,
  "main_comment PATCH /posts/:postId/interactions/:commentId": mainCommentEdit,
  "main_comment PATCH /feed/posts/:postId/interactions/:commentId": mainCommentEdit,
  "verse_card_comment POST /profile/verses/:verseId/comments": cardCreate,
  "verse_card_comment PATCH /profile/verses/:verseId/comments/:commentId": cardEdit,
  "verse_card_comment POST /verses/:verseId/comments": cardCreate,
  "verse_card_comment PATCH /verses/:verseId/comments/:commentId": cardEdit,
  "main_dm POST /messages/send-staged": mainDmSend,
  "main_dm POST /messages/send": mainDmSend,
  "main_dm PATCH /messages/:messageId": { target: (r) => ({ type: "main_message", id: ID(p_(r).messageId) }), context: (r) => compact({ messageId: ID(p_(r).messageId) }) },
  "verse_dm POST /messages/look-into/operations/:operationId/send": lookInto(true),
  "verse_dm POST /messages/look-into/send": lookInto(false),
  "verse_dm POST /messages/verse-reply": { target: (r) => ({ type: "verse_dm_thread", id: ID(b_(r).threadId) }), context: (r) => compact({ verseKey: ID(b_(r).verseKey), threadId: ID(b_(r).threadId) }) },
  "reader_comment POST /:id/reader/works/:workId/discussion": workCreate("reader_work"),
  "reader_comment PATCH /:id/reader/works/:workId/discussion/:commentId": workEdit("reader_comment"),
  "verse_profile PATCH /:id/reader/profiles/me": { target: (r) => ({ type: "verse_profile", id: ID(p_(r).id) }), context: (r) => compact({ verseId: ID(p_(r).id) }) },
  "showcase_comment POST /:id/showcase/works/:workId/discussion": workCreate("showcase_work"),
  "showcase_comment PATCH /:id/showcase/works/:workId/discussion/:commentId": workEdit("showcase_comment"),
  "verse_chat POST /:id/channel-hub/messages/send": { target: (r) => ({ type: "verse_channel", id: ID(b_(r).target?.channelId) }),
    context: (r) => compact({ verseId: ID(b_(r).target?.verseId ?? p_(r).id), roomId: ID(b_(r).target?.roomId), channelId: ID(b_(r).target?.channelId), replyToMessageId: ID(b_(r).replyToMessageId) }) },
  "verse_dm POST /dm/message": { target: (r) => ({ type: "verse_dm_thread", id: ID(b_(r).threadId) }), context: (r) => compact({ ...verseCtx(r), threadId: ID(b_(r).threadId), replyToMessageId: ID(b_(r).replyToMessageId) }) },
  "verse_dm PATCH /dm/messages/:messageId": { target: (r) => ({ type: "verse_dm_message", id: ID(p_(r).messageId) }), context: (r) => compact({ ...verseCtx(r), threadId: ID(b_(r).threadId), messageId: ID(p_(r).messageId) }) },
  "verse_chat POST /chat/send": { target: (r) => ({ type: "verse_channel", id: ID(b_(r).channel_id ?? b_(r).channelKey) }), context: (r) => compact({ ...verseCtx(r), ...chatLane(r), replyToId: ID(b_(r).replyToId) }) },
  "verse_chat PATCH /chat/messages/:messageId": { target: (r) => ({ type: "verse_chat_message", id: ID(p_(r).messageId) }), context: (r) => compact({ ...verseCtx(r), ...chatLane(r), messageId: ID(p_(r).messageId) }) },
  "verse_comment POST /posts/:postId/comments": { target: (r) => ({ type: "verse_post", id: ID(p_(r).postId) }), context: (r) => compact({ ...verseCtx(r), postId: ID(p_(r).postId), parentCommentId: ID(b_(r).parent_comment_id) }) },
  "verse_comment PATCH /posts/:postId/comments/:commentId": { target: (r) => ({ type: "verse_comment", id: ID(p_(r).commentId) }), context: (r) => compact({ ...verseCtx(r), postId: ID(p_(r).postId), commentId: ID(p_(r).commentId) }) },
  // A settings patch is held only when it changes nothing but profile text:
  // deferring other settings would apply them late, over newer ones.
  "verse_profile PATCH /settings": { ...verseProfile,
    holdable: (r) => { const patch = b_(r).patch; const keys = patch && typeof patch === "object" ? Object.keys(patch) : [];
      const profile = patch?.profile;
      return keys.length === 1 && keys[0] === "profile" && profile && typeof profile === "object" && Object.keys(profile).every((k) => PROFILE_TEXT_KEYS.includes(k)) ? null : "hold_with_other_changes"; } },
  // A full replacement cannot be deferred safely: it is refused, never held.
  "verse_profile PUT /settings": { ...verseProfile, holdable: () => "hold_full_replace" },
  "verse_profile POST /settings/path": { ...verseProfile, context: (r) => compact({ ...verseCtx(r), path: ID(b_(r).path) }) },
});

/** The table entry for this request, or null (never held). */
export function heldRoute(surface, req) {
  return HELD_ROUTES[`${surface} ${String(req.method || "POST").toUpperCase()} ${String(req.route?.path || "")}`] || null;
}

/** The place a held write belongs to. */
export function heldTarget(surface, req) {
  const route = heldRoute(surface, req);
  if (route) { const t = route.target(req); return { type: t.type, id: t.id ?? null }; }
  // Outside a mounted route (direct callers): the surface's place.
  if (surface === "verse_profile") return { type: "verse_profile", id: verseProfileId(req) };
  if (surface === "main_profile") return { type: "profile", id: ID(req.user?.id) };
  return { type: null, id: null };
}

/** The identities a client and a release need (see HELD_ROUTES). */
export function heldContext(surface, req) {
  const route = heldRoute(surface, req);
  return route ? route.context(req) : {};
}

/** Body fields that carry media: a held write keeps text only, so these are never held. */
export const MEDIA_BODY_FIELDS = Object.freeze(["stagedAttachments", "attachments", "gif", "mediaUrl", "media"]);
const present = (v) => (Array.isArray(v) ? v.length > 0 : v != null && v !== "" && !(typeof v === "object" && !Object.keys(v).length));

/**
 * Why this request cannot be held (null when it can). Media in any supported
 * form (uploaded files, staged uploads declared in the body, attachments, a
 * GIF, a media URL) is never held: the hold keeps text only and the draft must
 * keep its media, so the request is refused instead and nothing is stored.
 */
export function holdBlocker(surface, req) {
  if (req.file) return "hold_with_attachments";
  if (Array.isArray(req.files) ? req.files.length : (req.files && typeof req.files === "object" && Object.values(req.files).some((v) => Array.isArray(v) ? v.length : v))) return "hold_with_attachments";
  for (const body of [req.body, RAW_BODY in req ? req[RAW_BODY] : null]) {
    if (body && typeof body === "object" && MEDIA_BODY_FIELDS.some((f) => present(body[f]))) return "hold_with_attachments";
  }
  const route = heldRoute(surface, req);
  if (!route) return "hold_route_unmapped";
  return route.holdable ? route.holdable(req) : null;
}
/** Back-compatible boolean. */
export function holdable(req, surface = null) {
  return surface ? holdBlocker(surface, req) === null : holdBlocker("__any__", req) === "hold_route_unmapped";
}

// ── Operation identity (H1) ────────────────────────────────────────────────
//
// A held write belongs to the SAME operation namespace as the write it stands
// for, so one operation id has one outcome:
//   client_operation:<kind>  — the Idempotency-Key routes (client_operation_receipts kinds);
//   verse_dm_operation       — the staged Look Into send (:operationId);
//   channel_hub:<verseId>    — the Channel Hub reliable send (body actionKey, per Verse);
//   route:<surface> <METHOD> <path> — a route without a receipt that still sent an Idempotency-Key.
// The request is bound by a keyed fingerprint (the reliable layer's verifier,
// so private draft text is not exposed to a dictionary attack) over the
// canonical surface, method, route, params, body and allowed query context.

/** The query fields a gated route's runtime context reads (verseRuntimeContext); nothing else is kept. */
export const HELD_QUERY_FIELDS = Object.freeze(["verseType", "verseId"]);
export function heldQuery(req) {
  const q = req.query || {};
  return compact(Object.fromEntries(HELD_QUERY_FIELDS.map((k) => [k, typeof q[k] === "string" ? q[k].slice(0, 80) : null])));
}

export function heldOperation(req, surface, receiptName = null) {
  const header = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "").trim();
  const name = String(receiptName || "");
  if (name.startsWith("client_operation_receipts:")) return UUID.test(header) ? { scope: `client_operation:${name.slice(26)}`, key: header.toLowerCase() } : null;
  if (name === "verse_dm_operation_receipts") { const k = String(req.params?.operationId || ""); return UUID.test(k) ? { scope: "verse_dm_operation", key: k.toLowerCase() } : null; }
  if (name === "channel_hub_send_receipts") {
    const k = String(req.body?.actionKey || ""), verseId = ID(req.body?.target?.verseId);
    return UUID.test(k) && verseId ? { scope: `channel_hub:${verseId}`, key: k.toLowerCase() } : null;
  }
  return UUID.test(header) ? { scope: `route:${surface} ${String(req.method || "POST").toUpperCase()} ${String(req.route?.path || req.path || "")}`.slice(0, 160), key: header.toLowerCase() } : null;
}

/** Back-compatible: the request's own operation key. */
export function operationKey(req) {
  const header = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "").trim();
  if (UUID.test(header)) return header.toLowerCase();
  if (UUID.test(String(req.params?.operationId || ""))) return String(req.params.operationId).toLowerCase();
  if (UUID.test(String(req.body?.actionKey || ""))) return String(req.body.actionKey).toLowerCase();
  return null;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])]));
  return value;
}
const fingerprintContext = (userId, op) => `${Number(userId)}:${op ? `${op.scope}:${op.key}` : "unkeyed"}`.slice(0, 256);
function fingerprintSecret(req, surface, op) {
  return JSON.stringify(canonical({ scope: op?.scope ?? null, surface, method: String(req.method || "POST").toUpperCase(), route: String(req.route?.path || ""),
    params: req.params || {}, body: req.body ?? null, query: heldQuery(req) }));
}
/** The keyed request fingerprint (held_texts.request_hash). */
export function requestFingerprint(req, surface, op, { kid = null } = {}) {
  return verifierDigest({ purpose: "held-operation", context: fingerprintContext(req.user?.id, op), secret: fingerprintSecret(req, surface, op), kid });
}
function sameFingerprint(stored, req, surface, op) {
  const kid = parseVerifier(stored)?.kid;
  if (!kid) return false;
  return constantTimeEqual(stored, requestFingerprint(req, surface, op, { kid }));
}

/** The keyed digest of the held text (held_texts.text_digest): the release admits exactly this text. */
export function textDigest(texts, { userId, surface, kid = null } = {}) {
  return verifierDigest({ purpose: "held-text", context: `${Number(userId)}:${surface}`, secret: JSON.stringify(texts.map((t) => normalizeText(t))), kid });
}
export function textDigestMatches(stored, texts, { userId, surface }) {
  const kid = parseVerifier(stored)?.kid;
  return Boolean(kid) && constantTimeEqual(stored, textDigest(texts, { userId, surface, kid }));
}

const HELD_ID_COLUMNS = "id, state, request_hash, target_type, target_id, surface, request";
/** maybeSingle() yields one row object or nothing; anything else is no record. */
const oneRow = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : null);
function heldBody(surface, row) {
  return { heldId: row.id, target: { type: row.target_type, id: row.target_id }, context: row.request?.context || {},
    heldFields: row.request?.fields?.held || [], notApplied: row.request?.fields?.notApplied || [] };
}

/**
 * Which fields the held write holds, and which fields of the same request it
 * will never apply (a profile save's image URL fields). `gateFields` are the
 * gate's field paths; a function field (a settings path write) is named by the
 * path it writes.
 */
function fieldPaths(body, gateFields) {
  const at = (path) => path.split(".").reduce((n, k) => (n && typeof n === "object" ? n[k] : undefined), body);
  const held = [];
  for (const f of gateFields || []) {
    if (typeof f === "function") { if ((f(body) || []).some((t) => typeof t === "string" && t.trim())) held.push(String(body?.path || "value").slice(0, 120)); continue; }
    const v = at(f);
    if ((typeof v === "string" && v.trim()) || (Array.isArray(v) && v.length)) held.push(f);
  }
  return held;
}

/**
 * Status-first resolution of an operation that was held (H1). Runs BEFORE any
 * screening or write, after the normal receipt check. Returns the response to
 * send, or null when this operation was never held:
 *   a different request under the same operation → 409 idempotency_conflict;
 *   held, or a release running             → 202 content_held (the same held id);
 *   released                                → 200 held_text_released (committed);
 *   refused, release failed, expired        → 422 content_refused (final).
 * Throws when the record cannot be read (the gate then refuses with 503).
 */
export async function resolveHeldOperation({ req, surface, op }, { db = supabase } = {}) {
  if (!op) return null;
  const { data, error } = await db.from(TABLE).select(HELD_ID_COLUMNS)
    .eq("user_id", Number(req.user?.id)).eq("operation_scope", op.scope).eq("operation_key", op.key).maybeSingle();
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
  const row = oneRow(data);
  if (!row) return null;
  if (!sameFingerprint(row.request_hash, req, surface, op)) {
    return { status: 409, body: { ok: false, code: "idempotency_conflict", heldId: row.id,
      message: "This retry differs from the original submission. Recover the original before sending again." } };
  }
  if (UNDECIDED.includes(row.state)) return { status: 202, body: heldResponse(surface, heldBody(surface, row)) };
  if (row.state === "released") return { status: 200, body: { ok: true, code: "held_text_released", surface, held: false, committed: true, state: "released", ...heldBody(surface, row) } };
  if (row.state === "withdrawn") return { status: 404, body: { ok: false, code: "operation_cancelled", surface, held: false, state: "cancelled", ...heldBody(surface, row) } };
  return { status: 422, body: { ok: false, code: "content_refused", surface, held: false, state: row.state, ...heldBody(surface, row), error: "This message can't be sent", guidelinesPath: GUIDELINES_PATH } };
}

/**
 * Keep the write for review. Receipt-first in the operation's namespace: a
 * concurrent hold of the same operation resolves to that record (the same
 * held id for the same request, a conflict for a different one). Throws on any
 * storage failure (the gate then refuses with 503: nothing is written).
 */
export async function holdRequest({ req, surface, texts, matched, versions, receiptName = null, fields = [] }, { db = supabase } = {}) {
  const userId = Number(req.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw Object.assign(new Error("held_text_owner_required"), { code: "held_text_owner_required" });
  const route = heldRoute(surface, req);
  const target = heldTarget(surface, req);
  const context = heldContext(surface, req);
  const op = heldOperation(req, surface, receiptName);
  // Kept as sent, so the release replays the original request: the body
  // before validation replaced it (validate.js RAW_BODY), reduced by the route
  // when only its text is held; the path it was sent to; the query context the
  // runtime reads; and only the two headers a route reads for its own semantics.
  const routePath = String(req.route?.path || "");
  const baseUrl = String(req.baseUrl || "");
  const url = String(req.originalUrl || req.url || "").split("?")[0];
  const headers = {};
  const idempotency = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "").trim();
  if (UUID.test(idempotency)) headers["idempotency-key"] = idempotency;
  const client = String(req.get?.("X-Rora-Client") || req.headers?.["x-rora-client"] || "").trim();
  if (client && client.length <= 200) headers["x-rora-client"] = client;
  const sent = (RAW_BODY in req ? req[RAW_BODY] : req.body) ?? null;
  const stored = route?.stored ? route.stored(sent) : sent;
  const notApplied = sent && typeof sent === "object" && stored && typeof stored === "object"
    ? Object.keys(sent).filter((k) => !(k in stored) && present(sent[k])) : [];
  const heldFields = { held: fieldPaths(req.body, fields), notApplied };
  const row = {
    user_id: userId, surface, route_method: String(req.method || "POST").toUpperCase(),
    route_path: `${baseUrl}${routePath}`.slice(0, 200) || String(req.path || "/").slice(0, 200) || "/",
    kind: req.method === "POST" ? "create" : "edit",
    target_type: target.type, target_id: target.id,
    operation_scope: op?.scope ?? `route:${surface} ${String(req.method || "POST").toUpperCase()} ${routePath}`.slice(0, 160),
    operation_key: op?.key ?? null,
    request_hash: requestFingerprint(req, surface, op),
    request: { params: { ...(req.params || {}) }, body: stored, query: heldQuery(req), context, fields: heldFields,
      text: texts.join("\n"), url, baseUrl, routePath, headers },
    text_digest: textDigest(texts, { userId, surface }), term_ids: [...matched], list_versions: [...versions], state: "held",
  };
  const { data, error } = await db.from(TABLE).insert(row).select("id, target_type, target_id").single();
  if (!error) return { heldId: data.id, target: { type: data.target_type, id: data.target_id }, context, fields: heldFields, operationId: op?.key ?? null, created: true };
  if (String(error.code) === "23505" && op) {
    const resolved = await resolveHeldOperation({ req, surface, op }, { db });
    if (resolved) return { resolved };
  }
  throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
}

/**
 * A normal write of the same operation committed while this request was being
 * held (the reliable route's receipt now exists): the held copy can never be
 * sent. It is closed as release_failed / operation_committed, with no notice
 * (the sender's request is answered from the committed receipt instead).
 */
export async function supersedeHeld({ heldId }, { db = supabase, now = Date.now() } = {}) {
  const at = new Date(now).toISOString();
  const { error } = await db.from(TABLE).update({ state: "release_failed", request: null, decided_at: at, decided_by: null,
    decision_detail: "operation_committed", retain_until: new Date(now + DECISION_RETENTION_MS).toISOString(),
    release_claimed_at: null, release_claimed_by: null, notified_at: at }).eq("id", heldId).eq("state", "held");
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
}

export function heldResponse(surface, held) {
  return { ok: true, code: "content_held", surface, held: true, heldId: held.heldId, target: held.target, context: held.context || {},
    heldFields: held.fields?.held || [], notApplied: held.fields?.notApplied || [], message: HELD_MESSAGE, guidelinesPath: GUIDELINES_PATH };
}

/**
 * GET /rora/main/held-text: the caller's OWN items still undecided (at most 50,
 * newest first). A release in progress is still "held" from the sender's view.
 */
export async function listOwnHeldTexts({ userId, surface = null, targetType = null, targetId = null, operationId = null }, { db = supabase } = {}) {
  let query = db.from(TABLE).select("id, surface, target_type, target_id, kind, operation_key, request, state, created_at, expires_at")
    .eq("user_id", Number(userId)).in("state", UNDECIDED);
  if (surface) query = query.eq("surface", surface);
  if (targetType) query = query.eq("target_type", targetType);
  if (targetId) query = query.eq("target_id", String(targetId));
  if (operationId) query = query.eq("operation_key", String(operationId).toLowerCase());
  const { data, error } = await query.order("created_at", { ascending: false }).limit(50);
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
  return (data || []).map((r) => ({ ...ownItem(r), text: typeof r.request?.text === "string" ? r.request.text : "", state: "held" }));
}

/** The sender's view of one held record: identity and state; the text only while undecided. */
function ownItem(r) {
  return { heldId: r.id, surface: r.surface, kind: r.kind, operationId: r.operation_key ?? null,
    target: { type: r.target_type, id: r.target_id }, context: r.request?.context || {},
    heldFields: r.request?.fields?.held || [], notApplied: r.request?.fields?.notApplied || [],
    createdAt: r.created_at, expiresAt: r.expires_at ?? null };
}
const OWN_COLUMNS = "id, surface, target_type, target_id, kind, operation_key, request, state, created_at, expires_at, decided_at, decision_detail";
/** The sender-visible state: a release in progress is still held; a withdrawal reads cancelled. */
const senderState = (state) => (state === "releasing" ? "held" : state === "withdrawn" ? "cancelled" : state);

/** GET /rora/main/held-text/:heldId — the caller's own record, any state (404 for anyone else's). */
export async function getOwnHeldText({ userId, heldId }, { db = supabase } = {}) {
  if (!UUID.test(String(heldId || ""))) return null;
  const { data: found, error } = await db.from(TABLE).select(OWN_COLUMNS).eq("id", heldId).eq("user_id", Number(userId)).maybeSingle();
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
  const data = oneRow(found);
  if (!data) return null;
  const undecided = UNDECIDED.includes(data.state);
  return { ...ownItem(data), state: senderState(data.state), text: undecided && typeof data.request?.text === "string" ? data.request.text : null,
    decidedAt: data.decided_at ?? null, reason: data.state === "release_failed" ? (data.decision_detail ?? null) : null };
}

/**
 * The sender withdraws a held write before review (POST /rora/main/held-text/
 * :heldId/withdraw, and the cancel of a held reliable operation): nothing is
 * written, the text is cleared, no notice is sent (the sender asked). Only an
 * item still held: a release in progress cannot be withdrawn (409), and a
 * decided item answers its state (409).
 */
export async function withdrawHeldText({ userId, heldId, now = Date.now() }, { db = supabase } = {}) {
  if (!UUID.test(String(heldId || ""))) throw Object.assign(new Error("held_text_not_found"), { code: "held_text_not_found", status: 404 });
  const at = new Date(now).toISOString();
  const { data, error } = await db.from(TABLE).update({ state: "withdrawn", request: null, decided_at: at, decided_by: null,
    decision_detail: "sender_withdrawn", retain_until: new Date(now + DECISION_RETENTION_MS).toISOString(),
    release_claimed_at: null, release_claimed_by: null, notified_at: at })
    .eq("id", heldId).eq("user_id", Number(userId)).eq("state", "held").select("id, surface, operation_scope, operation_key").maybeSingle();
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", status: 503, cause: error });
  if (data) return { heldId: data.id, state: "cancelled", scope: data.operation_scope, operationId: data.operation_key };
  const current = await getOwnHeldText({ userId, heldId }, { db });
  if (!current) throw Object.assign(new Error("held_text_not_found"), { code: "held_text_not_found", status: 404 });
  throw Object.assign(new Error(current.state === "held" ? "held_text_release_in_progress" : "held_text_already_decided"),
    { code: current.state === "held" ? "held_text_release_in_progress" : "held_text_already_decided", status: 409, state: current.state });
}

/**
 * GET /rora/main/actions/:kind/:operationId when the operation has no
 * committed receipt: the held record of that operation, answered exactly as a
 * retry of the same request is (resolveHeldOperation), without payload
 * comparison. null when the operation was never held.
 */
export async function heldOperationStatus({ userId, kind, operationId }, { db = supabase } = {}) {
  const { data: found, error } = await db.from(TABLE).select(OWN_COLUMNS).eq("user_id", Number(userId))
    .eq("operation_scope", `client_operation:${kind}`).eq("operation_key", String(operationId).toLowerCase()).maybeSingle();
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
  const data = oneRow(found);
  if (!data) return null;
  const item = { operationId: data.operation_key, ...ownItem(data), state: senderState(data.state) };
  if (UNDECIDED.includes(data.state)) return { status: 202, body: { ...item, code: "content_held", held: true } };
  if (data.state === "withdrawn") return { status: 404, body: { ...item, code: "operation_cancelled", held: false } };
  if (data.state === "released") return { status: 410, body: { ...item, code: "operation_committed_unavailable", committed: true, held: false } };
  return { status: 422, body: { ...item, code: "content_refused", held: false, error: "This message can't be sent", guidelinesPath: GUIDELINES_PATH } };
}

/**
 * POST /rora/main/actions/:kind/:operationId/cancel for an operation that was
 * held: withdraw it (any kind; nothing was written). null when it was never
 * held (the ordinary cancel rules apply). For main_message the caller then
 * also tombstones the operation, so a later write of it can never commit.
 */
export async function cancelHeldOperation({ userId, kind, operationId }, { db = supabase } = {}) {
  const status = await heldOperationStatus({ userId, kind, operationId }, { db });
  if (!status) return null;
  if (status.status !== 202) return status;
  try {
    const out = await withdrawHeldText({ userId, heldId: status.body.heldId }, { db });
    return { status: 200, body: { state: "cancelled", held: false, heldId: out.heldId, operationId: out.operationId }, withdrawn: true };
  } catch (err) {
    if (err?.status === 409) return { status: 409, body: { code: err.code, state: err.state, heldId: status.body.heldId } };
    throw err;
  }
}

/** The route handler for GET /rora/main/held-text (requireAuth and a rate limit run before it). */
export async function heldTextReadHandler(req, res, { db = supabase } = {}) {
  const shape = (v, re) => (v == null || v === "" ? null : (typeof v === "string" && re.test(v) ? v : undefined));
  const surface = shape(req.query?.surface, /^[a-z_]{1,40}$/);
  const targetType = shape(req.query?.targetType, /^[a-z_]{1,40}$/);
  const targetId = shape(req.query?.targetId, /^\S{1,120}$/);
  const operationId = shape(req.query?.operationId, UUID);
  if ([surface, targetType, targetId, operationId].includes(undefined)) return res.status(400).json({ ok: false, code: "invalid_held_text_query" });
  res.set("Cache-Control", "no-store");
  try {
    return res.json({ ok: true, items: await listOwnHeldTexts({ userId: req.user.id, surface, targetType, targetId, operationId }, { db }) });
  } catch (err) {
    logger.error({ code: err?.code, context: "heldText.read" }, "Held texts unavailable");
    return res.status(503).json({ ok: false, code: "held_text_unavailable" });
  }
}

/** GET /rora/main/held-text/:heldId — the caller's own record in any state. */
export async function heldTextItemHandler(req, res, { db = supabase } = {}) {
  res.set("Cache-Control", "no-store");
  try {
    const item = await getOwnHeldText({ userId: req.user.id, heldId: req.params.heldId }, { db });
    return item ? res.json({ ok: true, item }) : res.status(404).json({ ok: false, code: "held_text_not_found" });
  } catch (err) {
    logger.error({ code: err?.code, context: "heldText.item" }, "Held text unavailable");
    return res.status(503).json({ ok: false, code: "held_text_unavailable" });
  }
}

/**
 * POST /rora/main/held-text/:heldId/withdraw — the sender withdraws an item
 * still held. A held Main message is also tombstoned (the reliable cancel), so
 * its operation can never commit later.
 */
export async function heldTextWithdrawHandler(req, res, { db = supabase, tombstone = defaultTombstone } = {}) {
  try {
    const out = await withdrawHeldText({ userId: req.user.id, heldId: req.params.heldId }, { db });
    if (out.scope === "client_operation:main_message" && out.operationId) await tombstone({ userId: req.user.id, kind: "main_message", id: out.operationId });
    return res.json({ ok: true, state: "cancelled", heldId: out.heldId, operationId: out.operationId ?? null });
  } catch (err) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ ok: false, code: err.code, ...(err.state ? { state: err.state } : {}) });
    logger.error({ code: err?.code, context: "heldText.withdraw" }, "Held text withdrawal unavailable");
    return res.status(503).json({ ok: false, code: "held_text_unavailable" });
  }
}

/** The reliable layer's cancel tombstone (main_message): a later write of this operation can never commit. */
async function defaultTombstone({ userId, kind, id }) {
  const { cancelOperation } = await import("../../roraArch/reliability/operationIdentity.js");
  try { await cancelOperation({ userId, kind, id }); }
  catch (err) {
    // The held record already refuses every later request of this operation
    // at the gate; the tombstone is the database's second fence.
    logger.warn({ code: err?.code, context: "heldText.withdraw.tombstone" }, "Held message withdrawn; its operation tombstone could not be written now");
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
