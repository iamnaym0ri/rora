/**
 * Content Packet Contract
 *
 * Defines the shape of content packets sent from verses to Main.
 * Main renders verse-origin content faithfully using these packets
 * without importing or rendering Verse components directly.
 *
 * The packet contract preserves verse uniqueness while providing
 * enough structure for the renderer registry to select appropriate
 * Main-side cards/widgets.
 */

// --- Packet Types ---

export const PACKET_TYPES = {
  POST: "post",
  MEDIA: "media",
  BOARD_ITEM: "board_item",
  ACTIVITY: "activity",
  MILESTONE: "milestone",
  ANNOUNCEMENT: "announcement",
};

// --- Render Variants ---
// Determines which Main-side card layout to use

export const RENDER_VARIANTS = {
  COMPACT: "compact",       // Single-line summary (feed previews, notifications)
  STANDARD: "standard",     // Standard card (feed items)
  EXPANDED: "expanded",     // Full detail (expanded view)
  WIDGET: "widget",         // Small widget form (Look Into, sidebar)
  HERO: "hero",             // Featured/hero card (recommendations)
};

/**
 * Content Packet shape definition.
 * Every verse-to-Main content delivery must conform to this contract.
 *
 * @typedef {Object} ContentPacket
 * @property {string} packetId          - Unique packet identifier (uuid or composite key)
 * @property {VerseIdentity} verse      - Verse origin identity
 * @property {ContentIdentity} content  - Content identity within the verse
 * @property {string} packetType        - One of PACKET_TYPES
 * @property {string} renderVariant     - One of RENDER_VARIANTS
 * @property {PacketPayload} payload    - Content payload (media, text, stats, actions)
 * @property {NavigationTarget} [nav]   - Deep-link back into verse (optional)
 * @property {PacketMeta} meta          - Packet metadata for sorting/filtering
 */

/**
 * @typedef {Object} VerseIdentity
 * @property {string} verseKey          - Verse type key (e.g., "aesthetics", "anime")
 * @property {string} verseName         - Display name
 * @property {number|null} [verseId]    - Exact self-Verse instance id
 * @property {string|null} [slug]       - Exact self-Verse public slug
 * @property {string|null} [templateKey] - Base template key (compatibility, not identity)
 * @property {string|null} [recipeKey]  - Recipe identity used for native rendering
 * @property {boolean} [isSelfVerse]    - True when this is a user-created Verse instance
 * @property {string} [statsVerseId]    - 2.2.19y: the numeric `verses.id` (a string) whose `verse.stats:<id>` topic
 *                                        carries this post's counts: `verseId` for a user Verse, the predefined row's
 *                                        id for a built-in Verse. Absent when the Verse can't be resolved.
 * @property {string} [fontClass]       - Verse font/style class for faithful rendering
 * @property {string} [accentColor]     - Verse accent color
 * @property {string} [iconUrl]         - Verse icon for attribution
 */

/**
 * @typedef {Object} ContentIdentity
 * @property {string|number} contentId  - Content ID within the verse
 * @property {string} contentType       - Verse-specific content type (e.g., "aesthetic_post", "watchlist_entry")
 * @property {string|null} [contentKind] - Recipe-native semantic kind (e.g., "reader_work")
 * @property {number} [subaccountId]    - Subaccount that owns/created the content
 * @property {string} [authorUsername]   - Display username of the content author
 * @property {string} [authorPfp]       - Author profile picture URL
 */

/**
 * @typedef {Object} PacketPayload
 * @property {string} [text]            - Text content / caption
 * @property {Array<MediaItem>} [media] - Media attachments
 * @property {Object} [stats]           - Engagement stats (likes, views, comments)
 * @property {Array<PacketAction>} [actions] - Available actions (like, comment, save, share)
 * @property {Object} [extra]           - Verse-specific extra data (preserves uniqueness)
 */

/**
 * @typedef {Object} MediaItem
 * @property {string} url               - Media URL
 * @property {string} type              - "image" | "video" | "audio"
 * @property {string} [alt]             - Alt text
 * @property {number} [width]
 * @property {number} [height]
 * @property {string} [thumbnailUrl]    - Thumbnail for video/large images
 */

/**
 * @typedef {Object} PacketAction
 * @property {string} key               - Action identifier (e.g., "like", "comment", "save", "enter_verse")
 * @property {string} label             - Display label
 * @property {string} [icon]            - Icon identifier (lucide key)
 * @property {boolean} [active]         - Whether action is currently active (e.g., already liked)
 * @property {string} [endpoint]        - API endpoint for action execution
 */

/**
 * @typedef {Object} NavigationTarget
 * @property {string} verseKey          - Target verse
 * @property {string} surface           - Target surface within verse (e.g., "feed", "post_detail", "board")
 * @property {Object} [params]          - Navigation parameters (postId, boardId, etc.)
 */

/**
 * @typedef {Object} PacketMeta
 * @property {string} createdAt         - ISO timestamp of content creation
 * @property {string} [packetBuiltAt]   - ISO timestamp of packet assembly
 * @property {number} [relevanceScore]  - Computed relevance for feed ordering
 * @property {string} [feedCategory]    - Feed placement hint: "recent", "trending", "friend"
 * @property {boolean} [fromFriend]     - Whether content author is a friend of the viewer
 * @property {string} [cursor]          - Pagination cursor (createdAt value for before= param)
 * @property {boolean} [isSaved]        - Whether the viewer has saved this content
 * @property {number} [authorUserId]    - User ID of the content author (for friend checks)
 */

/**
 * @typedef {Object} RenderHints
 * @property {string} rendererId        - Resolved renderer component name from registry
 * @property {boolean} useVerseFontClass - Whether to apply verse font class
 * @property {boolean} useVerseAccent    - Whether to apply verse accent color
 * @property {boolean} showVerseAttribution - Whether to show verse origin badge
 */

/**
 * @typedef {Object} ModerationAnnotation
 * @property {string} moderationState    - visible | soft_hidden | quarantined | removed
 * @property {boolean} reportable        - false if already reported by this viewer
 * @property {Object} reportTarget       - { subject_type, subject_id, origin_architecture, verse_type }
 * @property {string} viewerVisibility   - what the current viewer sees: full | full_audit | removed_notice | under_review_notice | stripped
 * @property {string|null} removalReasonCode - only sent to owner/moderator contexts
 */

// --- Factory Functions ---

// A `verse.stats` topic parameter (realtimeContract's id form): a positive integer, as a string.
const STATS_VERSE_ID_RE = /^[1-9][0-9]{0,17}$/;

/**
 * Build a content packet from verse post data.
 * Used by the verse→Main content delivery boundary.
 */
export function buildContentPacket({
  verseKey,
  verseName,
  verseId,
  slug,
  templateKey,
  recipeKey,
  isSelfVerse,
  statsVerseId,
  fontClass,
  nativeFontFamily,
  accentColor,
  iconUrl,
  contentId,
  contentType,
  contentKind,
  subaccountId,
  authorUsername,
  authorPfp,
  authorUserId,
  packetType = PACKET_TYPES.POST,
  renderVariant = RENDER_VARIANTS.STANDARD,
  text,
  media,
  mediaPresentation,
  stats,
  actions,
  extra,
  nav,
  enterVerseUrl,
  createdAt,
  cursor,
  relevanceScore,
  feedCategory,
  fromFriend,
  isSaved,
  renderHints,
  engagement,
  verseColour,
}) {
  const packet = {
    packetId: `${verseKey}:${contentType}:${contentId}`,
    verse: {
      verseKey,
      verseName,
      verseId: verseId ?? null,
      slug: slug || null,
      templateKey: templateKey || null,
      recipeKey: recipeKey || null,
      isSelfVerse: isSelfVerse === true,
      ...(STATS_VERSE_ID_RE.test(String(statsVerseId ?? "")) ? { statsVerseId: String(statsVerseId) } : {}),
      fontClass: fontClass || null,
      accentColor: accentColor || null,
      iconUrl: iconUrl || null,
      // MAIN-B5 C5-8.1: the Verse's own title font stack (compiled design
      // tokens), so a bundle title renders natively without a config read.
      identity: { nativeFontFamily: nativeFontFamily || null },
      // 2.2.19k S1.5: the Verse's own root background, { scheme: "dark"|"light", value, source }, or null.
      colour: verseColour || null,
    },
    content: {
      contentId,
      contentType,
      contentKind: contentKind || null,
      subaccountId: subaccountId || null,
      authorUsername: authorUsername || null,
      authorPfp: authorPfp || null,
    },
    packetType,
    renderVariant,
    enterVerseUrl: enterVerseUrl || null,
    payload: {
      text: text || null,
      media: media || [],
      mediaPresentation: mediaPresentation || null,
      stats: stats || {},
      // 2.2.19k S1.1: one engagement object, the same numbers on every surface (contract §S1.1).
      ...(engagement ? { engagement } : {}),
      actions: actions || [],
      extra: extra || {},
    },
    nav: nav || null,
    meta: {
      createdAt: createdAt || new Date().toISOString(),
      packetBuiltAt: new Date().toISOString(),
      relevanceScore: relevanceScore ?? 0,
      feedCategory: feedCategory || "recent",
      fromFriend: fromFriend ?? false,
      cursor: cursor || createdAt || new Date().toISOString(),
      isSaved: isSaved ?? false,
      authorUserId: authorUserId || null,
    },
  };

  // Attach render hints if provided (from renderer registry resolution)
  if (renderHints) {
    packet.renderHints = renderHints;
  }

  return packet;
}

/**
 * Validate a content packet has required fields.
 */
export function validatePacket(packet) {
  const errors = [];
  if (!packet.packetId) errors.push("missing packetId");
  if (!packet.verse?.verseKey) errors.push("missing verse.verseKey");
  if (!packet.content?.contentId) errors.push("missing content.contentId");
  if (!packet.content?.contentType) errors.push("missing content.contentType");
  if (!PACKET_TYPES[packet.packetType?.toUpperCase()?.replace(/ /g, "_")] && !Object.values(PACKET_TYPES).includes(packet.packetType)) {
    errors.push(`invalid packetType: ${packet.packetType}`);
  }
  return { valid: errors.length === 0, errors };
}
