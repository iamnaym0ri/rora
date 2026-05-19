// SELF-VERSE REBUILD — Phase 3 Shared Content Substrate
// Owner: shared core (boundary-aware between predefined and self verse)
// Policy: Canonical entry point for the per-instance vs. per-template content
//   keying decision. Every self-verse-aware reader and writer in verseArch/
//   delegates the "which subaccount", "which post pool", and "what verse_id
//   does this row carry" decisions to this module, so the predefined /
//   self-verse boundary lives in exactly one place. Mirrors the boundary-aware
//   shape of moderationArch/moderationHooks.js.
// Future-phase repair: Phase 7 (main-system instance-aware logic) — once the
//   predefined entry handler is modernized, the legacy fall-through here can
//   be tightened to a hard error.
// See: docs/self-verse-rebuild/phase-3/PHASE_3_READ_PATH_MODEL.md
//      docs/self-verse-rebuild/phase-3/PHASE_3_WRITE_PATH_MODEL.md

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as verseModel from "../verseModel.js";

const PREDEFINED_AESTHETICS_TYPE = "aesthetics";

function normalizeVerseType(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "aesthetic" ? PREDEFINED_AESTHETICS_TYPE : normalized;
}

function coerceVerseId(value) {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/**
 * Resolve the viewer subaccount for a request.
 *
 * The boundary rule:
 *   - verseId present  → Mode 2 (membership-aware lookup keyed on (user_id,
 *     verse_id)). Self-verse reads and writes use this path.
 *   - verseId absent   → Mode 1 (legacy versetype-keyed lookup). Predefined
 *     Aesthetics reads and writes use this path.
 *
 * Phase 7 adds one narrow escape hatch: callers that already know the verse
 * category from the verse row may pass `modeOverride: "predefined"` or
 * `"self-verse"` so they still consume the substrate instead of bypassing it
 * with a raw `fetchSubAccountUser(...)` call. This is required for mixed
 * chat/entry surfaces while predefined rows still tolerate legacy
 * `verse_id IS NULL` subaccounts.
 *
 * The substrate does not invent a new identity model. It delegates to
 * verseModel.fetchSubAccountUser, which Phase 2 made dual-mode.
 *
 * @param {object} args
 * @param {number} args.userId
 * @param {string} args.verseType
 * @param {number|null} [args.verseId]
 * @param {"predefined"|"self-verse"|null} [args.modeOverride]
 * @returns {Promise<object|null>} subaccount row (with .membership when Mode 2)
 */
export async function fetchSubAccountUserForRequest({
  userId,
  verseType,
  verseId,
  modeOverride = null,
}) {
  const numericUser = Number(userId);
  if (!Number.isFinite(numericUser) || numericUser <= 0) return null;

  const normalizedType = normalizeVerseType(verseType);
  const numericVerse = coerceVerseId(verseId);

  if (modeOverride === "self-verse") {
    if (!numericVerse) return null;
    return verseModel.fetchSubAccountUser(numericUser, normalizedType, numericVerse);
  }

  if (modeOverride === "predefined") {
    return verseModel.fetchSubAccountUser(numericUser, normalizedType);
  }

  if (numericVerse) {
    return verseModel.fetchSubAccountUser(numericUser, normalizedType, numericVerse);
  }

  return verseModel.fetchSubAccountUser(numericUser, normalizedType);
}

// Cache for verses.is_predefined lookups. Predefined-ness is immutable for the
// lifetime of a verse row, so this cache is safe across the process lifetime.
const _isPredefinedCache = new Map();

async function verseIsPredefined(numericVerseId) {
  if (_isPredefinedCache.has(numericVerseId)) {
    return _isPredefinedCache.get(numericVerseId);
  }
  const { data, error } = await supabase
    .from("verses")
    .select("is_predefined")
    .eq("verse_id", numericVerseId)
    .maybeSingle();
  if (error) {
    logger.warn(
      { err: error, verseId: numericVerseId },
      "verseIsPredefined lookup failed; treating as non-predefined"
    );
    return false;
  }
  const result = !!data?.is_predefined;
  _isPredefinedCache.set(numericVerseId, result);
  return result;
}

/**
 * Fetch the post pool for a verse instance (self verse) or template
 * (predefined). Returns the same row shape regardless of which path is taken.
 *
 *   - verseId absent OR points to a predefined verse → legacy RPC,
 *     template-scoped (matches authors by versetype).
 *   - verseId points to a self-verse                 → V2 RPC, instance-scoped
 *     (filtered by p.verse_id = String(verseId)).
 *
 * The predefined-vs-self-verse branch follows verseArch/shared/OWNERSHIP.md:
 * "Where a behavior differs by category, the code must branch explicitly on
 * is_predefined." Predefined post pools (e.g. the Aesthetic Verse, which has
 * 1k+ posts tagged with verse_id='aesthetics' and not the numeric instance id)
 * keep the legacy template-scoped semantics; self-verses get instance scope.
 *
 * @param {object} args
 * @param {number} args.userId
 * @param {number} args.viewerSubaccountId
 * @param {number|null} [args.verseId]
 * @returns {Promise<Array<object>>}
 */
export async function fetchSelfVerseFeedPool({ userId, viewerSubaccountId, verseId }) {
  const numericUser = Number(userId);
  const numericSub = Number(viewerSubaccountId);
  if (!Number.isFinite(numericUser) || numericUser <= 0) return [];
  if (!Number.isFinite(numericSub) || numericSub <= 0) return [];

  const numericVerse = coerceVerseId(verseId);

  // Predefined verses (and verseId-absent calls) stay on the template-scoped
  // legacy pool. Only self-verses go through the instance-scoped v2 RPC.
  if (numericVerse == null || (await verseIsPredefined(numericVerse))) {
    return verseModel.getVersePostsForSubaccount(numericUser, numericSub);
  }

  const { data, error } = await supabase.rpc(
    "all_verse_posts_with_users_and_likes_v2",
    {
      p_user_id: numericUser,
      p_verse_subaccount_id: numericSub,
      p_verse_id_filter: String(numericVerse),
    }
  );

  if (error) throw error;
  return data || [];
}

/**
 * Decide the value to write into rora_posts.verse_id at post-creation time.
 *
 * PHASE-10B: callers must declare `mode` explicitly so the substrate
 * boundary refuses self-verse fallback silently. Two modes:
 *
 *   - `mode: "self-verse"` — verseId is required. If missing, throws
 *     `SelfVerseFallbackRefused`. Self-verse posts are always
 *     instance-keyed; a missing verseId is a caller bug, not a
 *     legacy migration case.
 *
 *   - `mode: "predefined"` — preserves the legacy fall-through:
 *       * verseId present → `String(numericVerseId)`.
 *       * verseId absent  → verseType string (predefined Aesthetics
 *         keeps its `'aesthetics'` literal post.verse_id).
 *
 * @param {object} args
 * @param {"self-verse"|"predefined"} args.mode  Required. The caller's
 *   declared posting context. Defaults to `"predefined"` when omitted
 *   for backward compatibility, with a warning log so the omission is
 *   observable.
 * @param {string} args.verseType
 * @param {number|null} [args.verseId]
 * @param {number} [args.userId]    Optional, only used for log context.
 * @param {string} [args.context]   Optional, only used for log context.
 * @returns {string} the value to write into posts.verse_id
 * @throws {Error} `SelfVerseFallbackRefused` when mode is "self-verse"
 *   but verseId is missing.
 */
export function resolveSelfVersePostVerseId({ mode, verseType, verseId, userId, context }) {
  const numericVerse = coerceVerseId(verseId);
  const callerMode = mode === "self-verse" || mode === "predefined" ? mode : null;

  if (callerMode === "self-verse") {
    if (numericVerse) return String(numericVerse);
    const err = new Error(
      "SelfVerseFallbackRefused: self-verse post requires a numeric verseId; received none"
    );
    err.code = "SELF_VERSE_FALLBACK_REFUSED";
    err.context = context || "resolveSelfVersePostVerseId";
    throw err;
  }

  if (callerMode == null) {
    logger.warn(
      { userId, verseType, context: context || "resolveSelfVersePostVerseId" },
      "resolveSelfVersePostVerseId called without explicit mode; defaulting to 'predefined' for back-compat (Phase 10B fence)"
    );
  }

  if (numericVerse) return String(numericVerse);

  const normalizedType = normalizeVerseType(verseType) || PREDEFINED_AESTHETICS_TYPE;

  logger.warn(
    { userId, verseType: normalizedType, context: context || "resolveSelfVersePostVerseId" },
    "Predefined post verse_id fall-through (no verseId supplied; using legacy template literal)"
  );

  return normalizedType;
}
