/**
 * Content Delivery Service
 *
 * The Main ↔ Verse content boundary. Transforms verse-origin content
 * into content packets that Main can render without importing Verse components.
 *
 * This service queries verse posts for joined verses and packages them
 * using the content packet contract.
 */

import { supabase } from "../../shared/db.js";
import { buildContentPacket, PACKET_TYPES, RENDER_VARIANTS } from "../contracts/contentPacket.js";
import { getVerseMetadataBatch } from "../contracts/verseMetadataRegistry.js";
import { resolveRenderer } from "../contracts/rendererRegistry.js";
import { checkSavedBatch } from "./savedContentService.js";

/**
 * GET /rora/main/feed/joined-verses
 * Returns content packets from all joined verses for the joined-verse feed.
 */
export async function getJoinedVerseFeed(req, res) {
  try {
    const userId = req.session.user.id;
    const limit = parseInt(req.query.limit) || 30;
    const before = req.query.before || null;

    // 1. Get user's active subaccounts
    const { data: subaccounts, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, versetype, profiledata")
      .eq("user_id", userId)
      .is("deactivated_at", null);

    if (saErr) throw saErr;
    if (!subaccounts || subaccounts.length === 0) {
      return res.json({ packets: [], hasMore: false });
    }

    const subaccountIds = subaccounts.map((sa) => sa.id);
    const verseKeys = [...new Set(subaccounts.map((sa) => sa.versetype))];

    // 2. Get verse metadata for all joined verses
    const metadataEntries = await getVerseMetadataBatch(verseKeys);
    const metaMap = {};
    for (const m of metadataEntries) metaMap[m.verseKey] = m;

    // 3. Fetch recent verse posts from joined verses
    let query = supabase
      .from("rora_posts")
      .select("*")
      .in("verse_type", verseKeys)
      .not("verse_subaccount_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(limit + 1);

    if (before) {
      query = query.lt("created_at", before);
    }

    const { data: posts, error: postErr } = await query;
    if (postErr) throw postErr;

    const hasMore = (posts || []).length > limit;
    const trimmed = (posts || []).slice(0, limit);

    // 4. Get user's friends for friend tagging
    const { data: friends } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId);
    const friendIds = new Set((friends || []).map((f) => f.friend_id));

    // 5. Get post author info
    const authorUserIds = [...new Set(trimmed.map((p) => p.user_id))];
    const { data: users } = await supabase
      .from("rora")
      .select("id, username")
      .in("id", authorUserIds);
    const userMap = {};
    for (const u of users || []) userMap[u.id] = u;

    const { data: profiles } = await supabase
      .from("user_profiles")
      .select("user_id, profile_picture")
      .in("user_id", authorUserIds);
    const pfpMap = {};
    for (const p of profiles || []) pfpMap[p.user_id] = p.profile_picture;

    // 6. Check saved status for all posts in batch
    const saveCheckItems = trimmed.map((p) => ({
      contentId: String(p.id),
      contentType: p.post_type === "verse_post" ? `${p.verse_type}_post` : p.post_type,
    }));
    const savedSet = await checkSavedBatch(userId, saveCheckItems);

    // 7. Transform into content packets with save status + render hints
    const packets = trimmed.map((post) => {
      const verseKey = post.verse_type;
      const meta = metaMap[verseKey] || {};
      const author = userMap[post.user_id];
      const pType = post.media ? PACKET_TYPES.MEDIA : PACKET_TYPES.POST;
      const contentType = post.post_type === "verse_post" ? `${verseKey}_post` : post.post_type;
      const isSaved = savedSet.has(`${post.id}:${contentType}`);

      // Resolve renderer from registry
      const renderer = resolveRenderer(verseKey, pType, RENDER_VARIANTS.STANDARD);

      return buildContentPacket({
        verseKey,
        verseName: meta.displayName || verseKey,
        fontClass: meta.fontClass,
        accentColor: meta.accentColor,
        iconUrl: meta.iconUrl,
        contentId: post.id,
        contentType,
        subaccountId: post.verse_subaccount_id,
        authorUsername: author?.username,
        authorPfp: pfpMap[post.user_id],
        authorUserId: post.user_id,
        packetType: pType,
        renderVariant: RENDER_VARIANTS.STANDARD,
        text: post.text_content,
        media: parseMedia(post.media),
        stats: {
          likeCount: post.like_count || 0,
          commentCount: post.comment_count || 0,
          viewCount: post.view_count || 0,
          shareCount: post.share_count || 0,
          saveCount: post.save_count || 0,
        },
        actions: [
          { key: "like", label: "Like", icon: "Heart", endpoint: `/rora/main/posts/${post.id}/like` },
          { key: "comment", label: "Comment", icon: "MessageCircle" },
          { key: "save", label: isSaved ? "Unsave" : "Save", icon: "Bookmark", active: isSaved, endpoint: "/rora/main/saved/toggle" },
          { key: "share", label: "Share", icon: "Share2" },
          { key: "enter_verse", label: "View in Verse", icon: "ExternalLink" },
        ],
        extra: {
          hashtags: post.hashtags || [],
          metadata: post.metadata || {},
          verseId: post.verse_id || null,
        },
        nav: {
          verseKey,
          surface: "post_detail",
          params: { postId: post.id, verseId: post.verse_id },
        },
        createdAt: post.created_at,
        fromFriend: friendIds.has(post.user_id),
        feedCategory: friendIds.has(post.user_id) ? "friend" : "recent",
        isSaved,
        renderHints: renderer
          ? {
              rendererId: renderer.rendererId,
              useVerseFontClass: renderer.style?.useVerseFontClass ?? true,
              useVerseAccent: renderer.style?.useVerseAccent ?? true,
              showVerseAttribution: renderer.style?.showVerseAttribution ?? true,
            }
          : null,
      });
    });

    // Include pagination cursor in response
    const nextCursor = hasMore && trimmed.length > 0 ? trimmed[trimmed.length - 1].created_at : null;
    return res.json({ packets, hasMore, nextCursor });
  } catch (err) {
    console.error("[contentDelivery] getJoinedVerseFeed error:", err.message);
    return res.status(500).json({ error: "Failed to fetch joined-verse feed" });
  }
}

function parseMedia(media) {
  if (!media) return [];
  if (Array.isArray(media)) return media;
  if (typeof media === "string") {
    try {
      return JSON.parse(media);
    } catch {
      return [{ url: media, type: "image" }];
    }
  }
  return [];
}
