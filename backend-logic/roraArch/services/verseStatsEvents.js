// VERSE POST STATS EVENTS (REFINEMENT List 02 S1)
// ============================================================================
// Owner, 21 Nov 2026: a star, a comment or a view only showed after "you have to
// reload the whole Verse". Every stat writer now calls `signalVersePostStats`
// (realtimeArch/verseStatsSignal.js) after its write commits; this module
// coalesces those calls per post and publishes one `verse.stats.changed` on
// `verse.stats:<verseId>` (realtimeContract.js has the payload contract).
//
// Coalescing (List 02 follow-up 2): the first change of a post is sent at once
// (leading edge); changes in the following second fold into one trailing event,
// built when that second ends, so it carries the latest values. At most one
// event per post per second on this instance. The build takes three database
// round trips (the post; then counts, the Verse and the people behind each count
// in parallel; then blocks among them).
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
import { NUMERIC_VERSE_LABEL, resolvePostVerse } from "../contracts/versePostReadRule.js";

export const STATS_WINDOW_MS = 1000;
const MAX_PENDING = 5000;
// More people behind one count than this and the count is not checked for blocks: it is left out (the client re-reads).
export const ACTOR_CHECK_CAP = 500;
const ID_RE = /^[1-9][0-9]{0,17}$/;
const POST_COLUMNS = "id, user_id, verse_id, verse_type, verse_subaccount_id, visibility, metadata, save_count";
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
export async function viewerIndependentKinds(postId, kinds, numbers, db = supabase, prefetched = null) {
  const out = new Set();
  const actorsByKind = new Map();
  const needed = kinds.filter((kind) => numbers[kind]);
  for (const kind of kinds) if (!numbers[kind]) out.add(kind);
  // One round trip for every count's people (prefetched by the builder when it can).
  const sets = prefetched || await Promise.all(needed.map((kind) => actorsOf(db, kind, postId)));
  needed.forEach((kind, i) => actorsByKind.set(kind, prefetched ? prefetched[kind] : sets[i]));
  const all = [...new Set([...actorsByKind.values()].filter(Boolean).flat())];
  const blocked = all.length ? await blockedAmong(db, all) : new Set();
  for (const [kind, actors] of actorsByKind) {
    if (!actors || !blocked) continue;
    if (!actors.some((id) => blocked.has(id))) out.add(kind);
  }
  return out;
}

/**
 * List 02 follow-up 3: a post of a PREDEFINED Verse (Aesthetic and the others)
 * carries the Verse's key (`aesthetics`) in `verse_id`, not its number, so it
 * names no topic by itself. Its Verse is resolved exactly as every read does it
 * (contracts/versePostReadRule.js `resolvePostVerse`: the author's persona type,
 * the predefined Verse with that template key, and the legacy context aliases),
 * and the event goes to that Verse's numeric id, the one its client subscribes to.
 * Returns the numeric id as a string, or null.
 */
export async function predefinedVerseIdOf(post, db = supabase) {
  const label = String(post?.verse_id ?? "").trim();
  if (!label || NUMERIC_VERSE_LABEL.test(label) || post?.verse_subaccount_id == null) return null;
  const [personas, predefinedVerses, aliases] = await Promise.all([
    checked(db.from("verse_sub_accounts").select("id, user_id, verse_id, versetype, deactivated_at").eq("id", Number(post.verse_subaccount_id)).limit(1)),
    checked(db.from("verses").select("verse_id, is_predefined, template_key, status").eq("is_predefined", true).limit(100)),
    checked(db.from("media_legacy_context_aliases").select("context_label, verse_type").eq("context_label", label).limit(20))
      .catch(() => []),
  ]);
  const verse = resolvePostVerse(post, {
    personaById: new Map((personas || []).map((row) => [String(row.id), row])),
    verseById: new Map(),
    predefinedVerses: predefinedVerses || [],
    aliases: aliases || [],
  });
  return verse && String(verse.status ?? "active") === "active" ? idOf(verse.verse_id) : null;
}

/**
 * The event for one post as it is now, or null when nothing should be sent
 * (not in a Verse, gone, not listed to members, or held/removed).
 */
export async function buildVerseStatsEvent(postId, { db = supabase, readCounts = readEngagementCounts } = {}) {
  const id = idOf(postId);
  if (!id) return null;
  // Round trip 1: the post (is it in a Verse, listed to members, which surface).
  const post = await checked(db.from("rora_posts").select(POST_COLUMNS).eq("id", Number(id)).maybeSingle());
  // A predefined Verse's post names its Verse by key; one more (parallel) read resolves the number.
  const verseId = verseIdOf(post) || (post ? await predefinedVerseIdOf(post, db) : null);
  if (!post || !verseId || !visibleToMembers(post)) return null;
  const surface = postSurface(post);
  if (surface === POST_SURFACE.MAIN_POST) return null;
  const event = { verseId, postId: id, surface };
  const kind = engagementKind(post);
  // The block-filtered counts this kind shows, and whose people they are.
  const sources = ["likes", "comments", ...(kind === ENGAGEMENT_KINDS.READER ? ["saves"] : [])]
    .filter((source) => source !== "likes" || kind !== ENGAGEMENT_KINDS.READER);

  // Round trip 2, in parallel: the no-viewer counts, the Verse (shareability) and the people behind each count.
  const [{ rows, available }, verse, actorLists] = await Promise.all([
    readCounts(null, [Number(id)], { supabase: db }),
    checked(db.from("verses")
      .select("verse_id, visibility, is_predefined, key:compiled_payload->manifest->recipe->>key")
      .eq("verse_id", Number(verseId)).maybeSingle())
      .catch((err) => { logger.warn({ err: { code: err?.code }, context: "verse.stats.verse" }, "Verse read failed; shares left out"); return null; }),
    Promise.all(sources.map((source) => actorsOf(db, source, id).catch(() => null))),
  ]);
  if (!available) return event;
  const row = rows.get(id);
  // The no-viewer read hides a held or removed post (and one of a hidden account): its list drops it anyway.
  if (!row) return null;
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

  const numbers = Object.fromEntries(Object.values(filtered).map(([source, value]) => [source, value]));
  const prefetched = Object.fromEntries(sources.map((source, i) => [source, actorLists[i]]));
  let same = new Set();
  try {
    // Round trip 3: blocks among those people (skipped when no count has anyone behind it).
    same = await viewerIndependentKinds(id, [...new Set(Object.values(filtered).map(([source]) => source))], numbers, db, prefetched);
  } catch (err) {
    logger.warn({ err: { code: err?.code }, context: "verse.stats.blocks" }, "Block check failed; filtered counts left out");
  }
  for (const [key, [source, value]] of Object.entries(filtered)) if (same.has(source)) counts[key] = value;
  return { ...event, counts };
}

/**
 * The per-post coalescer (List 02 follow-up 2: leading edge). The first change
 * of a post goes out at once; changes while that event is being built, or
 * within `windowMs` after it was sent, are folded into ONE trailing event sent
 * when the window ends, built then (so it carries the latest values). At most
 * one event per post per window. `build(postId)` returns the event or null;
 * `emit` publishes it. Timers are injectable so the window can be tested exactly.
 */
export function createVerseStatsCoalescer({
  windowMs = STATS_WINDOW_MS,
  build = buildVerseStatsEvent,
  emit = emitVerseStatsChanged,
  schedule = (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; },
  cancel = (t) => clearTimeout(t),
  now = () => Date.now(),
  log = logger,
  maxPending = MAX_PENDING,
} = {}) {
  const posts = new Map(); // postId -> { building, again, timer, quiet, sentAt }

  async function send(postId) {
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
      state.sentAt = now();
      if (state.again) {
        state.again = false;
        state.timer = schedule(() => send(postId), windowMs);
      } else {
        // Quiet for a whole window: the next change is a leading edge again.
        state.quiet = schedule(() => { if (!state.timer && !state.building) posts.delete(postId); }, windowMs);
      }
    }
  }

  function note(postId) {
    const id = idOf(postId);
    if (!id) return false;
    const state = posts.get(id);
    if (!state) {
      if (posts.size >= maxPending) return false;
      posts.set(id, { building: false, again: false, timer: null, quiet: null, sentAt: 0 });
      send(id); // leading edge: no wait
      return true;
    }
    if (state.building) { state.again = true; return true; }
    if (state.timer) return true; // a trailing event is already due
    if (state.quiet) { cancel(state.quiet); state.quiet = null; }
    state.timer = schedule(() => send(id), Math.max(0, state.sentAt + windowMs - now()));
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
