// SELF-VERSE REBUILD — Phase 8 Control-Plane Module
// Owner: self-verse-only (control-plane authoring engine)
// Policy: Authoritative registry of every owner-facing control surface a
//   self-verse exposes. Each entry declares: which layer it mutates
//   (identity / manifest / behaviors / governance / community / lifecycle),
//   who owns it (owner / rora / platform / viewer), how the owner expresses
//   intent (control / view / request), and which mutation safety class
//   applies (HOT / GUARDED / STAGED / MIGRATION_BOUND / LOCKED /
//   RORA_RESERVED). The control overview service and the mutation safety
//   classifier both read from this registry — they do not re-derive control
//   semantics.
//
//   Adding a new owner-facing control means adding an entry here. No other
//   file decides "is this control owner-mutable" or "what safety class does
//   this fall into" — the registry is the single source.
// See: docs/self-verse-rebuild/phase-8/PHASE_8_LOGIC_HANDOFF_FOR_CODEX.md

export const CONTROL_LAYERS = Object.freeze({
  IDENTITY:    "identity",
  MANIFEST:    "manifest",
  RUNTIME:     "manifest.runtime",
  CAPABILITY:  "manifest.capabilities",
  BEHAVIOR:    "manifest.behaviors",
  GOVERNANCE:  "governance",
  COMMUNITY:   "community",
  MODERATION:  "moderation",
  LIFECYCLE:   "lifecycle",
});

export const CONTROL_ROLES = Object.freeze({
  OWNER:           "owner",
  OWNER_REQUESTS:  "owner_requests_rora_mediates",
  RORA:            "rora",
  PLATFORM_LOCKED: "platform_locked",
  VIEWER:          "viewer",
});

export const CONTROL_EXPRESSIONS = Object.freeze({
  CONTROL: "control",
  VIEW:    "view",
  REQUEST: "request",
});

export const SAFETY_CLASSES = Object.freeze({
  HOT:              "HOT",
  GUARDED:          "GUARDED",
  STAGED:           "STAGED",
  MIGRATION_BOUND:  "MIGRATION_BOUND",
  LOCKED:           "LOCKED",
  // PHASE-10B Task 6: a control whose registry row claimed owner-mutable but
  // whose mutation handler is not yet implemented in the compiler/admin path.
  // Behaves like LOCKED at the mutation edge (refuses patches) but the
  // overview surface labels it explicitly as "display-only / wiring pending"
  // so the owner sees the truth instead of an unconnected toggle.
  LOCKED_DISPLAY:   "LOCKED_DISPLAY",
  RORA_RESERVED:    "RORA_RESERVED",
});

const TONE_OPTIONS         = ["intimate", "expressive", "archival", "electric"];
const PRIVACY_OPTIONS      = ["invite_only", "unlisted", "public"];
const LAYOUT_PRESET_OPTS   = ["three_region", "one_region"];
const FEED_FAMILY_OPTS     = ["image_dominant", "text_image", "text_only", "video_long", "video_short"];
const FEED_LAYOUT_FAMS     = ["grid", "stack", "masonry", "feed"];
const FEED_FOCUS_MODES     = ["balanced", "media_focus", "text_focus"];
const FEED_COMPOSITION_OPT = ["text_first", "image_first", null];
const FEED_SORT_VALUES     = ["trending", "latest"];
const ARCHETYPE_OPTIONS    = ["hybrid_club", "media_social", "boards_collections", "chat_community", "editorial_journal", "gallery_showcase"];
const STYLE_PROFILE_OPTS   = ["minimal", "editorial", "dense_command", "gallery", "social_dark", "soft_community"];
const DEFAULT_SURFACE_OPTS = ["feed", "messages", "profile", "settings", "board"];
const NAVBAR_PRESET_OPTS   = ["standard", "control", "quiet"];
const ADS_OPTIONS          = ["never"];
const SPEC_UPGRADE_OPTS    = ["owner_approval", "auto_apply", "rora_only"];

// Each control entry. `path` is dotted from either `builder_config` or
// `governance` root depending on `pathRoot`.
export const CONTROL_REGISTRY = Object.freeze([
  // ── Identity ────────────────────────────────────────────────────────────
  {
    id:          "identity.kind",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.PLATFORM_LOCKED,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.LOCKED,
    pathRoot:    "manifest",
    path:        "kind",
    label:       "Verse kind",
    description: "Self-verse or predefined. Set at creation; not changeable.",
  },
  {
    id:          "identity.family",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.PLATFORM_LOCKED,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.LOCKED,
    pathRoot:    "manifest",
    path:        "family",
    label:       "Template family",
    description: "Lineage of the verse template. Locked after creation.",
  },
  {
    id:          "identity.slug",
    layer:       CONTROL_LAYERS.IDENTITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.STAGED,
    pathRoot:    "builder_config",
    path:        "slug",
    label:       "Verse slug",
    description: "Canonical URL slug. Renaming rotates invite links and is staged.",
    bounds:      { pattern: "^[a-z0-9-]+$", maxLength: 64 },
  },
  {
    id:          "identity.name",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "name",
    label:       "Verse name",
    description: "Display name. Visible to all members.",
    bounds:      { maxLength: 40 },
  },
  {
    id:          "identity.tagline",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.HOT,
    pathRoot:    "builder_config",
    path:        "tagline",
    label:       "Tagline",
    description: "Short subtitle. Cosmetic.",
    bounds:      { maxLength: 100 },
  },
  {
    id:          "identity.description",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.HOT,
    pathRoot:    "builder_config",
    path:        "description",
    label:       "Description",
    description: "Long-form description. Cosmetic.",
    bounds:      { maxLength: 300 },
  },
  {
    id:          "identity.tone",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "tone",
    label:       "Tone",
    description: "Visual/copy posture preset.",
    bounds:      { enum: TONE_OPTIONS },
  },

  // ── Privacy / posture ───────────────────────────────────────────────────
  {
    id:          "posture.privacy",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "privacy",
    label:       "Privacy",
    description: "Who can see this verse. Widening to public is staged.",
    bounds:      { enum: PRIVACY_OPTIONS },
    elevatedClass: {
      // When the new value triggers a stricter class than the default.
      "public": SAFETY_CLASSES.STAGED,
    },
  },
  {
    id:          "posture.ads",
    layer:       CONTROL_LAYERS.GOVERNANCE,
    role:        CONTROL_ROLES.RORA,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.RORA_RESERVED,
    pathRoot:    "governance",
    path:        "ads",
    label:       "Ads posture",
    description: "Whether ads surface in the verse. Currently never; widening is platform-mediated.",
    bounds:      { enum: ADS_OPTIONS },
  },
  {
    id:          "posture.roraCanIndex",
    layer:       CONTROL_LAYERS.GOVERNANCE,
    role:        CONTROL_ROLES.OWNER_REQUESTS,
    expression:  CONTROL_EXPRESSIONS.REQUEST,
    safetyClass: SAFETY_CLASSES.RORA_RESERVED,
    pathRoot:    "governance",
    path:        "roraCanIndex",
    label:       "Allow Rora to index",
    description: "Owner expresses intent; Rora decides actual indexing eligibility.",
    bounds:      { type: "boolean" },
  },
  {
    id:          "posture.roraCanRecommend",
    layer:       CONTROL_LAYERS.GOVERNANCE,
    role:        CONTROL_ROLES.OWNER_REQUESTS,
    expression:  CONTROL_EXPRESSIONS.REQUEST,
    safetyClass: SAFETY_CLASSES.RORA_RESERVED,
    pathRoot:    "governance",
    path:        "roraCanRecommend",
    label:       "Allow Rora to recommend",
    description: "Owner expresses intent; Rora decides actual recommendation surfacing.",
    bounds:      { type: "boolean" },
  },
  {
    id:          "posture.specUpgrades",
    layer:       CONTROL_LAYERS.GOVERNANCE,
    role:        CONTROL_ROLES.RORA,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.RORA_RESERVED,
    pathRoot:    "governance",
    path:        "specUpgrades",
    label:       "Spec upgrades policy",
    description: "How new platform capabilities flow into this verse. Rora-managed.",
    bounds:      { enum: SPEC_UPGRADE_OPTS },
  },

  // ── Runtime / experience ───────────────────────────────────────────────
  {
    id:          "runtime.layoutPreset",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "layoutPreset",
    label:       "Layout preset",
    description: "Three-region or one-region layout posture.",
    bounds:      { enum: LAYOUT_PRESET_OPTS },
  },
  {
    id:          "runtime.archetype",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.PLATFORM_LOCKED,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.LOCKED,
    pathRoot:    "manifest",
    path:        "runtime.archetype",
    label:       "Archetype",
    description: "Creation-time product archetype. Locked after launch.",
    bounds:      { enum: ARCHETYPE_OPTIONS },
  },
  {
    id:          "runtime.styleProfile",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "styleProfile",
    label:       "Style profile",
    description: "Visual system profile controlling density, rhythm, and shell treatment.",
    bounds:      { enum: STYLE_PROFILE_OPTS },
  },
  {
    id:          "runtime.defaultSurface",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "defaultSurface",
    label:       "Default surface",
    description: "The route members land on when entering the verse home.",
    bounds:      { enum: DEFAULT_SURFACE_OPTS },
  },
  {
    id:          "runtime.useDrawer",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.HOT,
    pathRoot:    "builder_config",
    path:        "useDrawer",
    label:       "Use drawer",
    description: "Whether the navigation drawer renders. Cosmetic shell choice.",
    bounds:      { type: "boolean" },
  },
  {
    id:          "runtime.feedFamily",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "feedFamily",
    label:       "Feed family",
    description: "Primary content family for the feed.",
    bounds:      { enum: FEED_FAMILY_OPTS },
  },
  {
    id:          "runtime.feedLayoutFamily",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "feedLayoutFamily",
    label:       "Feed layout family",
    description: "Geometry of the feed (grid / stack / etc).",
    bounds:      { enum: FEED_LAYOUT_FAMS },
  },
  {
    id:          "runtime.feedFocusMode",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "feedFocusMode",
    label:       "Feed focus mode",
    description: "Where the feed places visual emphasis.",
    bounds:      { enum: FEED_FOCUS_MODES },
  },
  {
    id:          "runtime.feedCompositionMode",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "feedCompositionMode",
    label:       "Feed composition mode",
    description: "Text-first or image-first composition (text_image family only).",
    bounds:      { enum: FEED_COMPOSITION_OPT },
  },
  {
    id:          "runtime.navbarPreset",
    layer:       CONTROL_LAYERS.RUNTIME,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.HOT,
    pathRoot:    "builder_config",
    path:        "navbarPreset",
    label:       "Navbar preset",
    description: "Visual navbar register. Cosmetic shell choice.",
    bounds:      { enum: NAVBAR_PRESET_OPTS },
  },

  // ── Capabilities ───────────────────────────────────────────────────────
  {
    id:          "capabilities.boards",
    layer:       CONTROL_LAYERS.CAPABILITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.STAGED,
    pathRoot:    "builder_config",
    path:        "features.boards",
    label:       "Boards",
    description: "Persistent shared boards for member posts.",
    bounds:      { type: "boolean" },
    disableClass: SAFETY_CLASSES.MIGRATION_BOUND,
  },
  {
    id:          "capabilities.chatRoom",
    layer:       CONTROL_LAYERS.CAPABILITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.STAGED,
    pathRoot:    "builder_config",
    path:        "features.chat_room",
    label:       "Chat rooms",
    description: "Real-time member chat rooms.",
    bounds:      { type: "boolean" },
    disableClass: SAFETY_CLASSES.MIGRATION_BOUND,
  },
  {
    id:          "capabilities.discoveryRail",
    layer:       CONTROL_LAYERS.CAPABILITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "builder_config",
    path:        "features.discovery_rail",
    label:       "Discovery rail",
    description: "Side rail surfacing related content.",
    bounds:      { type: "boolean" },
  },
  {
    id:          "capabilities.gathering",
    layer:       CONTROL_LAYERS.CAPABILITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.STAGED,
    pathRoot:    "builder_config",
    path:        "features.gathering",
    label:       "Gathering",
    description: "Scheduled member-gathering surface.",
    bounds:      { type: "boolean" },
    disableClass: SAFETY_CLASSES.MIGRATION_BOUND,
  },
  {
    id:          "capabilities.resources",
    layer:       CONTROL_LAYERS.CAPABILITY,
    role:        CONTROL_ROLES.PLATFORM_LOCKED,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.LOCKED,
    pathRoot:    "external",
    path:        "verse_resources",
    label:       "Resource Library",
    description: "Shared Verse resources managed after creation from Command Panel; runtime adapters: Channel Hub, Open Hours, and Hearth.",
  },

  // ── Behaviors ──────────────────────────────────────────────────────────
  // PHASE 10B-A2 Task 4 — behaviors.feedSort and behaviors.navigationDrawer
  // are now end-to-end owner-mutable: the API edge accepts a behavior
  // patch (req.body.behaviors), the mutation classifier walks the BEHAVIOR
  // entries, the compiler merges builder_config.behaviorOverrides into
  // the manifest behaviors emission. Re-elevated from LOCKED_DISPLAY +
  // VIEW back to GUARDED + CONTROL.
  {
    id:          "behaviors.feedSort",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "feed.sort",
    label:       "Feed sort",
    description: "Default sort and allowed sort options for the feed.",
    bounds:      { feedSortValues: FEED_SORT_VALUES },
  },
  {
    id:          "behaviors.chatPresence",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.RORA,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.RORA_RESERVED,
    pathRoot:    "manifest.behaviors",
    path:        "chat.presence",
    label:       "Chat presence cadence",
    description: "Polling and heartbeat intervals. Rora-managed for verse health.",
  },
  {
    id:          "behaviors.navigationDrawer",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "navigation.drawer",
    label:       "Drawer promotion",
    description: "Which navigation item types are promoted into the drawer.",
  },
  // PHASE 10B-A2 Task 3 — five new owner-facing behavior entries.
  {
    id:          "behaviors.feedContentEmphasis",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "feed.contentEmphasis",
    label:       "Feed content emphasis",
    description: "How the feed biases media-vs-text-vs-editorial selection.",
  },
  {
    id:          "behaviors.feedDiscoveryPosture",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "feed.discoveryPosture",
    label:       "Discovery rail posture",
    description: "Whether and where the discovery rail surfaces, and how aggressively.",
  },
  {
    id:          "behaviors.boardOrdering",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "board.ordering",
    label:       "Board ordering",
    description: "Default board order and whether members may resort.",
  },
  {
    id:          "behaviors.communityConversationPosture",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "community.conversationPosture",
    label:       "Conversation posture",
    description: "How chat surfaces in the navigation chrome.",
  },
  {
    id:          "behaviors.memberOnboardingPosture",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "member.onboardingPosture",
    label:       "Member onboarding",
    description: "How new members are greeted on first entry.",
  },
  // PHASE 10B-A3 Task 4 — verse-wide policy controls. These are
  // owner-mutable end-to-end: the API edge folds them through
  // builder_config.behaviorOverrides, the mutation classifier tags them
  // GUARDED, and the compiler emits them into the manifest on the next
  // publish. Three are surfaced; the rest (verse.healthPosture,
  // verse.maintenancePosture, verse.growthPosture) remain VIEW-only
  // for now until their downstream consumers are wired.
  {
    id:          "behaviors.verseErrorRecovery",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "verse.errorRecovery",
    label:       "Error recovery posture",
    description: "How member-facing errors are handled, and when escalation kicks in.",
  },
  {
    id:          "behaviors.verseOwnerGuidance",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "verse.ownerGuidance",
    label:       "Owner guidance posture",
    description: "Whether and how the control room nudges the owner about gaps.",
  },
  {
    id:          "behaviors.verseIntegrityPosture",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "manifest.behaviors",
    path:        "verse.integrityPosture",
    label:       "Integrity posture",
    description: "Verse-wide stance the moderation pipeline reads when classifying activity.",
  },
  // VIEW-only: declared so the control room renders an honest entry
  // even though the consumer wiring is not complete yet.
  {
    id:          "behaviors.verseHealthPosture",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.RORA,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.RORA_RESERVED,
    pathRoot:    "manifest.behaviors",
    path:        "verse.healthPosture",
    label:       "Health surfacing posture",
    description: "How operational health is surfaced to members. Rora-managed today.",
  },
  {
    id:          "behaviors.verseMaintenancePosture",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.RORA,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.RORA_RESERVED,
    pathRoot:    "manifest.behaviors",
    path:        "verse.maintenancePosture",
    label:       "Maintenance surfacing posture",
    description: "How planned maintenance is surfaced. Rora-managed today.",
  },
  {
    id:          "behaviors.verseGrowthPosture",
    layer:       CONTROL_LAYERS.BEHAVIOR,
    role:        CONTROL_ROLES.RORA,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.RORA_RESERVED,
    pathRoot:    "manifest.behaviors",
    path:        "verse.growthPosture",
    label:       "Growth posture",
    description: "Whether Rora's growth surfaces should bias toward this verse. Rora-managed today.",
  },

  // ── Moderation ─────────────────────────────────────────────────────────
  {
    id:          "moderation.roraAssist",
    layer:       CONTROL_LAYERS.MODERATION,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "governance",
    path:        "moderation.roraAssist",
    label:       "Rora moderation assist",
    description: "Whether Rora's moderation pipeline is active on this verse.",
    bounds:      { enum: ["on", "off"] },
  },

  // ── Community (managed via dedicated endpoints, not via admin/config) ───
  // These entries exist so the control room can render them with the
  // correct safety chips. The actual mutations go through /:id/rooms/*,
  // /:id/invites, etc. — not through the admin/config patch.
  {
    id:          "community.roomsCreate",
    layer:       CONTROL_LAYERS.COMMUNITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.HOT,
    pathRoot:    "external",
    path:        "POST /verses/:id/rooms",
    label:       "Create room",
    description: "Add a new chat room. Additive and local.",
  },
  {
    id:          "community.roomsRename",
    layer:       CONTROL_LAYERS.COMMUNITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.GUARDED,
    pathRoot:    "external",
    path:        "PATCH /verses/:id/rooms/:roomId",
    label:       "Rename / patch room",
    description: "Rename or reorder a room. Visible to all members.",
  },
  {
    id:          "community.roomsArchive",
    layer:       CONTROL_LAYERS.COMMUNITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.MIGRATION_BOUND,
    pathRoot:    "external",
    path:        "DELETE /verses/:id/rooms/:roomId",
    label:       "Archive / delete room",
    description: "Archive removes member access. Hard confirm required.",
  },
  {
    id:          "community.invites",
    layer:       CONTROL_LAYERS.COMMUNITY,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.HOT,
    pathRoot:    "external",
    path:        "POST/DELETE /verses/:id/invites",
    label:       "Invites",
    description: "Issue, revoke, or rotate invite tokens. Local additive/removal.",
  },

  // ── Lifecycle ──────────────────────────────────────────────────────────
  {
    id:          "lifecycle.archive",
    layer:       CONTROL_LAYERS.LIFECYCLE,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.MIGRATION_BOUND,
    pathRoot:    "lifecycle",
    path:        "archive",
    label:       "Archive verse",
    description: "Soft-archive the verse. Recoverable. Members lose access.",
  },
  {
    id:          "lifecycle.delete",
    layer:       CONTROL_LAYERS.LIFECYCLE,
    role:        CONTROL_ROLES.OWNER,
    expression:  CONTROL_EXPRESSIONS.CONTROL,
    safetyClass: SAFETY_CLASSES.MIGRATION_BOUND,
    pathRoot:    "lifecycle",
    path:        "delete",
    label:       "Delete verse",
    description: "Irreversible. Owner must retype the slug to confirm.",
    irreversible: true,
  },

  // ── Read-only system fields ────────────────────────────────────────────
  {
    id:          "system.payloadVersion",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.RORA,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.LOCKED,
    pathRoot:    "verse",
    path:        "payload_version",
    label:       "Payload version",
    description: "Monotonic counter incremented on every recompile.",
  },
  {
    id:          "system.compiledPayload",
    layer:       CONTROL_LAYERS.MANIFEST,
    role:        CONTROL_ROLES.RORA,
    expression:  CONTROL_EXPRESSIONS.VIEW,
    safetyClass: SAFETY_CLASSES.LOCKED,
    pathRoot:    "verse",
    path:        "compiled_payload",
    label:       "Compiled payload",
    description: "Live runtime manifest. Read-only; advanced view.",
  },
]);

// ── Lookup helpers ────────────────────────────────────────────────────────

const CONTROLS_BY_ID = Object.freeze(
  Object.fromEntries(CONTROL_REGISTRY.map((c) => [c.id, c])),
);

const CONTROLS_BY_BUILDER_PATH = Object.freeze(
  Object.fromEntries(
    CONTROL_REGISTRY
      .filter((c) => c.pathRoot === "builder_config")
      .map((c) => [c.path, c]),
  ),
);

const CONTROLS_BY_GOVERNANCE_PATH = Object.freeze(
  Object.fromEntries(
    CONTROL_REGISTRY
      .filter((c) => c.pathRoot === "governance")
      .map((c) => [c.path, c]),
  ),
);

// PHASE 10B-A2 Task 4 — owner-facing manifest behavior entries indexed
// by behavior id. Used by mutationSafety to classify a behavior patch.
const CONTROLS_BY_BEHAVIOR_PATH = Object.freeze(
  Object.fromEntries(
    CONTROL_REGISTRY
      .filter((c) => c.pathRoot === "manifest.behaviors")
      .map((c) => [c.path, c]),
  ),
);

export function getControlById(id) {
  return CONTROLS_BY_ID[id] || null;
}

export function getControlByBuilderPath(path) {
  return CONTROLS_BY_BUILDER_PATH[path] || null;
}

export function getControlByGovernancePath(path) {
  return CONTROLS_BY_GOVERNANCE_PATH[path] || null;
}

export function getControlByBehaviorPath(path) {
  return CONTROLS_BY_BEHAVIOR_PATH[path] || null;
}

export function listControlsByRole(role) {
  return CONTROL_REGISTRY.filter((c) => c.role === role);
}

export function listOwnerMutableControls() {
  return CONTROL_REGISTRY.filter((c) =>
    c.expression === CONTROL_EXPRESSIONS.CONTROL
    && (c.role === CONTROL_ROLES.OWNER || c.role === CONTROL_ROLES.OWNER_REQUESTS),
  );
}

export function listRoraReservedControls() {
  return CONTROL_REGISTRY.filter((c) => c.safetyClass === SAFETY_CLASSES.RORA_RESERVED);
}

export function listLockedControls() {
  return CONTROL_REGISTRY.filter((c) => c.safetyClass === SAFETY_CLASSES.LOCKED);
}

export function listViewerOnlyControls() {
  return CONTROL_REGISTRY.filter((c) => c.role === CONTROL_ROLES.VIEWER);
}

export function summarizeControlPermissions() {
  return {
    ownerMutable:  listOwnerMutableControls().map((c) => c.id),
    roraReserved:  listRoraReservedControls().map((c) => c.id),
    locked:        listLockedControls().map((c) => c.id),
    viewerOnly:    listViewerOnlyControls().map((c) => c.id),
  };
}
