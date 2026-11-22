// VERSE POST STATS EVENTS (REFINEMENT List 02 S1)
// ============================================================================
// Owner, 21 Nov 2026: a star, a comment or a view only showed after "you have to
// reload the whole Verse". Every stat writer now calls `signalVersePostStats`
// (realtimeArch/verseStatsSignal.js) after its write commits; this module
// coalesces those calls per post and publishes one `verse.stats.changed` on
// `verse.stats:<verseId>` (realtimeContract.js has the payload contract).
//
// Coalescing: at most one event per post per second on this instance, trailing.
// The first signal arms a 1 s timer; signals inside the window are absorbed; the
// event is built when the timer fires, so it carries the values as they are
// then. A signal that lands while an event is being built arms the next window.
//
// Counts are read through the engagement read with no viewer (the counts every
// viewer starts from), and a count goes out only when it is the same for every
// viewer (see `viewerIndependentKinds`). Nothing here throws into a caller: a
// failure is logged and the event goes out without counts, or not at all.
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { POST_SURFACE } from "../../realtimeArch/realtimeContract.js";
import { emitVerseStatsChanged } from "../../realtimeArch/realtimeEmit.js";
import { ENGAGEMENT_KINDS, engagementKind, readEngagementCounts, verseOffersShare } from "./postEngagement.js";
import { postSurface, verseIdOf, visibleToMembers } from "./postPublicationEvents.js";

export const STATS_WINDOW_MS = 1000;
const MAX_PENDING = 5000;
// More people behind one count than this and the count is not checked for blocks: it is left out (the client re-reads).
export const ACTOR_CHECK_CAP = 500;
const ID_RE = /^[1-9][0-9]{0,17}$/;
const POST_COLUMNS = "id, user_id, verse_id, verse_type, visibility, metadata, save_count";
const idOf = (value) => (value != null && ID_RE.test(String(value).trim()) ? String(value).trim() : null);
const count = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

async function checked(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/** The user ids behind one count of a post, or null when there are more than the cap. */
async function actorsOf(db, kind, postId) {
  const base = kind === "likes" ? db.from("rora_post_likes").select("user_id").eq("post_id", Number(postId))
    : kind === "comments" ? db.from("rora_comments").select("user_id").eq("post_id", Number(postId))
      : db.from("saved_content").select("user_id").eq("content_type", "reader_work").eq("content_id", String(postId));
  const rows = await checked(base.limit(ACTOR_CHECK_CAP + 1));
  if ((rows || []).length > ACTOR_CHECK_CAP) return null;
  return [...new Set((rows || []).map((row) => Number(row.user_id)).filter((id) => Number.isSafeInteger(id) && id > 0))];
}

/** Which of these people are in a block, either side (contact_allowed_v1's test). Null when it can't be told. */
async function blockedAmong(db, ids) {
  if (!ids.length) return new Set();
  const limit = 1000;
  const [asBlocker, asBlocked] = await Promise.all([
    checked(db.from("user_blocks").select("user_id, blocked_user_id").eq("kind", "block").in("user_id", ids).limit(limit)),
    checked(db.from("user_blocks").select("user_id, blocked_user_id").eq("kind", "block").in("blocked_user_id", ids).limit(limit)),
  ]);
  if ((asBlocker || []).length >= limit || (asBlocked || []).length >= limit) return null;
  const wanted = new Set(ids);
  const out = new Set();
  for (const row of [...(asBlocker || []), ...(asBlocked || [])]) {
    for (const id of [Number(row.user_id), Number(row.blocked_user_id)]) if (wanted.has(id)) out.add(id);
  }
  return out;
}

/**
 * Of these block-filtered counts, which are the same for every viewer right now.
 *
 * The engagement read drops a like, comment or Reader save made by someone in a
 * block with the viewer (contact_allowed_v1, either side), and a reply whose
 * parent's author is. When none of the people behind a count is in any block,
 * every viewer gets the no-viewer number; otherwise the count differs by viewer
 * and is left out. A count of zero has nobody behind it, so it always qualifies.
 */
export async function viewerIndependentKinds(postId, kinds, numbers, db = supabase) {
  const out = new Set();
  const actorsByKind = new Map();
  for (const kind of kinds) {
    if (!numbers[kind]) { out.add(kind); continue; }
    actorsByKind.set(kind, await actorsOf(db, kind, postId));
  }
  const all = [...new Set([...actorsByKind.values()].filter(Boolean).flat())];
  const blocked = all.length ? await blockedAmong(db, all) : new Set();
  for (const [kind, actors] of actorsByKind) {
    if (!actors || !blocked) continue;
    if (!actors.some((id) => blocked.has(id))) out.add(kind);
  }
  return out;
}

/**
 * The event for one post as it is now, or null when nothing should be sent
 * (not in a Verse, gone, not listed to members, or held/removed).
 */
export async function buildVerseStatsEvent(postId, { db = supabase, readCounts = readEngagementCounts } = {}) {
  const id = idOf(postId);
  if (!id) return null;
  const post = await checked(db.from("rora_posts").select(POST_COLUMNS).eq("id", Number(id)).maybeSingle());
  const verseId = verseIdOf(post);
  if (!post || !verseId || !visibleToMembers(post)) return null;
  const surface = postSurface(post);
  if (surface === POST_SURFACE.MAIN_POST) return null;
  const event = { verseId, postId: id, surface };

  const { rows, available } = await readCounts(null, [Number(id)], { supabase: db });
  if (!available) return event;
  const row = rows.get(id);
  // The no-viewer read hides a held or removed post (and one of a hidden account): its list drops it anyway.
  if (!row) return null;

  const kind = engagementKind(post);
  let verse = null;
  try {
    verse = await checked(db.from("verses")
      .select("verse_id, visibility, is_predefined, key:compiled_payload->manifest->recipe->>key")
      .eq("verse_id", Number(verseId)).maybeSingle());
  } catch (err) {
    logger.warn({ err: { code: err?.code }, context: "verse.stats.verse" }, "Verse read failed; shares left out");
  }
  const recipeKey = verse?.key || (kind === ENGAGEMENT_KINDS.SHOWCASE ? "showcase" : kind === ENGAGEMENT_KINDS.READER ? "reader" : null);

  // The post read's members for this kind (buildEngagement), with their no-viewer numbers.
  const counts = { views: count(row.view_count) };
  if (verse && verseOffersShare(verse, recipeKey)) counts.shares = count(row.share_count);
  const filtered = {};
  if (kind === ENGAGEMENT_KINDS.SHOWCASE) filtered.stars = ["likes", count(row.like_count)];
  if (kind === ENGAGEMENT_KINDS.POST) filtered.likes = ["likes", count(row.like_count)];
  filtered.comments = ["comments", count(row.comment_count)];
  if (kind === ENGAGEMENT_KINDS.READER) filtered.saves = ["saves", count(row.save_count)];
  // Board saves (other recipes) are the post's own counter, the same for every viewer.
  if (kind === ENGAGEMENT_KINDS.POST) counts.saves = count(post.save_count);

  const sources = [...new Set(Object.values(filtered).map(([source]) => source))];
  const numbers = Object.fromEntries(Object.values(filtered).map(([source, value]) => [source, value]));
  let same = new Set();
  try {
    same = await viewerIndependentKinds(id, sources, numbers, db);
  } catch (err) {
    logger.warn({ err: { code: err?.code }, context: "verse.stats.blocks" }, "Block check failed; filtered counts left out");
  }
  for (const [key, [source, value]] of Object.entries(filtered)) if (same.has(source)) counts[key] = value;
  return { ...event, counts };
}

/**
 * The per-post coalescer. `build(postId)` returns the event or null; `emit`
 * publishes it. Timers are injectable so the window can be tested exactly.
 */
export function createVerseStatsCoalescer({
  windowMs = STATS_WINDOW_MS,
  build = buildVerseStatsEvent,
  emit = emitVerseStatsChanged,
  schedule = (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; },
  log = logger,
  maxPending = MAX_PENDING,
} = {}) {
  const posts = new Map(); // postId -> { timer, building, again }

  async function flush(postId) {
    const state = posts.get(postId);
    if (!state) return;
    state.timer = null;
    state.building = true;
    try {
      const event = await build(postId);
      if (event) emit(event);
    } catch (err) {
      log.warn({ err: { code: err?.code, message: err?.message }, context: "verse.stats" }, "Verse stats event not sent");
    } finally {
      state.building = false;
      if (state.again) {
        state.again = false;
        state.timer = schedule(() => flush(postId), windowMs);
      } else {
        posts.delete(postId);
      }
    }
  }

  function note(postId) {
    const id = idOf(postId);
    if (!id) return false;
    const state = posts.get(id);
    if (state) {
      if (state.building && !state.timer) state.again = true;
      return true;
    }
    if (posts.size >= maxPending) return false;
    const fresh = { timer: null, building: false, again: false };
    posts.set(id, fresh);
    fresh.timer = schedule(() => flush(id), windowMs);
    return true;
  }

  return { note, pending: () => posts.size };
}

let shared = null;
/** The process-wide coalescer every stat writer feeds (through verseStatsSignal.js). */
export function noteVersePostStatsChanged(postId) {
  shared ||= createVerseStatsCoalescer();
  return shared.note(postId);
}

/** A moderation decision on a comment: the post it is on gets an event. */
export async function noteCommentStatsChanged(commentId, { db = supabase } = {}) {
  const id = idOf(commentId);
  if (!id) return false;
  const row = await checked(db.from("rora_comments").select("post_id").eq("id", Number(id)).maybeSingle());
  return row?.post_id ? noteVersePostStatsChanged(row.post_id) : false;
}

/** Test seam: forget the process-wide coalescer. */
export function __resetVerseStatsForTest() { shared = null; }
