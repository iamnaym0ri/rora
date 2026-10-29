import { logger } from "../shared/logger.js";
import { screenText, TEXT_SCREENING_CODES } from "../moderationArch/textSafety/textScreening.js";

/**
 * PS-SAFE-API-011: the pre-delivery text gate. Mounted AFTER request
 * validation and BEFORE the handler on every person-to-person writing surface,
 * so a refused text is never stored, delivered, pushed or indexed.
 *
 * Responses (stable contract; docs/reports/platform-sweep-2026-10/server/phase3-round2.md §3):
 *   422 { ok:false, code:"content_refused", surface, error:"This message can't be sent", guidelinesPath:"/community-guidelines" }
 *   503 { ok:false, code:"text_screening_unavailable", surface, error:"This can't be sent right now. Try again." }
 * The hold tier (202 content_held) is reserved: no term is in it in this source.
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

export function screenTextBeforeWrite(surface, fields, { screen = screenText } = {}) {
  if (!surface || !Array.isArray(fields) || !fields.length) throw new Error("text gate needs a surface and fields");
  const gate = function textScreeningGate(req, res, next) {
    const texts = collectTexts(req.body, fields);
    if (!texts.length) return next();
    let result;
    try {
      result = screen(texts);
    } catch (err) {
      logger.error({ err, surface, context: "textScreeningGate" }, "Text screening unavailable; write refused (fail closed)");
      return res.status(503).json({ ok: false, code: TEXT_SCREENING_CODES.UNAVAILABLE, surface, error: "This can't be sent right now. Try again." });
    }
    if (result.decision === "allow") return next();
    // Term ids and list versions only; never the text.
    logger.info({ surface, decision: result.decision, terms: result.matched, versions: result.versions, userId: req.user?.id ?? null,
      context: "textScreeningGate" }, "Text refused before delivery");
    return res.status(422).json({ ok: false, code: TEXT_SCREENING_CODES.REFUSED, surface, error: REFUSED_MESSAGE,
      guidelinesPath: COMMUNITY_GUIDELINES_PATH });
  };
  gate.textScreeningSurface = surface;
  gate.textScreeningFields = Object.freeze([...fields]);
  return gate;
}
