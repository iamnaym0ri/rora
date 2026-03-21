/**
 * Friends Corner Service
 *
 * Backend contract for the feed's right-side Friends Corner.
 * Returns friend rows with unseen Main-native activity counts,
 * latest activity summaries, and older content grouped by date.
 *
 * MAIN-NATIVE ONLY: No verse content in this surface.
 */

import { supabase } from "../../shared/db.js";
import { getPresenceBatch } from "../contracts/presenceContract.js";
import { logger } from "../../shared/logger.js";

/**
 * GET /rora/main/friends-corner
 *
 * Returns:
 * {
 *   friends: [
 *     {
 *       userId, username, profilePicture, presenceStatus,
 *       unseenCount,
 *       latestActivity: { postId, text, mediaUrl, type, createdAt } | null,
 *       hasPosted: boolean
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
    const presenceMap = await getPresenceBatch(friendIds);

    // 2. Get friend profiles
    const { data: users } = await supabase
      .from("rora")
      .select("id, username")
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
      .select("friend_id, last_seen_post_id")
      .eq("user_id", userId)
      .in("friend_id", friendIds);
    const seenMap = {};
    for (const s of seenRows || []) seenMap[s.friend_id] = s.last_seen_post_id;

    // 4. Get Main-native posts from friends (scope = 'shell', no verse_type)
    //    Fetch recent posts to compute unseen counts + latest activity
    const { data: friendPosts } = await supabase
      .from("rora_posts")
      .select("id, user_id, text_content, media, post_type, created_at")
      .in("user_id", friendIds)
      .is("verse_type", null)
      .order("created_at", { ascending: false })
      .limit(500);

    // 5. Group posts by friend
    const postsByFriend = {};
    for (const fid of friendIds) postsByFriend[fid] = [];
    for (const post of friendPosts || []) {
      if (postsByFriend[post.user_id]) {
        postsByFriend[post.user_id].push(post);
      }
    }

    // 6. Build friend entries
    const friends = friendIds.map((fid) => {
      const user = userMap[fid];
      const posts = postsByFriend[fid] || [];
      const lastSeenPostId = seenMap[fid] || 0;

      // Count unseen: posts with id > lastSeenPostId
      const unseenPosts = posts.filter((p) => p.id > lastSeenPostId);
      const unseenCount = unseenPosts.length;

      // Latest activity
      const latest = posts[0] || null;
      const latestActivity = latest
        ? {
            postId: latest.id,
            text: truncate(latest.text_content, 100),
            mediaUrl: extractFirstMediaUrl(latest.media),
            type: latest.post_type,
            contentKind: deriveContentKind(latest.post_type),
            createdAt: latest.created_at,
          }
        : null;

      return {
        userId: fid,
        username: user?.username || "Unknown",
        profilePicture: pfpMap[fid] || null,
        presenceStatus: presenceMap.get(fid)?.status || "offline",
        unseenCount,
        latestActivity,
        hasPosted: posts.length > 0,
      };
    });

    // Sort: unseen first (by count desc), then alphabetical
    friends.sort((a, b) => {
      if (a.unseenCount > 0 && b.unseenCount === 0) return -1;
      if (a.unseenCount === 0 && b.unseenCount > 0) return 1;
      if (a.unseenCount !== b.unseenCount) return b.unseenCount - a.unseenCount;
      return a.username.localeCompare(b.username);
    });

    return res.json({ friends });
  } catch (err) {
    logger.error({ err, context: "getFriendsCorner" }, "Failed to fetch Friends Corner");
    return res.status(500).json({ error: "Failed to fetch Friends Corner" });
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
    const trimmed = (data || []).slice(0, limit);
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

    return res.json({ posts, hasMore, nextCursor });
  } catch (err) {
    logger.error({ err, context: "getFriendPosts" }, "Failed to fetch friend posts");
    return res.status(500).json({ error: "Failed to fetch friend posts" });
  }
}

/**
 * POST /rora/main/friends-corner/:friendId/seen
 * Mark friend content as seen (updates the high-water mark).
 * Body: { lastSeenPostId: number }
 */
export async function markFriendSeen(req, res) {
  try {
    const userId = req.session.user.id;
    const friendId = parseInt(req.params.friendId);
    const { lastSeenPostId } = req.body;

    if (!lastSeenPostId) {
      return res.status(400).json({ error: "lastSeenPostId required" });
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
          last_seen_post_id: lastSeenPostId,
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

/**
 * Derive explicit contentKind from post_type so frontend never infers.
 * "tweet" if post_type contains "tweet", otherwise "post".
 */
function deriveContentKind(postType) {
  if (!postType) return "post";
  const normalized = postType.toLowerCase();
  if (normalized.includes("tweet")) return "tweet";
  return "post";
}

function truncate(text, maxLen) {
  if (!text) return null;
  return text.length > maxLen ? text.slice(0, maxLen) + "..." : text;
}

function extractFirstMediaUrl(media) {
  if (!media) return null;
  if (Array.isArray(media) && media.length > 0) {
    return typeof media[0] === "string" ? media[0] : media[0]?.url || null;
  }
  // Handle object format: { visualMedia: ["url", ...], caption?: "..." }
  if (typeof media === "object" && !Array.isArray(media)) {
    const visual = media.visualMedia || media.visual_media || media.images || media.urls;
    if (Array.isArray(visual) && visual.length > 0) {
      return typeof visual[0] === "string" ? visual[0] : visual[0]?.url || null;
    }
    // Single url field
    if (media.url) return media.url;
    if (media.src) return media.src;
    return null;
  }
  if (typeof media === "string") {
    try {
      const parsed = JSON.parse(media);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed[0]?.url || parsed[0];
    } catch { /* ignore */ }
    return media;
  }
  return null;
}
