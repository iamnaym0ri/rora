// PS-FUNC-API-122 (round 2.2.7, owner 8 Nov): the Verse's owner sees, in the Command Panel's Verse Logs, when a post
// to their Verse was not published or was taken down, so they know what happens in their Verse.
//
// The record is a row of the existing owner log (`verse_owner_audit_events`, read by GET /verses/:id/admin/audit,
// which the Verse Logs page already lists). Each entry carries WHEN (created_at), WHICH POST (target_type + target_id
// when a post exists), the AUTHOR (actor user + persona, as every member entry) and a PLAIN OUTCOME from three generic
// wording classes.
//
// Never recorded: the matcher, a match, a hash, a reason code, a classifier score or anything else that would reveal
// known-content detection or how a decision was reached. A known-content refusal reads exactly like any rule removal.
// Contract: verse-post-outcome-log-2026-11-08.3 (docs/reports/platform-sweep-2026-10/server/contracts/).
//
// .3 (iMac #2219/#2224, PS-FUNC-API-767/768; migration 46): once-only is the DATABASE's guarantee, not a read before
// the write. `refused` and `failed` are written here and a partial unique index keeps one entry per (Verse, outcome,
// author operation): a duplicate insert is an existing entry. `removed` is written by the database itself (a trigger
// on moderation_subject_state), so every removal path - the API's moderation repository, a moderator, the media
// worker or a SQL function such as migration 27's reader_work_file_parent_v1 - is logged, once per post.
import { createHash } from "node:crypto";
import { logger } from "../../shared/logger.js";
import { recordOwnerAuditEvent } from "../controlPlane/ownerAuditService.js";

export const VERSE_POST_OUTCOME_CONTRACT = "verse-post-outcome-log-2026-11-08.3";

/** Action types (the owner log's action_type). Authored entries: the author is the actor. */
export const VERSE_POST_OUTCOME_ACTIONS = Object.freeze({
  refused: "verse.post.refused",
  removed: "verse.post.removed",
  failed: "verse.post.failed",
});

/** The only texts an entry can carry. Generic by design (see the header). */
export const VERSE_POST_OUTCOME_SUMMARIES = Object.freeze({
  refused: "A post wasn't published. It didn't meet the rules for posting here.",
  removed: "A post was taken down after it was posted. It didn't meet the rules for posting here.",
  // Recorded only for an attempt that wrote nothing; a later retry of the same operation may still post, so the text
  // speaks about that attempt only.
  failed: "A post didn't go through because of a problem on Rora's side. Nothing was posted that time.",
});

/** The owner log's action types for these entries (the reader's `kind=post_outcomes` filter). */
export const VERSE_POST_OUTCOME_ACTION_TYPES = Object.freeze(Object.values(VERSE_POST_OUTCOME_ACTIONS));

/** What the post was: a Verse post, a Showcase work or a Reader work. */
export const VERSE_POST_OUTCOME_SURFACES = Object.freeze(["post", "showcase_work", "reader_work"]);

const positive = (value) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/**
 * The author operation an entry belongs to, as an opaque reference: the author's own key (the composer operation or
 * the create's Idempotency-Key) never reaches the owner. Scoped to the author, so two authors' keys never collide.
 * Null when the create carried no usable key (an unkeyed attempt is its own operation).
 */
export function operationRef(userId, operation) {
  const actor = positive(userId);
  const key = typeof operation === "string" ? operation.trim().toLowerCase() : "";
  if (!actor || !/^[a-z0-9][a-z0-9._:-]{7,127}$/.test(key)) return null;
  return `op_${createHash("sha256").update(`verse-post-outcome.v1\u0000${actor}\u0000${key}`).digest("hex").slice(0, 32)}`;
}

/**
 * Record one outcome. Never throws and never blocks the request that observed it (the owner log is best-effort by
 * contract: its writer logs and returns null on failure). A post outside a numbered Verse (no verse id) has no owner
 * log and is skipped.
 */
export async function recordVersePostOutcome(
  { verseId, userId = null, personaId = null, postId = null, outcome, surface = "post", operation = null, traceId = null } = {},
  { record = recordOwnerAuditEvent } = {},
) {
  try {
    const actionType = VERSE_POST_OUTCOME_ACTIONS[outcome];
    const verse = positive(verseId);
    if (!actionType || !verse) return null;
    const kind = VERSE_POST_OUTCOME_SURFACES.includes(surface) ? surface : "post";
    const ref = operationRef(userId, operation);
    // One entry per (Verse, outcome, operation): migration 46's index refuses a second one atomically, whatever the
    // timing, and the writer treats that duplicate as the existing entry ({ duplicate: "ignore" }).
    return await record({
      verseId: verse,
      actorUserId: positive(userId),
      actorSubaccountId: positive(personaId),
      actionType,
      targetType: kind,
      targetId: positive(postId) ? String(positive(postId)) : null,
      summary: VERSE_POST_OUTCOME_SUMMARIES[outcome],
      metadata: { contract: VERSE_POST_OUTCOME_CONTRACT, outcome, surface: kind, ...(ref ? { operation: ref } : {}) },
      traceId: typeof traceId === "string" ? traceId : null,
      duplicate: "ignore",
    });
  } catch (err) {
    logger.warn({ err, context: "versePostOutcomeLog" }, "Verse post outcome could not be logged");
    return null;
  }
}
