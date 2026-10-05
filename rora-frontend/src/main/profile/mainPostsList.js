/**
 * A profile's Main posts: the list behind "Main posts" in a profile's actions
 * (coordinator's settled decision, 8B Main acceptance follow-up), and the
 * pure rules it renders by.
 *
 * Once published, a Main post appeared nowhere: the Feed shows joined-Verse
 * posts only and every profile shows its Verse library
 * (`profile_verse_library_v1`). This list is the durable way back to them.
 *
 * The server's contract (backend-logic/roraArch; read here, never changed):
 *   GET /rora/main/content/list?authorUserId=&limit=1..80&before=<cursor>
 *     → { items: MainContentRow[], hasMore, nextCursor }
 *   (mainContentService.listContent → mainContentModel.listContent), newest
 *   first by (created_at, id). Who sees what is the server's alone
 *   (contracts/mainPostAudience.js): the viewer's own posts at any visibility,
 *   public posts, and friends posts only between mutual friends; never a Verse
 *   post. Two read filters follow:
 *   - moderation (moderationArch/moderation/readFilter.js annotateItem) adds
 *     `_moderation.viewerVisibility`:
 *       "full"                 visible to its audience;
 *       "under_review_notice"  held by the publication gate, or quarantined:
 *                              the author only, nobody else receives it;
 *       "own_content"          hidden (soft-hidden): the author only;
 *       "removed_notice"       removed by moderation, as its author receives
 *                              it: media emptied, caption replaced;
 *       "stripped"             removed, as anyone else receives it: an id and
 *                              nothing else, not even a cursor;
 *   - age and classification (services/contentAccessService.js
 *     applyContentAccess) may put a placeholder in a post's place,
 *     { id, cursor, restricted: true, restrictedReason, contentUnavailable },
 *     with no body, author or media, and marks the posts it lets through
 *     `sensitive` when they arrive behind a warning.
 *
 * A row (contracts/mainContentContract.js toMainContentRow): { id, postType
 * "post"|"tweet", author { userId, username, displayName, pfp }, textContent,
 * caption, media [{ url, kind }] (already projected onto the media origin),
 * counters { likeCount, commentCount }, likedByMe, contentPolicy
 * { allowLikes, allowComments, replyPermission }, videoMeta, createdAt (UTC
 * ISO), cursor "created_at|id" }. It carries no `visibility`: who a post is
 * for is not in the payload, so the list says it only if the row brings it.
 */

import { EDIT_IN_REVIEW_DETAIL } from "../contracts/editOutcome.js";
import { canDeleteMainPost, isMainPostRecord } from "../contracts/mainPostDelete.js";
import { findReportReason } from "../moderation/reportCatalog.js";

export const MAIN_POSTS_PAGE_SIZE = 20;

export const MAIN_POST_STATE = Object.freeze({
  VISIBLE: "visible",
  IN_REVIEW: "in_review",
  HIDDEN: "hidden",
  REMOVED: "removed",
  // Removed, as everyone but its author receives it.
  GONE: "gone",
  // An age or classification placeholder, or a state this app does not know.
  RESTRICTED: "restricted",
});

export const mainPostsCopy = Object.freeze({
  action: "Main posts",
  title: "Main posts",
  ownKicker: "Your profile",
  loading: "Loading posts",
  loadingMore: "Loading older posts",
  more: "Show older posts",
  moreFailed: "Older posts didn't load.",
  refreshFailed: "This didn't refresh. It's what was here before.",
  retry: "Try again",
  backToList: "All posts",
  emptyOwn: "You haven't posted on Main yet.",
  emptyOwnDetail: "Your Main posts stay here, with how each one is doing.",
  emptyOther: "No Main posts to show.",
  // Said to anyone who is not a friend, whether or not such posts exist.
  emptyOtherFriendsOnly: "Posts shared with friends only show to their friends.",
  sensitiveTitle: "Sensitive content",
  sensitiveDetail: "This post may not be for everyone.",
  sensitiveShow: "Show post",
  like: "Like",
  delete: "Delete",
  report: "Report",
  reported: "Reported",
  detailLoading: "Loading post",
  detailMissing: "This post isn't available. It may have been deleted, or it isn't shared with you.",
});

const positiveId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const statusOf = (error) => Number(error?.response?.status || 0);

/**
 * The query for one page of an author's Main posts, or null when there is no
 * author to ask about: the server reads an unparseable `authorUserId` as no
 * filter at all and lists everyone's posts, so that request is never made.
 */
export function mainPostsListParams({ authorUserId, before = null, limit = MAIN_POSTS_PAGE_SIZE } = {}) {
  const author = positiveId(authorUserId);
  if (author === null) return null;
  const size = Math.max(1, Math.min(80, Math.floor(Number(limit)) || MAIN_POSTS_PAGE_SIZE));
  const cursor = typeof before === "string" && before ? before : null;
  return cursor ? { authorUserId: author, limit: size, before: cursor } : { authorUserId: author, limit: size };
}

export function emptyMainPostsPage() {
  return { items: [], nextCursor: null, hasMore: false };
}

/**
 * Where the next page starts. The server's own cursor comes from the last row
 * the viewer received; a removed post as a non-author receives it carries no
 * cursor, so a page that ends on one answers `hasMore` with no cursor. Then
 * the last cursor the page does carry continues it (the rows after it come
 * again and are merged by id). Paging stops, rather than asking for the same
 * page again, when the page carries none or only the one it was asked from.
 */
export function pageContinuation(response, requestCursor = null) {
  if (response?.hasMore !== true) return { hasMore: false, nextCursor: null };
  const items = Array.isArray(response?.items) ? response.items : [];
  let cursor = typeof response?.nextCursor === "string" && response.nextCursor ? response.nextCursor : null;
  for (let index = items.length - 1; !cursor && index >= 0; index -= 1) {
    const candidate = items[index]?.cursor;
    if (typeof candidate === "string" && candidate) cursor = candidate;
  }
  if (!cursor || cursor === requestCursor) return { hasMore: false, nextCursor: null };
  return { hasMore: true, nextCursor: cursor };
}

/**
 * A page into the list. A first page replaces it (a refresh); an older page
 * appends. Rows are one per post id, in the server's order, newest first; a
 * post that comes again keeps its place and takes the newer copy.
 */
export function mergeMainPostsPage(current, response, { append = false, requestCursor = null } = {}) {
  const base = append && Array.isArray(current?.items) ? current.items : [];
  const incoming = Array.isArray(response?.items) ? response.items : [];
  const order = [];
  const byId = new Map();
  for (const row of [...base, ...incoming]) {
    const id = positiveId(row?.id);
    if (id === null) continue;
    const key = String(id);
    if (!byId.has(key)) order.push(key);
    byId.set(key, row);
  }
  return {
    items: order.map((key) => byId.get(key)),
    ...pageContinuation(response, append ? requestCursor : null),
  };
}

/** The list without one post (deleted, or gone when asked about). */
export function removeMainPost(page, postId) {
  const key = String(positiveId(postId));
  const items = Array.isArray(page?.items) ? page.items : [];
  return { ...page, items: items.filter((row) => String(positiveId(row?.id)) !== key) };
}

/** The list with one post's row changed by `update(row)`. */
export function patchMainPost(page, postId, update) {
  const key = String(positiveId(postId));
  const items = Array.isArray(page?.items) ? page.items : [];
  return { ...page, items: items.map((row) => (String(positiveId(row?.id)) === key ? update(row) : row)) };
}

/**
 * A row after POST /rora/main/content/:id/like answered { liked, likeCount }
 * (mainContentService.toggleLike). The server's numbers win; without them the
 * row moves by one.
 */
export function applyLikeAnswer(row, data) {
  const liked = typeof data?.liked === "boolean" ? data.liked : !row?.likedByMe;
  const answered = Number(data?.likeCount);
  const previous = Number(row?.counters?.likeCount || 0);
  const likeCount = Number.isFinite(answered) && answered >= 0 ? answered : Math.max(0, previous + (liked ? 1 : -1));
  return { ...row, likedByMe: liked, counters: { ...(row?.counters || {}), likeCount } };
}

/** What the row says it is, from the server's markers only. */
export function mainPostState(row) {
  if (!row || typeof row !== "object") return MAIN_POST_STATE.RESTRICTED;
  if (row.restricted === true || row.contentUnavailable === true) return MAIN_POST_STATE.RESTRICTED;
  const visibility = String(row._moderation?.viewerVisibility || "").toLowerCase();
  if (row._removed === true || visibility === "stripped") return MAIN_POST_STATE.GONE;
  if (visibility === "removed_notice") return MAIN_POST_STATE.REMOVED;
  if (visibility === "under_review_notice") return MAIN_POST_STATE.IN_REVIEW;
  if (visibility === "own_content") return MAIN_POST_STATE.HIDDEN;
  if (visibility === "" || visibility === "full" || visibility === "full_audit") return MAIN_POST_STATE.VISIBLE;
  // A marker this app does not know: shown as unavailable, never as visible.
  return MAIN_POST_STATE.RESTRICTED;
}

/**
 * Who a post is for, in the composer's words (PrivacySelector), when the row
 * carries it. Today's MainContentRow does not, so this is usually null; the
 * stored `followers` is Main's friends audience (mainPostAudience.js).
 */
export function mainPostAudienceLabel(visibility) {
  const value = String(visibility || "").trim().toLowerCase();
  if (value === "public") return "Public";
  if (value === "friends" || value === "followers") return "Friends";
  if (value === "private") return "Only you";
  return null;
}

const AGE_REASONS = new Set(["under_18", "age_unknown", "age_invalid", "anonymous", "mature_content_restricted"]);

function restrictedDetail(reason, isOwn) {
  const code = String(reason || "").trim().toLowerCase();
  if (code === "prohibited_content") return isOwn ? "Rora has restricted this post." : "It goes against Rora's rules.";
  if (AGE_REASONS.has(code) || code.startsWith("age_")) return "It's marked for adults.";
  if (code === "classification_unavailable" || code === "unclassified") return "It couldn't be checked just now. Try again later.";
  return isOwn ? "It can't be shown right now." : "It isn't available to you.";
}

/**
 * The state a post shows its viewer: a short label and a line saying what it
 * means, or null for an ordinary visible post (which shows who it is for to
 * its author when the row says so).
 */
export function mainPostStatus(row, { isOwn = false } = {}) {
  const state = mainPostState(row);
  switch (state) {
    case MAIN_POST_STATE.VISIBLE: {
      const audience = isOwn ? mainPostAudienceLabel(row?.visibility) : null;
      return audience ? { state, tone: "audience", label: audience, detail: "" } : null;
    }
    // The composer's words for a held post ("Your post is in review", "Only
    // you can see it until it's checked."), so the two places agree.
    case MAIN_POST_STATE.IN_REVIEW:
      return { state, tone: "review", label: "In review", detail: EDIT_IN_REVIEW_DETAIL };
    case MAIN_POST_STATE.HIDDEN:
      return { state, tone: "hidden", label: "Hidden", detail: "Only you can see it." };
    case MAIN_POST_STATE.REMOVED: {
      const reason = findReportReason(row?._moderation?.removalReasonCode);
      return {
        state,
        tone: "removed",
        label: "Removed",
        detail: `Rora removed this post. Only you can see this notice.${reason ? ` Reason: ${reason.label}.` : ""}`,
      };
    }
    case MAIN_POST_STATE.GONE:
      return { state, tone: "removed", label: "Removed", detail: "This post was removed." };
    default:
      return { state, tone: "restricted", label: "Unavailable", detail: restrictedDetail(row?.restrictedReason, isOwn) };
  }
}

/** Pictures and videos with somewhere to load them from; anything else is left out. */
export function mainPostMedia(media) {
  return (Array.isArray(media) ? media : [])
    .map((entry) => {
      const url = String((typeof entry === "string" ? entry : entry?.url) || "").trim();
      if (!url) return null;
      const declared = String((typeof entry === "string" ? "" : entry?.kind || entry?.type) || "").toLowerCase();
      if (declared === "audio") return null;
      const video = declared === "video" || (!declared && /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(url));
      return { url, kind: video ? "video" : "image" };
    })
    .filter(Boolean);
}

const firstText = (...values) => {
  for (const value of values) {
    const text = typeof value === "string" ? value.trim() : "";
    if (text) return text;
  }
  return "";
};

/**
 * Everything a list card or the detail shows for one row, decided here so the
 * component only lays it out. `listAuthorUserId` is the author the list was
 * asked for: the server lists only that author's posts, so a placeholder,
 * which carries no author, is still known to be theirs (and, on one's own
 * profile, one's own to delete).
 */
export function mainPostView(row, { viewerUserId = null, listAuthorUserId = null } = {}) {
  const id = positiveId(row?.id);
  const state = mainPostState(row);
  const viewer = positiveId(viewerUserId);
  const authorUserId = positiveId(row?.author?.userId) ?? positiveId(listAuthorUserId);
  const isOwn = viewer !== null && authorUserId !== null && viewer === authorUserId;
  const shows = state === MAIN_POST_STATE.VISIBLE || state === MAIN_POST_STATE.IN_REVIEW || state === MAIN_POST_STATE.HIDDEN;
  const known = shows || state === MAIN_POST_STATE.REMOVED;
  const interactive = state === MAIN_POST_STATE.VISIBLE && id !== null && viewer !== null;
  const policy = row?.contentPolicy && typeof row.contentPolicy === "object" ? row.contentPolicy : {};
  const author = known && row?.author ? {
    userId: authorUserId,
    username: String(row.author.username || "").replace(/^@/, ""),
    displayName: firstText(row.author.displayName, row.author.username, "Member"),
    pfp: firstText(row.author.pfp),
  } : null;
  return {
    id,
    key: id === null ? "" : String(id),
    state,
    kind: String(row?.postType || "").toLowerCase() === "tweet" ? "tweet" : "post",
    isOwn,
    author,
    // A removed post's own words are not shown, even to its author (the server
    // redacts its caption and media for exactly that).
    text: shows ? firstText(row?.textContent, row?.caption) : "",
    media: shows ? mainPostMedia(row?.media) : [],
    videoMeta: shows && row?.videoMeta && typeof row.videoMeta === "object" ? row.videoMeta : null,
    createdAt: known && typeof row?.createdAt === "string" ? row.createdAt : null,
    likeCount: Math.max(0, Number(row?.counters?.likeCount || 0) || 0),
    commentCount: Math.max(0, Number(row?.counters?.commentCount || 0) || 0),
    likedByMe: row?.likedByMe === true,
    sensitive: shows && row?.sensitive === true,
    canOpen: shows && id !== null,
    canLike: interactive && policy.allowLikes !== false,
    canComment: interactive && policy.allowComments !== false,
    canDelete: id !== null && canDeleteMainPost({ viewerUserId: viewer, authorUserId, isMainPost: isMainPostRecord(row) }),
    canReport: interactive && !isOwn,
    reportable: row?._moderation?.reportable !== false,
    status: mainPostStatus(row, { isOwn }),
  };
}

/**
 * Whose posts these are, above the list: the phone sheet's small kicker over
 * the title, and the wider screens' subtitle under it.
 */
export function mainPostsHeading({ isSelf = false, username = "", displayName = "" } = {}) {
  if (isSelf) return { kicker: mainPostsCopy.ownKicker, subtitle: "Your posts on Main, and how each one is doing." };
  const handle = String(username || "").replace(/^@/, "").trim();
  const name = String(displayName || "").trim() || (handle ? `@${handle}` : "this member");
  return { kicker: name, subtitle: `Posts by ${handle ? `@${handle}` : name} that you can see.` };
}

/** What an empty list says, honestly: nothing about posts the viewer may not see. */
export function mainPostsEmptyCopy({ isSelf = false, isFriend = false } = {}) {
  if (isSelf) return { title: mainPostsCopy.emptyOwn, detail: mainPostsCopy.emptyOwnDetail };
  return { title: mainPostsCopy.emptyOther, detail: isFriend ? "" : mainPostsCopy.emptyOtherFriendsOnly };
}

/** A list or page that did not load, in words to act on. */
export function mainPostsLoadError(error) {
  const status = statusOf(error);
  if (status === 401 || status === 440) return "Sign in again to see these posts.";
  if (status === 429) return "Too many requests at once. Wait a moment, then try again.";
  return "Posts didn't load. Check your connection and try again.";
}

/**
 * GET /rora/main/content/:id failed. A 404 is the server's answer for a post
 * that is gone and for one the viewer may not read alike (getContent and
 * guardSingleContent say so on purpose), so the words cover both.
 */
export function mainPostDetailError(error) {
  const status = statusOf(error);
  if (status === 404 || status === 400) return { missing: true, message: mainPostsCopy.detailMissing };
  if (status === 401 || status === 440) return { missing: false, message: "Sign in again to see this post." };
  if (status === 429) return { missing: false, message: "Too many requests at once. Wait a moment, then try again." };
  return { missing: false, message: "This post didn't load. Check your connection and try again." };
}

/** A like that did not go through, said where it was tapped. */
export function mainPostLikeError(error) {
  const status = statusOf(error);
  const message = String(error?.response?.data?.error || "");
  if (status === 403 && /likes disabled/i.test(message)) return "Likes are turned off for this post.";
  if (status === 404) return "This post isn't available any more.";
  if (status === 401 || status === 440) return "Sign in again to like this.";
  if (status === 429) return "Too many likes at once. Wait a moment, then try again.";
  return "That like didn't go through. Tap the heart to try again.";
}

export function compactCount(value) {
  const count = Math.max(0, Number(value || 0) || 0);
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(Math.round(count));
}

const memoryKey = (viewerUserId, authorUserId) => {
  const viewer = positiveId(viewerUserId);
  const author = positiveId(authorUserId);
  // Only one's own posts are remembered, as ProfileSection's ownProfileMemory
  // remembers only one's own profile: anyone else's load fresh every time, so
  // a post someone stopped sharing with you is never shown again from memory.
  return viewer !== null && viewer === author ? String(viewer) : null;
};

/** In memory only, never stored: what one's own list showed last, for the next open. */
export function createMainPostsMemory() {
  return new Map();
}

export function rememberMainPosts(memory, { viewerUserId, authorUserId }, page) {
  const key = memoryKey(viewerUserId, authorUserId);
  if (!key || !memory) return false;
  memory.set(key, {
    items: Array.isArray(page?.items) ? page.items : [],
    nextCursor: page?.nextCursor || null,
    hasMore: page?.hasMore === true,
  });
  return true;
}

export function rememberedMainPosts(memory, { viewerUserId, authorUserId }) {
  const key = memoryKey(viewerUserId, authorUserId);
  return key && memory ? memory.get(key) || null : null;
}
