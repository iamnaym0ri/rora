/**
 * PS-SAFE-API-011, the hold tier (contract: docs/reports/platform-sweep-2026-10/
 * server/contracts/held-text-contract.json). A write whose text matches a
 * hold-tier term is not performed: the request is kept in public.held_texts
 * (migration 11), invisible to everyone but the sender, until a moderator
 * decides (part 2: the portal decision, release as the original write, the
 * 14-day expiry). The text exists only while held.
 */
import { createHash } from "node:crypto";
import { supabase } from "../../shared/db.js";
import { normalizeText } from "./textScreening.js";
import { logger } from "../../shared/logger.js";

export const HELD_MESSAGE = "This message can't be sent until it's reviewed.";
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
  const row = {
    user_id: userId, surface, route_method: String(req.method || "POST").toUpperCase(),
    route_path: String(req.route?.path || req.path || "").slice(0, 200) || "/",
    kind: req.method === "POST" ? "create" : "edit",
    target_type: target.type, target_id: target.id, operation_key: key,
    request: { params: { ...(req.params || {}) }, body: req.body ?? null, text: texts.join("\n") },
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
  return { ok: true, code: "content_held", surface, held: true, heldId: held.heldId, target: held.target, message: HELD_MESSAGE, guidelinesPath: "/community-guidelines" };
}

/** GET /rora/main/held-text: the caller's OWN items still held (at most 50, newest first). */
export async function listOwnHeldTexts({ userId, surface = null, targetType = null, targetId = null }, { db = supabase } = {}) {
  let query = db.from(TABLE).select("id, surface, target_type, target_id, kind, request, state, created_at")
    .eq("user_id", Number(userId)).eq("state", "held");
  if (surface) query = query.eq("surface", surface);
  if (targetType) query = query.eq("target_type", targetType);
  if (targetId) query = query.eq("target_id", String(targetId));
  const { data, error } = await query.order("created_at", { ascending: false }).limit(50);
  if (error) throw Object.assign(new Error("held_text_unavailable"), { code: "held_text_unavailable", cause: error });
  return (data || []).map((r) => ({ heldId: r.id, surface: r.surface, target: { type: r.target_type, id: r.target_id }, kind: r.kind,
    text: typeof r.request?.text === "string" ? r.request.text : "", state: r.state, createdAt: r.created_at }));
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
