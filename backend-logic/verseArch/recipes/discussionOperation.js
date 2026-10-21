import { supabase } from "../../shared/db.js";
import { filterComments } from "../../moderationArch/moderationHooks.js";
import { getBidirectionalBlockedIds } from "../../roraArch/models/blockModel.js";
import { requestOperation, readOperationResult } from "../../roraArch/reliability/operationIdentity.js";
import { resolveMuteState } from "../services/channelHubChatAuthority.js";

export class DiscussionOperationError extends Error {
  constructor(code, message, httpStatus) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

// The matching body field is intentional: older native routes reject unknown
// keys BEFORE writing. A new client must never have its operation header
// silently ignored by an older API and then retry an unreceipted comment.
export async function nativeDiscussionOperation(req, recipe) {
  const key = req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"];
  const bodyKey = req.body?.operationId;
  if (!key && bodyKey === undefined) return null;
  if (!key || typeof bodyKey !== "string" || bodyKey.toLowerCase() !== String(key).toLowerCase()) {
    throw Object.assign(new Error("invalid_operation_identity"), { code: "invalid_operation_identity", status: 400 });
  }
  return requestOperation({
    headers: { "idempotency-key": key }, body: req.body,
    params: { recipe, verseId: String(Number(req.params.id)), workId: String(Number(req.params.workId)) },
  }, req.user?.id ?? req.session?.user?.id, "main_comment");
}

function visibleRow(row) {
  return row && (!row._moderation?.moderationState || row._moderation.moderationState === "visible");
}

async function replayResult(operation, { work, userId, db, filter }) {
  const row = await readOperationResult(operation, db);
  if (!row) return null;
  // Receipt ownership is already checked; bind its result to the exact work
  // too, and do not project removed/held comments as successful visible rows.
  if (Number(row.user_id) !== userId || Number(row.post_id) !== Number(work.id)
    || !visibleRow((await filter([row], userId))[0])) {
    throw Object.assign(new Error("operation_committed_unavailable"), {
      code: "operation_committed_unavailable", status: 410, committed: true,
    });
  }
  return row;
}

/**
 * VERSE-B6 SH-1 — the member mute is the Verse's, not only Channel Hub's.
 *
 * The shared member moderation (`POST /verses/:id/members/:subaccountId/
 * moderate`, action `mute`) writes `verse_memberships.metadata.muted_until` for
 * a member of ANY recipe, and the Command Panel offers it in every recipe's
 * Members section. Until now only Channel Hub's chat write read it, so muting a
 * Reader or Showcase member reported success and changed nothing. A muted
 * member reads as before (silenced, not ejected) but cannot comment, reply or
 * edit in native discussions until the mute lapses. The owner is never muted.
 * Expiry and parsing follow `resolveMuteState` exactly.
 */
export async function readNativeDiscussionMute(context, { db = supabase } = {}) {
  if (context?.isOwner || context?.membership?.id == null) return { muted: false, until: null };
  const { data, error } = await db.from("verse_memberships")
    .select("metadata").eq("id", context.membership.id).maybeSingle();
  if (error) throw error;
  return resolveMuteState(data);
}

export function nativeDiscussionMutedError(until) {
  return Object.assign(
    new DiscussionOperationError("comment_muted", "You're muted in this Verse for now.", 403),
    { details: { mutedUntil: until } },
  );
}

export async function assertNativeDiscussionNotMuted(context, options) {
  const mute = await readNativeDiscussionMute(context, options);
  if (mute.muted) throw nativeDiscussionMutedError(mute.until);
}

export async function createNativeDiscussionRow({ recipe, context, work, text, parentId, operation }, {
  db = supabase, filter = filterComments, blockedIds = getBidirectionalBlockedIds,
} = {}) {
  const userId = Number(context.userId);
  if (!["reader", "showcase_wall"].includes(recipe)) throw new Error("Unknown native discussion recipe");
  if (operation && (operation.kind !== "main_comment" || operation.userId !== userId)) {
    throw Object.assign(new Error("invalid_operation_identity"), { code: "invalid_operation_identity", status: 400 });
  }
  // Callers have just resolved exact active membership and the native work.
  // Recover a committed reply even when its former parent has since vanished.
  const previous = operation && await replayResult(operation, { work, userId, db, filter });
  if (previous) return previous;
  if (work.metadata?.allowComments === false) {
    throw new DiscussionOperationError("comments_disabled", "Comments are disabled for this work.", 403);
  }
  // After the replay above, so a receipted comment committed BEFORE a mute
  // still answers its own retry truthfully.
  const mute = await readNativeDiscussionMute(context, { db });
  if (mute.muted) throw nativeDiscussionMutedError(mute.until);
  if (parentId !== null) {
    const { data: parent, error } = await db.from("rora_comments")
      .select("id, post_id, parent_comment_id, user_id, text, verse_subaccount_id, created_at")
      .eq("id", parentId).eq("post_id", work.id).maybeSingle();
    if (error) throw error;
    const blocked = new Set((await blockedIds(userId)).map(Number));
    if (!parent || parent.parent_comment_id !== null || blocked.has(Number(parent.user_id))
      || !visibleRow((await filter([parent], userId))[0])) {
      throw new DiscussionOperationError("comment_not_found", "Comment not found.", 404);
    }
  }
  const args = { p_verse_id: context.verseId, p_work_id: Number(work.id),
    p_actor_user_id: userId, p_text: text, p_parent_comment_id: parentId };
  const rpc = operation ? "create_recipe_comment_reliable_v1"
    : recipe === "reader" ? "create_reader_comment_v1" : "create_showcase_comment_v1";
  if (operation) Object.assign(args, { p_recipe: recipe, p_operation_id: operation.id, p_request_hash: operation.requestHash });
  const { data, error } = await db.rpc(rpc, args);
  if (error?.code === "23505" && operation) {
    const committed = await replayResult(operation, { work, userId, db, filter });
    if (committed) return committed;
  }
  if (operation && ["42883", "42P01", "PGRST202", "PGRST205"].includes(error?.code)) {
    // No unkeyed fallback. Rolling out the API before its database dependency
    // fails closed and cannot create an unreceipted submission.
    throw new DiscussionOperationError("comment_operation_unavailable", "Reliable comment submission is temporarily unavailable.", 503);
  }
  if (["P0002", "23503"].includes(error?.code)) {
    throw new DiscussionOperationError("comment_target_unavailable", "This discussion is no longer available.", 404);
  }
  if (error?.code === "22023") throw new DiscussionOperationError("comment_invalid", "Invalid comment or reply target.", 400);
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}
