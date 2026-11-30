import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { isFirstGenerationVerse } from "../../verseArch/shared/firstGenerationAdmission.js";
import { verseContextOf } from "./heldTextService.js";
import { TEXT_POLICIES } from "./textScreening.js";

/**
 * Where text is screened (owner decision, 25 Nov 2026; replaces the scope of
 * PS-SAFE-API-011, 29 Oct): private spaces are free, public text is screened
 * for extremes only.
 *
 *   none    - DMs (Main 1:1 and group conversations, Verse DMs, Look Into
 *             sends and Verse replies from Messages) and every text surface of
 *             an invite-only Verse: no refusal, no hold, no matching, no spam
 *             limit. Media keeps its own screening.
 *   extreme - public Verses (post comments, chat and Channel Hub, Reader and
 *             Showcase discussions, Verse card comments, Verse profiles) and
 *             Main comments and bios: the extreme-only term list (refused) and
 *             the public spam limits (textSpamLimits.js).
 *
 * A Verse is invite-only exactly as the catalog classifies it (verseModel
 * catalogSection): a first-generation Verse, or visibility other than public
 * or unlisted. A Verse that cannot be resolved (missing, or a read error) gets
 * the public rule: the check runs rather than being skipped on a guess.
 */
export { TEXT_POLICIES };
export const PRIVATE_TEXT_SURFACES = Object.freeze(["main_dm", "verse_dm"]);
export const VERSE_TEXT_SURFACES = Object.freeze(["verse_chat", "verse_comment", "reader_comment", "showcase_comment", "verse_card_comment", "verse_profile"]);

const CACHE_TTL_MS = 30_000;
const CACHE_MAX = 2_000;
const cache = new Map();
const POSITIVE_ID = (value) => { const n = Number(value); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const verseTypeKey = (value) => {
  const type = String(value ?? "").trim().toLowerCase();
  return type === "aesthetic" ? "aesthetics" : type;
};

/** The catalog's own rule for one Verse row (`recipeKey` from its compiled manifest). */
export async function verseRowTextPolicy(row, { db = supabase } = {}) {
  if (!row) return TEXT_POLICIES.EXTREME;
  if (!["public", "unlisted"].includes(row.visibility)) return TEXT_POLICIES.NONE;
  const firstGeneration = await isFirstGenerationVerse(
    { ...row, compiled_payload: { manifest: { recipe: { key: row.recipe_key || null } } } }, { db });
  return firstGeneration ? TEXT_POLICIES.NONE : TEXT_POLICIES.EXTREME;
}

const VERSE_COLUMNS = "verse_id, visibility, status, is_predefined, template_key, recipe_key:compiled_payload->manifest->recipe->>key";

async function loadVerse({ verseId, verseType }, db) {
  let query = db.from("verses").select(VERSE_COLUMNS);
  if (verseId != null) query = query.eq("verse_id", verseId);
  else query = query.eq("is_predefined", true).eq("template_key", verseType).order("verse_id", { ascending: true }).limit(1);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data || null;
}

async function loadPostVerse(postId, db) {
  const { data, error } = await db.from("rora_posts").select("verse_id, verse_type").eq("id", postId).eq("scope", "verse").maybeSingle();
  if (error) throw error;
  return data ? { verseId: POSITIVE_ID(data.verse_id), verseType: verseTypeKey(data.verse_type) || null } : null;
}

/**
 * The text policy of a Verse named by id, or (a predefined Verse) by type, or
 * by one of its posts. Cached briefly, as the moderation hooks cache a Verse's
 * moderation state, so a visibility change applies within 30 s.
 */
export async function verseTextPolicy({ verseId = null, verseType = null, postId = null } = {}, { db = supabase, now = Date.now } = {}) {
  let target = { verseId: POSITIVE_ID(verseId), verseType: verseTypeKey(verseType) || null };
  try {
    if (POSITIVE_ID(postId) != null) {
      // A comment belongs to the post's own Verse (the handler stores it there),
      // whatever Verse the request names.
      target = await loadPostVerse(POSITIVE_ID(postId), db);
      if (!target) return TEXT_POLICIES.EXTREME;
    }
    if (target.verseId == null && (!target.verseType || target.verseType === "self-verse")) return TEXT_POLICIES.EXTREME;
    const key = target.verseId != null ? `id:${target.verseId}` : `type:${target.verseType}`;
    const hit = cache.get(key);
    if (hit && now() - hit.at < CACHE_TTL_MS) return hit.policy;
    const policy = await verseRowTextPolicy(await loadVerse(target, db), { db });
    if (cache.size >= CACHE_MAX) cache.clear();
    cache.set(key, { policy, at: now() });
    return policy;
  } catch (err) {
    logger.warn({ err, context: "textPolicy.verse" }, "Verse text policy unavailable; the public rule applies");
    return TEXT_POLICIES.EXTREME;
  }
}

export function clearTextPolicyCache() { cache.clear(); }

/** The Verse a gated request writes into (see the module comment for which request field is authoritative). */
export function verseTargetOf(surface, req) {
  if (surface === "verse_comment") return { postId: req?.params?.postId ?? null };
  const context = verseContextOf(req || {});
  return { verseId: context.verseId ?? req?.body?.target?.verseId ?? null, verseType: context.verseType };
}

/** The text policy for one gated request. */
export async function resolveTextPolicy(surface, req, { db = supabase, now = Date.now } = {}) {
  if (PRIVATE_TEXT_SURFACES.includes(surface)) return TEXT_POLICIES.NONE;
  if (!VERSE_TEXT_SURFACES.includes(surface)) return TEXT_POLICIES.EXTREME;
  return verseTextPolicy(verseTargetOf(surface, req), { db, now });
}
