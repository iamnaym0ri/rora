import { logger } from "../shared/logger.js";
import { supabase } from "../shared/db.js";
import { screenText, TEXT_SCREENING_CODES } from "../moderationArch/textSafety/textScreening.js";
import { holdable, holdRequest, heldResponse, HELD_TEXT_RELEASE, textDigest } from "../moderationArch/textSafety/heldTextService.js";
import { settingPathParts } from "../verseArch/shared/settingsPath.js";

/**
 * PS-SAFE-API-011: the pre-delivery text gate. Mounted AFTER request
 * validation and BEFORE the handler on every person-to-person writing surface,
 * so a refused text is never stored, delivered, pushed or indexed.
 *
 * Responses (stable contract; docs/reports/platform-sweep-2026-10/server/phase3-round2.md §3):
 *   422 { ok:false, code:"content_refused", surface, error:"This message can't be sent", guidelinesPath:"/community-guidelines" }
 *   503 { ok:false, code:"text_screening_unavailable", surface, error:"This can't be sent right now. Try again." }
 *   202 { ok:true, code:"content_held", surface, held:true, heldId, target, message, guidelinesPath }
 *       (hold tier: the write is kept for review instead; heldTextService.js)
 *
 * On a reliable route the gate first asks whether the request's operation
 * already has a receipt; if so the handler answers from it, unscreened, as
 * before (see screenTextBeforeWrite).
 */
export const COMMUNITY_GUIDELINES_PATH = "/community-guidelines";
export const REFUSED_MESSAGE = "This message can't be sent";

function valueAt(body, path) {
  return path.split(".").reduce((node, key) => (node && typeof node === "object" ? node[key] : undefined), body);
}

/** Every string a field path names, including the labels and URLs of a `links` array. */
export function collectTexts(body, fields) {
  const out = [];
  for (const field of fields) {
    // A named function collects texts a fixed path can't express.
    if (typeof field === "function") { for (const t of field(body) || []) if (typeof t === "string") out.push(t); continue; }
    const value = valueAt(body, field);
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === "string") out.push(item);
        else if (item && typeof item === "object") for (const key of ["label", "url", "title"]) if (typeof item[key] === "string") out.push(item[key]);
      }
    }
  }
  return out;
}

const UNAVAILABLE_BODY = (surface) => ({ ok: false, code: TEXT_SCREENING_CODES.UNAVAILABLE, surface, error: "This can't be sent right now. Try again." });
const REFUSED_BODY = (surface) => ({ ok: false, code: TEXT_SCREENING_CODES.REFUSED, surface, error: REFUSED_MESSAGE, guidelinesPath: COMMUNITY_GUIDELINES_PATH });

/**
 * The verdict for texts about to be written: null to proceed, otherwise the
 * exact response to send. Used by the gate and by services whose text is not
 * in the request (a forward copies the SOURCE message's text).
 */
export function textVerdict(texts, surface, { screen = screenText, userId = null } = {}) {
  const values = (texts || []).filter((t) => typeof t === "string" && t.trim());
  if (!values.length) return null;
  let result;
  try {
    result = screen(values);
  } catch (err) {
    logger.error({ err, surface, context: "textScreeningGate" }, "Text screening unavailable; write refused (fail closed)");
    return { status: 503, body: UNAVAILABLE_BODY(surface) };
  }
  if (result.decision === "allow") return null;
  // Term ids and list versions only; never the text.
  logger.info({ surface, decision: result.decision, terms: result.matched, versions: result.versions, userId,
    context: "textScreeningGate" }, "Text refused before delivery");
  return { status: 422, body: REFUSED_BODY(surface), decision: result.decision, matched: result.matched, versions: result.versions };
}

/**
 * `existingOperation(req)` (reliable routes only) answers whether this request's
 * operation already has a receipt. If it does, the handler answers from that
 * receipt (committed, conflict or expired) exactly as before the filter
 * existed, so a retry of a message committed earlier is never told it was
 * refused (011-B). A receipt that can't be read fails closed (503); nothing new
 * is written either way.
 */
export function screenTextBeforeWrite(surface, fields, { screen = screenText, existingOperation = null, hold = holdRequest } = {}) {
  if (!surface || !Array.isArray(fields) || !fields.length) throw new Error("text gate needs a surface and fields");
  const gate = async function textScreeningGate(req, res, next) {
    const texts = collectTexts(req.body, fields);
    // PS-SAFE-API-011 release: a moderator approved exactly this text on
    // exactly this surface. Only heldTextRelease.js sets this (an unregistered
    // Symbol on its own synthetic request); any other text or surface is
    // refused, and no other request can carry it.
    const release = req[HELD_TEXT_RELEASE];
    if (release) {
      const values = texts.filter((t) => typeof t === "string" && t.trim());
      if (release.surface === surface && values.length && textDigest(values) === release.digest) return next();
      return res.status(409).json({ ok: false, code: "held_text_mismatch", surface });
    }
    if (!texts.length) return next();
    if (existingOperation) {
      let exists;
      try {
        exists = await existingOperation(req);
      } catch (err) {
        logger.error({ err, surface, context: "textScreeningGate.receipt" }, "Operation receipt unreadable; write refused (fail closed)");
        return res.status(503).json(UNAVAILABLE_BODY(surface));
      }
      if (exists) return next();
    }
    const verdict = textVerdict(texts, surface, { screen, userId: req.user?.id ?? null });
    if (!verdict) return next();
    // PS-SAFE-API-011 hold tier: borderline text (and no refuse-tier term) is
    // kept for review instead of written. A request with an uploaded file is
    // not holdable and stays refused (stricter). A store failure fails closed.
    if (verdict.decision === "hold" && hold && holdable(req)) {
      try {
        const held = await hold({ req, surface, texts: texts.filter((t) => typeof t === "string" && t.trim()), matched: verdict.matched, versions: verdict.versions });
        return res.status(202).json(heldResponse(surface, held));
      } catch (err) {
        logger.error({ code: err?.code, surface, context: "textScreeningGate.hold" }, "Held text could not be stored; write refused (fail closed)");
        return res.status(503).json(UNAVAILABLE_BODY(surface));
      }
    }
    return res.status(verdict.status).json(verdict.body);
  };
  gate.textScreeningSurface = surface;
  gate.textScreeningFields = Object.freeze([...fields]);
  gate.textScreeningReceipt = existingOperation?.receiptName || null;
  return gate;
}

// ── Receipt probes: existence only, never the receipt's content ─────────────
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function probe(name, fn) { fn.receiptName = name; return fn; }
async function exists(query) {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error("operation_receipt_unavailable"), { cause: error });
  return Boolean(data);
}

/** client_operation_receipts (Idempotency-Key header): Main messages, comments, comment edits, Verse card comments, native discussions. */
export function clientOperationReceipt(kind, { db = () => supabase } = {}) {
  return probe(`client_operation_receipts:${kind}`, async (req) => {
    const key = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "");
    const userId = Number(req.user?.id ?? req.session?.user?.id);
    if (!UUID.test(key) || !Number.isFinite(userId)) return false;
    return exists(db().from("client_operation_receipts").select("operation_id")
      .eq("user_id", userId).eq("kind", kind).eq("operation_id", key.toLowerCase()).maybeSingle());
  });
}

/** verse_dm_operation_receipts (route :operationId): the staged Look Into send. */
export function lookIntoOperationReceipt({ db = () => supabase } = {}) {
  return probe("verse_dm_operation_receipts", async (req) => {
    const key = String(req.params?.operationId || "");
    const userId = Number(req.user?.id);
    if (!UUID.test(key) || !Number.isFinite(userId)) return false;
    return exists(db().from("verse_dm_operation_receipts").select("operation_id")
      .eq("user_id", userId).eq("operation_id", key.toLowerCase()).maybeSingle());
  });
}

/**
 * channel_hub_send_receipts (actor, Verse, actionKey): the Channel Hub reliable
 * send. Bound to the Verse the database receipt is keyed on (the service refuses
 * a target Verse that differs from the route's), so an action id reused in
 * another Verse is screened as the new write it is.
 */
export function channelHubActionReceipt({ db = () => supabase } = {}) {
  return probe("channel_hub_send_receipts", async (req) => {
    const key = String(req.body?.actionKey || "");
    const userId = Number(req.user?.id);
    const verseId = Number(req.body?.target?.verseId);
    if (!UUID.test(key) || !Number.isFinite(userId) || !Number.isSafeInteger(verseId)) return false;
    return exists(db().from("channel_hub_send_receipts").select("action_id")
      .eq("actor_user_id", userId).eq("verse_id", verseId).eq("action_id", key.toLowerCase()).maybeSingle());
  });
}

/** The persona profile fields the settings writes sync to the persona (verseService normalizeProfileSettingsPatch). */
export const VERSE_PROFILE_TEXT_KEYS = Object.freeze(["displayName", "username", "bio", "links"]);

/**
 * POST /verses/settings/path: a profile value written by path ("profile",
 * "profile.bio", "profile.links.0.label", ...). The path is parsed exactly as
 * the writer parses it (settingPathParts), so "profile..bio" is screened as
 * profile.bio (the handler also refuses noncanonical paths). Collects the
 * display name, username, bio and every link label and URL the write would
 * store.
 */
export function profileSettingPathTexts(body) {
  const parts = settingPathParts(body?.path);
  if (parts[0] !== "profile") return [];
  const value = body?.value;
  if (parts.length === 1) return collectTexts({ profile: value }, VERSE_PROFILE_TEXT_KEYS.map((k) => `profile.${k}`));
  if (!VERSE_PROFILE_TEXT_KEYS.includes(parts[1])) return [];
  if (typeof value === "string") return [value];
  return collectTexts({ v: Array.isArray(value) ? value : [value] }, ["v"]);
}
