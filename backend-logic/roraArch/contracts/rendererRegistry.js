/**
 * Renderer Registry Foundation
 *
 * Maps verse types and packet types to rendering metadata.
 * The UI pass will use this registry to select the correct
 * Main-side card/widget for each verse-origin content packet.
 *
 * Main never imports Verse components directly. Instead, the
 * renderer registry tells Main which Main-owned renderer to use
 * for a given (verseKey, packetType, renderVariant) tuple.
 */

import { PACKET_TYPES, RENDER_VARIANTS } from "./contentPacket.js";

// --- Renderer Identity ---

/**
 * @typedef {Object} RendererEntry
 * @property {string} rendererId        - Unique renderer component name
 * @property {string} verseKey          - Verse this renderer serves ("*" for universal)
 * @property {string} packetType        - Packet type this renderer handles
 * @property {string} renderVariant     - Render variant (compact/standard/expanded/widget/hero)
 * @property {RendererCapabilities} capabilities - What this renderer can display
 * @property {RendererStyle} style      - Style metadata for verse-faithful rendering
 */

/**
 * @typedef {Object} RendererCapabilities
 * @property {boolean} supportsMedia    - Can render media attachments
 * @property {boolean} supportsActions  - Can render action buttons
 * @property {boolean} supportsStats    - Can render engagement stats
 * @property {boolean} supportsExtra    - Can render verse-specific extra payload
 * @property {boolean} supportsNav      - Can render navigation/deep-link
 */

/**
 * @typedef {Object} RendererStyle
 * @property {boolean} useVerseFontClass - Apply verse font class to card
 * @property {boolean} useVerseAccent    - Apply verse accent color
 * @property {boolean} showVerseAttribution - Show verse origin badge
 * @property {string} [cardClass]        - Additional CSS class
 */

// --- Registry ---

const REGISTRY = [];

/**
 * Register a renderer entry.
 */
export function registerRenderer(entry) {
  REGISTRY.push(entry);
}

/**
 * Look up the best renderer for a given packet.
 * Priority: exact verse+type+variant match > verse+type > universal+type > fallback
 */
export function resolveRenderer(verseKey, packetType, renderVariant) {
  // Exact match
  let match = REGISTRY.find(
    (r) =>
      r.verseKey === verseKey &&
      r.packetType === packetType &&
      r.renderVariant === renderVariant
  );
  if (match) return match;

  // Verse + type (any variant)
  match = REGISTRY.find(
    (r) => r.verseKey === verseKey && r.packetType === packetType
  );
  if (match) return match;

  // Universal + type + variant
  match = REGISTRY.find(
    (r) =>
      r.verseKey === "*" &&
      r.packetType === packetType &&
      r.renderVariant === renderVariant
  );
  if (match) return match;

  // Universal + type
  match = REGISTRY.find(
    (r) => r.verseKey === "*" && r.packetType === packetType
  );
  if (match) return match;

  // Absolute fallback
  return REGISTRY.find((r) => r.rendererId === "GenericPacketCard") || null;
}

/**
 * Get all registered renderers.
 */
export function listRenderers() {
  return [...REGISTRY];
}

// --- Default Renderer Registrations ---

// Universal fallback renderers (Main-owned, verse-agnostic)
registerRenderer({
  rendererId: "GenericPacketCard",
  verseKey: "*",
  packetType: PACKET_TYPES.POST,
  renderVariant: RENDER_VARIANTS.STANDARD,
  capabilities: {
    supportsMedia: true,
    supportsActions: true,
    supportsStats: true,
    supportsExtra: false,
    supportsNav: true,
  },
  style: {
    useVerseFontClass: true,
    useVerseAccent: true,
    showVerseAttribution: true,
    cardClass: "generic-packet-card",
  },
});

registerRenderer({
  rendererId: "GenericCompactCard",
  verseKey: "*",
  packetType: PACKET_TYPES.POST,
  renderVariant: RENDER_VARIANTS.COMPACT,
  capabilities: {
    supportsMedia: false,
    supportsActions: false,
    supportsStats: true,
    supportsExtra: false,
    supportsNav: true,
  },
  style: {
    useVerseFontClass: false,
    useVerseAccent: true,
    showVerseAttribution: true,
    cardClass: "generic-compact-card",
  },
});

registerRenderer({
  rendererId: "GenericWidgetCard",
  verseKey: "*",
  packetType: PACKET_TYPES.POST,
  renderVariant: RENDER_VARIANTS.WIDGET,
  capabilities: {
    supportsMedia: false,
    supportsActions: false,
    supportsStats: false,
    supportsExtra: false,
    supportsNav: true,
  },
  style: {
    useVerseFontClass: false,
    useVerseAccent: true,
    showVerseAttribution: true,
    cardClass: "generic-widget-card",
  },
});

registerRenderer({
  rendererId: "GenericMediaCard",
  verseKey: "*",
  packetType: PACKET_TYPES.MEDIA,
  renderVariant: RENDER_VARIANTS.STANDARD,
  capabilities: {
    supportsMedia: true,
    supportsActions: true,
    supportsStats: true,
    supportsExtra: false,
    supportsNav: true,
  },
  style: {
    useVerseFontClass: true,
    useVerseAccent: true,
    showVerseAttribution: true,
    cardClass: "generic-media-card",
  },
});

registerRenderer({
  rendererId: "GenericActivityCard",
  verseKey: "*",
  packetType: PACKET_TYPES.ACTIVITY,
  renderVariant: RENDER_VARIANTS.COMPACT,
  capabilities: {
    supportsMedia: false,
    supportsActions: false,
    supportsStats: false,
    supportsExtra: true,
    supportsNav: true,
  },
  style: {
    useVerseFontClass: false,
    useVerseAccent: true,
    showVerseAttribution: true,
    cardClass: "generic-activity-card",
  },
});

registerRenderer({
  rendererId: "GenericHeroCard",
  verseKey: "*",
  packetType: PACKET_TYPES.POST,
  renderVariant: RENDER_VARIANTS.HERO,
  capabilities: {
    supportsMedia: true,
    supportsActions: true,
    supportsStats: true,
    supportsExtra: true,
    supportsNav: true,
  },
  style: {
    useVerseFontClass: true,
    useVerseAccent: true,
    showVerseAttribution: true,
    cardClass: "generic-hero-card",
  },
});

// --- Verse-Specific Renderer Overrides ---
// The UI pass will register verse-specific renderers here.
// Example:

registerRenderer({
  rendererId: "AestheticPostCard",
  verseKey: "aesthetics",
  packetType: PACKET_TYPES.POST,
  renderVariant: RENDER_VARIANTS.STANDARD,
  capabilities: {
    supportsMedia: true,
    supportsActions: true,
    supportsStats: true,
    supportsExtra: true, // aesthetic tags, board references
    supportsNav: true,
  },
  style: {
    useVerseFontClass: true,
    useVerseAccent: true,
    showVerseAttribution: true,
    cardClass: "aesthetic-post-card",
  },
});

registerRenderer({
  rendererId: "AestheticMediaCard",
  verseKey: "aesthetics",
  packetType: PACKET_TYPES.MEDIA,
  renderVariant: RENDER_VARIANTS.STANDARD,
  capabilities: {
    supportsMedia: true,
    supportsActions: true,
    supportsStats: true,
    supportsExtra: true,
    supportsNav: true,
  },
  style: {
    useVerseFontClass: true,
    useVerseAccent: true,
    showVerseAttribution: true,
    cardClass: "aesthetic-media-card",
  },
});

// Self-Verse recipe renderers. These are Main-owned renderer identities; the
// packet carries a sanitized recipe projection and Main never mounts a Verse
// runtime component inside the feed.
for (const [verseKey, rendererId] of [
  ["reader", "ReaderWorkCard"],
  ["showcase_wall", "ShowcaseWorkCard"],
  ["collection_atlas", "CollectionAtlasEntryCard"],
  ["discovery_loop", "DiscoveryLoopSignalCard"],
]) {
  for (const packetType of [PACKET_TYPES.POST, PACKET_TYPES.MEDIA]) {
    registerRenderer({
      rendererId,
      verseKey,
      packetType,
      renderVariant: RENDER_VARIANTS.STANDARD,
      capabilities: {
        supportsMedia: true,
        supportsActions: true,
        supportsStats: true,
        supportsExtra: true,
        supportsNav: true,
      },
      style: {
        useVerseFontClass: true,
        useVerseAccent: true,
        showVerseAttribution: true,
        cardClass: `recipe-${verseKey}-card`,
      },
    });
  }
}

// --- Widget Renderers for Look Into / Sidebar ---

registerRenderer({
  rendererId: "VerseSummaryWidget",
  verseKey: "*",
  packetType: PACKET_TYPES.ACTIVITY,
  renderVariant: RENDER_VARIANTS.WIDGET,
  capabilities: {
    supportsMedia: false,
    supportsActions: false,
    supportsStats: true,
    supportsExtra: true,
    supportsNav: true,
  },
  style: {
    useVerseFontClass: true,
    useVerseAccent: true,
    showVerseAttribution: false,
    cardClass: "verse-summary-widget",
  },
});
