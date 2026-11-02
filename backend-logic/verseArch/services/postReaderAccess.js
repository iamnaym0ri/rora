/**
 * PS-SEC-API-071 (P1, release 2.2.3): which posts a READER may receive in a post list they did not write.
 *
 * The Verse feed and Post Focus never return a post another person may not read: their SQL keeps only rows whose
 * moderation state is visible (verse_feed_candidates_v1, verse_post_detail_v1), the predefined path keeps only
 * public posts or the reader's own, and a self-Verse post goes through the central membership rule
 * (filterSelfVersePostsByVisibility). The persona profile list, the saved list and the board reads skipped both
 * rules, so another viewer received the persona's Only-me posts, posts still held by their checks (#286: "everyone
 * else sees nothing until it clears") and moderation-removed posts, with their text and media references.
 *
 * This is that rule once, for list endpoints:
 *   - the post's author keeps every own post (the endpoint's owner view decides how it renders);
 *   - anyone else gets a post only when
 *       its moderation state is visible and not waiting for a decision (the read filter's normal-viewer rule:
 *       removed, quarantined, soft_hidden and pending_review are all withheld), and
 *       its visibility admits them: on a self-Verse the central membership rule; on the predefined path only a
 *       public (or legacy NULL) post, exactly verse_post_detail_v1's predicate;
 *   - a post that no longer exists is dropped.
 * Lifecycle, contact (blocks) and account privacy stay with the caller's existing authority
 * (filterPostsByPrivateAccess), and the age rule with applyContentAccess.
 *
 * FAILS CLOSED: if the moderation state or the post rows cannot be read, it throws, and the caller answers an
 * error rather than an unfiltered list.
 */
import { supabase } from "../../shared/db.js";
import { ModerationStateUnavailableError } from "../../moderationArch/moderation/repository.js";
import { filterSelfVersePostsByVisibility, verseIsPredefined } from "../shared/verseContentSubstrate.js";

const CHUNK = 400;

/** A reader never sees more than this many of one persona's posts listed; beyond it the total is not claimed. */
export const PERSONA_POST_SCAN_CAP = 5000;

function chunks(values) {
  const out = [];
  for (let start = 0; start < values.length; start += CHUNK) out.push(values.slice(start, start + CHUNK));
  return out;
}

function positiveId(value) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function viewerUserIdOf(viewerSubAcc) {
  return positiveId(viewerSubAcc?.user_id ?? viewerSubAcc?.userId);
}

/** Post ids whose moderation state withholds them from a normal reader. */
export async function readerHiddenPostIds(ids, db = supabase) {
  const unique = [...new Set((ids || []).filter((id) => id != null).map(String))];
  const hidden = new Set();
  for (const part of chunks(unique)) {
    const { data, error } = await db
      .from("moderation_subject_state")
      .select("subject_id, visibility_state, decision_state")
      .eq("subject_type", "post")
      .in("subject_id", part);
    if (error) throw new ModerationStateUnavailableError(undefined, { cause: error });
    for (const row of data || []) {
      const notVisible = row.visibility_state != null && row.visibility_state !== "visible";
      if (notVisible || row.decision_state === "pending_review") hidden.add(String(row.subject_id));
    }
  }
  return hidden;
}

/** The access columns of the given posts, by String(id). Missing ids are posts that no longer exist. */
export async function fetchPostAccessRows(ids, db = supabase) {
  const unique = [...new Set((ids || []).map(positiveId).filter(Boolean))];
  const byId = new Map();
  for (const part of chunks(unique)) {
    const { data, error } = await db
      .from("rora_posts")
      .select("id, user_id, verse_id, verse_subaccount_id, visibility")
      .in("id", part);
    if (error) throw Object.assign(new Error("Post access cannot be verified"), { code: "post_access_unavailable", status: 503, cause: error });
    for (const row of data || []) byId.set(String(row.id), row);
  }
  return byId;
}

async function permittedByVisibility(rows, viewerSubAcc) {
  const viewerUserId = viewerUserIdOf(viewerSubAcc);
  const allowed = new Set();
  const selfVerse = new Map();
  for (const row of rows) {
    if (viewerUserId != null && Number(row.user_id) === viewerUserId) {
      allowed.add(String(row.id));
      continue;
    }
    const verseId = positiveId(row.verse_id);
    if (verseId != null && !(await verseIsPredefined(verseId))) {
      if (!selfVerse.has(verseId)) selfVerse.set(verseId, []);
      selfVerse.get(verseId).push(row);
    } else if (row.visibility == null || row.visibility === "public") {
      allowed.add(String(row.id));
    }
  }
  for (const [verseId, list] of selfVerse) {
    const visible = await filterSelfVersePostsByVisibility({
      posts: list.map((row) => ({ id: row.id })),
      userId: viewerUserId,
      viewerSubaccountId: viewerSubAcc?.id,
      verseId,
    });
    for (const post of visible) allowed.add(String(post.id));
  }
  return allowed;
}

/**
 * The reader rule over rows that already carry the access columns (id, user_id, verse_id, visibility). Keeps the
 * order. The caller still applies lifecycle, contact and privacy.
 */
export async function filterPostRowsForReader(rows, { viewerSubAcc } = {}) {
  const list = Array.isArray(rows) ? rows.filter((row) => row && row.id != null) : [];
  if (!list.length) return [];
  const viewerUserId = viewerUserIdOf(viewerSubAcc);
  const isOwn = (row) => viewerUserId != null && Number(row.user_id) === viewerUserId;
  const hidden = await readerHiddenPostIds(list.filter((row) => !isOwn(row)).map((row) => row.id));
  const candidates = list.filter((row) => isOwn(row) || !hidden.has(String(row.id)));
  const allowed = await permittedByVisibility(candidates, viewerSubAcc);
  return list.filter((row) => allowed.has(String(row.id)));
}

/**
 * The reader rule over list items of any shape (board items, saved posts, post pools): their access columns are
 * read by id. Keeps the order; drops items whose post no longer exists. `ownIds` names the readable items the
 * viewer wrote (PS-FUNC-API-734: the caller gives those the owner projection).
 */
export async function readPostItemsForViewer(items, { viewerSubAcc, getId = (item) => item?.id } = {}) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return { readable: [], ownIds: new Set() };
  const rows = await fetchPostAccessRows(list.map(getId));
  const readableRows = await filterPostRowsForReader([...rows.values()], { viewerSubAcc });
  const keep = new Set(readableRows.map((row) => String(row.id)));
  const viewerUserId = viewerUserIdOf(viewerSubAcc);
  const ownIds = new Set(readableRows
    .filter((row) => viewerUserId != null && Number(row.user_id) === viewerUserId)
    .map((row) => String(row.id)));
  return { readable: list.filter((item) => keep.has(String(getId(item)))), ownIds };
}

/** readPostItemsForViewer without the ownership answer. */
export async function filterPostItemsForReader(items, options = {}) {
  return (await readPostItemsForViewer(items, options)).readable;
}
