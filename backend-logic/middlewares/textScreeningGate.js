import { logger } from "../shared/logger.js";
import { supabase } from "../shared/db.js";
import { screenText, TEXT_SCREENING_CODES } from "../moderationArch/textSafety/textScreening.js";
import { holdBlocker, holdRequest, heldResponse, HELD_TEXT_RELEASE, textDigestMatches, heldOperation, resolveHeldOperation, supersedeHeld } from "../moderationArch/textSafety/heldTextService.js";
import { settingPathParts } from "../verseArch/shared/settingsPath.js";
import { resolveTextPolicy, TEXT_POLICIES } from "../moderationArch/textSafety/textPolicy.js";
import { checkPublicSpam } from "../moderationArch/textSafety/textSpamLimits.js";
import { publicTextLevel } from "../moderationArch/textSafety/publicTextLevels.js";
import { isNameField } from "../moderationArch/textSafety/identityText.js";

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
 *
 * Owner decision, 25 Nov 2026 (textPolicy.js): the gate stays mounted on every
 * surface, but a DM or an invite-only Verse is not screened at all, and a public
 * write is screened against the extreme-only list (no hold-tier entries ship)
 * and then counted by the public spam limits (textSpamLimits.js):
 *   422 { ok:false, code:"content_refused", refusal:"duplicate_text", surface, error, message, guidelinesPath }
 *   429 { ok:false, code:"slow_down", surface, error, message, retryAfterSeconds } (Retry-After)
 *
 * #2836 (owner, 25 Nov): public text that passes the extreme list is checked
 * for levels 2 and 3 (publicTextLevels.js), refused in place, never held:
 *   422 { ok:false, code:"content_refused", refusal:"aimed_at_someone" | "less_swearing", surface, error, message, guidelinesPath }
 * The code stays content_refused so every shipped client treats it as the
 * definite refusal it is (draft kept, no retry); `error`/`message` carry the
 * level's own wording and `refusal` names it, for a client that shows it.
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
const LEVEL_BODY = (surface, level) => ({ ok: false, code: TEXT_SCREENING_CODES.REFUSED, refusal: level.refusal, surface,
  error: level.message, message: level.message, guidelinesPath: COMMUNITY_GUIDELINES_PATH });

/**
 * The verdict for texts about to be written: null to proceed, otherwise the
 * exact response to send. Used by the gate and by services whose text is not
 * in the request (a forward copies the SOURCE message's text).
 */
export function textVerdict(texts, surface, { screen = screenText, levels = publicTextLevel, userId = null } = {}) {
  const values = (texts || []).filter((t) => typeof t === "string" && t.trim());
  if (!values.length) return null;
  let result;
  let level = null;
  try {
    result = screen(values);
    // Levels 2 and 3 (#2836) only for text the extreme list allows. Callers
    // reach here for public text only (a DM or an invite-only Verse returns
    // before any screening).
    if (result.decision === "allow" && levels) level = levels(values);
  } catch (err) {
    logger.error({ err, surface, context: "textScreeningGate" }, "Text screening unavailable; write refused (fail closed)");
    return { status: 503, body: UNAVAILABLE_BODY(surface) };
  }
  if (result.decision === "allow" && level) {
    // The rule and the lexicon version only; never the text.
    logger.info({ surface, refusal: level.refusal, rule: level.rule, version: level.version, userId, context: "textScreeningGate" },
      "Public text refused before delivery");
    return { status: 422, body: LEVEL_BODY(surface, level), decision: "refuse", refusal: level.refusal, matched: [], versions: [level.version] };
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
export function screenTextBeforeWrite(surface, fields, { screen = screenText, existingOperation = null, hold = holdRequest, resolveHeld = resolveHeldOperation, supersede = supersedeHeld, policy = resolveTextPolicy, spam = checkPublicSpam, levels = publicTextLevel } = {}) {
  if (!surface || !Array.isArray(fields) || !fields.length) throw new Error("text gate needs a surface and fields");
  const receiptName = existingOperation?.receiptName || null;
  const heldDb = () => { const db = existingOperation?.db?.(); return db ? { db } : undefined; };
  const unavailable = (res, err, where) => {
    logger.error({ code: err?.code, surface, context: `textScreeningGate.${where}` }, "Write refused (fail closed)");
    return res.status(503).json(UNAVAILABLE_BODY(surface));
  };
  const gate = async function textScreeningGate(req, res, next) {
    const texts = collectTexts(req.body, fields);
    const values = texts.filter((t) => typeof t === "string" && t.trim());
    // PS-SAFE-API-011 release: a moderator approved exactly this text on
    // exactly this surface. Only heldTextRelease.js sets this (an unregistered
    // Symbol on its own synthetic request); any other text or surface is
    // refused, and no other request can carry it.
    const release = req[HELD_TEXT_RELEASE];
    if (release) {
      if (release.surface === surface && values.length && textDigestMatches(release.digest, values, { userId: req.user?.id, surface })) return next();
      return res.status(409).json({ ok: false, code: "held_text_mismatch", surface });
    }
    // Status-first (the iMac's review of fc6c3cf7, H1): an operation that
    // already has an outcome answers from it before anything is screened or
    // written. The committed receipt first, exactly as before (011-B); then a
    // held record of the same operation, whatever this request's text now is.
    const op = heldOperation(req, surface, receiptName);
    if (existingOperation && (texts.length || op)) {
      let exists;
      try { exists = await existingOperation(req); }
      catch (err) { return unavailable(res, err, "receipt"); }
      if (exists) return next();
    }
    if (op) {
      let prior;
      try { prior = await resolveHeld({ req, surface, op }, heldDb()); }
      catch (err) { return unavailable(res, err, "heldReceipt"); }
      if (prior) return res.status(prior.status).json(prior.body);
    }
    if (!texts.length) return next();
    // Private spaces are not screened (a DM, an invite-only Verse). A policy that
    // cannot be read is the public rule (textPolicy.js), never a skip.
    let textPolicy;
    try { textPolicy = await policy(surface, req); }
    catch (err) { logger.warn({ err, surface, context: "textScreeningGate.policy" }, "Text policy unavailable; the public rule applies"); textPolicy = TEXT_POLICIES.EXTREME; }
    if (textPolicy === TEXT_POLICIES.NONE) return next();
    // #2840: density never applies to a name (a display name or username field).
    const names = levels ? namesOf(req.body, fields) : null;
    const nameAware = levels && names?.size ? (values) => levels(values, { names }) : levels;
    const verdict = textVerdict(texts, surface, { screen, levels: nameAware, userId: req.user?.id ?? null });
    if (!verdict) {
      if (!spam) return next();
      let limited;
      try { limited = await spam({ surface, req, texts: values }); }
      catch (err) { logger.warn({ err, surface, context: "textScreeningGate.spam" }, "Spam limits unavailable; write allowed"); limited = null; }
      if (!limited) return next();
      if (limited.headers) res.set(limited.headers);
      return res.status(limited.status).json(limited.body);
    }
    // PS-SAFE-API-011 hold tier: borderline text (and no refuse-tier term) is
    // kept for review instead of written. A request that cannot be held (media
    // in any form, a full settings replacement, other changes in the same save,
    // an unmapped route) is refused instead, with the reason, so the client
    // keeps its draft. A store failure fails closed.
    if (verdict.decision === "hold" && hold) {
      const blocker = holdBlocker(surface, req);
      if (blocker) return res.status(422).json({ ...verdict.body, reason: blocker });
      let held;
      try { held = await hold({ req, surface, texts: values, matched: verdict.matched, versions: verdict.versions, receiptName, fields }, heldDb()); }
      catch (err) { return unavailable(res, err, "hold"); }
      if (held.resolved) return res.status(held.resolved.status).json(held.resolved.body);
      // A normal write of this operation committed while it was being held:
      // close the held copy (it can never be sent) and answer from the receipt.
      if (held.created && existingOperation && op) {
        let committed = false;
        try { committed = await existingOperation(req); }
        catch (err) { return unavailable(res, err, "receipt"); }
        if (committed) {
          try { await supersede({ heldId: held.heldId }, heldDb()); }
          catch (err) { return unavailable(res, err, "supersede"); }
          return next();
        }
      }
      return res.status(202).json(heldResponse(surface, held));
    }
    return res.status(verdict.status).json(verdict.body);
  };
  gate.textScreeningSurface = surface;
  gate.textScreeningFields = Object.freeze([...fields]);
  gate.textScreeningReceipt = existingOperation?.receiptName || null;
  return gate;
}

/** The strings of a write that are names (#2840): a name field path, or a function field's own `names`. */
export function namesOf(body, fields) {
  const names = new Set();
  for (const field of fields || []) {
    const values = typeof field === "function" ? (typeof field.names === "function" ? field.names(body) : [])
      : isNameField(field) ? collectTexts(body, [field]) : [];
    for (const value of values || []) if (typeof value === "string") names.add(value);
  }
  return names;
}

// ── Receipt probes: existence only, never the receipt's content ─────────────
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// `db` is the handle the probe reads; the gate reads a held record of the same
// operation through the same handle (one database, one answer per operation).
function probe(name, fn, db = null) { fn.receiptName = name; fn.db = db; return fn; }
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
  }, db);
}

/**
 * verse_chat_operation_receipts (Idempotency-Key header): the keyed native room send (CS6-ROOM-RETRY,
 * migration 22). Queried only when the request carries a valid key, so an unkeyed send is unaffected.
 */
export function verseChatOperationReceipt({ db = () => supabase } = {}) {
  return probe("verse_chat_operation_receipts", async (req) => {
    const key = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "");
    const userId = Number(req.user?.id ?? req.session?.user?.id);
    if (!UUID.test(key) || !Number.isFinite(userId)) return false;
    return exists(db().from("verse_chat_operation_receipts").select("operation_id")
      .eq("user_id", userId).eq("operation_id", key.toLowerCase()).maybeSingle());
  }, db);
}

/** verse_dm_operation_receipts (route :operationId): the staged Look Into send. */
export function lookIntoOperationReceipt({ db = () => supabase } = {}) {
  return probe("verse_dm_operation_receipts", async (req) => {
    const key = String(req.params?.operationId || "");
    const userId = Number(req.user?.id);
    if (!UUID.test(key) || !Number.isFinite(userId)) return false;
    return exists(db().from("verse_dm_operation_receipts").select("operation_id")
      .eq("user_id", userId).eq("operation_id", key.toLowerCase()).maybeSingle());
  }, db);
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
  }, db);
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
/** The names among them (#2840): the display name and username, written alone or inside "profile". */
profileSettingPathTexts.names = (body) => {
  const parts = settingPathParts(body?.path);
  if (parts[0] !== "profile") return [];
  if (parts.length === 1) return collectTexts({ profile: body?.value }, ["profile.displayName", "profile.username"]);
  return ["displayName", "username"].includes(parts[1]) && typeof body?.value === "string" ? [body.value] : [];
};
