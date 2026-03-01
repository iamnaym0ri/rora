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

/**
 * Extract verse attribution info from a packet for badge rendering.
 */
export function getVerseAttribution(packet) {
  return {
    verseKey: packet.verse.verseKey,
    verseName: packet.verse.verseName,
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
  return {
    contentId: String(packet.content.contentId),
    contentType: packet.content.contentType,
    sourceVerseKey: packet.verse.verseKey,
    sourceSubaccountId: packet.content.subaccountId,
    titleSnapshot: packet.payload.text?.slice(0, 100) || null,
    mediaSnapshot: packet.payload.media?.[0] || null,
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
