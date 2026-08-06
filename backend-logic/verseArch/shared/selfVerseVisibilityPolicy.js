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

function readerArchivedAt(post) {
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
  if (readerArchivedAt(post)) {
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

