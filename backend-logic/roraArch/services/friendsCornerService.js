import { mainPostAudience, restrictMainPostQuery } from "../contracts/mainPostAudience.js";
import { filterPosts } from "../../moderationArch/moderationHooks.js";
/**
 * Friends Corner Service
 *
 * Backend contract for the feed's right-side Friends Corner.
 * Returns friend rows with their two most recently published Verse posts.
 * Rora Main no longer owns a post/tweet content model; authored Verses are the
 * profile content and therefore the only activity represented here.
 */

import { supabase } from "../../shared/db.js";
import { getPresenceBatch } from "../contracts/presenceContract.js";
import { logger } from "../../shared/logger.js";
import { getAllVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { resolveHeroFromParts } from "../../verseArch/shared/verseHeroImage.js";
import { outreachDraftGuard, verseIdInList } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import {
  canViewAtVisibility,
  getEffectiveProfileVisibilityMany,
} from "../contracts/profileVisibility.js";

const RECENT_VERSE_LIMIT = 2;
const FRIEND_QUERY_BATCH = 10;
const FRIEND_VERSE_SELECT = `
  verse_id, owner_user_id, slug, template_key, visibility, status, builder_config,
  is_predefined, created_at,
  publication:profile_verse_publications!inner(audience,status,created_at),
  compiledName:compiled_payload->>name,
  recipeKey:compiled_payload->manifest->recipe->>key,
  defaultSurface:compiled_payload->manifest->runtime->>defaultSurface,
  heroUi:compiled_payload->routes->feed->features->0->props->ui
`;

function shapeVersePost(row, metadataByKey) {
  const config = row?.builder_config && typeof row.builder_config === "object" ? row.builder_config : {};
  const meta = metadataByKey.get(row?.template_key) || null;
  const hero = resolveHeroFromParts({ builderConfig: config, heroUi: row?.heroUi, verseMeta: meta });
  const showcase = config.showcase && typeof config.showcase === "object" ? config.showcase : {};
  const verseId = Number(row?.verse_id);
  const publication = Array.isArray(row?.publication)
    ? row.publication[0] || null
    : row?.publication || null;
  return {
    versePostId: verseId,
    verseId,
    slug: row?.slug || null,
    name: String(row?.compiledName || config.name || row?.slug || "Untitled Verse").trim(),
    tagline: String(config.tagline || showcase.tagline || "").trim() || null,
    description: String(config.description || showcase.description || "").trim() || null,
    templateKey: row?.template_key || null,
    recipeKey: row?.recipeKey || null,
    defaultSurface: row?.defaultSurface || null,
    visibility: row?.visibility || null,
    heroImageUrl: hero.heroImageUrl,
    backgroundImageUrl: hero.backgroundImageUrl,
    heroImagePosition: showcase.heroImagePosition || null,
    backgroundImagePosition: showcase.backgroundImagePosition || null,
    createdAt: row?.created_at || publication?.created_at || null,
    contentKind: "verse_post",
  };
}

async function loadRecentVersePosts(friendIds, metadataByKey) {
  const byFriend = new Map(friendIds.map((friendId) => [Number(friendId), []]));
  for (let index = 0; index < friendIds.length; index += FRIEND_QUERY_BATCH) {
    const batch = friendIds.slice(index, index + FRIEND_QUERY_BATCH);
    const results = await Promise.all(batch.map(async (friendId) => {
      // Track A / A2a (R3) — LOAD-BEARING: an invite_only draft publishes to
      // the owner's friends by default, so Friends Corner must exclude drafts
      // in the query itself (the limit then still yields real posts).
      const draftExclusion = await outreachDraftGuard.exclusionForOwner(friendId);
      if (draftExclusion.all) return [Number(friendId), []];
      let query = supabase
        .from("verses")
        .select(FRIEND_VERSE_SELECT)
        .eq("owner_user_id", friendId)
        .eq("status", "active")
        .eq("is_predefined", false)
        .eq("publication.status", "published")
        .in("publication.audience", ["public", "friends"]);
      if (draftExclusion.ids.length) query = query.not("verse_id", "in", verseIdInList(draftExclusion.ids));
      const { data, error } = await query
        .order("created_at", { ascending: false })
        .order("verse_id", { ascending: false })
        .limit(RECENT_VERSE_LIMIT);
      if (error) throw error;
      return [Number(friendId), (data || []).map((row) => shapeVersePost(row, metadataByKey))];
    }));
    for (const [friendId, rows] of results) byFriend.set(friendId, rows);
  }
  return byFriend;
}

async function profileVisibleFriendIds(friendIds) {
  const visibilityByUserId = await getEffectiveProfileVisibilityMany(friendIds);
  return friendIds.filter((friendId) => canViewAtVisibility({
    visibility: visibilityByUserId.get(Number(friendId)),
    isFriend: true,
  }));
}

export const __test = Object.freeze({ FRIEND_VERSE_SELECT, shapeVersePost });

/**
 * GET /rora/main/friends-corner
 *
 * Returns:
 * {
 *   friends: [
 *     {
 *       userId, username, profilePicture, presenceStatus,
 *       unseenCount,
 *       latestActivity: VersePost | null,
 *       recentVerses: VersePost[], hasVersePosts: boolean
 *     }
 *   ]
 * }
 */
export async function getFriendsCorner(req, res) {
  try {
    const userId = req.session.user.id;

    // 1. Get user's friends
    const { data: friendRows, error: frErr } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId);

    if (frErr) throw frErr;
    if (!friendRows || friendRows.length === 0) {
      return res.json({ friends: [] });
    }

    const friendIds = friendRows.map((f) => f.friend_id);
    const [presenceMap, metadataByKey] = await Promise.all([
      getPresenceBatch(friendIds),
      getAllVerseMetadata(),
    ]);

    // 2. Get friend profiles
    const { data: users } = await supabase
      .from("rora")
      .select("id, username, name")
      .in("id", friendIds);
    const userMap = {};
    for (const u of users || []) userMap[u.id] = u;

    const { data: profiles } = await supabase
      .from("user_profiles")
      .select("user_id, profile_picture")
      .in("user_id", friendIds);
    const pfpMap = {};
    for (const p of profiles || []) pfpMap[p.user_id] = p.profile_picture;

    // 3. Get seen tracking for this viewer
    const { data: seenRows } = await supabase
      .from("friend_content_seen")
      .select("friend_id, last_seen_at")
      .eq("user_id", userId)
      .in("friend_id", friendIds);
    const seenMap = {};
    for (const s of seenRows || []) seenMap[s.friend_id] = s.last_seen_at || null;

    // Verse profile-publication is the privacy authority. Friends may see
    // public + friends-audience publications; self-only/archive rows never enter
    // the projection.
    const visibleFriendIds = await profileVisibleFriendIds(friendIds);
    const versesByFriend = await loadRecentVersePosts(visibleFriendIds, metadataByKey);

    // 6. Build friend entries
    const friends = friendIds.map((fid) => {
      const user = userMap[fid];
      const recentVerses = versesByFriend.get(Number(fid)) || [];
      const lastSeenAt = seenMap[fid] ? new Date(seenMap[fid]).getTime() : 0;
      const unseenCount = recentVerses.filter((verse) => (
        new Date(verse.createdAt || 0).getTime() > lastSeenAt
      )).length;

      return {
        userId: fid,
        username: user?.username || "Unknown",
        displayName: user?.name || user?.username || "Unknown",
        profilePicture: pfpMap[fid] || null,
        presenceStatus: presenceMap.get(fid)?.status || "offline",
        unseenCount,
        latestActivity: recentVerses[0] || null,
        recentVerses,
        hasVersePosts: recentVerses.length > 0,
      };
    });

    // Sort: unseen first (by count desc), then alphabetical
    friends.sort((a, b) => {
      if (a.unseenCount > 0 && b.unseenCount === 0) return -1;
      if (a.unseenCount === 0 && b.unseenCount > 0) return 1;
      if (a.unseenCount !== b.unseenCount) return b.unseenCount - a.unseenCount;
      return a.username.localeCompare(b.username);
    });

    return res.json(projectMediaDeep({ friends }));
  } catch (err) {
    logger.error({ err, context: "getFriendsCorner" }, "Failed to fetch Friends Corner");
    return res.status(500).json({ error: "Failed to fetch Friends Corner" });
  }
}

/** GET /rora/main/friends-corner/:friendId/verses — the latest two Verse posts. */
export async function getFriendVerses(req, res) {
  try {
    const userId = req.session.user.id;
    const friendId = Number(req.params.friendId);
    if (!Number.isInteger(friendId) || friendId <= 0) {
      return res.status(400).json({ error: "Valid friend id required" });
    }
    const { data: friendship, error: friendshipError } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId)
      .eq("friend_id", friendId)
      .maybeSingle();
    if (friendshipError) throw friendshipError;
    if (!friendship) return res.status(403).json({ error: "Not friends" });

    const [metadataByKey, visibleFriendIds] = await Promise.all([
      getAllVerseMetadata(),
      profileVisibleFriendIds([friendId]),
    ]);
    const byFriend = await loadRecentVersePosts(visibleFriendIds, metadataByKey);
    return res.json(projectMediaDeep({ verses: byFriend.get(friendId) || [] }));
  } catch (err) {
    logger.error({ err, context: "getFriendVerses" }, "Failed to fetch friend Verse posts");
    return res.status(500).json({ error: "Failed to fetch friend Verse posts" });
  }
}

/**
 * GET /rora/main/friends-corner/:friendId/posts
 * Get Main-native posts from a specific friend, grouped by date.
 * For the expandable older content view.
 *
 * Query params: limit (default 20), before (cursor: created_at ISO)
 */
export async function getFriendPosts(req, res) {
  try {
    const userId = req.session.user.id;
    const friendId = parseInt(req.params.friendId);
    const limit = parseInt(req.query.limit) || 20;
    const before = req.query.before || null;

    // Verify friendship
    const { data: friendship } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId)
      .eq("friend_id", friendId)
      .maybeSingle();

    if (!friendship) {
      return res.status(403).json({ error: "Not friends" });
    }

    let query = supabase
      .from("rora_posts")
      .select("id, user_id, text_content, media, post_type, created_at, like_count, comment_count")
      .eq("user_id", friendId)
      .is("verse_type", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(limit + 1);

    query = restrictMainPostQuery(query, await mainPostAudience(userId));

    // Composite cursor: "created_at|id"
    if (before) {
      const pipeIdx = before.indexOf("|");
      if (pipeIdx > 0) {
        const cursorTs = before.slice(0, pipeIdx);
        const cursorId = before.slice(pipeIdx + 1);
        query = query.or(
          `created_at.lt.${cursorTs},and(created_at.eq.${cursorTs},id.lt.${cursorId})`
        );
      } else {
        query = query.lt("created_at", before);
      }
    }

    const { data, error } = await query;
    if (error) throw error;

    const hasMore = (data || []).length > limit;
    const trimmed = await filterPosts((data || []).slice(0, limit), userId);
    const posts = trimmed.map((p) => ({
      postId: p.id,
      text: p.text_content,
      mediaUrl: extractFirstMediaUrl(p.media),
      type: p.post_type,
      contentKind: deriveContentKind(p.post_type),
      createdAt: p.created_at,
      likeCount: p.like_count || 0,
      commentCount: p.comment_count || 0,
    }));

    const lastItem = trimmed[trimmed.length - 1];
    const nextCursor = hasMore && lastItem
      ? `${lastItem.created_at}|${lastItem.id}`
      : null;

    return res.json(projectMediaDeep({ posts, hasMore, nextCursor }));
  } catch (err) {
    logger.error({ err, context: "getFriendPosts" }, "Failed to fetch friend posts");
    return res.status(500).json({ error: "Failed to fetch friend posts" });
  }
}

/**
 * POST /rora/main/friends-corner/:friendId/seen
 * Mark friend content as seen (updates the high-water mark).
 * Body: { lastSeenVerseId: number, seenAt?: ISO string }
 */
export async function markFriendSeen(req, res) {
  try {
    const userId = req.session.user.id;
    const friendId = parseInt(req.params.friendId);
    const lastSeenVerseId = Number(req.body?.lastSeenVerseId || req.body?.lastSeenPostId);

    if (!Number.isInteger(lastSeenVerseId) || lastSeenVerseId <= 0) {
      return res.status(400).json({ error: "lastSeenVerseId required" });
    }

    // Verify friendship before allowing seen update
    const { data: friendship } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId)
      .eq("friend_id", friendId)
      .maybeSingle();

    if (!friendship) {
      return res.status(403).json({ error: "Not friends" });
    }

    const { error } = await supabase
      .from("friend_content_seen")
      .upsert(
        {
          user_id: userId,
          friend_id: friendId,
          // Legacy column name retained to avoid a needless schema migration;
          // the Friends Corner high-water mark is now a Verse id + timestamp.
          last_seen_post_id: lastSeenVerseId,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: "user_id,friend_id" }
      );

    if (error) throw error;
    return res.json({ success: true });
  } catch (err) {
    logger.error({ err, context: "markFriendSeen" }, "Failed to mark friend content seen");
    return res.status(500).json({ error: "Failed to mark seen" });
  }
}

// Legacy `/posts` projection helpers retained while that compatibility route
// remains mounted. Friends Corner itself no longer calls this route.
function deriveContentKind(postType) {
  if (!postType) return "post";
  return String(postType).toLowerCase().includes("tweet") ? "tweet" : "post";
}

function extractFirstMediaUrl(media) {
  if (!media) return null;
  if (Array.isArray(media) && media.length > 0) {
    return typeof media[0] === "string" ? media[0] : media[0]?.url || null;
  }
  if (typeof media === "object") {
    const visual = media.visualMedia || media.visual_media || media.images || media.urls;
    if (Array.isArray(visual) && visual.length > 0) {
      return typeof visual[0] === "string" ? visual[0] : visual[0]?.url || null;
    }
    return media.url || media.src || null;
  }
  if (typeof media === "string") {
    try {
      const parsed = JSON.parse(media);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed[0]?.url || parsed[0] || null;
    } catch {
      return media;
    }
    return media;
  }
  return null;
}
