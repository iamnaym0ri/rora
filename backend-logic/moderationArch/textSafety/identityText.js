import { screenText, TEXT_SCREENING_CODES } from "./textScreening.js";
import { publicTextLevel } from "./publicTextLevels.js";

/**
 * Public identity text (owner, 25 Nov 2026, #2840): the same levels as public
 * writing (publicTextLevels.js), on the text that names or describes an account
 * or a Verse.
 *
 *   names (a Main display name, a Verse's name or slug, a persona's display
 *   name or username): level 1 (the extreme list) and level 2 (aimed at
 *   someone, graphic sexual). Density never applies to a name.
 *   other identity text (a Verse's tagline, description and notes, bios):
 *   levels 1, 2 and 3.
 *
 * An invite-only Verse's identity text is not checked (the callers ask
 * textPolicy.js first). Pure: no database, no network. Throws when a list
 * cannot be loaded, and the callers refuse (fail closed).
 */
export const NAME_FIELD = /(^|\.)(name|displayname|username|slug)$/i;
export const isNameField = (field) => typeof field === "string" && NAME_FIELD.test(field.trim());

// The same bodies as middlewares/textScreeningGate.js (a test holds them equal).
export const REFUSED_MESSAGE = "This message can't be sent";
export const COMMUNITY_GUIDELINES_PATH = "/community-guidelines";

/**
 * Levels 1-3 for one identity text: null, or { decision: "refuse" | "hold",
 * refusal (null for level 1), message, matched, versions, rule }.
 */
export function identityTextLevel(text, { name = false, screen = screenText, levels = publicTextLevel } = {}) {
  const values = [String(text ?? "")].filter((t) => t.trim());
  if (!values.length) return null;
  const listed = screen(values);
  if (listed.decision !== "allow") {
    return { decision: listed.decision, refusal: null, message: REFUSED_MESSAGE, matched: listed.matched, versions: listed.versions, rule: "extreme" };
  }
  const hit = levels ? levels(values, { density: !name }) : null;
  return hit ? { decision: "refuse", refusal: hit.refusal, message: hit.message, matched: [], versions: [hit.version], rule: hit.rule } : null;
}

/** The 422 a refused name or identity text answers (the gate's content_refused body). */
export function identityRefusalBody(surface, hit) {
  return hit.refusal
    ? { ok: false, code: TEXT_SCREENING_CODES.REFUSED, refusal: hit.refusal, surface, error: hit.message, message: hit.message, guidelinesPath: COMMUNITY_GUIDELINES_PATH }
    : { ok: false, code: TEXT_SCREENING_CODES.REFUSED, surface, error: REFUSED_MESSAGE, guidelinesPath: COMMUNITY_GUIDELINES_PATH };
}

/**
 * A Main display name about to be saved: null to proceed, or { status, body }
 * (422 refused; 503 when the lists cannot be read, nothing saved).
 */
export function displayNameRefusal(name, surface = "main_display_name", options = {}) {
  let hit;
  try { hit = identityTextLevel(name, { ...options, name: true }); }
  catch { return { status: 503, body: { ok: false, code: TEXT_SCREENING_CODES.UNAVAILABLE, surface, error: "This can't be saved right now. Try again." } }; }
  return hit ? { status: 422, body: identityRefusalBody(surface, hit), hit } : null;
}

/**
 * The policy's identity blocklist, kept only for the entries the levels don't
 * cover (#2840): an entry the extreme list or levels 2-3 already refuse is
 * dropped from the identity check (the levels decide it); the rest (doxxing
 * and scam phrasings today) still apply. An entry that can't be judged is kept.
 */
export function identityBlocklistKeeps(entry) {
  const term = typeof entry === "string" ? entry : entry?.term;
  if (!term || !String(term).trim()) return false;
  try { return screenText([term]).decision === "allow" && !publicTextLevel([term]); }
  catch { return true; }
}
