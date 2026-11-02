/**
 * Subaccount Content Service
 *
 * Provides per-verse browsing of the user's own subaccount data from Main.
 * The Overview renderer box uses this to show real content when a slot is
 * selected: posts, boards, activity, and profile data.
 *
 * Objective covered: 3) Robust per-verse browsing of own subaccount data
 */

import { supabase } from "../../shared/db.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { getCapability } from "../contracts/verseCapabilityGate.js";
import { logger } from "../../shared/logger.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import { deriveBackerBadgeDisplayState, normalizeBackerBadgeEntitlement } from "../contracts/backerBadge.js";
import {
  listSubAccountPosts,
  countSubAccountPosts,
  listActivities,
  listProfileBoards,
} from "../../verseArch/verseModel.js";

const CONTENT_TYPES = ["posts", "boards", "activity"];

const DATA_SOURCE_MAP = {
  posts: "verse.feed.recent",
  boards: "verse.boards.list",
  activity: "verse.activity.recent",
};

const BOARD_INDEX = Symbol("board index");

/** PS-SEC-API-737: the board previews of the owner's persona, after the full reader authority (one pass). */
async function readableBoardPreviews(boards, viewerSubAcc) {
  const list = Array.isArray(boards) ? boards : [];
  const previews = list.flatMap((board, index) => (Array.isArray(board?.items) ? board.items : [])
    .map((item) => ({ ...item, [BOARD_INDEX]: index })));
  if (!previews.length) return list;
  const { readPostItemsWithAuthority } = await import("../../verseArch/verseService.js");
  const readable = await readPostItemsWithAuthority(previews, viewerSubAcc, { verseType: viewerSubAcc.versetype });
  const byBoard = new Map();
  for (const item of readable) {
    const { [BOARD_INDEX]: index, ...clean } = item;
    if (!byBoard.has(index)) byBoard.set(index, []);
    byBoard.get(index).push(clean);
  }
  return list.map((board, index) => (Array.isArray(board?.items) ? { ...board, items: byBoard.get(index) || [] } : board));
}

/**
 * GET /rora/main/overview/subaccount/:subaccountId/content
 *
 * Browse own subaccount content by type.
 * Query params:
 *   contentType - "posts" | "boards" | "activity"
 *   limit       - Max items (default 20, max 50)
 *   offset      - Offset for pagination (default 0)
 */
export async function getSubaccountContent(req, res) {
  try {
    const userId = req.session.user.id;
    const subaccountId = Number(req.params.subaccountId);
    const contentType = req.query.contentType || "posts";
    const limit = Math.min(Math.max(1, Number(req.query.limit) || 20), 50);
    const offset = Math.max(0, Number(req.query.offset) || 0);

    if (!CONTENT_TYPES.includes(contentType)) {
      return res.status(400).json({
        error: `Invalid contentType. Must be one of: ${CONTENT_TYPES.join(", ")}`,
      });
    }

    // Validate ownership. acc_settings carries the persona's follow graph, which the board-preview reader
    // authority (PS-SEC-API-737) needs for account privacy.
    const { data: sa, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, user_id, versetype, acc_settings")
      .eq("id", subaccountId)
      .eq("user_id", userId)
      .is("deactivated_at", null)
      .maybeSingle();

    if (saErr) throw saErr;
    if (!sa) {
      return res.status(403).json({ error: "Subaccount not found or not owned" });
    }

    const verseKey = sa.versetype;
    const dataSourceKey = DATA_SOURCE_MAP[contentType];
    const capability = getCapability(verseKey, dataSourceKey);

    if (capability === "unavailable") {
      return res.json({
        contentType,
        verseKey,
        items: [],
        hasMore: false,
        capability,
      });
    }

    let items = [];
    let hasMore = false;

    if (contentType === "posts") {
      const posts = await listSubAccountPosts({
        verseType: verseKey,
        subAccId: subaccountId,
        limit: limit + 1,
        offset,
      });
      hasMore = posts.length > limit;
      // PS-FUNC-API-735 (#286): the owner's own persona posts through the common owner projection, the persona
      // profile list's shape (a removed post carries the removal notice with no caption, media or mediaUrl; a held
      // post stays normal). Every row here is the owner's: the persona's ownership was checked above.
      const { projectOwnPosts } = await import("../../verseArch/verseService.js");
      items = await projectOwnPosts(hasMore ? posts.slice(0, limit) : posts, userId);
    } else if (contentType === "boards") {
      // Owner profile boards include private boards + itemCount + preview items.
      // This must match the native Aesthetic profile surface contract.
      const boards = await listProfileBoards({
        verseType: verseKey,
        subAccId: subaccountId,
        previewPerBoard: 1,
        limit: limit + offset + 1,
      });
      const page = boards.slice(offset, offset + limit + 1);
      hasMore = page.length > limit;
      // PS-SEC-API-737 (P1) + PS-FUNC-API-735: owning a board is not owning the posts saved to it. Every preview
      // passes the full Verse reader authority first (moderation, visibility, lifecycle, blocks, account privacy:
      // others' held, Only-me, removed and blocked posts never appear); only then do the owner's own previews get
      // the owner projection. Ownership comes from the post rows, never from the preview item.
      items = await readableBoardPreviews(hasMore ? page.slice(0, limit) : page, sa);
    } else if (contentType === "activity") {
      const activities = await listActivities({
        verseType: verseKey,
        recipientSubAccId: subaccountId,
        limit: limit + 1,
      });
      hasMore = activities.length > limit;
      items = hasMore ? activities.slice(0, limit) : activities;
    }

    return res.json(projectMediaDeep({
      contentType,
      verseKey,
      items,
      hasMore,
      capability,
    }));
  } catch (err) {
    logger.error({ err, context: "subaccountContent.getContent" }, "Failed to fetch subaccount content");
    return res.status(500).json({ error: "Failed to fetch subaccount content" });
  }
}

/**
 * GET /rora/main/overview/subaccount/:subaccountId/profile
 *
 * Returns the subaccount's own profile data + verse metadata.
 * Used by the Overview renderer box to show subaccount identity.
 */
export async function getSubaccountProfile(req, res) {
  try {
    const userId = req.session.user.id;
    const subaccountId = Number(req.params.subaccountId);

    // Validate ownership
    const { data: sa, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, user_id, versetype, profiledata, acc_settings, created_at, last_active_at, show_backer_badge")
      .eq("id", subaccountId)
      .eq("user_id", userId)
      .maybeSingle();

    if (saErr) throw saErr;
    if (!sa) {
      return res.status(403).json({ error: "Subaccount not found or not owned" });
    }

    const verseMeta = await getVerseMetadata(sa.versetype);
    const socialCounts = extractSocialCounts(sa.acc_settings);
    // Authoritative post total (DB COUNT), so the profile "Posts" stat is not
    // bounded by however many posts the client has paged in.
    try {
      socialCounts.posts = await countSubAccountPosts({
        verseType: sa.versetype,
        subAccId: sa.id,
      });
    } catch (countErr) {
      logger.warn(
        { err: countErr, context: "subaccountContent.getProfile.postsCount" },
        "Failed to count subaccount posts"
      );
    }
    const { data: accountRow, error: accountErr } = await supabase
      .from("rora")
      .select("is_backer, backer_badge_tier, backer_badge_granted_at, backer_badge_source")
      .eq("id", userId)
      .maybeSingle();

    if (accountErr) throw accountErr;

    const badgeState = deriveBackerBadgeDisplayState({
      entitlement: normalizeBackerBadgeEntitlement(accountRow || {}),
      showBackerBadge: sa.show_backer_badge !== false,
    });

    return res.json(projectMediaDeep({
      subaccountId: sa.id,
      verseKey: sa.versetype,
      verseName: verseMeta?.displayName || sa.versetype,
      fontClass: verseMeta?.fontClass || null,
      accentColor: verseMeta?.accentColor || null,
      iconUrl: verseMeta?.iconUrl || null,
      profileData: sa.profiledata || {},
      socialCounts,
      createdAt: sa.created_at || null,
      lastActiveAt: sa.last_active_at || null,
      isBacker: badgeState.isBacker,
      backerBadgeTier: badgeState.backerBadgeTier,
      showBackerBadge: badgeState.showBackerBadge,
      shouldShowBackerBadge: badgeState.shouldShowBackerBadge,
    }));
  } catch (err) {
    logger.error({ err, context: "subaccountContent.getProfile" }, "Failed to fetch subaccount profile");
    return res.status(500).json({ error: "Failed to fetch subaccount profile" });
  }
}

function extractSocialCounts(rawSettings) {
  const settings =
    rawSettings && typeof rawSettings === "object" && !Array.isArray(rawSettings)
      ? rawSettings
      : {};

  const hasFollowSystem =
    "followers" in settings ||
    "followers_count" in settings ||
    "followersCount" in settings ||
    "following" in settings ||
    "following_count" in settings ||
    "followingCount" in settings;

  if (!hasFollowSystem) return { followers: null, following: null };

  const followersRaw = settings.followers_count ?? settings.followersCount ?? settings.followers;
  const followingRaw = settings.following_count ?? settings.followingCount ?? settings.following;

  const followers = Array.isArray(followersRaw)
    ? followersRaw.length
    : Number.isFinite(Number(followersRaw))
    ? Math.max(0, Number(followersRaw))
    : 0;

  const following = Array.isArray(followingRaw)
    ? followingRaw.length
    : Number.isFinite(Number(followingRaw))
    ? Math.max(0, Number(followingRaw))
    : 0;

  return { followers, following };
}
