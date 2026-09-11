'use strict';

// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only (single template definition today)
// Policy: The single template the compiler accepts. Defines builder schema, block allowlist, navbar/feed/layout defaults for the lone `aesthetic_club` template.
// Future-phase repair: Phase 5 (manifest evolution) — additional templates land alongside this one and the compiler stops single-gating to it. Phase 9 (builder expansion) introduces multi-template authoring.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

const {
  ARCHETYPE_IDS,
  STYLE_PROFILE_IDS,
  DEFAULT_SURFACE_IDS,
} = require('../diversityCatalog.cjs');

// ──────────────────────────────────────────────────────────────────────────
// V2 typed enums
// ──────────────────────────────────────────────────────────────────────────

// Navbar V2 — typed slot item vocabulary
const NAVBAR_ITEM_TYPES = [
  'title',         // verse name/title text
  'search',        // search input
  'action',        // generic button with label + intent
  'inbox',         // notification/inbox indicator
  'settings',      // settings shortcut
  'profile',       // user profile avatar/menu
  'exit',          // exit the verse
  'drawer_toggle', // toggle the optional drawer
];

// Default slot arrangement when builderConfig.navbar.slots is not set
const NAVBAR_DEFAULT_SLOTS = {
  left:   [{ type: 'title' }],
  center: [{ type: 'search' }],
  right:  [
    { type: 'action', label: 'Rooms', intent: 'OPEN_ROOMS' },
    { type: 'profile' },
  ],
};
const NAVBAR_PRESET_IDS = ['standard', 'control', 'quiet'];

// Feed V2 — semantic content families and their layout/focus defaults
const FEED_CONTENT_FAMILIES = [
  'text_only',
  'text_image',
  'image_dominant',
  'video_long',
  'video_short',
];
const FEED_LAYOUT_FAMILIES = ['column', 'masonry', 'grid'];
const FEED_FOCUS_MODES     = ['reader', 'contextual', 'gallery', 'watch', 'rail'];
const FEED_COMPOSITION_MODES = ['text_first', 'image_first'];
const FEED_SORT_VALUES = ['trending', 'latest'];

const FEED_FAMILY_DEFAULTS = {
  text_only:      { layoutFamily: 'column',  focusMode: 'reader' },
  text_image:     { layoutFamily: 'column',  focusMode: 'contextual' },
  image_dominant: { layoutFamily: 'masonry', focusMode: 'gallery' },
  video_long:     { layoutFamily: 'grid',    focusMode: 'watch' },
  video_short:    { layoutFamily: 'masonry', focusMode: 'rail' },
};

// Layout presets
const LAYOUT_PRESETS = ['one_region', 'three_region'];

// ──────────────────────────────────────────────────────────────────────────
// Builder config schema
// ──────────────────────────────────────────────────────────────────────────

const BUILDER_CONFIG_SCHEMA = {
  name:        { type: 'string', required: true,  maxLength: 40 },
  slug:        { type: 'string', required: true,  maxLength: 40,
                 pattern: /^[a-z0-9-]+$/ },
  tagline:     { type: 'string', required: false, maxLength: 100 },
  description: { type: 'string', required: false, maxLength: 300 },
  authorDescription: { type: 'string', required: false, maxLength: 280 },
  showcase: {
    type: 'object', required: false,
    shape: {
      title:              { type: 'string', required: false, maxLength: 80 },
      description:        { type: 'string', required: false, maxLength: 360 },
      heroImageUrl:       { type: 'string', required: false, maxLength: 2000 },
      backgroundImageUrl: { type: 'string', required: false, maxLength: 2000 },
      browseAnimationUrl: { type: 'string', required: false, maxLength: 2000 },
      stats:              { type: 'array', required: false },
    }
  },
  hero: {
    type: 'object', required: true,
    shape: {
      type:  { enum: ['palette', 'image'] },
      value: { type: 'string' }
    }
  },
  accent_color: { type: 'string', required: false,
                  pattern: /^#[0-9A-Fa-f]{6}$/ },
  tone: {
    type: 'string', required: true,
    enum: ['intimate', 'expressive', 'archival', 'electric']
  },
  archetype: {
    type: 'string', required: false,
    enum: ARCHETYPE_IDS,
    default: 'hybrid_club'
  },
  styleProfile: {
    type: 'string', required: false,
    enum: STYLE_PROFILE_IDS,
    default: 'social_dark'
  },
  privacy: {
    type: 'string', required: true,
    enum: ['invite_only', 'unlisted', 'public']
  },
  features: {
    type: 'object', required: false,
    shape: {
      boards:         { type: 'boolean', default: true },
      chat_room:      { type: 'boolean', default: true },
      discovery_rail: { type: 'boolean', default: true },
      gathering:      { type: 'boolean', default: false }
    }
  },

  // V2 — Feed family selection
  feedFamily: {
    type: 'string', required: false,
    enum: FEED_CONTENT_FAMILIES,
    default: 'image_dominant'
  },
  // Only meaningful when feedFamily === 'text_image'
  feedCompositionMode: {
    type: 'string', required: false,
    enum: FEED_COMPOSITION_MODES,
    default: null
  },
  feedSort: {
    type: 'string', required: false,
    enum: FEED_SORT_VALUES,
    default: 'trending'
  },

  // V2 — Navbar slot configuration
  // shape: { slots: { left: [...], center: [...], right: [...] } }
  navbar: {
    type: 'object', required: false,
    shape: {
      slots: { type: 'object' }
    }
  },
  navbarPreset: {
    type: 'string', required: false,
    enum: NAVBAR_PRESET_IDS,
    default: 'standard'
  },

  // V2 — Route/layout preset
  layoutPreset: {
    type: 'string', required: false,
    enum: LAYOUT_PRESETS,
    default: 'three_region'
    // one_region   = center only, no left/right columns
    // three_region = left + center + right (current default)
  },

  // V2 — Drawer option
  useDrawer: {
    type: 'boolean', required: false, default: false
    // if true: adds drawer_toggle to navbar + verseDrawer feature in left region
  },
  defaultSurface: {
    type: 'string', required: false,
    enum: DEFAULT_SURFACE_IDS,
    default: 'feed'
  },

  // V2 — Chat rooms declaration
  chatRooms: {
    type: 'array', required: false,
    items: {
      shape: {
        name:       { type: 'string', maxLength: 40 },
        topic:      { type: 'string', maxLength: 100 },
        is_private: { type: 'boolean' }
      }
    }
  },

  // PHASE 11UX — Recipe selection. When set, the archetype's recipes table
  // (diversityCatalog) supplies a recipe-specific overlay (regionPolicy
  // shape, starter structure, behavior policy hints, route assembly hints).
  // Unknown recipe keys fall back to the archetype's base policy and are
  // recorded as a compile warning.
  recipe: {
    type: 'string', required: false, maxLength: 40,
    pattern: /^[a-z][a-z0-9_]*$/
  },
  // PHASE 11UX — Starter structure choice (recipe-aware). When recipe
  // exposes named starters (e.g. channel_hub: cozy_crew | topic_network |
  // staff_and_stage) the owner picks one and the compiler emits the
  // matching chatrooms/channels/suggestedChannels into the manifest.
  recipeStarter: {
    type: 'string', required: false, maxLength: 40,
    pattern: /^[a-z][a-z0-9_]*$/
  },

  // PHASE 11UX Phase 3 — Recipe scale mode. Sits between archetype and
  // variant in the Strict Model (Archetype → Mode → Recipe → Variant).
  // Mode affects scale/capacity defaults: starter rooms/channels,
  // density, member-rail style, suggested cluster size. Not casually
  // mutable: changing mode is a structural migration, not a setting.
  mode: {
    type: 'string', required: false, maxLength: 16,
    pattern: /^[a-z][a-z0-9_]*$/
  },
  // PHASE 11UX Phase 3 — Recipe variant. Recipe-safe configuration layer.
  // Each variant is a community archetype (friend_group, private_club,
  // public_community, creator_fan_hub, study_project_group) with its own
  // starter defaults / visibility posture / suggested cluster.
  variant: {
    type: 'string', required: false, maxLength: 40,
    pattern: /^[a-z][a-z0-9_]*$/
  },

  // PHASE 11UX Phase 3 — Design Primitive v1.
  // Owner-supplied per-Verse design customization. The recipe declares
  // `allowedDesignControls`; the compiler validates each control against
  // the allow-list, drops unknown/invalid controls (recording a warning),
  // and emits the resolved set into `manifest.runtime.designTokens`.
  // Channel Hub blocks bind to the resulting CSS custom properties via
  // verse-channel-hub.css, so two Verses on the same recipe + starter can
  // look visually distinct without any code changes.
  //
  // Field shape:
  //   palette:        named preset (rora_teal | sunset | violet | mono |
  //                   ocean | ember). Drives accent + surface backgrounds.
  //   accent:         #RRGGBB override. When set, overrides palette accent.
  //   surface:        dark | midnight | slate | dim | dawn. Background bucket.
  //   density:        compact | comfortable | spacious. Row heights.
  //   typography:     system | inter | serif | mono_display. Font stack.
  //   railStyle:      flat | hairline | elevated. Room rail surface.
  //   channelRowStyle:rounded | minimal | tag. Channel row chrome.
  //   memberRailStyle:list | grid | initials. Member rail layout.
  //   navigationSkin: rails | rails_dense | tabs (when mode allows).
  //   banner:         optional URL pointing to a verse banner image.
  designProfile: {
    type: 'object', required: false,
    shape: {
      palette:         { type: 'string', maxLength: 24 },
      accent:          { type: 'string', maxLength: 9 },
      surface:         { type: 'string', maxLength: 16 },
      density:         { type: 'string', maxLength: 16 },
      typography:      { type: 'string', maxLength: 16 },
      railStyle:       { type: 'string', maxLength: 16 },
      channelRowStyle: { type: 'string', maxLength: 16 },
      memberRailStyle: { type: 'string', maxLength: 16 },
      navigationSkin:  { type: 'string', maxLength: 16 },
      banner:          { type: 'string', maxLength: 2000 },
    },
  },
};

// ──────────────────────────────────────────────────────────────────────────
// Tone defaults (V1 — preserved)
// ──────────────────────────────────────────────────────────────────────────

const TONE_DEFAULTS = {
  intimate: {
    layout: { density: 'comfortable', gap: '1.5rem' },
    feed:   { displayMode: 'stack',   cardWeight: 'heavy',
              contentDensity: 'comfortable' },
    chat:   { atmosphere: 'intimate' }
  },
  expressive: {
    layout: { density: 'normal',      gap: '1rem' },
    feed:   { displayMode: 'grid',    cardWeight: 'medium',
              contentDensity: 'normal' },
    chat:   { atmosphere: 'open' }
  },
  archival: {
    layout: { density: 'compact',     gap: '0.75rem' },
    feed:   { displayMode: 'masonry', cardWeight: 'light',
              contentDensity: 'compact' },
    chat:   { atmosphere: 'announcement' }
  },
  electric: {
    layout: { density: 'dense',       gap: '0.5rem' },
    feed:   { displayMode: 'grid',    cardWeight: 'light',
              contentDensity: 'dense' },
    chat:   { atmosphere: 'open' }
  }
};

// ──────────────────────────────────────────────────────────────────────────
// Block allowlist (V2 — extended)
// ──────────────────────────────────────────────────────────────────────────

const BLOCK_ALLOWLIST = {
  navbar: {
    configurable: [
      'ui.title',
      'ui.subtitle',
      'slots.left',
      'slots.center',
      'slots.right',
    ],
    locked:       ['ui.verseType', 'ui.userSearch']
  },
  feed: {
    configurable: [
      'ui.displayMode',
      'ui.cardWeight',
      'ui.contentDensity',
      'behavior.limit',
      'behavior.contentFamily',
      'behavior.defaultLayoutFamily',
      'behavior.defaultFocusMode',
      'behavior.compositionMode',
    ],
    locked:       ['behavior.endpoint', 'behavior.verseType',
                   'data.verseType']
  },
  chat: {
    configurable: ['behavior.atmosphere', 'ui.title'],
    locked:       ['behavior.verseType', 'behavior.channelKey']
  },
  aestheticDiscovery: {
    configurable: ['ui.density', 'behavior.discoveryLimit'],
    locked:       ['behavior.endpoints', 'data.verseType']
  },
  grungeBoard: {
    configurable: ['ui.title'],
    locked:       ['data.verseType']
  },
  chatLobby: {
    configurable: ['ui.title', 'ui.subtitle'],
    locked:       []
  },
  discoverRooms: {
    configurable: [],
    locked:       []
  },
  chatroomMembers: {
    configurable: ['ui.title', 'ui.subtitle', 'behavior.limit',
                   'behavior.windowSec'],
    locked:       ['behavior.verseType', 'behavior.channelKey']
  },
  aestheticProfile: {
    configurable: ['ui'],
    locked:       ['data.verseType']
  },
  verseSettings: {
    configurable: [],
    locked:       ['verseType']
  },
  verseIdentity: {
    configurable: ['ui.title', 'ui.tagline', 'ui.heroType',
                   'ui.heroValue', 'ui.accentColor'],
    locked:       ['data.verseId', 'data.verseType']
  },
  // V2 — placeholder block; the actual frontend block ships in the FE pass
  verseDrawer: {
    configurable: ['ui.title', 'items'],
    locked:       []
  },

  // PHASE 11UX — Channel Hub recipe blocks. All recipe-only; the
  // frontend renders them under `[data-region-policy="four_region_chat"]`.
  chatroomRail: {
    configurable: ['ui.title'],
    locked:       ['behavior.recipe']
  },
  channelList: {
    configurable: ['ui.title'],
    locked:       ['behavior.recipe']
  },
  channelStage: {
    configurable: ['ui.title', 'behavior.atmosphere'],
    locked:       ['behavior.verseType', 'behavior.recipe']
  },
  ownerSetup: {
    configurable: ['ui.title'],
    locked:       ['behavior.recipe']
  },
  channelEmptyState: {
    configurable: ['ui.title', 'ui.kind'],
    locked:       []
  },

  // PHASE 11UX v2 — Channel Hub recursive completion pass blocks. Self-
  // verse only via the manifest.runtime.regionPolicy.shape gate; the
  // compiler emits these only when recipe.key === 'channel_hub'.
  verseStrip: {
    configurable: ['ui.title', 'ui.recipeLabel'],
    locked:       ['behavior.recipe', 'data.recipeKey']
  },
  memberList: {
    configurable: ['ui.title', 'ui.subtitle'],
    locked:       ['behavior.recipe']
  },
  restrictedComposer: {
    // Reusable surface; consumer blocks (chatBlock variant) instantiate it
    // with reasonCode + primaryAction + secondaryAction. Compiler does not
    // emit this directly into a region today.
    configurable: ['reasonCode', 'reason', 'primaryAction', 'secondaryAction', 'glyph'],
    locked:       []
  },
  suggestedChannels: {
    // Mounted by channelListBlock from data.suggestedChannels; compiler
    // does not emit this directly into a region today.
    configurable: ['suggestedChannels', 'chatroomSlug', 'isOwner'],
    locked:       []
  },

  // Channel Hub variant navigation renderers. Each one is a self-verse-only
  // block emitted by the channel_hub compiler when the active variant's
  // route shape declares the matching region (`tabs` or `footer`). The
  // frontend resolves these alongside `channelList` via the recipe's
  // navigationModel slot; they consume the same `suggestedChannels` data
  // surface the regular channelList does so a variant without channelList
  // never silently loses its variant suggestions.
  // PHASE 8A (Hybrid Club) — single-room lounge body for the soft-presence
  // recipes (Hearth / Open Hours). Self-verse only; emitted only when the
  // active recipe declares shellKind==='single-room'. Renders the room shell
  // (mood/theme band placeholder, presence, prompt/ritual placeholder, invite,
  // setup checklist) from scaffold descriptors — never live prompt/mood rows.
  hybridClubLounge: {
    configurable: ['ui.title', 'ui.subtitle', 'ui.recipeLabel', 'ui.surfaceLabel'],
    locked:       ['data.recipeKey', 'data.verseType', 'behavior.scaffold']
  },
  readerArchive: {
    configurable: ['ui.title', 'ui.subtitle', 'ui.recipeLabel', 'ui.surfaceLabel'],
    locked:       ['data.recipeKey', 'data.verseType', 'behavior.recipe', 'behavior.endpoint']
  },
  showcaseWall: {
    configurable: ['ui.title', 'ui.subtitle', 'ui.recipeLabel', 'ui.surfaceLabel', 'ui.materialsLabel'],
    locked:       ['data.recipeKey', 'data.verseType', 'data.metadataPath', 'behavior.recipe', 'behavior.endpoint']
  },
  collectionAtlas: {
    configurable: ['ui.title', 'ui.subtitle', 'ui.recipeLabel', 'ui.surfaceLabel', 'ui.variantLabel', 'ui.libraryLabel'],
    locked:       ['data.recipeKey', 'data.verseType', 'data.metadataPath', 'data.projectionKey', 'data.resourceScope', 'behavior.recipe']
  },
  discoveryLoop: {
    configurable: ['ui.title', 'ui.subtitle', 'ui.recipeLabel', 'ui.surfaceLabel', 'ui.variantLabel'],
    locked:       ['data.recipeKey', 'data.verseType', 'data.metadataPath', 'data.projectionKey', 'data.resourceScope', 'behavior.recipe', 'behavior.endpoint']
  },
  channelTopTabs: {
    configurable: ['ui.title', 'ui.subtitle'],
    locked:       ['behavior.recipe']
  },
  channelPills: {
    configurable: ['ui.title', 'ui.subtitle'],
    locked:       ['behavior.recipe']
  },
  bottomTabs: {
    configurable: ['ui.title', 'ui.subtitle'],
    locked:       ['behavior.recipe']
  },
};

module.exports = {
  BUILDER_CONFIG_SCHEMA,
  TONE_DEFAULTS,
  BLOCK_ALLOWLIST,
  NAVBAR_ITEM_TYPES,
  NAVBAR_DEFAULT_SLOTS,
  NAVBAR_PRESET_IDS,
  FEED_CONTENT_FAMILIES,
  FEED_LAYOUT_FAMILIES,
  FEED_FOCUS_MODES,
  FEED_COMPOSITION_MODES,
  FEED_SORT_VALUES,
  FEED_FAMILY_DEFAULTS,
  LAYOUT_PRESETS,
};
