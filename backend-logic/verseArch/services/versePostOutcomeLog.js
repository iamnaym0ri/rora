// PS-FUNC-API-122 (round 2.2.7, owner 8 Nov): the Verse's owner sees, in the Command Panel's Verse Logs, when a post
// to their Verse was not published or was taken down, so they know what happens in their Verse.
//
// The record is a row of the existing owner log (`verse_owner_audit_events`, read by GET /verses/:id/admin/audit,
// which the Verse Logs page already lists; no new table, no migration). Each entry carries WHEN (created_at), WHICH
// POST (target_type + target_id when a post exists), the AUTHOR (actor user + persona, as every member entry) and a
// PLAIN OUTCOME from three generic wording classes.
//
// Never recorded: the matcher, a match, a hash, a reason code, a classifier score or anything else that would reveal
// known-content detection or how a decision was reached. A known-content refusal reads exactly like any rule removal.
// Contract: verse-post-outcome-log-2026-11-08.2 (docs/reports/platform-sweep-2026-10/server/contracts/).
//
// .2 (android #2216, PS-FUNC-WEB-487): one entry per author operation and outcome (a same-key retry that is refused
// or fails again adds no row); `failed` no longer claims more than the attempt it saw; the reader pages on a keyset
// cursor and can list only these entries (ownerAuditService).
import { createHash } from "node:crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { recordOwnerAuditEvent } from "../controlPlane/ownerAuditService.js";

export const VERSE_POST_OUTCOME_CONTRACT = "verse-post-outcome-log-2026-11-08.2";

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
  { record = recordOwnerAuditEvent, db = supabase } = {},
) {
  try {
    const actionType = VERSE_POST_OUTCOME_ACTIONS[outcome];
    const verse = positive(verseId);
    if (!actionType || !verse) return null;
    const kind = VERSE_POST_OUTCOME_SURFACES.includes(surface) ? surface : "post";
    const ref = operationRef(userId, operation);
    if (ref) {
      // One entry per operation and outcome, read before the write. Best effort like the log itself: the table has no
      // unique constraint, so two requests under one key that are refused at the same instant can both write (a
      // concurrent double submit; sequential retries never do). An unreadable check writes nothing rather than risk
      // a duplicate.
      const { data: prior, error: priorError } = await db.from("verse_owner_audit_events").select("id")
        .eq("verse_id", verse).eq("action_type", actionType).contains("metadata", { operation: ref }).limit(1);
      if (priorError || (Array.isArray(prior) && prior.length)) return null;
    }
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
    });
  } catch (err) {
    logger.warn({ err, context: "versePostOutcomeLog" }, "Verse post outcome could not be logged");
    return null;
  }
}

/** The surface of a stored post from its metadata (never trusted for authority; display only). */
export function postSurface(metadata) {
  if (metadata && typeof metadata === "object") {
    if (metadata.showcase) return "showcase_work";
    if (metadata.reader) return "reader_work";
  }
  return "post";
}

/**
 * A post's moderation state became `removed` (an automated decision, an async media review or a moderator). Records
 * one "removed" entry for its Verse, at most once per post. Fire-and-forget from the moderation write path.
 */
export async function noteVersePostRemoved(postId, { db = supabase, record = recordOwnerAuditEvent } = {}) {
  try {
    const id = positive(postId);
    if (!id) return null;
    const { data: post, error } = await db.from("rora_posts")
      .select("id, verse_id, user_id, verse_subaccount_id, metadata").eq("id", id).maybeSingle();
    if (error || !post) return null;
    const verseId = positive(post.verse_id);
    if (!verseId) return null;
    const { data: prior, error: priorError } = await db.from("verse_owner_audit_events").select("id")
      .eq("verse_id", verseId).eq("action_type", VERSE_POST_OUTCOME_ACTIONS.removed).eq("target_id", String(id)).limit(1);
    if (priorError || (Array.isArray(prior) && prior.length)) return null;
    return await recordVersePostOutcome({ verseId, userId: post.user_id, personaId: post.verse_subaccount_id, postId: id,
      outcome: "removed", surface: postSurface(post.metadata) }, { record });
  } catch (err) {
    logger.warn({ err, context: "versePostOutcomeLog.removed" }, "Verse post removal could not be logged");
    return null;
  }
}
