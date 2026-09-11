/**
 * Content Packet Contract — Frontend Mirror
 *
 * Mirrors the backend content packet shape for type-safe consumption
 * in Main's joined-verse feed and widget renderers.
 */

export const PACKET_TYPES = {
  POST: "post",
  MEDIA: "media",
  BOARD_ITEM: "board_item",
  ACTIVITY: "activity",
  MILESTONE: "milestone",
  ANNOUNCEMENT: "announcement",
};

export const RENDER_VARIANTS = {
  COMPACT: "compact",
  STANDARD: "standard",
  EXPANDED: "expanded",
  WIDGET: "widget",
  HERO: "hero",
};

function firstDefinedValue(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null) return value;
  }
  return null;
}

function toSafeNumber(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

/**
 * Extract verse attribution info from a packet for badge rendering.
 */
export function getVerseAttribution(packet) {
  return {
    verseKey: packet.verse.verseKey,
    verseName: packet.verse.verseName,
    verseId: packet.verse.verseId ?? null,
    slug: packet.verse.slug || null,
    recipeKey: packet.verse.recipeKey || packet.nav?.params?.recipeKey || null,
    isSelfVerse: packet.verse.isSelfVerse === true,
    fontClass: packet.verse.fontClass,
    accentColor: packet.verse.accentColor,
    iconUrl: packet.verse.iconUrl,
  };
}

/**
 * Build a navigation intent from a packet's nav target.
 * The UI pass will use this to navigate into verses.
 */
export function buildNavIntent(packet) {
  if (!packet.nav) return null;
  return {
    action: "navigate_verse",
    verseKey: packet.nav.verseKey,
    surface: packet.nav.surface,
    params: packet.nav.params || {},
  };
}

/**
 * Check if a packet is from a friend.
 */
export function isFromFriend(packet) {
  return packet.meta?.fromFriend === true;
}

/**
 * Check if a packet is saved by the viewer.
 */
export function isSaved(packet) {
  return packet.meta?.isSaved === true;
}

/**
 * Get the pagination cursor from a packet (its createdAt value).
 */
export function getCursor(packet) {
  return packet.meta?.cursor || packet.meta?.createdAt || null;
}

/**
 * Get the save action from a packet's actions list.
 */
export function getSaveAction(packet) {
  return packet.payload?.actions?.find((a) => a.key === "save") || null;
}

/**
 * Get render hints for a packet (resolved renderer info).
 */
export function getRenderHints(packet) {
  return packet.renderHints || null;
}

/**
 * Build save toggle payload from a packet (for POST /rora/main/saved/toggle).
 */
export function buildSavePayload(packet) {
  const firstMedia = Array.isArray(packet?.payload?.media) ? packet.payload.media[0] || null : null;
  return {
    contentId: String(packet.content.contentId),
    contentType: packet.content.contentType,
    sourceVerseKey: packet.verse.verseKey,
    sourceSubaccountId: packet.content.subaccountId,
    titleSnapshot: packet.payload.text?.slice(0, 100) || null,
    // V2 saves retain a bounded native packet snapshot. Profile's Saved tab can
    // therefore use the same recipe renderer as Feed instead of flattening a
    // Reader work, Showcase work, or future recipe into a fake Main post.
    mediaSnapshot: {
      version: 2,
      preview: firstMedia,
      packet: {
        packetId: packet.packetId,
        verse: packet.verse,
        content: packet.content,
        packetType: packet.packetType,
        renderVariant: packet.renderVariant,
        enterVerseUrl: packet.enterVerseUrl || null,
        payload: packet.payload,
        nav: packet.nav,
        meta: packet.meta,
        renderHints: packet.renderHints,
      },
    },
    authorUsername: packet.content.authorUsername,
    authorPfp: packet.content.authorPfp,
    navTarget: packet.nav,
  };
}

/**
 * Sort packets: friends first (if enabled), then by creation date.
 */
export function sortPackets(packets, { friendsFirst = false } = {}) {
  return [...packets].sort((a, b) => {
    if (friendsFirst) {
      if (a.meta.fromFriend && !b.meta.fromFriend) return -1;
      if (!a.meta.fromFriend && b.meta.fromFriend) return 1;
    }
    return new Date(b.meta.createdAt) - new Date(a.meta.createdAt);
  });
}

export function getPacketPostType(row = {}) {
  return String(firstDefinedValue(row.post_type, row.postType, row.type, "post") || "post");
}

export function getPacketPostText(row = {}) {
  return String(firstDefinedValue(row.text_content, row.textContent, row.caption, row.text, "") || "");
}

export function getPacketMetricCounts(row = {}) {
  return {
    likes: toSafeNumber(firstDefinedValue(row.likeCount, row.like_count), 0),
    comments: toSafeNumber(firstDefinedValue(row.commentCount, row.comment_count), 0),
    views: toSafeNumber(firstDefinedValue(row.viewCount, row.view_count), 0),
    saves: toSafeNumber(firstDefinedValue(row.saveCount, row.save_count), 0),
  };
}

export function getPacketLikedByMe(row = {}) {
  return Boolean(firstDefinedValue(row.likedByMe, row.liked_by_me, row.liked, false));
}

export function getPacketSubaccountId(row = {}, profile = {}) {
  return firstDefinedValue(
    row.verse_subaccount_id,
    row.verseSubaccountId,
    row.subAccId,
    row.sub_acc_id,
    row.subaccountId,
    row.authorSubAccId,
    row.author_sub_acc_id,
    profile.verse_subaccount_id,
    null
  );
}

export function getPacketAuthorUsername(row = {}, profile = {}) {
  return String(
    firstDefinedValue(
      row.userHandle,
      row.user_handle,
      row.user_profile?.username,
      row.userProfile?.username,
      row.author?.username,
      profile.username,
      "anon"
    ) || "anon"
  );
}

export function getPacketCreatedAt(row = {}) {
  return firstDefinedValue(row.created_at, row.createdAt, null);
}
