// Release 2.2.19k (owner brief S1): one engagement object for every surface.
//
// Owner, 19 Nov 2026:
//   Showcase: "intead of a like button in the showcase verse there will be a star button … golden star"
//             (19 Nov: existing likes are kept as stars — the star IS the like row, so counts carry over);
//   Reader:   "this one wont have a like stat at all nor a star … The reader recipie will prioritze views, shares and
//             saves as its main signals";
//   linking:  "whenver someone stars a showcase work it will be linked , same as comments / discussion and if its not a
//             invite only verse then the share button also linked as ussual".
//
// One read (migration 60's post_engagement_v1) feeds the Joined feed, the single and DM packets, DM shared-post cards,
// the Showcase and Reader runtimes and /content/counts, so a work shows the same numbers everywhere. When the read is
// unavailable (migration 60 not applied, or a transient error) the cached columns on the row are used instead, which is
// exactly what 2.2.19j showed — never an error.
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { catalogGeneration } from "../../verseArch/shared/legacyVerseCatalog.js";

export const ENGAGEMENT_VERSION = 1;
export const ENGAGEMENT_KINDS = Object.freeze({ SHOWCASE: "showcase", READER: "reader", POST: "post" });
const BATCH = 50;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const count = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
const positiveId = (value) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** The engagement kind of a post row: a Showcase work, a Reader work, or any other post. */
export function engagementKind(post) {
  const metadata = isObject(post?.metadata) ? post.metadata : {};
  if (isObject(metadata.showcase) && String(metadata.showcase.kind || "") === "work") return ENGAGEMENT_KINDS.SHOWCASE;
  if (isObject(metadata.reader)) return ENGAGEMENT_KINDS.READER;
  return ENGAGEMENT_KINDS.POST;
}

/** S1.2: the refusal every like writer answers for a Reader work (the like rows are kept, never shown). */
export const LIKES_NOT_OFFERED = Object.freeze({
  ok: false,
  code: "LIKES_NOT_OFFERED",
  error: "Reader works don't take likes.",
  userMessage: "Reader works don't take likes.",
});

/** S1.4: the refusal every share path answers for a post (or the card) of an invite-only Verse. */
export const SHARE_NOT_ALLOWED_INVITE_ONLY = Object.freeze({
  ok: false,
  code: "SHARE_NOT_ALLOWED",
  reason: "invite_only",
  error: "This Verse is invite-only, so its posts can't be shared.",
  userMessage: "This Verse is invite-only, so its posts can't be shared.",
});
export const VERSE_SHARE_NOT_ALLOWED_INVITE_ONLY = Object.freeze({
  ...SHARE_NOT_ALLOWED_INVITE_ONLY,
  error: "This Verse is invite-only, so it can't be shared.",
  userMessage: "This Verse is invite-only, so it can't be shared. Send an invite link instead.",
});
/** 2.2.19k (owner: "share button ( ONLY if its a public verse)"): the same refusal for a Verse that is not public. */
export const SHARE_NOT_ALLOWED_NOT_PUBLIC = Object.freeze({
  ok: false,
  code: "SHARE_NOT_ALLOWED",
  reason: "not_public",
  error: "This Verse isn't public, so its posts can't be shared.",
  userMessage: "This Verse isn't public, so its posts can't be shared.",
});
export const VERSE_SHARE_NOT_ALLOWED_NOT_PUBLIC = Object.freeze({
  ...SHARE_NOT_ALLOWED_NOT_PUBLIC,
  error: "This Verse isn't public, so it can't be shared.",
  userMessage: "This Verse isn't public, so it can't be shared. Send an invite link instead.",
});

/** The refusal for sharing a Verse (`whole`) or one of its posts, or null when it may be shared. */
export function shareRefusal(verse, { whole = false, recipeKey = null } = {}) {
  if (verseOffersShare(verse, recipeKey)) return null;
  if (verseIsInviteOnly(verse, recipeKey)) return whole ? VERSE_SHARE_NOT_ALLOWED_INVITE_ONLY : SHARE_NOT_ALLOWED_INVITE_ONLY;
  return whole ? VERSE_SHARE_NOT_ALLOWED_NOT_PUBLIC : SHARE_NOT_ALLOWED_NOT_PUBLIC;
}

/** True when this post is a Reader work (likes are not offered for it). */
export function isReaderWork(post) {
  return engagementKind(post) === ENGAGEMENT_KINDS.READER;
}

/**
 * Whether this Verse, or a post of it, may be shared at all. A post outside any Verse (Main) shares as before. Only a
 * public Verse offers a share (owner, 19 Nov 2026: "share button ( ONLY if its a public verse)"): an invite-only Verse
 * (the Library's rule: a first-generation Verse, or visibility not public/unlisted) and an unlisted one offer none.
 * A row read without its visibility is judged by the first-generation rule alone (callers select it explicitly).
 */
export function verseOffersShare(verse, recipeKey = null) {
  if (!verse) return true;
  if (verseIsInviteOnly(verse, recipeKey)) return false;
  return verse.visibility == null || verse.visibility === "public";
}

/**
 * The Library's shelf rule (verseEngagementService.verseAccessClass, restated here so a feed read does not import the
 * engagement service's media stack): invite-only = a first-generation Verse, or visibility not public/unlisted.
 */
export function verseIsInviteOnly(verse, recipeKey = null) {
  if (!verse) return false;
  const firstGeneration = catalogGeneration(verse, recipeKey) === "first_generation";
  // A row read without its visibility is not evidence of invite-only (callers select it explicitly).
  if (verse.visibility == null) return firstGeneration;
  return firstGeneration || !["public", "unlisted"].includes(verse.visibility);
}

function readerDiscussionEnabled(post) {
  const reader = isObject(post?.metadata?.reader) ? post.metadata.reader : {};
  if (typeof reader.discussionEnabled === "boolean") return reader.discussionEnabled;
  if (isObject(reader.discussion) && typeof reader.discussion.enabled === "boolean") return reader.discussion.enabled;
  return false;
}

/**
 * The engagement object (contract S1.1) from one post row, its counts and the share rule.
 * `counts` is a post_engagement_v1 row or null (then the row's cached columns are used).
 */
export function buildEngagement(post, counts, { shareable = true } = {}) {
  const kind = engagementKind(post);
  const c = counts || {
    like_count: post?.like_count, liked_by_me: false, comment_count: post?.comment_count,
    share_count: post?.share_count, view_count: post?.view_count, save_count: 0, saved_by_me: false,
  };
  const engagement = { v: ENGAGEMENT_VERSION, kind };
  if (kind === ENGAGEMENT_KINDS.SHOWCASE) engagement.stars = { count: count(c.like_count), byMe: c.liked_by_me === true };
  if (kind === ENGAGEMENT_KINDS.POST) engagement.likes = { count: count(c.like_count), byMe: c.liked_by_me === true };
  engagement.comments = {
    count: count(c.comment_count),
    enabled: kind === ENGAGEMENT_KINDS.READER ? readerDiscussionEnabled(post) : true,
  };
  // 2.2.19n S6: viewerViewed (the reader's own counted view) lets the client add +1 at once only for a first view.
  // Absent when unknown (a signed-out reader, the cached-column fallback, or the v1 read).
  engagement.views = { count: count(c.view_count), ...(typeof c.viewed_by_me === "boolean" ? { viewerViewed: c.viewed_by_me } : {}) };
  if (kind === ENGAGEMENT_KINDS.READER) engagement.saves = { count: count(c.save_count), byMe: c.saved_by_me === true };
  engagement.shares = shareable ? { count: count(c.share_count) } : null;
  engagement.shareable = shareable === true;
  return engagement;
}

/** The 2.2.19j `stats` shape, filled from the same numbers so old and new fields agree. */
export function legacyStats(engagement, post = null) {
  const likes = engagement?.stars || engagement?.likes || null;
  return {
    likeCount: likes ? likes.count : 0,
    commentCount: engagement?.comments?.count ?? 0,
    viewCount: engagement?.views?.count ?? 0,
    shareCount: engagement?.shares?.count ?? 0,
    saveCount: engagement?.saves?.count ?? count(post?.save_count),
  };
}

// 2.2.19n (migration 66): post_engagement_v2 = v1 + viewed_by_me, and comments counted with their visible replies.
// Until v2 exists (or if it is rolled back) the v1 read is used, exactly as 2.2.19m.
export const ENGAGEMENT_READS = Object.freeze(["post_engagement_v2", "post_engagement_v1"]);
let engagementRead = ENGAGEMENT_READS[0];
let engagementReadCheckedAt = 0;
const READ_RETRY_MS = 60_000;
const missingFunction = (error) => error?.code === "PGRST202" || error?.code === "42883"
  || /could not find the function|function .* does not exist/i.test(String(error?.message || ""));
async function readBatch(db, viewer, ids) {
  if (engagementRead !== ENGAGEMENT_READS[0] && Date.now() - engagementReadCheckedAt > READ_RETRY_MS) engagementRead = ENGAGEMENT_READS[0];
  const { data, error } = await db.rpc(engagementRead, { p_viewer: viewer, p_ids: ids });
  if (!error) return data;
  if (engagementRead === ENGAGEMENT_READS[0] && missingFunction(error)) {
    engagementRead = ENGAGEMENT_READS[1];
    engagementReadCheckedAt = Date.now();
    logger.warn({ where: "postEngagement.read" }, "post_engagement_v2 is not available; using v1");
    const retry = await db.rpc(engagementRead, { p_viewer: viewer, p_ids: ids });
    if (retry.error) throw retry.error;
    return retry.data;
  }
  throw error;
}
/** Test seam: start again from v2. */
export function resetEngagementRead() { engagementRead = ENGAGEMENT_READS[0]; engagementReadCheckedAt = 0; }

/**
 * Counts for many posts in one or a few reads. Returns Map<string id, row>. A post the reader may not count is absent.
 * Throws nothing: on failure the map is empty and `available` is false (callers fall back to cached columns).
 */
export async function readEngagementCounts(viewerId, postIds, deps = {}) {
  const db = deps.supabase || supabase;
  const viewer = viewerId == null ? null : positiveId(viewerId);
  const ids = [...new Set((postIds || []).map(positiveId).filter(Boolean))];
  const rows = new Map();
  if (!ids.length) return { rows, available: true };
  try {
    for (let i = 0; i < ids.length; i += BATCH) {
      const data = await readBatch(db, viewer, ids.slice(i, i + BATCH));
      for (const row of data || []) {
        // A signed-out reader has no "by me" of any kind; v2 answers false there, which must not read as "not viewed".
        if (viewer == null) delete row.viewed_by_me;
        rows.set(String(row.post_id), row);
      }
    }
    return { rows, available: true };
  } catch (err) {
    logger.warn({ err: { code: err?.code, message: err?.message }, where: "postEngagement.read" },
      "Engagement read unavailable; using cached counts");
    return { rows: new Map(), available: false };
  }
}

/**
 * Engagement for a list of post rows. `verseFor(post)` returns the post's Verse row (with visibility,
 * is_predefined, template_key/compiled recipe) or null; `recipeKeyFor(post)` its recipe key (optional).
 * Returns Map<string id, engagement>.
 */
export async function engagementForPosts({ viewerId, posts, verseFor = () => null, recipeKeyFor = () => null }, deps = {}) {
  const list = (posts || []).filter((p) => p && positiveId(p.id));
  const { rows, available } = await readEngagementCounts(viewerId, list.map((p) => p.id), deps);
  const out = new Map();
  for (const post of list) {
    const key = String(post.id);
    const verse = verseFor(post);
    const shareable = verseOffersShare(verse, recipeKeyFor(post));
    // A post the read did not return is one the reader may not count: show zeros rather than stale cached numbers.
    const counts = available ? (rows.get(key) || {
      like_count: 0, liked_by_me: false, comment_count: 0, share_count: 0, view_count: 0, save_count: 0, saved_by_me: false,
    }) : null;
    out.set(key, buildEngagement(post, counts, { shareable }));
  }
  return out;
}
