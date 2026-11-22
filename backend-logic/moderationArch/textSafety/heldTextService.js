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
import { emitHeldTextChanged } from "../../realtimeArch/realtimeEmit.js";
import { verifierDigest, parseVerifier, constantTimeEqual } from "../../shared/protectedData.js";
import { normalizeText } from "./textScreening.js";
import { logger } from "../../shared/logger.js";
import { RAW_BODY } from "../../middlewares/validate.js";
import { OPERATION_TABLES } from "../../roraArch/reliability/operationIdentity.js";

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
const DECIDED = ["released", "refused", "release_failed", "expired", "withdrawn", "unresolved"];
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
/** The named keys the body carries, whatever their value (a deliberate clear is kept). */
const keep = (body, keys) => (body && typeof body === "object" ? Object.fromEntries(keys.filter((k) => Object.prototype.hasOwnProperty.call(body, k)).map((k) => [k, body[k]])) : body);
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
  // The Reader profile save keeps its text fields only (clears included): an
  // avatar change is never held, so a later release can never put back an
  // older avatar (it is reported in notApplied, as the Main profile images are).
  // The Reader curator profile (android #1326): screened before the write, refuse-only. Its
  // durable owner is the Verse owner's curator identity, which no held release replays.
  "verse_profile PATCH /:id/reader/curator/me": { target: (r) => ({ type: "verse_curator", id: ID(p_(r).id) }), context: (r) => compact({ verseId: ID(p_(r).id) }),
    holdable: () => "hold_refuse_only_surface" },
  "verse_profile PATCH /:id/reader/profiles/me": { target: (r) => ({ type: "verse_profile", id: ID(p_(r).id) }), context: (r) => compact({ verseId: ID(p_(r).id) }),
    stored: (body) => keep(body, ["displayName", "bio", "links"]) },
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
    // The Verse id in its canonical integer form (the receipt's verse_id), so the
    // held row and the receipt name one operation in the database's write fence.
    const k = String(req.body?.actionKey || ""), raw = req.body?.target?.verseId, n = Number(raw);
    const verseId = Number.isSafeInteger(n) && n > 0 && /^\s*\d+\s*$/.test(String(raw)) ? String(n) : ID(raw);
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

// ── Records and answers ────────────────────────────────────────────────────
//
// The place (target, context) and the field receipt live in their own columns
// (target_context, held_fields), not in `request`: a decision clears the text
// but keeps them, so every answer, notice and later read names the same place
// and fields (the iMac's reviews #1289/#1293, R3/R4).

const ROW_COLUMNS = "id, user_id, surface, kind, target_type, target_id, operation_scope, operation_key, request_hash, target_context, held_fields, state, release_claimed_at, release_in_doubt_at, created_at, expires_at, decided_at, decision_detail";
/** maybeSingle() yields one row object or nothing; anything else is no record. */
const oneRow = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : null);
const objectOr = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v.map(String) : []);

/** The field receipt of a row: what the release applies, what it never applies. */
function fieldsOf(row) {
  const f = objectOr(row?.held_fields);
  return { heldFields: list(f.held), notApplied: list(f.notApplied) };
}

/** The identity every answer about one held write carries. */
function heldBody(row) {
  return { heldId: row.id, target: { type: row.target_type ?? null, id: row.target_id ?? null }, context: objectOr(row.target_context),
    operation: { scope: row.operation_scope ?? null, id: row.operation_key ?? null }, ...fieldsOf(row) };
}

/**
 * The field receipt of a held write (computed on the STORED body, which is
 * exactly what a release applies):
 *   held       — every gate field path the stored body carries, whatever its
 *                value: a deliberate clear ('' or []) applies on release too;
 *                a settings path write is named by the path it writes;
 *   notApplied — every top-level key the sender sent that the stored body
 *                does not keep (a profile save's image fields, a Reader avatar),
 *                whatever its value.
 */
export function fieldReceipt(sent, stored, gateFields) {
  const has = (obj, path) => {
    let node = obj;
    for (const key of path.split(".")) {
      if (!node || typeof node !== "object" || !Object.prototype.hasOwnProperty.call(node, key)) return false;
      node = node[key];
    }
    return true;
  };
  const held = [];
  for (const f of gateFields || []) {
    if (typeof f === "function") { if (stored && typeof stored === "object" && typeof stored.path === "string" && stored.path) held.push(stored.path.slice(0, 120)); continue; }
    if (has(stored, f)) held.push(f);
  }
  const notApplied = sent && typeof sent === "object" && !Array.isArray(sent) && stored && typeof stored === "object"
    ? Object.keys(sent).filter((k) => !Object.prototype.hasOwnProperty.call(stored, k)) : [];
  return { held, notApplied };
}

/** The 202 answer (a new hold, or a retry while it is undecided). */
export function heldResponse(surface, held) {
  const body = held?.heldId && held.target ? held : heldBody(held || {});
  return { ok: true, code: "content_held", surface, held: true, state: "held", heldId: body.heldId, target: body.target, context: body.context || {},
    operation: body.operation || { scope: null, id: null }, heldFields: body.heldFields || [], notApplied: body.notApplied || [],
    deliveryUnconfirmed: Boolean(held?.deliveryUnconfirmed), message: HELD_MESSAGE, guidelinesPath: GUIDELINES_PATH };
}

/** The sender-visible state: a release in progress is still held; a withdrawal reads cancelled. */
const senderState = (state) => (state === "releasing" ? "held" : state === "withdrawn" ? "cancelled" : state);
const REFUSED_STATES = ["refused", "release_failed", "expired"];
/**
 * Whether the operation's write exists, as every projection answers it (the
 * iMac's review #1301): true once released (by the release, or by the sender's
 * own write of the same operation: reason operation_committed); false once
 * decided as not written (refused, release_failed, expired, cancelled: the
 * database's write fence keeps it so); null while undecided or unresolved.
 */
const committedOf = (state) => (state === "released" ? true : REFUSED_STATES.includes(state) || state === "withdrawn" ? false : null);
/** The reason a sender sees: the route's code for release_failed, outcome_unknown for unresolved, operation_committed for a superseded copy. */
const reasonOf = (r) => (r.state === "release_failed" || r.state === "unresolved" || (r.state === "released" && r.decision_detail === "operation_committed") ? (r.decision_detail ?? null) : null);

/**
 * One answer for one record's outcome, used by a retry of the same request
 * (`retry`: true) and by the operation reads:
 *   held, or a release running → 202 content_held (deliveryUnconfirmed when an
 *                                attempt's outcome is unknown);
 *   released                   → 200 held_text_released (a retry), 410
 *                                operation_committed_unavailable (a read with no receipt);
 *                                reason operation_committed when the sender's own
 *                                write of the operation went through instead;
 *   withdrawn                  → 404 operation_cancelled;
 *   unresolved                 → 409 held_text_outcome_unknown (do NOT resend: read the place);
 *   refused, release_failed, expired → 422 content_refused.
 * Every answer carries `committed` (committedOf) and `reason` (reasonOf), the
 * same values the item, operation and list reads give.
 */
function outcomeAnswer(surface, row, { retry }) {
  const body = heldBody(row);
  const times = { kind: row.kind ?? null, createdAt: row.created_at ?? null, expiresAt: row.expires_at ?? null, decidedAt: row.decided_at ?? null };
  const base = { surface, state: senderState(row.state), ...body, operationId: row.operation_key ?? null, ...times, committed: committedOf(row.state), reason: reasonOf(row) };
  if (UNDECIDED.includes(row.state)) return { status: 202, body: { ...heldResponse(surface, { ...body, deliveryUnconfirmed: Boolean(row.release_in_doubt_at) }), operationId: row.operation_key ?? null, ...times, committed: null } };
  if (row.state === "released") {
    return retry ? { status: 200, body: { ok: true, code: "held_text_released", held: false, ...base } }
      : { status: 410, body: { code: "operation_committed_unavailable", held: false, ...base } };
  }
  if (row.state === "withdrawn") return { status: 404, body: { ok: false, code: "operation_cancelled", held: false, ...base } };
  if (row.state === "unresolved") {
    return { status: 409, body: { ok: false, code: "held_text_outcome_unknown", held: false, ...base,
      message: "We couldn't confirm whether this was sent. Check before sending it again." } };
  }
  return { status: 422, body: { ok: false, code: "content_refused", held: false, ...base, error: "This message can't be sent", guidelinesPath: GUIDELINES_PATH } };
}

/**
 * Status-first resolution of an operation that was held (H1). Runs BEFORE any
 * screening or write, after the normal receipt check. Returns the response to
 * send, or null when this operation was never held. A different request under
 * the same operation is 409 idempotency_conflict; otherwise outcomeAnswer.
 * Throws when the record cannot be read (the gate then refuses with 503).
 */
export async function resolveHeldOperation({ req, surface, op }, { db = supabase } = {}) {
  if (!op) return null;
  const { data, error } = await db.from(TABLE).select(ROW_COLUMNS)
    .eq("user_id", Number(req.user?.id)).eq("operation_scope", op.scope).eq("operation_key", op.key).maybeSingle();
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
  const row = oneRow(data);
  if (!row) return null;
  if (!sameFingerprint(row.request_hash, req, surface, op)) {
    return { status: 409, body: { ok: false, code: "idempotency_conflict", heldId: row.id,
      message: "This retry differs from the original submission. Recover the original before sending again." } };
  }
  return outcomeAnswer(surface, row, { retry: true });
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
  const receipt = fieldReceipt(sent, stored, fields);
  const row = {
    user_id: userId, surface, route_method: String(req.method || "POST").toUpperCase(),
    route_path: `${baseUrl}${routePath}`.slice(0, 200) || String(req.path || "/").slice(0, 200) || "/",
    kind: req.method === "POST" ? "create" : "edit",
    target_type: target.type, target_id: target.id,
    operation_scope: op?.scope ?? `route:${surface} ${String(req.method || "POST").toUpperCase()} ${routePath}`.slice(0, 160),
    operation_key: op?.key ?? null,
    request_hash: requestFingerprint(req, surface, op),
    request: { params: { ...(req.params || {}) }, body: stored, query: heldQuery(req), text: texts.join("\n"), url, baseUrl, routePath, headers },
    target_context: context, held_fields: receipt,
    text_digest: textDigest(texts, { userId, surface }), term_ids: [...matched], list_versions: [...versions], state: "held",
  };
  const { data, error } = await db.from(TABLE).insert(row).select("id, target_type, target_id, operation_scope, operation_key").single();
  if (!error) {
    return { heldId: data.id, target: { type: data.target_type, id: data.target_id }, context, operation: { scope: data.operation_scope, id: data.operation_key ?? null },
      heldFields: receipt.held, notApplied: receipt.notApplied, operationId: op?.key ?? null, created: true };
  }
  if (String(error.code) === "23505" && op) {
    const resolved = await resolveHeldOperation({ req, surface, op }, { db });
    if (resolved) return { resolved };
  }
  throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
}

/**
 * A normal write of the same operation committed while this request was being
 * held (the reliable route's receipt now exists, so this is proven): the held
 * copy is never sent, and the operation reads COMMITTED everywhere (the iMac's
 * review #1301): released / operation_committed, with no notice (the sender's
 * own write is in place, and their request is answered from its receipt).
 */
export async function supersedeHeld({ heldId }, { db = supabase, now = Date.now() } = {}) {
  const at = new Date(now).toISOString();
  const { error } = await db.from(TABLE).update({ state: "released", request: null, decided_at: at, decided_by: null,
    decision_detail: "operation_committed", retain_until: new Date(now + DECISION_RETENTION_MS).toISOString(),
    release_claimed_at: null, release_claimed_by: null, notified_at: at }).eq("id", heldId).eq("state", "held");
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
}

// ── The sender's reads ─────────────────────────────────────────────────────

/** The sender's view of one record: identity, place, fields and state; the text only while undecided. */
function ownItem(r) {
  const undecided = UNDECIDED.includes(r.state);
  return { heldId: r.id, surface: r.surface, kind: r.kind, operationId: r.operation_key ?? null,
    operation: { scope: r.operation_scope ?? null, id: r.operation_key ?? null },
    target: { type: r.target_type ?? null, id: r.target_id ?? null }, context: objectOr(r.target_context), ...fieldsOf(r),
    state: senderState(r.state), committed: committedOf(r.state), deliveryUnconfirmed: undecided && Boolean(r.release_in_doubt_at),
    text: undecided && typeof r.request?.text === "string" ? r.request.text : null,
    createdAt: r.created_at, expiresAt: r.expires_at ?? null, decidedAt: r.decided_at ?? null,
    reason: reasonOf(r) };
}
const OWN_COLUMNS = `${ROW_COLUMNS}, request`;
const oops = (cause) => Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", status: 503, cause });

/** The context identities a list may be filtered by (exact match on target_context). */
export const HELD_CONTEXT_FILTERS = Object.freeze(["verseId", "verseType", "verseKey", "threadId", "postId", "workId", "commentId", "parentCommentId",
  "messageId", "replyToMessageId", "replyToId", "channelKey", "roomId", "channelId", "path"]);
const MAX_PAGE = 100;
const encodeCursor = (createdAt) => Buffer.from(String(createdAt), "utf8").toString("base64url");
function decodeCursor(value) {
  if (value == null || value === "") return null;
  const text = Buffer.from(String(value), "base64url").toString("utf8");
  // The database's own timestamp text, passed back as it was read (ISO from PostgREST).
  return /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?([Zz]|[+-]\d{2}(:?\d{2})?)?$/.test(text) ? text : undefined;
}

/**
 * GET /rora/main/held-text: the caller's OWN records, newest first, filtered
 * by surface, target, operation (id, and optionally its exact scope) and any
 * context identity. Undecided only by default; `states: "all"` (and any
 * operation lookup) includes decided records (no text). Complete by cursor:
 * a page never splits records created at the same instant (it extends to all
 * of them), and `nextCursor` is null when nothing older matches.
 */
export async function listOwnHeldTexts(args, options = {}) {
  return (await listOwnHeldTextPage(args, options)).items;
}
export async function listOwnHeldTextPage({ userId, surface = null, targetType = null, targetId = null, operationId = null, scope = null,
  context = {}, states = null, limit = 50, cursor = null }, { db = supabase } = {}) {
  const all = states === "all" || Boolean(operationId);
  const size = Math.min(Math.max(Number(limit) || 50, 1), MAX_PAGE);
  const before = decodeCursor(cursor);
  if (before === undefined) throw Object.assign(new Error("invalid_held_text_query"), { code: "invalid_held_text_query", status: 400 });
  const base = () => {
    let query = db.from(TABLE).select(OWN_COLUMNS).eq("user_id", Number(userId));
    if (!all) query = query.in("state", UNDECIDED);
    if (surface) query = query.eq("surface", surface);
    if (targetType) query = query.eq("target_type", targetType);
    if (targetId) query = query.eq("target_id", String(targetId));
    if (operationId) query = query.eq("operation_key", String(operationId).toLowerCase());
    if (scope) query = query.eq("operation_scope", scope);
    const exact = compact(Object.fromEntries(HELD_CONTEXT_FILTERS.map((k) => [k, context?.[k] == null ? null : String(context[k])])));
    if (Object.keys(exact).length) query = query.contains("target_context", exact);
    return query;
  };
  let query = base();
  if (before) query = query.lt("created_at", before);
  const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(size + 1);
  if (error) throw oops(error);
  let rows = Array.isArray(data) ? data : [];
  let nextCursor = null;
  if (rows.length > size) {
    const edge = rows[size - 1].created_at;
    rows = rows.slice(0, size);
    if (rows.length && edge != null && rows[size - 1]?.created_at === edge) {
      // Records created at the boundary instant: take all of them now, so the
      // next page (strictly older) misses none.
      const { data: same, error: sameError } = await base().eq("created_at", edge).order("id", { ascending: false });
      if (sameError) throw oops(sameError);
      const seen = new Set(rows.map((r) => r.id));
      rows = rows.concat((same || []).filter((r) => !seen.has(r.id)));
    }
    nextCursor = edge == null ? null : encodeCursor(edge);
  }
  return { items: rows.map(ownItem), nextCursor };
}

/** GET /rora/main/held-text/:heldId — the caller's own record, any state (null for anyone else's). */
export async function getOwnHeldText({ userId, heldId }, { db = supabase } = {}) {
  const row = await ownRow({ userId, heldId }, { db });
  return row ? ownItem(row) : null;
}
async function ownRow({ userId, heldId }, { db }) {
  if (!UUID.test(String(heldId || ""))) return null;
  const { data, error } = await db.from(TABLE).select(OWN_COLUMNS).eq("id", heldId).eq("user_id", Number(userId)).maybeSingle();
  if (error) throw oops(error);
  return oneRow(data);
}

/**
 * GET /rora/main/held-text/operation?scope=&operationId= — the exact,
 * namespace-bound lookup a client uses when the first answer (and its heldId)
 * was lost: one record per (caller, scope, operation id) (the unique index),
 * in any state, without resubmitting anything.
 */
export async function getOwnHeldOperation({ userId, scope, operationId }, { db = supabase } = {}) {
  const { data, error } = await db.from(TABLE).select(OWN_COLUMNS).eq("user_id", Number(userId))
    .eq("operation_scope", String(scope)).eq("operation_key", String(operationId).toLowerCase()).maybeSingle();
  if (error) throw oops(error);
  const row = oneRow(data);
  return row ? ownItem(row) : null;
}

// ── Durable proof of a write ───────────────────────────────────────────────
//
// What establishes the outcome of the original write of a held row:
//   receipt — the operation's receipt is written in the SAME transaction as
//             the write: client_operation_receipts (receipt triggers and the
//             comment mutation functions), verse_dm_operation_receipts
//             (commit_staged_verse_dm_v1), channel_hub_send_receipts (the
//             reliable send function). Present = the write committed; and a
//             replay with the same key answers from it (at most one write);
//   the write fence (migration 11, the iMac's review #1301) — every terminal
//             decision of a row in a receipt namespace (refused,
//             release_failed, expired, withdrawn, unresolved) is taken by the
//             database under the operation's lock: a receipt committed before
//             or while it waited turns it into released / operation_committed;
//             once recorded as not written, any later receipt (and so its
//             write) is refused (RMS11 operation_decided). So no code path
//             decides "not written" from a read: the decision's own UPDATE
//             returns what the database decided, and the callers act on that;
//   tombstone — for the kinds the reliable layer can cancel (main_message,
//             main_comment), cancel_client_operation_v1 is the SENDER's
//             cancellation (reason client_cancelled): the fence turns any
//             later decision into withdrawn;
//   neither — an unkeyed request or a route-keyed one (native edits, Verse
//             DM/chat, Verse comments, profiles): nothing durable records the
//             write and no second writer shares the operation, so the held
//             row's own transitions decide; an attempt whose outcome is
//             unknown is never replayed and never declared unwritten (it
//             closes unresolved).
export const FENCED_KINDS = Object.freeze(new Set(["main_message", "main_comment"]));
export function releaseDurability(row) {
  const key = row?.operation_key, scope = String(row?.operation_scope || "");
  if (!key) return { receipt: null, fence: null };
  if (scope.startsWith("client_operation:")) {
    const kind = scope.slice("client_operation:".length);
    if (OPERATION_TABLES[kind]) return { receipt: { table: "client_operation_receipts", kind }, fence: FENCED_KINDS.has(kind) ? kind : null };
  }
  if (scope === "verse_dm_operation") return { receipt: { table: "verse_dm_operation_receipts" }, fence: null };
  // The canonical integer form only, exactly as the database's fence reads it.
  if (/^channel_hub:[1-9]\d{0,17}$/.test(scope)) {
    const verseId = Number(scope.slice("channel_hub:".length));
    if (Number.isSafeInteger(verseId)) return { receipt: { table: "channel_hub_send_receipts", verseId }, fence: null };
  }
  return { receipt: null, fence: null };
}

/** True when the write's receipt exists. Throws when it cannot be read (never "absent" on an error). */
export async function readReleaseReceipt(row, durability, { db = supabase } = {}) {
  const r = durability.receipt;
  if (!r) return false;
  const key = String(row.operation_key).toLowerCase(), userId = Number(row.user_id);
  let query;
  if (r.table === "client_operation_receipts") query = db.from(r.table).select("result_id").eq("user_id", userId).eq("kind", r.kind).eq("operation_id", key);
  else if (r.table === "verse_dm_operation_receipts") query = db.from(r.table).select("operation_id").eq("user_id", userId).eq("operation_id", key);
  else query = db.from(r.table).select("action_id").eq("actor_user_id", userId).eq("verse_id", r.verseId).eq("action_id", key);
  const { data, error } = await query.maybeSingle();
  if (error) throw unavailable(error);
  return Boolean(oneRow(data));
}

/** The operation's tombstone reason (client_cancelled = the sender's cancel), or null. Throws when unreadable. */
async function tombstoneReason(row, kind, { db }) {
  const { data, error } = await db.from("client_operation_tombstones").select("reason")
    .eq("user_id", Number(row.user_id)).eq("kind", kind).eq("operation_id", String(row.operation_key).toLowerCase()).maybeSingle();
  if (error) throw unavailable(error);
  const found = oneRow(data);
  return found ? String(found.reason || "client_cancelled") : null;
}
const SENDER_CANCEL = "client_cancelled";

/** The reliable layer's fence (cancel_client_operation_v1). Throws when it cannot answer. */
async function defaultFence({ userId, kind, id, reason = null }) {
  const { cancelOperation } = await import("../../roraArch/reliability/operationIdentity.js");
  return cancelOperation({ userId, kind, id, reason });
}

// ── The sender cancels ─────────────────────────────────────────────────────

/** held → withdrawn, as the database's write fence decides it: the recorded row (withdrawn, or released when the operation committed), or null when it was not held. */
async function withdrawIfHeld(db, row, now) {
  const at = new Date(now).toISOString();
  const { data, error } = await db.from(TABLE).update({ state: "withdrawn", request: null, decided_at: at, decided_by: null,
    decision_detail: "sender_withdrawn", retain_until: new Date(now + DECISION_RETENTION_MS).toISOString(),
    release_claimed_at: null, release_claimed_by: null, notified_at: at })
    .eq("id", row.id).eq("user_id", Number(row.user_id)).eq("state", "held").select("id, state, decision_detail").maybeSingle();
  if (error) throw oops(error);
  return oneRow(data);
}

/**
 * One truthful cancellation for a held write, across its receipt, its fence
 * and the held record (POST /rora/main/held-text/:heldId/withdraw and POST
 * /rora/main/actions/:kind/:operationId/cancel; the iMac's reviews #1293 R1
 * and #1301 R2):
 *   fenced kinds (main_message, main_comment): the reliable layer's fence runs
 *     FIRST.
 *     committed → the operation committed: { outcome: 'committed' } (a still
 *                 held copy is closed as operation_committed, no notice);
 *     cancelled → no write can ever commit: the held record is withdrawn (or,
 *                 while a release runs, that release is refused and recorded
 *                 as the sender's withdrawal): { outcome: 'cancelled' };
 *     no answer → nothing is changed: throws 503 (retry the cancel; the fence
 *                 is idempotent).
 *   every other record: held → withdrawn through the database's write fence
 *     (migration 11): it answers committed when the operation's receipt exists
 *     or lands while it waits, and otherwise records withdrawn and refuses any
 *     later write of that operation. Nothing is inferred from a read. A
 *     release running or in doubt cannot be cancelled: { outcome: 'in_progress' }.
 *   decided: { outcome: 'decided', row }.
 */
export async function cancelHeldWrite({ row, now = Date.now() }, { db = supabase, fence = defaultFence } = {}) {
  if (!UNDECIDED.includes(row.state)) return { outcome: "decided", row };
  const durability = releaseDurability(row);
  const close = async () => { if (row.state === "held") await supersedeHeld({ heldId: row.id }, { db, now }).catch((err) => { throw oops(err); }); };
  const afterWithdraw = async (recorded) => {
    if (recorded?.state === "withdrawn") return { outcome: "cancelled" };
    if (recorded?.state === "released") return { outcome: "committed", resultId: null };
    const current = await ownRow({ userId: row.user_id, heldId: row.id }, { db });
    if (!current) return { outcome: "decided", row: { ...row, state: "withdrawn" } };
    if (current.state === "released") return { outcome: "committed", resultId: null };
    return UNDECIDED.includes(current.state) ? { outcome: "in_progress" } : { outcome: "decided", row: current };
  };
  if (durability.fence) {
    let answer;
    try { answer = await fence({ userId: Number(row.user_id), kind: durability.fence, id: String(row.operation_key).toLowerCase() }); }
    catch (err) {
      logger.warn({ code: err?.code, context: "heldText.cancel.fence" }, "Held operation not cancelled: its fence did not answer");
      throw oops(err);
    }
    if (answer?.state === "committed") { await close(); return { outcome: "committed", resultId: answer.resultId ?? null }; }
    if (answer?.state !== "cancelled") throw oops(new Error("fence answer unknown"));
    if (row.state === "held") {
      const out = await afterWithdraw(await withdrawIfHeld(db, row, now));
      // A release claimed it meanwhile: the release sees the tombstone and records the withdrawal.
      return out.outcome === "in_progress" ? { outcome: "cancelled" } : out;
    }
    // A release that is not running now (in doubt, or a stale claim) is closed
    // as the sender's withdrawal at once: the fence proves nothing was or can be
    // written. A running release records the same itself (its write is refused).
    if (idleInDoubt(row) || staleClaim(row, now)) {
      const at = iso(now);
      const { error } = await db.from(TABLE).update({ ...decidedPatch("withdrawn", { detail: "sender_withdrawn", now }), notified_at: at })
        .eq("id", row.id).eq("state", "releasing").eq("release_claimed_at", row.release_claimed_at).select("id").maybeSingle();
      if (error) logger.warn({ code: error.code, context: "heldText.cancel" }, "Fenced held release not closed now; reconciliation closes it as withdrawn");
    }
    return { outcome: "cancelled" };
  }
  if (row.state === "releasing") return { outcome: "in_progress" };
  return afterWithdraw(await withdrawIfHeld(db, row, now));
}

/** Back-compatible: withdraw the caller's own held record by id. */
export async function withdrawHeldText({ userId, heldId, now = Date.now() }, { db = supabase, fence = defaultFence } = {}) {
  const row = await ownRow({ userId, heldId }, { db });
  if (!row) throw Object.assign(new Error("held_text_not_found"), { code: "held_text_not_found", status: 404 });
  const out = await cancelHeldWrite({ row, now }, { db, fence });
  if (out.outcome === "cancelled") return { heldId: row.id, state: "cancelled", scope: row.operation_scope, operationId: row.operation_key ?? null };
  if (out.outcome === "committed") return { heldId: row.id, state: "committed", committed: true, scope: row.operation_scope, operationId: row.operation_key ?? null };
  if (out.outcome === "in_progress") throw Object.assign(new Error("held_text_release_in_progress"), { code: "held_text_release_in_progress", status: 409, state: "held" });
  throw Object.assign(new Error("held_text_already_decided"), { code: "held_text_already_decided", status: 409, state: senderState(out.row.state) });
}

/**
 * GET /rora/main/actions/:kind/:operationId when the operation has no
 * committed receipt: the held record of that operation, answered exactly as a
 * retry of the same request is (outcomeAnswer), without payload comparison.
 * null when the operation was never held.
 */
export async function heldOperationStatus({ userId, kind, operationId }, { db = supabase } = {}) {
  const row = await heldOperationRow({ userId, kind, operationId }, { db });
  return row ? outcomeAnswer(row.surface, row, { retry: false }) : null;
}
async function heldOperationRow({ userId, kind, operationId }, { db }) {
  const { data, error } = await db.from(TABLE).select(OWN_COLUMNS).eq("user_id", Number(userId))
    .eq("operation_scope", `client_operation:${kind}`).eq("operation_key", String(operationId).toLowerCase()).maybeSingle();
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
  return oneRow(data);
}

/**
 * POST /rora/main/actions/:kind/:operationId/cancel for an operation that was
 * held: cancelHeldWrite. null when it was never held (the ordinary cancel
 * rules apply). `committed` carries no result: the caller reads it.
 */
export async function cancelHeldOperation({ userId, kind, operationId, now = Date.now() }, { db = supabase, fence = defaultFence } = {}) {
  const row = await heldOperationRow({ userId, kind, operationId }, { db });
  if (!row) return null;
  const out = await cancelHeldWrite({ row, now }, { db, fence });
  if (out.outcome === "cancelled") return { status: 200, body: { state: "cancelled", held: false, heldId: row.id, operationId: row.operation_key }, cancelled: true };
  if (out.outcome === "committed") return { status: 200, body: { state: "committed", committed: true, held: false, heldId: row.id, operationId: row.operation_key }, committed: true };
  if (out.outcome === "in_progress") return { status: 409, body: { code: "held_text_release_in_progress", state: "held", heldId: row.id, operationId: row.operation_key } };
  return outcomeAnswer(out.row.surface || row.surface, out.row, { retry: false });
}

// ── Route handlers (requireAuth and a rate limit run before them) ──────────

const shape = (v, re) => (v == null || v === "" ? null : (typeof v === "string" && re.test(v) ? v : undefined));
const SCOPE = /^[a-z_]+(:[ -~]{1,150})?$/;

/** GET /rora/main/held-text */
export async function heldTextReadHandler(req, res, { db = supabase } = {}) {
  const q = req.query || {};
  const surface = shape(q.surface, /^[a-z_]{1,40}$/);
  const targetType = shape(q.targetType, /^[a-z_]{1,40}$/);
  const targetId = shape(q.targetId, /^\S{1,120}$/);
  const operationId = shape(q.operationId, UUID);
  const scope = shape(q.scope, SCOPE);
  const states = shape(q.states, /^(undecided|all)$/);
  const limit = shape(q.limit, /^[1-9][0-9]{0,2}$/);
  const cursor = shape(q.cursor, /^[A-Za-z0-9_-]{1,96}$/);
  const context = {};
  for (const key of HELD_CONTEXT_FILTERS) {
    const value = shape(q[key], /^[^\s][^\r\n]{0,119}$/);
    if (value === undefined) return res.status(400).json({ ok: false, code: "invalid_held_text_query" });
    if (value) context[key] = value;
  }
  if ([surface, targetType, targetId, operationId, scope, states, limit, cursor].includes(undefined) || (limit && Number(limit) > MAX_PAGE)) {
    return res.status(400).json({ ok: false, code: "invalid_held_text_query" });
  }
  res.set("Cache-Control", "no-store");
  try {
    const page = await listOwnHeldTextPage({ userId: req.user.id, surface, targetType, targetId, operationId, scope, context, states, limit, cursor }, { db });
    return res.json({ ok: true, ...page });
  } catch (err) {
    if (err?.status === 400) return res.status(400).json({ ok: false, code: "invalid_held_text_query" });
    logger.error({ code: err?.code, context: "heldText.read" }, "Held texts unavailable");
    return res.status(503).json({ ok: false, code: "held_text_unavailable" });
  }
}

/** GET /rora/main/held-text/operation?scope=&operationId= */
export async function heldTextOperationHandler(req, res, { db = supabase } = {}) {
  const scope = shape(req.query?.scope, SCOPE), operationId = shape(req.query?.operationId, UUID);
  if (!scope || !operationId) return res.status(400).json({ ok: false, code: "invalid_held_text_query" });
  res.set("Cache-Control", "no-store");
  try {
    const item = await getOwnHeldOperation({ userId: req.user.id, scope, operationId }, { db });
    return item ? res.json({ ok: true, item }) : res.status(404).json({ ok: false, code: "held_operation_not_found" });
  } catch (err) {
    logger.error({ code: err?.code, context: "heldText.operation" }, "Held text unavailable");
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
 * POST /rora/main/held-text/:heldId/withdraw — the sender cancels a held write
 * (cancelHeldWrite). `tombstone` is the fence for the fenced kinds.
 */
export async function heldTextWithdrawHandler(req, res, { db = supabase, tombstone = defaultFence } = {}) {
  try {
    const out = await withdrawHeldText({ userId: req.user.id, heldId: req.params.heldId }, { db, fence: tombstone });
    if (out.state === "committed") return res.json({ ok: true, state: "committed", committed: true, held: false, heldId: out.heldId, operationId: out.operationId });
    return res.json({ ok: true, state: "cancelled", held: false, heldId: out.heldId, operationId: out.operationId });
  } catch (err) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ ok: false, code: err.code, ...(err.state ? { state: err.state } : {}) });
    logger.error({ code: err?.code, context: "heldText.withdraw" }, "Held text withdrawal unavailable");
    res.set("Retry-After", "3");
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
const DECIDED_COLUMNS = "id, user_id, surface, target_type, target_id, target_context, held_fields, state, decision_detail, decided_at, notified_at";
const CLAIM_COLUMNS = "id, user_id, surface, route_method, route_path, kind, target_type, target_id, target_context, operation_scope, operation_key, request, text_digest, state, release_claimed_at, release_in_doubt_at";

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

/** A releasing row whose last attempt ended in doubt and no reconciliation runs now. */
const idleInDoubt = (r) => Boolean(r.release_in_doubt_at) && Date.parse(r.release_claimed_at) <= Date.parse(r.release_in_doubt_at);
const staleClaim = (r, now) => Date.parse(r.release_claimed_at) <= now - RELEASE_CLAIM_STALE_MS;

/**
 * The portal queue: every undecided item, oldest first, with its text (the
 * moderator decides on the text; the privacy text says so). An item whose
 * release did not finish reads `releaseInDoubt` (the write may have happened:
 * only the write's receipt or the database's write fence can decide it, never a refusal);
 * `replayable` says whether Release may try again (a receipt makes a repeat
 * write at most one); otherwise it closes unresolved at its expiry.
 */
export async function listHeldQueue({ limit = 50, now = Date.now() } = {}, { db = supabase } = {}) {
  const { data, error } = await db.from(TABLE)
    .select("id, user_id, surface, kind, target_type, target_id, target_context, operation_scope, operation_key, request, term_ids, list_versions, state, created_at, expires_at, release_claimed_at, release_in_doubt_at")
    .in("state", UNDECIDED).order("created_at", { ascending: true }).limit(Math.min(Math.max(Number(limit) || 50, 1), 100));
  if (error) throw unavailable(error);
  return (data || []).map((r) => {
    const releasing = r.state === "releasing";
    const inDoubt = releasing && (idleInDoubt(r) || staleClaim(r, now));
    const durability = releaseDurability(r);
    return {
      heldId: r.id, userId: r.user_id, surface: r.surface, kind: r.kind, target: { type: r.target_type, id: r.target_id }, context: objectOr(r.target_context),
      text: typeof r.request?.text === "string" ? r.request.text : "", termIds: r.term_ids || [], listVersions: r.list_versions || [],
      state: r.state, createdAt: r.created_at, expiresAt: r.expires_at,
      releaseRunning: releasing && !inDoubt, releaseInDoubt: inDoubt,
      // fenced: a receipt namespace, so the database's write fence decides every outcome (migration 11).
      durability: durability.receipt ? "fenced" : "none",
      replayable: Boolean(durability.receipt),
    };
  });
}

/** The held row of a client operation that has committed: closed (no notice). Errors are logged; the committed answer stands. */
export async function supersedeHeldOperation({ userId, kind, operationId, now = Date.now() }, { db = supabase } = {}) {
  try {
    const row = await heldOperationRow({ userId, kind, operationId }, { db });
    if (row?.state === "held") await supersedeHeld({ heldId: row.id }, { db, now });
  } catch (err) { logger.warn({ code: err?.code, context: "heldText.supersede" }, "Held copy of a committed operation not closed now; refusal and expiry reconcile it"); }
}

/**
 * Refuse: nothing is written, the text is cleared, the sender is told. Only an
 * item still held. The database's write fence (migration 11) decides with the
 * update itself, under the operation's lock (the iMac's review #1301, R2):
 * when the sender's own write of the operation committed (before, or while
 * the refusal waited), the row is recorded released / operation_committed and
 * this answers 409 held_text_operation_committed (no notice); when the sender
 * had cancelled it, withdrawn (no notice); otherwise refused, and any later
 * write of the operation is refused by the database.
 */
export async function refuseHeldText({ heldId, actor, now = Date.now() }, { db = supabase, notify = notifySender } = {}) {
  if (!UUID.test(String(heldId || ""))) throw failure("held_text_not_found", 404);
  const { data, error } = await db.from(TABLE).update(decidedPatch("refused", { actorId: actor?.id ?? null, detail: "moderator_refused", now }))
    .eq("id", heldId).eq("state", "held").select(DECIDED_COLUMNS).maybeSingle();
  if (error) throw unavailable(error);
  const row = oneRow(data);
  if (!row) throw await currentState(db, heldId);
  if (row.state === "released") throw failure("held_text_operation_committed", 409, { state: "released", detail: row.decision_detail });
  if (row.state !== "refused") return { heldId: row.id, state: row.state, detail: row.decision_detail, notice: "none" };
  return { heldId: row.id, state: row.state, detail: row.decision_detail, notice: await notify(row, { db }) };
}

/**
 * Claim a row for a release attempt. A first attempt claims a `held` row; a
 * releasing row is taken over only when its last attempt ended in doubt (and
 * no reconciliation runs now) or its claim went stale (a crash): that is a
 * RECONCILIATION, because the earlier attempt may have written. The takeover
 * is fenced on the claim it read, so exactly one worker wins.
 */
async function claimForRelease(db, heldId, claim, now) {
  const { data, error } = await db.from(TABLE).update(claim).eq("id", heldId).eq("state", "held").select(CLAIM_COLUMNS).maybeSingle();
  if (error) throw unavailable(error);
  if (oneRow(data)) return { row: oneRow(data), reconcile: false };
  const { data: found, error: readError } = await db.from(TABLE).select(CLAIM_COLUMNS).eq("id", heldId).maybeSingle();
  if (readError) throw unavailable(readError);
  const current = oneRow(found);
  if (!current) throw failure("held_text_not_found", 404);
  if (current.state !== "releasing") throw failure("held_text_already_decided", 409, { state: current.state });
  if (!idleInDoubt(current) && !staleClaim(current, now)) throw failure("held_text_release_in_progress", 409);
  const { data: taken, error: takeError } = await db.from(TABLE)
    .update({ ...claim, release_in_doubt_at: current.release_in_doubt_at ?? current.release_claimed_at })
    .eq("id", heldId).eq("state", "releasing").eq("release_claimed_at", current.release_claimed_at).select(CLAIM_COLUMNS).maybeSingle();
  if (takeError) throw unavailable(takeError);
  if (!oneRow(taken)) throw failure("held_text_release_in_progress", 409);
  return { row: oneRow(taken), reconcile: true };
}

/**
 * Release (the iMac's reviews #1289/#1293/#1301, R1/R2). Claim the item, then
 * ask the durable record FIRST, for a first claim exactly as for a takeover: a
 * held copy shares its operation with the sender's own write, which may
 * already have committed, and a later denial never negates an earlier commit.
 *   the sender's tombstone (fenced kinds) → withdrawn (no notice);
 *   a receipt → released with no write: operation_committed for a first claim
 *     (the sender's own write; no notice), released for a takeover (the
 *     earlier attempt wrote it; the sender is told);
 *   a takeover with no receipt namespace → stays in doubt, no replay (409; it
 *     closes unresolved at expiry);
 *   a read that fails → nothing is attempted: a first claim goes back to held
 *     (503 retry), a takeover stays in doubt.
 * Then the original write as the sender (`dispatch`,
 * heldTextRelease.dispatchHeldRelease), with its typed outcome:
 *   released → released;
 *   refused (the route refused this attempt) → release_failed, recorded
 *     through the database's write fence (migration 11): in a receipt
 *     namespace the fence records released / operation_committed when the
 *     operation committed before or while it waited, and otherwise refuses
 *     every later write of it, so "not written" stays true. A first claim with
 *     no receipt namespace has no earlier attempt and no second writer;
 *   retry (typed pre-write) → back to held (a first claim; a takeover stays in doubt);
 *   in doubt → stays releasing, marked release_in_doubt_at (never held again).
 * Every record after the claim is fenced on this claim and reports the state
 * the database recorded (and a notice only when that state has one).
 */
export async function releaseHeldText({ heldId, actor, now = Date.now() }, { db = supabase, dispatch, notify = notifySender } = {}) {
  if (!UUID.test(String(heldId || ""))) throw failure("held_text_not_found", 404);
  if (typeof dispatch !== "function") throw unavailable(new Error("release dispatcher missing"));
  const claimedAt = iso(now);
  const claim = { state: "releasing", release_claimed_at: claimedAt, release_claimed_by: actor?.id ?? null };
  const { row, reconcile } = await claimForRelease(db, heldId, claim, now);
  const fenced = (query) => query.eq("id", heldId).eq("state", "releasing").eq("release_claimed_at", claimedAt);
  const durability = releaseDurability(row);

  const record = async (state, detail, { notice = true, status = undefined } = {}) => {
    const patch = { ...decidedPatch(state, { actorId: actor?.id ?? null, detail, now: Date.now() }), ...(notice ? {} : { notified_at: iso(Date.now()) }) };
    const { data, error: recordError } = await fenced(db.from(TABLE).update(patch)).select(DECIDED_COLUMNS).maybeSingle();
    const recorded = oneRow(data);
    if (recordError || !recorded) {
      // Known but not recorded: the claim stays, and the next takeover
      // reconciles from the durable record (or closes unresolved without one).
      logger.error({ code: recordError?.code, heldId, state, context: "heldText.release" }, "Held-text release outcome could not be recorded");
      throw failure("held_text_outcome_unrecorded", 503, { outcome: state, detail });
    }
    return { heldId, state: recorded.state, detail: recorded.decision_detail, ...(status && recorded.state === state ? { status } : {}),
      notice: recorded.notified_at ? "none" : await notify(recorded, { db }) };
  };
  const inDoubt = async (detail) => {
    const { error: markError } = await fenced(db.from(TABLE).update({ release_in_doubt_at: iso(Math.max(Date.now(), now)), decision_detail: detail })).select("id").maybeSingle();
    if (markError) logger.error({ code: markError.code, heldId, context: "heldText.release" }, "Held-text in-doubt mark not written; the claim goes stale and is reconciled");
    throw failure("held_text_release_in_doubt", 409, { detail, replayable: Boolean(durability.receipt) });
  };
  const backToHeld = async (detail) => {
    const { error: backError } = await fenced(db.from(TABLE).update({ state: "held", release_claimed_at: null, release_claimed_by: null })).select("id").maybeSingle();
    if (backError) logger.error({ code: backError.code, heldId, context: "heldText.release" }, "Held-text claim not returned; it is taken over after its stale window");
    throw failure("held_text_release_retry", 503, { detail });
  };
  const senderCancelled = async () => (durability.fence ? (await tombstoneReason(row, durability.fence, { db })) === SENDER_CANCEL : false);
  const receiptCommitted = () => readReleaseReceipt(row, durability, { db });

  let cancelled, committed;
  try { cancelled = await senderCancelled(); committed = !cancelled && (await receiptCommitted()); }
  catch (err) {
    logger.error({ code: err?.code, heldId, context: "heldText.release" }, "Held-text durable record unreadable before the release");
    return reconcile ? inDoubt("reconcile_unreadable") : backToHeld("reconcile_unreadable");
  }
  if (cancelled) return record("withdrawn", "sender_withdrawn", { notice: false });
  if (committed) return reconcile ? record("released", "released") : record("released", "operation_committed", { notice: false });
  if (reconcile && !durability.receipt) return inDoubt("no_durable_receipt");

  let outcome;
  try { outcome = await dispatch(row); }
  catch (err) {
    logger.error({ code: err?.code, heldId, context: "heldText.release" }, "Held-text release raised; outcome unknown");
    outcome = { kind: "in_doubt", code: "release_error" };
  }
  if (outcome.kind === "released") return record("released", "released", { status: outcome.status });
  const code = detailCode(outcome.code, outcome.status ? `http_${outcome.status}` : "release_in_doubt");
  try { if (await senderCancelled()) return record("withdrawn", "sender_withdrawn", { notice: false }); }
  catch { return inDoubt("reconcile_unreadable"); }
  // The route refused this attempt: release_failed, as the write fence decides it.
  if (outcome.kind === "refused") return record("release_failed", code, { status: outcome.status });
  if (outcome.kind === "retry" && !reconcile) return backToHeld(code);
  return inDoubt(code);
}

const NOTICE_RELEASED = "Your message was reviewed and sent.";
const NOTICE_REFUSED = "This message can't be sent. It doesn't meet the community guidelines.";
const NOTICE_UNRESOLVED = "Your message was reviewed, but we couldn't confirm it was sent. Check before sending it again.";
const NOTICE_REASON = { released: "released", refused: "moderator", release_failed: "release_failed", expired: "expired", unresolved: "outcome_unknown" };
const NOTICE_KIND = { released: "held_text_released", unresolved: "held_text_unresolved" };

/**
 * The sender's notice for a decided item: an inbox moderation_notice, once
 * (idempotency key per item and outcome), then notified_at. It names the
 * place (target and context, kept with the decision record), so a delayed
 * notice locates it too. A notice that cannot be written answers "pending" and
 * the maintenance job sends it.
 */
export async function notifySender(row, { db = supabase, createEvent = null } = {}) {
  // List 03 part 2: the sender's open apps reread GET /held-text now instead of at the next poll.
  emitHeldTextChanged({ userId: row.user_id, heldId: row.id, state: row.state });
  const released = row.state === "released";
  const message = released ? NOTICE_RELEASED : row.state === "unresolved" ? NOTICE_UNRESOLVED : NOTICE_REFUSED;
  const target = { type: row.target_type ?? null, id: row.target_id ?? null };
  const context = objectOr(row.target_context);
  const locatable = (released || row.state === "unresolved") && target.type && target.id;
  try {
    const create = createEvent || (await import("../../roraArch/models/inboxModel.js")).createInboxEvent;
    await create({
      userId: Number(row.user_id), actorId: null, eventType: "moderation_notice", status: "unread",
      message,
      targetType: "held_text", targetId: row.id,
      navTarget: locatable ? { route: target.type, id: target.id, context } : {},
      actorUsername: "Rora Moderation", actorPfp: null, actorDisplayName: "Rora Moderation",
      actionPayload: { kind: NOTICE_KIND[row.state] || "held_text_refused", heldId: row.id, surface: row.surface,
        target, context, ...fieldsOf(row), reason: NOTICE_REASON[row.state] || "refused",
        guidelinesPath: released || row.state === "unresolved" ? null : GUIDELINES_PATH },
      idempotencyKey: `held_text_${row.id}_${row.state}`,
      bodyPreview: message,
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
 * At expiry, an item whose release is in doubt (or whose claim went stale) is
 * closed from the durable record, without a write: the sender's tombstone →
 * withdrawn; a receipt → released (the sender is told it was sent); otherwise,
 * in a receipt namespace, release_failed through the database's write fence
 * (released / operation_committed if the write commits before or while it
 * waits; otherwise no write of the operation can ever commit), and with no
 * receipt namespace, unresolved. Returns the notice result, or null when
 * another worker holds it.
 */
async function closeReleasing(db, current, now, { notify }) {
  if (!idleInDoubt(current) && !staleClaim(current, now)) return null;
  const claimedAt = iso(now);
  const { data: taken, error } = await db.from(TABLE)
    .update({ release_claimed_at: claimedAt, release_claimed_by: null, release_in_doubt_at: current.release_in_doubt_at ?? current.release_claimed_at })
    .eq("id", current.id).eq("state", "releasing").eq("release_claimed_at", current.release_claimed_at).select(CLAIM_COLUMNS).maybeSingle();
  if (error) throw unavailable(error);
  const row = oneRow(taken);
  if (!row) return null;
  const durability = releaseDurability(row);
  let state = durability.receipt ? "release_failed" : "unresolved", detail = durability.receipt ? "release_not_completed" : "outcome_unknown";
  if (durability.fence && (await tombstoneReason(row, durability.fence, { db })) === SENDER_CANCEL) { state = "withdrawn"; detail = "sender_withdrawn"; }
  else if (await readReleaseReceipt(row, durability, { db })) { state = "released"; detail = "released"; }
  const patch = { ...decidedPatch(state, { detail, now }), ...(state === "withdrawn" ? { notified_at: iso(now) } : {}) };
  const { data, error: recordError } = await db.from(TABLE).update(patch)
    .eq("id", row.id).eq("state", "releasing").eq("release_claimed_at", claimedAt).select(DECIDED_COLUMNS).maybeSingle();
  if (recordError) throw unavailable(recordError);
  const recorded = oneRow(data);
  if (!recorded || recorded.notified_at) return "sent";
  return notify(recorded, { db });
}

/**
 * essential.held_texts: (1) an item undecided past its 14 days expires
 * (treated as refused; the text is cleared; the sender is told), through the
 * database's write fence; (2) an item
 * whose release is in doubt past its 14 days is closed from the durable record
 * (closeReleasing; never refused, never replayed); (3) a notice that failed is
 * sent again; (4) decision records past their year are deleted. No counts out;
 * any failure fails the run (after trying the rest).
 */
export async function runHeldTextMaintenance({ now = Date.now(), batch = 100 } = {}, { db = supabase, notify = notifySender } = {}) {
  let pending = false;
  const { data: due, error } = await db.from(TABLE).select(CLAIM_COLUMNS).eq("state", "held").lt("expires_at", iso(now))
    .order("expires_at", { ascending: true }).limit(batch);
  if (error) throw failure("held_text_maintenance_unreadable", 503);
  for (const current of due || []) {
    // held → expired through the database's write fence: released /
    // operation_committed (no notice) when the sender's own write of the
    // operation committed before or while it waited, withdrawn when they had
    // cancelled it; otherwise expired, and no later write of it can commit.
    const { data, error: expireError } = await db.from(TABLE).update(decidedPatch("expired", { detail: "expired_after_14_days", now }))
      .eq("id", current.id).eq("state", "held").select(DECIDED_COLUMNS).maybeSingle();
    if (expireError) { pending = true; continue; }
    const recorded = oneRow(data);
    if (recorded && !recorded.notified_at && (await notify(recorded, { db })) !== "sent") pending = true;
  }
  const { data: stuck, error: stuckError } = await db.from(TABLE).select(CLAIM_COLUMNS).eq("state", "releasing").lt("expires_at", iso(now))
    .order("expires_at", { ascending: true }).limit(batch);
  if (stuckError) pending = true;
  for (const current of stuck || []) {
    try { const sent = await closeReleasing(db, current, now, { notify }); if (sent && sent !== "sent") pending = true; }
    catch (err) { logger.error({ code: err?.code, heldId: current.id, context: "heldText.maintenance" }, "In-doubt held text not closed now"); pending = true; }
  }
  const { data: unsent, error: unsentError } = await db.from(TABLE).select(DECIDED_COLUMNS).is("notified_at", null).in("state", DECIDED)
    .order("decided_at", { ascending: true }).limit(batch);
  if (unsentError) pending = true;
  for (const r of unsent || []) if ((await notify(r, { db })) !== "sent") pending = true;
  const { error: purgeError } = await db.from(TABLE).delete().lt("retain_until", iso(now));
  if (purgeError) pending = true;
  if (pending) throw failure("held_text_maintenance_pending", 503);
  return {};
}
