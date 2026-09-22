/**
 * Resolving the Verse a piece of feedback is about (Track A / A2c, R2).
 *
 * A client may say which Verse it is writing about. The server believes the
 * id only after checking that this person can actually reach that Verse, and
 * it never believes anything else the client says about it: the recipe key and
 * recipe instance are read from the database, not from the request.
 *
 * WHY A SNAPSHOT. A Verse can be migrated to another recipe. If a breakdown
 * read today's recipe for feedback written a year ago, the old request would
 * silently re-file itself under the new shape. The recipe is therefore stamped
 * at submission and never updated afterwards.
 *
 * It reuses the existing access contract (`versePreviewAccess`) and the
 * existing membership lookup rather than inventing a seventh copy of either.
 */
import { versePreviewAccess } from "../../verseArch/contracts/versePreviewAccess.js";
import { getActiveRecipeInstanceForVerse } from "../../verseArch/services/recipeInstanceService.js";
import { normalizeRecipeIdentity } from "../../verseArch/shared/verseInstanceRef.js";
import { fetchActiveMembership, fetchVerseById } from "../../verseArch/verseModel.js";
import { logger } from "../../shared/logger.js";

export const VERSE_CONTEXT_ERROR = Object.freeze({
  INVALID: "invalid_verse",
  UNREACHABLE: "verse_not_accessible",
});

export function readVerseId(value) {
  if (value === null || value === undefined || value === "") return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * `{ ok: true, context }` when this user may attach this Verse, where context
 * is `{ verseId, recipeKey, recipeInstanceId }`. `{ ok: false, code }`
 * otherwise. Never throws: feedback must still be submittable when the recipe
 * lookup is having a bad day — in that case the Verse is attached with a null
 * recipe rather than the submission being refused.
 */
export async function resolveFeedbackVerseContext({
  verseId,
  userId,
  deps = { fetchVerseById, fetchActiveMembership, getActiveRecipeInstanceForVerse },
}) {
  const id = readVerseId(verseId);
  if (!id) return { ok: false, code: VERSE_CONTEXT_ERROR.INVALID };

  let verse = null;
  try {
    verse = await deps.fetchVerseById(id);
  } catch (error) {
    logger.warn({ err: error, verseId: id, where: "feedback.verseContext" }, "Could not read the Verse for feedback");
    return { ok: false, code: VERSE_CONTEXT_ERROR.UNREACHABLE };
  }
  if (!verse) return { ok: false, code: VERSE_CONTEXT_ERROR.UNREACHABLE };

  // The same contract the preview route uses. Anything short of `full` —
  // including an invite-only Verse reachable by invitation — cannot be named
  // in feedback, because the person cannot be said to be inside it.
  const access = await versePreviewAccess({
    verse,
    userId,
    invite: null,
    membership: deps.fetchActiveMembership,
  });
  if (access !== "full") return { ok: false, code: VERSE_CONTEXT_ERROR.UNREACHABLE };

  let recipeKey = null;
  let recipeInstanceId = null;
  try {
    const instance = await deps.getActiveRecipeInstanceForVerse(id);
    if (instance) {
      recipeKey = instance.recipe_key || null;
      recipeInstanceId = instance.id || null;
    } else {
      // Pinned-legacy Verses have no instance row; the identity helper reads
      // the compiled manifest or the builder config instead.
      const identity = normalizeRecipeIdentity({ verse, recipeInstance: null });
      recipeKey = identity?.recipeKey || null;
      recipeInstanceId = identity?.recipeInstanceId || null;
    }
  } catch (error) {
    logger.warn({ err: error, verseId: id, where: "feedback.recipeSnapshot" },
      "Could not stamp the recipe for this feedback; attaching the Verse without it");
  }

  return { ok: true, context: { verseId: id, recipeKey, recipeInstanceId } };
}
