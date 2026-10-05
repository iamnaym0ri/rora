/**
 * Deleting one's own Main post (8B Main acceptance: an author-only Delete,
 * confirmed first, and the post leaves the screen only once the server says
 * it is gone).
 *
 * The server's contract (backend-logic/roraArch):
 *   DELETE /rora/main/content/:postId (mainController.js, rate limit "delete")
 *   → mainContentService.deleteContent: deletes the row only if its user_id
 *     is the signed-in account and its verse_type is null, i.e. one's own Main
 *     post (mainContentModel.deleteOwnedMainContent / getOwnedMainContentRows),
 *     with its saves, likes and comments, then queues the media purge.
 *   200 { deleted: true, postId }
 *   404 { error: "Content not found" } when no such own Main post exists:
 *       already deleted (a retry after a lost answer), or never one's own Main
 *       post. The Delete is offered only on one's own Main post, so for it a
 *       404 means "gone" and the post is removed like a 200.
 *   400 a bad id; 401 signed out; 429 too many deletes; 5xx/no answer: unknown.
 *
 * No journal (useReliableAction): that is for creates, which need an
 * idempotency key and an operation receipt so a retry never posts twice. A
 * delete cannot happen twice, and its retry is exact without one: a 404 after
 * a lost answer is the same outcome as the 200. Nothing needs to survive a
 * restart either: an unconfirmed delete leaves the post where it was.
 *
 * Verse posts are never deleted here (their own route is
 * /verses/aesthetic/posts/:id with the Verse's context).
 */

export const MAIN_POST_DELETE_OUTCOME = Object.freeze({
  REMOVED: "removed",
  GONE: "gone",
  AUTH: "auth",
  RATE: "rate",
  FAILED: "failed",
});

const postNoun = (postKind) => (postKind === "tweet" ? "tweet" : "post");

export const mainPostDeleteCopy = Object.freeze({
  title: (postKind) => `Delete this ${postNoun(postKind)}?`,
  body: "It's removed from Rora for everyone, with its likes, comments and saves. This can't be undone.",
  cancel: "Keep it",
  confirm: "Delete",
  pending: "Deleting…",
  retry: "Try again",
  [MAIN_POST_DELETE_OUTCOME.AUTH]: "Sign in again to delete this.",
  [MAIN_POST_DELETE_OUTCOME.RATE]: "Too many deletes at once. Wait a moment, then try again.",
  [MAIN_POST_DELETE_OUTCOME.FAILED]: "It wasn't deleted. Check your connection and try again.",
});

const positiveId = (value) => {
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : null;
};

/**
 * A Main post, as opposed to a Verse post or recipe work: no Verse identity
 * at all. The fields are the ones the app's Main rows and packets carry
 * (mainContentContract toMainContentRow; feed packets' content).
 */
export function isMainPostRecord(post) {
  if (!post || typeof post !== "object") return false;
  const verseType = post.verseType ?? post.verse_type ?? post.content?.verseType ?? null;
  const verseId = post.verseId ?? post.verse_id ?? post.content?.verseId ?? null;
  return !verseType && !verseId;
}

/** Only the author of a Main post is offered its Delete; both ids must be known. */
export function canDeleteMainPost({ viewerUserId, authorUserId, isMainPost }) {
  const viewer = positiveId(viewerUserId);
  const author = positiveId(authorUserId);
  return Boolean(isMainPost) && viewer !== null && author !== null && viewer === author;
}

const failure = ({ outcome, message }) => Object.assign(new Error(message), { outcome, removed: false });

/** A failed DELETE, classified: "gone" counts as removed (see above). */
export function mainPostDeleteOutcome(error) {
  const status = Number(error?.response?.status || 0);
  if (status === 404) return { outcome: MAIN_POST_DELETE_OUTCOME.GONE, removed: true, message: "" };
  if (status === 401 || status === 440) return { outcome: MAIN_POST_DELETE_OUTCOME.AUTH, removed: false, message: mainPostDeleteCopy[MAIN_POST_DELETE_OUTCOME.AUTH] };
  if (status === 429) return { outcome: MAIN_POST_DELETE_OUTCOME.RATE, removed: false, message: mainPostDeleteCopy[MAIN_POST_DELETE_OUTCOME.RATE] };
  return { outcome: MAIN_POST_DELETE_OUTCOME.FAILED, removed: false, message: mainPostDeleteCopy[MAIN_POST_DELETE_OUTCOME.FAILED] };
}

/**
 * DELETE one's own Main post. Resolves { outcome, removed: true } once the
 * server has no such post (200, or 404 after an earlier success); otherwise
 * rejects with { outcome, removed: false, message } and the post stays.
 */
export async function deleteMainPost(http, postId) {
  const id = positiveId(postId);
  if (id === null) throw failure({ outcome: MAIN_POST_DELETE_OUTCOME.FAILED, message: mainPostDeleteCopy[MAIN_POST_DELETE_OUTCOME.FAILED] });
  try {
    await http.delete(`/rora/main/content/${id}`);
    return { outcome: MAIN_POST_DELETE_OUTCOME.REMOVED, removed: true };
  } catch (error) {
    const result = mainPostDeleteOutcome(error);
    if (result.removed) return result;
    throw failure(result);
  }
}
