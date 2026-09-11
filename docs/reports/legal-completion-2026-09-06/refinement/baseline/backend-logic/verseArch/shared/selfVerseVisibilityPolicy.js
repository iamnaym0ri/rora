// Pure self-Verse post visibility/lifecycle policy. IO boundaries assemble the
// viewer solely from server-owned Verse and active-membership facts.

const POST_VISIBILITY = Object.freeze({
  PUBLIC: "public",
  MEMBERS: "members",
  OWNER_ONLY: "owner_only",
});

export function normalizeSelfVersePostVisibility(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "public") return POST_VISIBILITY.PUBLIC;
  if (normalized === "followers" || normalized === "members") return POST_VISIBILITY.MEMBERS;
  if (normalized === "private" || normalized === "owner_only") return POST_VISIBILITY.OWNER_ONLY;
  return null;
}

// The soft-archive coordinate.
//
// PHASE 5b — this was the private `readerArchivedAt` and is now EXPORTED
// UNCHANGED, because a second caller needed exactly the same answer: the
// moderation service's content resolver has to know whether a post is still
// published, and reading `metadata.reader` itself would have put recipe
// identity inside a service that must not know what recipe it is drawing from.
//
// Its behaviour is deliberately NOT widened. Reader is the only recipe that
// writes an `archivedAt` today (`readerMetadata.js`), and adding a namespace no
// writer populates would change a shared visibility policy on speculation. When
// a second recipe grows a soft archive, it is added here, in one place, and
// both callers get it.
export function selfVersePostArchivedAt(post) {
  const metadata = post && typeof post.metadata === "object" && !Array.isArray(post.metadata)
    ? post.metadata
    : null;
  const reader = metadata && typeof metadata.reader === "object" && !Array.isArray(metadata.reader)
    ? metadata.reader
    : null;
  return reader?.archivedAt || null;
}

export function evaluateSelfVersePostVisibility(post, viewer = {}, options = {}) {
  const visibility = normalizeSelfVersePostVisibility(post?.visibility);
  if (!visibility) return { canView: false, reason: "UNKNOWN_VISIBILITY" };
  const viewerUserId = Number(viewer.userId);
  const ownerUserId = Number(viewer.ownerUserId);
  const authorUserId = Number(post?.user_id ?? post?.userId);
  const isOwner = Number.isFinite(viewerUserId) && viewerUserId === ownerUserId;
  const isAuthor = Number.isFinite(viewerUserId) && viewerUserId === authorUserId;
  if (selfVersePostArchivedAt(post)) {
    return options.includeArchivedOwner === true && isOwner
      ? { canView: true, reason: "ARCHIVED_OWNER" }
      : { canView: false, reason: "ARCHIVED" };
  }
  if (visibility === POST_VISIBILITY.PUBLIC) return { canView: true, reason: "PUBLIC" };
  if (visibility === POST_VISIBILITY.MEMBERS) {
    return viewer.isActiveMember === true
      ? { canView: true, reason: "MEMBER" }
      : { canView: false, reason: "NOT_ACTIVE_MEMBER" };
  }
  return isOwner || isAuthor
    ? { canView: true, reason: isOwner ? "VERSE_OWNER" : "AUTHOR" }
    : { canView: false, reason: "OWNER_ONLY" };
}

