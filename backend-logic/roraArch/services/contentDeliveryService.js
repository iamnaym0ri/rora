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
import { serializeUtcPostTimestamp } from "../../shared/postTimestamp.js";
import { getVerseMetadataBatch } from "../contracts/verseMetadataRegistry.js";
import { resolveRenderer } from "../contracts/rendererRegistry.js";
import { checkSavedBatch } from "./savedContentService.js";
import { feedSavedIdentity } from "../contracts/feedSavedIdentity.js";
import { annotatePacketsForFeed } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import { planJoinedVerseFeedQuery, selfVerseScopeKey } from "./feedInstancePlan.js";
import { buildVerseRouteTarget, buildVerseInstanceRefFromVerseRow } from "../../verseArch/shared/verseInstanceRef.js";
import { TERMINAL_STATUS_IN_LIST } from "../../verseArch/lifecycle/verseLifecycleStatus.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import {
  projectFeedV2Semantics,
  projectJoinedVerseRecipeContent,
  resolveJoinedVerseFeedProfile,
} from "../contracts/joinedVerseFeed.js";

// Self-verse content is scoped by instance (`rora_posts.verse_id`), not by the
// shared `aesthetic_club` template key. A predefined verse-type key is only ever
// safe to interpolate into a PostgREST `.in.()` list when it matches this
// charset (no `,`/`(`/`)` that would break out of the value position).
const SAFE_VERSE_KEY_RE = /^[a-z0-9][a-z0-9_-]*$/;

// Strict cursor validation. The cursor is `${created_at}|${id}` and gets
// embedded into a PostgREST `.or()` filter string, so the parts must not
// contain `,`, `(`, or `)` (which would break out of the value position).
// Both regexes are anchored and reject anything with those chars, which
// makes the values safe to interpolate raw — no character stripping
// needed (the previous `sanitizePostgrestValue` call mangled the `:`
// and `.` out of ISO timestamps and broke the query entirely).
const FEED_CURSOR_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?$/;
const FEED_CURSOR_ID_RE = /^\d+$/;
const REPRESENTATIVE_BUNDLE_SIZE = 4;

function parseFeedCursor(raw) {
  if (typeof raw !== "string" || !raw) return null;
  const sep = raw.indexOf("|");
  if (sep <= 0) return null;
  const ts = raw.slice(0, sep);
  const id = raw.slice(sep + 1);
  if (!FEED_CURSOR_TS_RE.test(ts) || !FEED_CURSOR_ID_RE.test(id)) return null;
  return { ts, id };
}

async function fetchRepresentativeJoinedVersePosts({ selfVerseIds = [], predefinedVerseKeys = [] } = {}) {
  const sourceQueries = [
    ...selfVerseIds.map((verseId) => ({ kind: "verse_id", value: String(verseId) })),
    ...predefinedVerseKeys.map((verseKey) => ({ kind: "verse_type", value: verseKey })),
  ];
  if (sourceQueries.length === 0) return [];

  const results = await Promise.all(sourceQueries.map(async (source) => {
    let query = supabase
      .from("rora_posts")
      .select("*")
      .not("verse_subaccount_id", "is", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(REPRESENTATIVE_BUNDLE_SIZE);
    query = source.kind === "verse_id"
      ? query.eq("verse_id", source.value)
      : query.eq("verse_type", source.value);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }));

  return results.flat();
}

/**
 * GET /rora/main/feed/joined-verses
 * Returns content packets from all joined verses for the joined-verse feed.
 */
export async function getJoinedVerseFeed(req, res) {
  try {
    const userId = req.session.user.id;
    const limit = parseInt(req.query.limit) || 30;
    const before = req.query.before || null;

    // 1. Get user's active subaccounts (include verse_id for instance identity
    //    and acc_settings for follow lists)
    const { data: subaccounts, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, versetype, verse_id, profiledata, acc_settings")
      .eq("user_id", userId)
      .is("deactivated_at", null);

    if (saErr) throw saErr;
    if (!subaccounts || subaccounts.length === 0) {
      return res.json({ packets: [], hasMore: false, nextCursor: null, feedModel: "recipe_bundles_v1" });
    }

    const verseKeys = [...new Set(subaccounts.map((sa) => sa.versetype))];

    // 1b. Resolve the verse rows the self-verse subaccounts point at so the feed
    //     can be planned by instance identity rather than collapsing every
    //     self-verse onto `verse_type = aesthetic_club`.
    const joinedVerseIds = [...new Set(
      subaccounts.map((sa) => Number(sa.verse_id)).filter((n) => Number.isFinite(n) && n > 0)
    )];
    const verseRowsById = new Map();
    if (joinedVerseIds.length > 0) {
      const { data: verseRows, error: verseErr } = await supabase
        .from("verses")
        // NOTE: `verses` has no `name` column — the instance display name lives
        // in compiled_payload.name / builder_config.name (see verseModel.js).
        // Selecting a non-existent `name` here makes PostgREST 500 the whole feed.
        .select("verse_id, slug, template_key, is_predefined, compiled_payload, builder_config")
        .in("verse_id", joinedVerseIds)
        // A3 (Translation Layer V2): an archived or discarded Verse must not
        // feed content anywhere. The viewer's seat in it survives archiving —
        // that is what makes archiving reversible — so the seat, not the Verse,
        // is what has to be dropped here.
        .not("status", "in", TERMINAL_STATUS_IN_LIST);
      if (verseErr) throw verseErr;
      // Track A / A2a (R3) — an outreach draft feeds nobody's joined feed,
      // including its operator's: its row is dropped here, so the seat below
      // is dropped with it and none of its posts are queried.
      for (const v of await outreachDraftGuard.filterRows(verseRows || [])) verseRowsById.set(Number(v.verse_id), v);
    }

    // Drop every seat whose Verse did not come back. `isSelfVerseSubaccount`
    // falls back to `versetype === 'aesthetic_club'` when the row is missing, so
    // filtering the verse READ alone would still have queried the archived
    // Verse's posts — the seat itself is what must go.
    const servableSubaccounts = subaccounts.filter((sa) => {
      const vid = Number(sa?.verse_id);
      if (!Number.isFinite(vid) || vid <= 0) return true; // legacy seat with no verse row
      return verseRowsById.has(vid);
    });

    // 1c. Plan the feed query: self-verse posts scope by the verse instance id
    //     (`rora_posts.verse_id`); predefined verses keep legacy key scoping.
    const feedPlan = planJoinedVerseFeedQuery(servableSubaccounts, verseRowsById);
    // Self-verse posts scope by the verse INSTANCE id (`rora_posts.verse_id`, a
    // text column holding String(verseId)) — every member of a self-verse posts
    // into that shared instance, so scoping by the viewer's own seat id would
    // return only the viewer's own posts. Verse ids come from `verses` primary
    // keys (numeric), so they are safe to interpolate into a `.or()` value list.
    const selfVerseIdStrings = feedPlan.selfVerseIds
      .filter((id) => {
        const verseRow = verseRowsById.get(Number(id)) || null;
        const ref = verseRow
          ? buildVerseInstanceRefFromVerseRow(verseRow, { source: "verse_row" })
          : null;
        return resolveJoinedVerseFeedProfile({
          recipeKey: ref?.recipeKey || null,
          verseKey: verseRow?.template_key || null,
          isPredefined: verseRow?.is_predefined === true,
        }).feedEligible !== false;
      })
      .map((id) => String(id));
    const predefinedVerseKeys = feedPlan.predefinedVerseKeys.filter((k) => SAFE_VERSE_KEY_RE.test(k));

    if (selfVerseIdStrings.length === 0 && predefinedVerseKeys.length === 0) {
      return res.json({ packets: [], hasMore: false, nextCursor: null, feedModel: "recipe_bundles_v1" });
    }

    // 2. Get verse metadata for template-level rendering (font/accent/icon).
    const metadataEntries = await getVerseMetadataBatch(verseKeys);
    const metaMap = {};
    for (const m of metadataEntries) metaMap[m.verseKey] = m;

    // 3. Iterative fetch-filter loop: fetch batches, filter private posts,
    //    collect until we have `limit` visible items or exhaust the result set.
    const batchSize = limit * 2; // over-fetch to compensate for filtered-out posts
    const maxIterations = 5;     // cap iterations to prevent runaway loops
    let currentCursor = before;
    let trimmed = [];
    let hasMore = false;

    for (let iteration = 0; iteration < maxIterations; iteration++) {
      let query = supabase
        .from("rora_posts")
        .select("*")
        .not("verse_subaccount_id", "is", null)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(batchSize + 1);

      // Instance-native scope. Self-verse posts are scoped by the verse instance
      // id (`verse_id`) so every member's post in a joined verse shows — never
      // `verse_type = aesthetic_club` (collapses every self-verse together) and
      // never the viewer's own seat id (would hide every other member's posts).
      // Predefined posts keep their safe legacy key scope. When both groups are
      // present they are OR-combined (PostgREST AND-combines separate `.or()`
      // groups, so the cursor `.or()` below still narrows this set).
      if (selfVerseIdStrings.length > 0 && predefinedVerseKeys.length > 0) {
        query = query.or(
          `verse_id.in.(${selfVerseIdStrings.join(",")}),verse_type.in.(${predefinedVerseKeys.join(",")})`
        );
      } else if (selfVerseIdStrings.length > 0) {
        query = query.in("verse_id", selfVerseIdStrings);
      } else {
        query = query.in("verse_type", predefinedVerseKeys);
      }

      if (currentCursor) {
        const parsed = parseFeedCursor(currentCursor);
        if (parsed) {
          query = query.or(
            `created_at.lt.${parsed.ts},and(created_at.eq.${parsed.ts},id.lt.${parsed.id})`
          );
        } else if (FEED_CURSOR_TS_RE.test(currentCursor)) {
          // Legacy timestamp-only cursor (no `|id` component).
          query = query.lt("created_at", currentCursor);
        }
        // If neither matches, the cursor is malformed — silently ignore it
        // and start from the newest items rather than 500ing the request.
      }

      const { data: posts, error: postErr } = await query;
      if (postErr) throw postErr;

      const batchRaw = (posts || []).slice(0, batchSize);
      const batchHasMore = (posts || []).length > batchSize;
      const filtered = await filterPrivateAccountPosts(batchRaw, subaccounts, verseRowsById);

      trimmed = trimmed.concat(filtered);

      if (trimmed.length >= limit) {
        trimmed = trimmed.slice(0, limit);
        hasMore = true;
        break;
      }

      if (!batchHasMore || batchRaw.length === 0) {
        hasMore = false;
        break;
      }

      // Advance cursor to the last item in this batch
      const lastBatch = batchRaw[batchRaw.length - 1];
      currentCursor = `${lastBatch.created_at}|${lastBatch.id}`;
    }

    // The first page must contain a representative handful from every eligible
    // joined source. A single globally recent page can otherwise be filled by a
    // high-volume Aesthetic Verse before Reader/Showcase rows are ever seen,
    // leaving the client-side round-robin bundler with nothing to alternate.
    // Pagination still advances from the global page below; representative rows
    // are additive and deduped so they cannot move or corrupt the cursor.
    const paginationLastItem = trimmed[trimmed.length - 1] || null;
    if (!before) {
      const representativeRaw = await fetchRepresentativeJoinedVersePosts({
        selfVerseIds: selfVerseIdStrings,
        predefinedVerseKeys,
      });
      const representativeVisible = await filterPrivateAccountPosts(
        representativeRaw,
        subaccounts,
        verseRowsById
      );
      const seenPostIds = new Set(trimmed.map((post) => String(post.id)));
      trimmed = [
        ...trimmed,
        ...representativeVisible.filter((post) => {
          const id = String(post.id);
          if (seenPostIds.has(id)) return false;
          seenPostIds.add(id);
          return true;
        }),
      ];
    }

    // 4. Get user's friends for friend tagging
    const { data: friends } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", userId);
    const friendIds = new Set((friends || []).map((f) => f.friend_id));

    // 5. Get post author info
    const authorUserIds = [...new Set(trimmed.map((p) => p.user_id).filter((value) => value != null))];
    let users = [];
    if (authorUserIds.length > 0) {
      const { data } = await supabase
        .from("rora")
        .select("id, username")
        .in("id", authorUserIds);
      users = data || [];
    }
    const userMap = {};
    for (const u of users || []) userMap[u.id] = u;

    let profiles = [];
    if (authorUserIds.length > 0) {
      const { data } = await supabase
        .from("user_profiles")
        .select("user_id, profile_picture")
        .in("user_id", authorUserIds);
      profiles = data || [];
    }
    const pfpMap = {};
    for (const p of profiles || []) pfpMap[p.user_id] = p.profile_picture;

    // 6. Check saved status for all posts in batch
    const saveIdentity = (post) => feedSavedIdentity(post, verseRowsById.get(Number(post.verse_id)));
    const saveCheckItems = trimmed.map(saveIdentity);
    const savedSet = saveCheckItems.length > 0
      ? await checkSavedBatch(userId, saveCheckItems)
      : new Set();

    // 6b. Check viewer's like status for all posts in batch
    const postIds = trimmed.map((p) => p.id).filter((value) => value != null);
    let likedRows = [];
    if (postIds.length > 0) {
      const { data } = await supabase
        .from("rora_post_likes")
        .select("post_id")
        .eq("user_id", userId)
        .in("post_id", postIds);
      likedRows = data || [];
    }
    const likedSet = new Set((likedRows || []).map((r) => r.post_id));

    // 7. Transform into content packets
    const packets = trimmed.map((post) => {
      const verseKey = post.verse_type;
      const meta = metaMap[verseKey] || {};
      const author = userMap[post.user_id];
      const contentType = post.post_type === "verse_post" ? `${verseKey}_post` : post.post_type;
      const isSaved = savedSet.has(`${post.id}:${saveIdentity(post).contentType}`);
      const isLiked = likedSet.has(post.id);
      let mediaParsed = parseMedia(post.media);
      let mediaPresentation = buildMediaPresentation(mediaParsed);

      // Instance-native re-entry. For a self-verse post, route through the
      // verse's own slug + manifest surface (never `/verse/aesthetic_club`) and
      // carry the full instance identity into the nav target so saved / inbox
      // re-entry resolves the exact instance. The post may be authored by any
      // member, so resolve its instance by the post's own `verse_id` — NOT the
      // viewer's seat. Predefined posts (whose Number(verse_id) misses the
      // joined-verse map, e.g. the literal 'aesthetics') keep the legacy
      // `/verse/:key` route and template-level display name.
      const postVerseRow = post.verse_id != null
        ? verseRowsById.get(Number(post.verse_id)) || null
        : null;
      const selfRef = postVerseRow && postVerseRow.is_predefined !== true
        ? buildVerseInstanceRefFromVerseRow(postVerseRow, { source: "verse_row" })
        : null;
      const selfRoute = selfRef ? buildVerseRouteTarget(selfRef) : null;
      const isSelfInstanceRoute = !!(selfRoute && selfRoute.safe && selfRoute.pathname);
      const feedProfile = resolveJoinedVerseFeedProfile({
        recipeKey: selfRef?.recipeKey || null,
        verseKey,
        isPredefined: !selfRef,
      });
      const recipeContent = projectJoinedVerseRecipeContent(selfRef?.recipeKey, post.metadata);

      // Showcase work media is Resource-owned and intentionally absent from
      // rora_posts.media. Expose the authenticated work-image gate as the feed
      // media descriptor instead of treating a valid work as media-less.
      if (
        selfRef?.recipeKey === "showcase_wall"
        && selfRef?.verseId
        && recipeContent?.coverResourceId
        && mediaParsed.length === 0
      ) {
        mediaParsed = [{
          url: `/verses/${selfRef.verseId}/showcase/works/${post.id}/image`,
          type: "image",
        }];
        mediaPresentation = buildMediaPresentation(mediaParsed);
      }
      const pType = mediaParsed.length > 0 ? PACKET_TYPES.MEDIA : PACKET_TYPES.POST;

      let verseName = meta.displayName || verseKey;
      let enterVerseUrl;
      let navTarget;
      if (isSelfInstanceRoute) {
        const ref = selfRef;
        verseName = postVerseRow?.compiled_payload?.name
          || postVerseRow?.builder_config?.name
          || ref.slug
          || verseName;
        const nativeWork = ["reader", "showcase_wall"].includes(String(ref.recipeKey || ""));
        enterVerseUrl = `${selfRoute.pathname}?${nativeWork ? "work" : "focusPostId"}=${post.id}`;
        navTarget = {
          verseKey: ref.slug, // route by the instance slug, not the template key
          surface: selfRoute.surface || "post_detail",
          params: {
            postId: post.id,
            verseId: ref.verseId ?? post.verse_id ?? null,
            slug: ref.slug,
            subaccountId: post.verse_subaccount_id ?? null,
            templateKey: ref.templateKey || null,
            recipeKey: ref.recipeKey || null,
            defaultSurface: ref.defaultSurface || null,
          },
        };
      } else {
        enterVerseUrl = `/verse/${verseKey}?focusPostId=${post.id}`;
        navTarget = {
          verseKey,
          surface: "post_detail",
          params: { postId: post.id, verseId: post.verse_id },
        };
      }

      // Resolve renderer from registry
      const renderer = resolveRenderer(
        selfRef?.recipeKey || verseKey,
        pType,
        RENDER_VARIANTS.STANDARD
      );

      return buildContentPacket({
        verseKey,
        verseName,
        verseId: selfRef?.verseId ?? null,
        slug: selfRef?.slug || null,
        templateKey: selfRef?.templateKey || postVerseRow?.template_key || null,
        recipeKey: selfRef?.recipeKey || feedProfile.recipeKey || null,
        isSelfVerse: !!selfRef,
        fontClass: meta.fontClass,
        accentColor: meta.accentColor,
        iconUrl: meta.iconUrl,
        contentId: post.id,
        contentType,
        contentKind: feedProfile.contentKind,
        subaccountId: post.verse_subaccount_id,
        authorUsername: author?.username,
        authorPfp: pfpMap[post.user_id],
        authorUserId: post.user_id,
        packetType: pType,
        renderVariant: RENDER_VARIANTS.STANDARD,
        text: post.text_content,
        media: mediaParsed,
        mediaPresentation,
        enterVerseUrl,
        stats: {
          likeCount: post.like_count || 0,
          commentCount: post.comment_count || 0,
          viewCount: post.view_count || 0,
          shareCount: post.share_count || 0,
          saveCount: post.save_count || 0,
        },
        actions: [
          { key: "like", label: "Like", icon: "Heart", active: isLiked, endpoint: `/rora/main/feed/posts/${post.id}/like` },
          { key: "comment", label: "Comment", icon: "MessageCircle", endpoint: `/rora/main/feed/posts/${post.id}/interaction` },
          { key: "save", label: isSaved ? "Unsave" : "Save", icon: "Bookmark", active: isSaved, endpoint: "/rora/main/saved/toggle" },
          { key: "share", label: "Share", icon: "Share2", endpoint: "/rora/main/feed/share" },
          { key: "enter_verse", label: "View in Verse", icon: "ExternalLink", endpoint: enterVerseUrl },
        ],
        extra: {
          hashtags: post.hashtags || [],
          metadata: post.metadata || {},
          verseId: post.verse_id || null,
          recipeContent,
          feedV2: projectFeedV2Semantics(post),
          feedPresentation: {
            recipeKey: selfRef?.recipeKey || feedProfile.recipeKey || null,
            contentKind: feedProfile.contentKind,
            rendererId: feedProfile.rendererId,
            bundleLabel: feedProfile.bundleLabel,
            itemLabel: feedProfile.itemLabel,
            layout: feedProfile.layout,
          },
        },
        nav: navTarget,
        createdAt: serializeUtcPostTimestamp(post.created_at),
        cursor: `${post.created_at}|${post.id}`,
        fromFriend: friendIds.has(post.user_id),
        feedCategory: friendIds.has(post.user_id) ? "friend" : "recent",
        isSaved,
        renderHints: renderer
          ? {
              rendererId: feedProfile.rendererId || renderer.rendererId,
              useVerseFontClass: renderer.style?.useVerseFontClass ?? true,
              useVerseAccent: renderer.style?.useVerseAccent ?? true,
              showVerseAttribution: renderer.style?.showVerseAttribution ?? true,
            }
          : null,
      });
    });

    // ── Read-time moderation filter + annotation ──
    const filteredPackets = await annotatePacketsForFeed(packets, userId);

    // Composite cursor for next page
    const nextCursor = hasMore && paginationLastItem
      ? `${paginationLastItem.created_at}|${paginationLastItem.id}`
      : null;

    return res.json(projectMediaDeep({
      packets: filteredPackets,
      hasMore,
      nextCursor,
      feedModel: "recipe_bundles_v1",
    }));
  } catch (err) {
    logger.error({ err, context: "getJoinedVerseFeed" }, "Failed to fetch joined-verse feed");
    return res.status(500).json({ error: "Failed to fetch joined-verse feed" });
  }
}

// ─── Privacy Filter ─────────────────────────────────────────

/**
 * Filter out posts from private accounts the viewer doesn't mutually follow.
 * Mirrors the privacy model in verseService.filterPostsByPrivateAccess.
 *
 * Instance-native: the viewer's relevant seat for a post is resolved by the
 * post's verse *instance* scope (`v:${verseId}` for self-verses, versetype for
 * predefined) — NOT by the shared `aesthetic_club` template key, which would
 * let one self-verse's follow map overwrite every sibling self-verse.
 */
async function filterPrivateAccountPosts(posts, viewerSubaccounts, verseRowsById = new Map()) {
  if (!posts.length) return posts;

  // Build viewer following map keyed by instance scope.
  const viewerFollowingByScope = {};
  for (const sa of viewerSubaccounts) {
    const verseRow = sa.verse_id != null ? verseRowsById.get(Number(sa.verse_id)) || null : null;
    const scope = selfVerseScopeKey(sa, verseRow);
    if (!scope) continue;
    const accSettings = typeof sa.acc_settings === "string"
      ? JSON.parse(sa.acc_settings || "{}")
      : (sa.acc_settings || {});
    const following = Array.isArray(accSettings.following)
      ? new Set(accSettings.following.map(String))
      : new Set();
    viewerFollowingByScope[scope] = { subAccId: String(sa.id), following };
  }

  // Collect unique author subaccount IDs
  const authorSubAccIds = [...new Set(
    posts
      .map((p) => p.verse_subaccount_id)
      .filter((id) => id != null)
      .map(String)
  )];
  if (!authorSubAccIds.length) return posts;

  // Fetch author subaccounts with acc_settings (verse_id needed for instance scope)
  const { data: authorSubs } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, versetype, acc_settings")
    .in("id", authorSubAccIds);

  // Fetch author verse_user_settings for privacy flag
  const authorUserIds = [...new Set((authorSubs || []).map((s) => s.user_id))];
  const { data: userSettings } = await supabase
    .from("verse_user_settings")
    .select("user_id, verse_type, settings")
    .in("user_id", authorUserIds);

  // Build privacy lookup: "userId:verseType" → accountPrivate. Privacy is stored
  // per (user, verse_type) in verse_user_settings, so it remains keyed by
  // versetype here; the instance distinction lives in the follow-map scoping.
  const privacyMap = new Map();
  for (const us of userSettings || []) {
    const s = typeof us.settings === "string" ? JSON.parse(us.settings || "{}") : (us.settings || {});
    privacyMap.set(`${us.user_id}:${us.verse_type}`, !!s?.privacy?.accountPrivate);
  }

  // Build author following lookup: subAccId → { userId, verseType, scope, following }
  const authorFollowingMap = new Map();
  for (const as of authorSubs || []) {
    const acc = typeof as.acc_settings === "string"
      ? JSON.parse(as.acc_settings || "{}")
      : (as.acc_settings || {});
    const following = Array.isArray(acc?.following)
      ? new Set(acc.following.map(String))
      : new Set();
    const verseRow = as.verse_id != null ? verseRowsById.get(Number(as.verse_id)) || null : null;
    authorFollowingMap.set(String(as.id), {
      userId: as.user_id,
      verseType: as.versetype,
      scope: selfVerseScopeKey(as, verseRow),
      following,
    });
  }

  return posts.filter((post) => {
    const authorSubAccId = post.verse_subaccount_id;
    if (authorSubAccId == null) return true;

    const authorInfo = authorFollowingMap.get(String(authorSubAccId));
    if (!authorInfo) return true;

    const isPrivate = privacyMap.get(`${authorInfo.userId}:${authorInfo.verseType}`);
    if (!isPrivate) return true;

    // Private account — check mutual following within the same verse instance.
    const viewer = authorInfo.scope ? viewerFollowingByScope[authorInfo.scope] : null;
    if (!viewer) return false;

    // Self-posts always visible
    if (viewer.subAccId === String(authorSubAccId)) return true;

    const viewerFollowsAuthor = viewer.following.has(String(authorSubAccId));
    const authorFollowsViewer = authorInfo.following.has(viewer.subAccId);
    return viewerFollowsAuthor && authorFollowsViewer;
  });
}

// ─── Media Helpers ───────────────────────────────────────────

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

/**
 * Build the media presentation contract from a parsed media array.
 *
 * Rules (from spec):
 *   1 item  → mediaMode="single",  carouselPages=[[0]]
 *   2 items → mediaMode="duo",     carouselPages=[[0,1]]
 *   3+ items→ mediaMode="carousel_pairs", carouselPages built as pairs
 *             e.g. 5 items → [[0,1],[2,3],[4]]
 *
 * contentKind: "image" if single image, "slideshow" if mediaCount > 1,
 *              "video_short" / "video_long" stubbed for future use.
 */
function buildMediaPresentation(rawMedia) {
  const items = (rawMedia || []).map((item) => {
    if (typeof item === "string") {
      return { kind: "image", url: item };
    }
    const itemType = String(item.type || "image").toLowerCase();
    return {
      kind: itemType === "video" ? "video" : "image",
      url: item.url || item.src || "",
      w: item.width || item.w || null,
      h: item.height || item.h || null,
      aspectRatio: item.aspectRatio || null,
      durationSec: item.durationSec || item.duration || null,
    };
  });

  const count = items.length;

  if (count === 0) {
    return {
      mediaItems: [],
      mediaCount: 0,
      mediaMode: null,
      carouselPages: [],
      contentKind: null,
    };
  }

  // Determine mediaMode and carouselPages per spec
  let mediaMode;
  const carouselPages = [];

  if (count === 1) {
    mediaMode = "single";
    carouselPages.push([0]);
  } else if (count === 2) {
    mediaMode = "duo";
    carouselPages.push([0, 1]);
  } else {
    mediaMode = "carousel_pairs";
    for (let i = 0; i < count; i += 2) {
      if (i + 1 < count) {
        carouselPages.push([i, i + 1]);
      } else {
        carouselPages.push([i]);
      }
    }
  }

  // Determine contentKind
  const hasVideo = items.some((i) => i.kind === "video");
  let contentKind;
  if (count === 1) {
    contentKind = hasVideo ? "video_short" : "image";
  } else {
    contentKind = "slideshow";
  }

  return { mediaItems: items, mediaCount: count, mediaMode, carouselPages, contentKind };
}
