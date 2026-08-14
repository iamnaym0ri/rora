import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  mockAuthenticatedApi,
  snapshotName,
  stabilizeForScreenshot,
} from "./helpers";

const VIEWPORT = { width: 1440, height: 900 };
const EVIDENCE_DIR = "./test-results/recipe-era/self-verse-rebuild/phase-10/screenshots";
const PHASE11_EVIDENCE_DIR = "./test-results/recipe-era/self-verse-rebuild/phase-11/screenshots";

const CONTROL_NAVBAR_SLOTS = {
  left: [{ type: "title" }],
  center: [],
  right: [{ type: "inbox" }, { type: "settings" }, { type: "profile" }],
};

function evidencePath(name: string) {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  return `${EVIDENCE_DIR}/${name}`;
}

function phase11EvidencePath(name: string) {
  mkdirSync(PHASE11_EVIDENCE_DIR, { recursive: true });
  return `${PHASE11_EVIDENCE_DIR}/${name}`;
}

const ROOM_ROWS = [
  { id: 11, name: "main", topic: "Command floor", is_private: false, status: "active", sort_index: 0 },
  { id: 12, name: "mods", topic: "Owner + moderators", is_private: true, status: "active", sort_index: 1 },
  { id: 13, name: "launch", topic: "Launch-day planning", is_private: false, status: "active", sort_index: 2 },
];

const BEHAVIOR_ROWS = [
  {
    id: "feed.sort",
    kind: "policy",
    policy: { defaultSort: "trending", allowedSorts: ["trending", "latest"] },
    humanReadable: "Feed sorts by trending by default; allowed: trending, latest.",
  },
  {
    id: "feed.contentEmphasis",
    kind: "policy",
    policy: { mode: "mixed", imageWeight: "medium", textWeight: "medium" },
    humanReadable: "Feed balances text and image emphasis.",
  },
  {
    id: "feed.discoveryPosture",
    kind: "policy",
    policy: { posture: "member_first", externalDiscovery: false },
    humanReadable: "Discovery favors members before broad external exposure.",
  },
  {
    id: "board.ordering",
    kind: "policy",
    policy: { defaultOrder: "recent_activity", allowManualPinning: true },
    humanReadable: "Boards order by recent activity with manual pinning available.",
  },
  {
    id: "community.conversationPosture",
    kind: "policy",
    policy: { defaultPace: "threaded", allowFastRooms: true },
    humanReadable: "Conversation defaults to threaded rooms with fast rooms available.",
  },
  {
    id: "member.onboardingPosture",
    kind: "policy",
    policy: { firstRunSurface: "messages", invitePrompt: true },
    humanReadable: "New members land near messages with invite context.",
  },
  {
    id: "verse.errorRecovery",
    kind: "policy",
    policy: { fallbackSurface: "feed", showOwnerContact: true },
    humanReadable: "Route failures fall back to feed and show owner-contact context.",
  },
  {
    id: "verse.ownerGuidance",
    kind: "policy",
    policy: { showControlHints: true, guidanceLevel: "balanced" },
    humanReadable: "Owner guidance renders balanced control-room hints.",
  },
  {
    id: "verse.integrityPosture",
    kind: "policy",
    policy: { enforceInviteBoundary: true, requirePlatformFloor: true },
    humanReadable: "Invite boundaries and the platform safety floor remain enforced.",
  },
  {
    id: "navigation.drawer",
    kind: "policy",
    policy: { promoteTypes: ["settings", "inbox", "profile", "exit"] },
    humanReadable: "Drawer promotes: settings, inbox, profile, exit.",
  },
  {
    id: "chat.presence",
    kind: "policy",
    policy: { pollMs: 4000, heartbeatMs: 30000 },
    humanReadable: "Chat presence: poll every 4000ms, heartbeat every 30000ms.",
  },
  {
    id: "verse.healthPosture",
    kind: "policy",
    policy: { telemetryFloor: "rora_managed" },
    humanReadable: "Health posture is Rora-managed.",
  },
  {
    id: "verse.maintenancePosture",
    kind: "policy",
    policy: { upgradeMode: "owner_approval" },
    humanReadable: "Maintenance upgrades require owner approval.",
  },
  {
    id: "verse.growthPosture",
    kind: "policy",
    policy: { recommendationRequiresApproval: true },
    humanReadable: "Growth posture requires Rora approval for recommendations.",
  },
];

const BEHAVIOR_CONTROL_IDS = {
  "feed.sort": "behaviors.feedSort",
  "feed.contentEmphasis": "behaviors.feedContentEmphasis",
  "feed.discoveryPosture": "behaviors.feedDiscoveryPosture",
  "board.ordering": "behaviors.boardOrdering",
  "community.conversationPosture": "behaviors.communityConversationPosture",
  "member.onboardingPosture": "behaviors.memberOnboardingPosture",
  "verse.errorRecovery": "behaviors.verseErrorRecovery",
  "verse.ownerGuidance": "behaviors.verseOwnerGuidance",
  "verse.integrityPosture": "behaviors.verseIntegrityPosture",
  "navigation.drawer": "behaviors.navigationDrawer",
  "chat.presence": "behaviors.chatPresence",
  "verse.healthPosture": "behaviors.verseHealthPosture",
  "verse.maintenancePosture": "behaviors.verseMaintenancePosture",
  "verse.growthPosture": "behaviors.verseGrowthPosture",
};

const SUPPORT_SERVICES = [
  {
    id: "platform_safety_floor",
    label: "Platform safety floor",
    description: "Baseline illegal-content, spam, and abuse checks that cannot be detached.",
    category: "platform_floor",
    implementationStatus: "partial",
    serviceState: "enabled",
    mode: "auto",
    ownerInteraction: "view_only",
    adminInteraction: "platform_control",
    roraAuthority: "required",
    permissionScopes: ["observe", "enforce_policy", "intervene"],
    backingFile: "backend-logic/moderationArch/moderationHooks.js",
    attached: true,
    rationale: "platform-wide safety floor; cannot be detached",
    adminPolicy: { platformEnabled: true, note: null, updatedAt: null, updatedBy: null },
  },
  {
    id: "content_delivery",
    label: "Content delivery",
    description: "Rora's content delivery path serves verse media to clients.",
    category: "platform_floor",
    implementationStatus: "active",
    serviceState: "enabled",
    mode: "auto",
    ownerInteraction: "locked",
    adminInteraction: "platform_control",
    roraAuthority: "required",
    permissionScopes: ["optimize_delivery", "monitor_health"],
    backingFile: "backend-logic/roraArch/mainController.js",
    attached: true,
    rationale: "required delivery path for every verse",
    adminPolicy: { platformEnabled: true, note: null, updatedAt: null, updatedBy: null },
  },
  {
    id: "moderation_pipeline",
    label: "Moderation pipeline",
    description: "Owner-toggleable Rora moderation assistance for the verse.",
    category: "safety",
    implementationStatus: "active",
    serviceState: "enabled",
    mode: "opt_in",
    ownerInteraction: "toggle",
    adminInteraction: "observe",
    roraAuthority: "owner_mutable_within_bounds",
    permissionScopes: ["observe", "moderate"],
    backingFile: "backend-logic/moderationArch/moderationHooks.js",
    attached: true,
    rationale: "owner enabled moderation assist",
    adminPolicy: { platformEnabled: true, note: null, updatedAt: null, updatedBy: null },
  },
  {
    id: "search_index",
    label: "Search index",
    description: "Owner request surface for broader Rora search indexing.",
    category: "discovery",
    implementationStatus: "partial",
    serviceState: "disabled",
    mode: "requested",
    ownerInteraction: "request",
    adminInteraction: "approve_requests",
    roraAuthority: "approve_required",
    permissionScopes: ["index"],
    backingFile: "backend-logic/roraArch/services/discoveryService.js",
    attached: false,
    rationale: "owner has not requested indexing",
    adminPolicy: { platformEnabled: true, note: "Requests require Rora review.", updatedAt: "2026-05-04T00:00:00.000Z", updatedBy: "admin" },
  },
  {
    id: "recommendation_engine",
    label: "Recommendation engine",
    description: "Owner request surface for recommendation eligibility.",
    category: "growth",
    implementationStatus: "partial",
    serviceState: "enabled",
    mode: "requested",
    ownerInteraction: "request",
    adminInteraction: "approve_requests",
    roraAuthority: "approve_required",
    permissionScopes: ["recommend"],
    backingFile: "backend-logic/roraArch/services/discoveryService.js",
    attached: true,
    rationale: "owner request is present; Rora may still approve final surfacing",
    adminPolicy: { platformEnabled: true, note: null, updatedAt: null, updatedBy: null },
  },
  {
    id: "federation_feed",
    label: "Federation feed",
    description: "Future cross-verse feed export/import support.",
    category: "future",
    implementationStatus: "future",
    serviceState: "future",
    mode: "view_only",
    ownerInteraction: "view_only",
    adminInteraction: "observe",
    roraAuthority: "platform_managed",
    permissionScopes: [],
    backingFile: "future",
    attached: false,
    rationale: "future service; not currently attachable",
    adminPolicy: { platformEnabled: false, note: null, updatedAt: null, updatedBy: null },
  },
];

function buildSupportAttachment() {
  return {
    contractVersion: "10B-a3",
    services: SUPPORT_SERVICES,
    counts: {
      total: SUPPORT_SERVICES.length,
      attached: SUPPORT_SERVICES.filter((service) => service.attached).length,
      detached: SUPPORT_SERVICES.filter((service) => !service.attached).length,
      future: SUPPORT_SERVICES.filter((service) => service.implementationStatus === "future").length,
    },
  };
}

function buildManifest(slug = "phase-eight-control-room") {
  return {
    manifestVersion: "1",
    kind: "self-verse",
    family: "aesthetic_club",
    verseType: "self_verse",
    identity: {
      slug,
      name: "Phase Eight Control Room",
      tone: "expressive",
    },
    privacy: "invite_only",
    runtime: {
      archetype: "chat_community",
      styleProfile: "dense_command",
      defaultSurface: "messages",
      feedFamily: "image_dominant",
      feedLayoutFamily: "masonry",
      feedFocusMode: "gallery",
      feedCompositionMode: null,
      layoutPreset: "three_region",
      useDrawer: true,
      navbarPreset: "control",
      blockMode: "self_verse",
      regionPolicy: {
        shape: "three_region",
        regions: [
          { id: "topbar", role: "navigation", priority: "primary", density: "compact" },
          { id: "center", role: "primary-content", priority: "primary", density: "normal" },
        ],
        acceptedBlockRoles: ["identity", "feed", "messages", "support"],
        sharedDataHints: ["supportAttachment", "behaviors"],
      },
    },
    capabilities: {
      boards: true,
      chatRoom: true,
      discoveryRail: true,
      gathering: false,
    },
    surfaces: ["feed", "messages", "profile", "settings"],
    behaviors: BEHAVIOR_ROWS,
  };
}

function buildOverview(slug = "phase-eight-control-room") {
  const manifest = buildManifest(slug);
  const controls = [
    {
      id: "identity.name",
      label: "Verse name",
      description: "Display name. Visible to all members.",
      safetyClass: "GUARDED",
      currentValue: "Phase Eight Control Room",
    },
    {
      id: "identity.tagline",
      label: "Tagline",
      description: "Short subtitle. Cosmetic.",
      safetyClass: "HOT",
      currentValue: "Owner command center for a live verse.",
    },
    {
      id: "identity.description",
      label: "Description",
      description: "Long-form description. Cosmetic.",
      safetyClass: "HOT",
      currentValue: "Control-plane surface for posture, capabilities, assistance, and audit visibility.",
    },
    {
      id: "identity.tone",
      label: "Tone",
      description: "Visual/copy posture preset.",
      safetyClass: "GUARDED",
      currentValue: "expressive",
    },
    {
      id: "identity.slug",
      label: "Verse slug",
      description: "Canonical URL slug. Renaming is staged.",
      safetyClass: "STAGED",
      currentValue: slug,
    },
    {
      id: "posture.privacy",
      label: "Privacy",
      description: "Who can see this verse.",
      safetyClass: "GUARDED",
      currentValue: "invite_only",
    },
    {
      id: "runtime.archetype",
      label: "Archetype",
      description: "Creation-time product archetype.",
      safetyClass: "LOCKED",
      currentValue: "chat_community",
    },
    {
      id: "runtime.styleProfile",
      label: "Style profile",
      description: "Surface density and shell styling profile.",
      safetyClass: "GUARDED",
      currentValue: "dense_command",
    },
    {
      id: "runtime.defaultSurface",
      label: "Default surface",
      description: "Route entered when opening the verse root.",
      safetyClass: "GUARDED",
      currentValue: "messages",
    },
    {
      id: "runtime.layoutPreset",
      label: "Layout preset",
      description: "Three-region or one-region layout posture.",
      safetyClass: "GUARDED",
      currentValue: "three_region",
    },
    {
      id: "runtime.useDrawer",
      label: "Use drawer",
      description: "Whether the navigation drawer renders.",
      safetyClass: "HOT",
      currentValue: true,
    },
    {
      id: "runtime.feedFamily",
      label: "Feed family",
      description: "Primary content family for the feed.",
      safetyClass: "GUARDED",
      currentValue: "image_dominant",
    },
    {
      id: "runtime.feedCompositionMode",
      label: "Feed composition mode",
      description: "Text-first or image-first composition.",
      safetyClass: "GUARDED",
      currentValue: null,
    },
    {
      id: "runtime.navbarPreset",
      label: "Navbar preset",
      description: "Visual navbar register.",
      safetyClass: "HOT",
      currentValue: "control",
    },
    {
      id: "capabilities.boards",
      label: "Boards",
      description: "Persistent shared boards for member posts.",
      safetyClass: "STAGED",
      currentValue: true,
    },
    {
      id: "capabilities.chatRoom",
      label: "Chat rooms",
      description: "Real-time member chat rooms.",
      safetyClass: "STAGED",
      currentValue: true,
    },
    {
      id: "capabilities.discoveryRail",
      label: "Discovery rail",
      description: "Side rail surfacing related content.",
      safetyClass: "GUARDED",
      currentValue: true,
    },
    {
      id: "capabilities.gathering",
      label: "Gathering",
      description: "Scheduled member-gathering surface.",
      safetyClass: "STAGED",
      currentValue: false,
    },
    {
      id: "behaviors.feedSort",
      label: "Feed sort",
      description: "Default sort and allowed sort options for the feed.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { defaultSort: "trending", allowedSorts: ["trending", "latest"] },
    },
    {
      id: "behaviors.feedContentEmphasis",
      label: "Feed content emphasis",
      description: "How strongly the feed prioritizes image, text, or mixed content.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { mode: "mixed", imageWeight: "medium", textWeight: "medium" },
    },
    {
      id: "behaviors.feedDiscoveryPosture",
      label: "Feed discovery posture",
      description: "How much feed ordering should favor discovery over member-first context.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { posture: "member_first", externalDiscovery: false },
    },
    {
      id: "behaviors.boardOrdering",
      label: "Board ordering",
      description: "Default board ordering and pinning posture.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { defaultOrder: "recent_activity", allowManualPinning: true },
    },
    {
      id: "behaviors.communityConversationPosture",
      label: "Conversation posture",
      description: "Default conversation pace and room posture.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { defaultPace: "threaded", allowFastRooms: true },
    },
    {
      id: "behaviors.memberOnboardingPosture",
      label: "Member onboarding posture",
      description: "How new members are oriented after joining.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { firstRunSurface: "messages", invitePrompt: true },
    },
    {
      id: "behaviors.verseErrorRecovery",
      label: "Error recovery",
      description: "How the verse recovers when routes or blocks are unavailable.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { fallbackSurface: "feed", showOwnerContact: true },
    },
    {
      id: "behaviors.verseOwnerGuidance",
      label: "Owner guidance",
      description: "How much operational guidance the owner sees in control surfaces.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { showControlHints: true, guidanceLevel: "balanced" },
    },
    {
      id: "behaviors.verseIntegrityPosture",
      label: "Integrity posture",
      description: "Owner-visible integrity posture within Rora platform bounds.",
      safetyClass: "GUARDED",
      ownerMutable: true,
      currentValue: { enforceInviteBoundary: true, requirePlatformFloor: true },
    },
    {
      id: "behaviors.navigationDrawer",
      label: "Drawer promotion",
      description: "Which navigation item types are promoted into the drawer.",
      safetyClass: "GUARDED",
      ownerMutable: false,
      currentValue: { promoteTypes: ["settings", "inbox", "profile", "exit"] },
    },
    {
      id: "behaviors.chatPresence",
      label: "Chat presence cadence",
      description: "Polling and heartbeat intervals.",
      safetyClass: "RORA_RESERVED",
      ownerMutable: false,
      currentValue: { pollMs: 4000, heartbeatMs: 30000 },
    },
    {
      id: "behaviors.verseHealthPosture",
      label: "Health posture",
      description: "Rora-managed health posture.",
      safetyClass: "RORA_RESERVED",
      ownerMutable: false,
      currentValue: { telemetryFloor: "rora_managed" },
    },
    {
      id: "behaviors.verseMaintenancePosture",
      label: "Maintenance posture",
      description: "Rora-managed maintenance posture.",
      safetyClass: "RORA_RESERVED",
      ownerMutable: false,
      currentValue: { upgradeMode: "owner_approval" },
    },
    {
      id: "behaviors.verseGrowthPosture",
      label: "Growth posture",
      description: "Rora-managed growth posture.",
      safetyClass: "RORA_RESERVED",
      ownerMutable: false,
      currentValue: { recommendationRequiresApproval: true },
    },
    {
      id: "moderation.roraAssist",
      label: "Rora moderation assist",
      description: "Whether Rora's moderation pipeline is active on this verse.",
      safetyClass: "GUARDED",
      currentValue: "on",
    },
    {
      id: "community.roomsCreate",
      label: "Create room",
      description: "Add a new chat room.",
      safetyClass: "HOT",
      currentValue: null,
    },
    {
      id: "community.roomsRename",
      label: "Rename / patch room",
      description: "Rename or reorder a room.",
      safetyClass: "GUARDED",
      currentValue: null,
    },
    {
      id: "community.roomsArchive",
      label: "Archive / delete room",
      description: "Archive removes member access.",
      safetyClass: "MIGRATION_BOUND",
      currentValue: null,
    },
    {
      id: "community.invites",
      label: "Invites",
      description: "Issue, revoke, or rotate invite tokens.",
      safetyClass: "HOT",
      currentValue: null,
    },
    {
      id: "posture.roraCanIndex",
      label: "Allow Rora to index",
      description: "Owner expresses intent; Rora decides actual indexing eligibility.",
      safetyClass: "RORA_RESERVED",
      currentValue: false,
    },
    {
      id: "posture.roraCanRecommend",
      label: "Allow Rora to recommend",
      description: "Owner expresses intent; Rora decides actual recommendation surfacing.",
      safetyClass: "RORA_RESERVED",
      currentValue: true,
    },
    {
      id: "posture.ads",
      label: "Ads posture",
      description: "Whether ads surface in the verse.",
      safetyClass: "RORA_RESERVED",
      currentValue: "never",
    },
  ];

  return {
    verse: {
      id: 501,
      slug,
      templateKey: "aesthetic_club",
      visibility: "invite_only",
      status: "active",
      isPredefined: false,
      ownerUserId: 1001,
      payloadVersion: 6,
    },
    manifest: {
      available: true,
      ...manifest,
    },
    governance: {
      ads: "never",
      roraCanIndex: false,
      roraCanRecommend: true,
      specUpgrades: "owner_approval",
      moderation: { roraAssist: "on" },
    },
    rora: {
      summary: "custom",
      summaryLabel: "Custom",
      summaryDescription: "Mixed posture across Rora's surfaces.",
      surfaces: [
        {
          id: "moderation",
          label: "Moderation assist",
          description: "Whether Rora's moderation pipeline operates on this verse.",
          ownerMutable: true,
          ownerField: "governance.moderation.roraAssist",
          state: { active: true, rawValue: "on" },
        },
        {
          id: "indexing",
          label: "Discovery indexing",
          description: "Whether Rora indexes this verse for search beyond direct invite.",
          ownerMutable: false,
          requestOnly: true,
          ownerField: "governance.roraCanIndex",
          state: { active: false, requested: false, rawValue: false },
        },
        {
          id: "recommendation",
          label: "Recommendation",
          description: "Whether Rora surfaces this verse to non-members.",
          ownerMutable: false,
          requestOnly: true,
          ownerField: "governance.roraCanRecommend",
          state: { active: true, requested: true, rawValue: true },
        },
        {
          id: "spec_upgrades",
          label: "Spec upgrades",
          description: "How new platform capabilities flow into this verse.",
          ownerMutable: false,
          viewOnly: true,
          ownerField: "governance.specUpgrades",
          state: { rawValue: "owner_approval" },
        },
        {
          id: "ads",
          label: "Ads posture",
          description: "Whether ads surface in the verse.",
          ownerMutable: false,
          viewOnly: true,
          ownerField: "governance.ads",
          state: { active: false, rawValue: "never" },
        },
      ],
      governance: {
        ads: "never",
        roraCanIndex: false,
        roraCanRecommend: true,
        specUpgrades: "owner_approval",
        moderation: { roraAssist: "on" },
      },
    },
    supportAttachment: buildSupportAttachment(),
    capabilities: {
      boards: {
        active: true,
        artifactCount: 4,
        artifactCountAvailable: true,
      },
      chatRoom: {
        active: true,
        artifactCount: 3,
        activeArtifactCount: 2,
        artifactCountAvailable: true,
      },
      discoveryRail: {
        active: true,
      },
      gathering: {
        active: false,
        artifactCount: null,
        artifactCountAvailable: false,
        reason: "Gathering surface not implemented yet.",
      },
    },
    metrics: {
      members: { value: 27, available: true },
      activeRooms: { value: 3, available: true },
      totalPostLikes: { value: 142, available: true },
      lastActivityAt: { value: "2026-05-01T18:14:22.000Z", available: true },
      activeMembers: { value: null, available: false, reason: "DAU/WAU not computable from current schema; defer to Phase 9 metrics expansion." },
      posts: { value: 19, available: true },
      moderationQueueSize: { value: null, available: false, reason: "Moderation queue read endpoint not yet exposed for owner panel; defer to Phase 9." },
    },
    limits: {
      identity: {
        nameMaxLength: 40,
        taglineMaxLength: 100,
        descriptionMaxLength: 300,
        slugPattern: "^[a-z0-9-]+$",
      },
      behavior: {
        chatPresence: {
          pollMsFloor: 1000,
          heartbeatMsFloor: 5000,
          note: "Rora may impose higher floors for verse health.",
        },
        feedSort: {
          allowedValues: ["trending", "latest"],
        },
      },
      rooms: {
        maxRoomsPerVerse: null,
        maxRoomsPerVerseAvailable: false,
        reason: "No room cap enforced today.",
      },
    },
    controls,
    permissions: {
      ownerMutable: ["identity.name", "identity.tagline", "identity.description", "identity.tone", "identity.slug"],
      roraReserved: ["posture.roraCanIndex", "posture.roraCanRecommend", "posture.ads", "behaviors.chatPresence"],
      locked: ["identity.kind", "identity.family", "system.payloadVersion", "system.compiledPayload"],
      viewerOnly: [],
    },
    audit: {
      available: true,
      entries: [
        {
          id: "9001",
          verseId: 501,
          actorUserId: 1001,
          actorSubaccountId: 9001,
          actionType: "owner.config.patched",
          targetType: "verse",
          targetId: "501",
          summary: "Owner updated identity and behavior settings",
          impact: { summary: { compositeClass: "GUARDED" } },
          metadata: { source: "phase11b-visual" },
          traceId: "visual-owner-audit-1",
          createdAt: "2026-05-04T09:12:00.000Z",
        },
        {
          id: "9000",
          verseId: 501,
          actorUserId: 1002,
          actorSubaccountId: 9002,
          actionType: "owner.member.joined",
          targetType: "member",
          targetId: "9002",
          summary: "Member joined through invite",
          impact: null,
          metadata: { joinPath: "invite" },
          traceId: "visual-owner-audit-2",
          createdAt: "2026-05-04T08:40:00.000Z",
        },
      ],
    },
    classes: {
      HOT: "HOT",
      GUARDED: "GUARDED",
      STAGED: "STAGED",
      MIGRATION_BOUND: "MIGRATION_BOUND",
      LOCKED: "LOCKED",
      RORA_RESERVED: "RORA_RESERVED",
    },
    traceId: "visual-owner-control-room",
  };
}

function buildRoutePayload(slug: string) {
  return {
    id: slug,
    layout: { type: "grid", gap: "12px", padding: "16px", leftWidth: "280px", rightWidth: "320px" },
    regions: { topbar: {}, center: {} },
    features: [
      {
        type: "verseIdentity",
        order: 0,
        region: "topbar",
        props: {
          ui: {
            title: "Phase Eight Control Room",
            tagline: "Owner command center for a live verse.",
            heroType: "palette",
            heroValue: "slate",
          },
          data: {
            verseId: null,
            verseType: "aesthetics",
          },
        },
      },
    ],
  };
}

function buildEnterPayload(slug: string) {
  const manifest = buildManifest(slug);
  const routePayload = buildRoutePayload(slug);
  return {
    verse: {
      id: 501,
      slug,
      template_key: "aesthetic_club",
      status: "active",
      visibility: "invite_only",
      owner_user_id: 1001,
      member_count: 27,
      governance: {
        ads: "never",
        roraCanIndex: false,
        roraCanRecommend: true,
        specUpgrades: "owner_approval",
        moderation: { roraAssist: "on" },
      },
      builder_config: {
        name: "Phase Eight Control Room",
        slug,
        tagline: "Owner command center for a live verse.",
        description: "Control-plane surface for posture, capabilities, assistance, and audit visibility.",
        archetype: "chat_community",
        styleProfile: "dense_command",
        tone: "expressive",
        privacy: "invite_only",
        defaultSurface: "messages",
        layoutPreset: "three_region",
        useDrawer: true,
        feedFamily: "image_dominant",
        feedCompositionMode: null,
        feedSort: "latest",
        navbarPreset: "control",
        navbar: { slots: CONTROL_NAVBAR_SLOTS },
        features: {
          boards: true,
          chat_room: true,
          discovery_rail: true,
          gathering: false,
        },
      },
      routes: {
        feed: routePayload,
        messages: routePayload,
        profile: routePayload,
        settings: routePayload,
      },
      rooms: ROOM_ROWS,
    },
    manifest,
    subAcc: {
      id: 9001,
      versetype: "aesthetics",
      username: "visual_user",
      user_id: 1001,
      membership: {
        role: "owner",
      },
    },
  };
}

async function mockOwnerControlRoomApi(page: Parameters<typeof test>[0]["page"]) {
  let currentSlug = "phase-eight-control-room";
  let overviewHits = 0;
  let dryRunHits = 0;
  let inviteCounter = 0;
  let invitePayload: Record<string, unknown> | null = null;

  const buildCurrentOverview = () => buildOverview(currentSlug);

  await page.route("**/verses/enter/501", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(buildEnterPayload(currentSlug)),
    });
  });

  await page.route("**/verses/501/rooms", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ rooms: ROOM_ROWS }),
    });
  });

  await page.route("**/verses/501/admin/overview", async (route) => {
    overviewHits += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(buildCurrentOverview()),
    });
  });

  await page.route("**/verses/501/admin/config", async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown> | null;
    const builderConfig = (body?.builder_config || {}) as Record<string, unknown>;
    const behaviorsPatch = (body?.behaviors || {}) as Record<string, unknown>;
    const dryRun = body?.dryRun === true;
    const nextSlug = String(builderConfig.slug || currentSlug).trim();
    const changedSlug = nextSlug !== currentSlug;
    const changedBehaviorIds = Object.keys(behaviorsPatch).filter(Boolean);
    const changedBehavior = changedBehaviorIds.length > 0;

    if (dryRun) {
      dryRunHits += 1;
      const impact = changedSlug || changedBehavior
        ? {
            entries: [
              ...(changedSlug
                ? [{
                    controlId: "identity.slug",
                    fieldPath: "slug",
                    before: currentSlug,
                    after: nextSlug,
                    safetyClass: "STAGED",
                    changed: true,
                    requires: {
                      confirm: true,
                      recompile: true,
                      memberWarn: true,
                      slugRetype: false,
                      staged: true,
                      requestOnly: false,
                      blocked: false,
                      reason: null,
                    },
                  }]
                : []),
              ...changedBehaviorIds.map((id) => ({
                controlId: BEHAVIOR_CONTROL_IDS[id] || id,
                fieldPath: `behaviors.${id}`,
                before: buildManifest(currentSlug).behaviors.find((row) => row.id === id)?.policy || null,
                after: (behaviorsPatch[id] as Record<string, unknown>)?.policy || behaviorsPatch[id],
                safetyClass: "GUARDED",
                changed: true,
                requires: {
                  confirm: true,
                  recompile: true,
                  memberWarn: true,
                  slugRetype: false,
                  staged: false,
                  requestOnly: false,
                  blocked: false,
                  reason: null,
                },
              })),
            ],
            summary: {
              noOp: false,
              compositeClass: changedSlug ? "STAGED" : "GUARDED",
              requiresConfirm: true,
              requiresRecompile: true,
              requiresMemberWarn: true,
              requiresStaged: changedSlug,
              hasRequestOnly: false,
              hasBlocked: false,
              changedFields: [
                ...(changedSlug
                  ? [{
                      controlId: "identity.slug",
                      fieldPath: "slug",
                      safetyClass: "STAGED",
                      before: currentSlug,
                      after: nextSlug,
                    }]
                  : []),
                ...changedBehaviorIds.map((id) => ({
                  controlId: BEHAVIOR_CONTROL_IDS[id] || id,
                  fieldPath: `behaviors.${id}`,
                  safetyClass: "GUARDED",
                  before: buildManifest(currentSlug).behaviors.find((row) => row.id === id)?.policy || null,
                  after: (behaviorsPatch[id] as Record<string, unknown>)?.policy || behaviorsPatch[id],
                })),
              ],
            },
          }
        : {
            entries: [],
            summary: {
              noOp: true,
              compositeClass: "HOT",
              requiresConfirm: false,
              requiresRecompile: false,
              requiresMemberWarn: false,
              requiresStaged: false,
              hasRequestOnly: false,
              hasBlocked: false,
              changedFields: [],
            },
          };

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Dry-run classification",
          dryRun: true,
          impact,
          preview: {
            builder_config: {
              ...buildEnterPayload(currentSlug).verse.builder_config,
              ...(changedSlug ? { slug: nextSlug } : {}),
            },
            compiled_payload: {
              manifest: buildManifest(nextSlug),
            },
            governance: buildCurrentOverview().governance,
            payload_version_next: 7,
          },
          traceId: "visual-owner-control-room-dry-run",
        }),
      });
      return;
    }

    currentSlug = nextSlug;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        message: "Verse updated",
        verse: buildEnterPayload(currentSlug).verse,
        impact: {
          entries: [],
          summary: {
            noOp: false,
            compositeClass: changedSlug ? "STAGED" : "HOT",
            requiresConfirm: changedSlug,
            requiresRecompile: true,
            requiresMemberWarn: changedSlug,
            requiresStaged: changedSlug,
            hasRequestOnly: false,
            hasBlocked: false,
            changedFields: changedSlug
              ? [{ controlId: "identity.slug", fieldPath: "slug", safetyClass: "STAGED", before: "phase-eight-control-room", after: currentSlug }]
              : [],
          },
        },
        traceId: "visual-owner-control-room-apply",
      }),
    });
  });

  await page.route("**/verses/501/invites", async (route) => {
    if (route.request().method().toUpperCase() !== "POST") {
      await route.continue();
      return;
    }

    inviteCounter += 1;
    invitePayload = {
      token: `invite-${inviteCounter}`,
      invite_url: `https://rora.example/invite/invite-${inviteCounter}`,
      expires_at: "2026-05-08T12:00:00.000Z",
      max_uses: null,
      inbox_emitted: false,
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(invitePayload),
    });
  });

  await page.route("**/verses/501/invites/*", async (route) => {
    invitePayload = null;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  return {
    getOverviewHits: () => overviewHits,
    getDryRunHits: () => dryRunHits,
  };
}

test.describe("visual-owner-control-room", () => {
  test("owner-control-room-1440x900", async ({ page }) => {
    await page.setViewportSize(VIEWPORT);
    await mockAuthenticatedApi(page);
    await mockOwnerControlRoomApi(page);

    await page.goto("/verse/aesthetics/feed");
    await expect(page.getByRole("button", { name: "Manage verse" })).toBeVisible({ timeout: 120000 });

    await page.getByRole("button", { name: "Manage verse" }).click();
    await expect(page.locator(".vop-root")).toBeVisible({ timeout: 20000 });
    await stabilizeForScreenshot(page);

    await expect(page).toHaveScreenshot(snapshotName("owner-control-room", VIEWPORT.width, VIEWPORT.height), {
      fullPage: true,
      animations: "disabled",
    });
  });

  test("owner-control-room uses dry-run preview for staged slug changes", async ({ page }) => {
    await page.setViewportSize(VIEWPORT);
    await mockAuthenticatedApi(page);
    const inspector = await mockOwnerControlRoomApi(page);

    await page.goto("/verse/aesthetics/feed");
    await expect(page.getByRole("button", { name: "Manage verse" })).toBeVisible({ timeout: 120000 });

    await page.getByRole("button", { name: "Manage verse" }).click();
    await expect(page.locator(".vop-root")).toBeVisible({ timeout: 20000 });

    await page.getByLabel("Slug").fill("phase-eight-next");
    await expect(page.getByRole("button", { name: "Review publish" })).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Review publish" }).click();

    await expect(page.getByText("Preview publish")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("phase-eight-next")).toBeVisible({ timeout: 10000 });
    expect(inspector.getOverviewHits()).toBeGreaterThan(0);
    expect(inspector.getDryRunHits()).toBeGreaterThan(0);
  });

  test("phase10b owner support and behavior evidence screenshots", async ({ page }) => {
    await page.setViewportSize(VIEWPORT);
    await mockAuthenticatedApi(page);
    await mockOwnerControlRoomApi(page);

    await page.goto("/verse/aesthetics/feed");
    await expect(page.getByRole("button", { name: "Manage verse" })).toBeVisible({ timeout: 120000 });

    await page.getByRole("button", { name: "Manage verse" }).click();
    await expect(page.locator(".vop-root")).toBeVisible({ timeout: 20000 });

    await page.locator(".vop-sidebarNavItem").filter({ hasText: "Support" }).click();
    await expect(page.getByRole("heading", { name: "Rora platform support services" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Content delivery" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Request search indexing" })).toBeVisible();
    await stabilizeForScreenshot(page);
    await page.screenshot({
      path: evidencePath("phase10b-owner-support-services.png"),
      fullPage: true,
      animations: "disabled",
    });
    await page.screenshot({
      path: phase11EvidencePath("phase11b-owner-support-services.png"),
      fullPage: true,
      animations: "disabled",
    });

    await page.locator(".vop-sidebarNavItem").filter({ hasText: "Experience" }).click();
    await expect(page.getByText("Declared behavior policy")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Feed sort" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Dry-run behavior change" }).first()).toBeVisible();
    await stabilizeForScreenshot(page);
    await page.screenshot({
      path: evidencePath("phase10b-owner-behavior-controls.png"),
      fullPage: true,
      animations: "disabled",
    });
    await page.screenshot({
      path: phase11EvidencePath("phase11b-owner-behavior-controls.png"),
      fullPage: true,
      animations: "disabled",
    });
    const feedSortCard = page.locator(".vop-surfaceCard").filter({
      has: page.getByRole("heading", { name: "Feed sort" }),
    });
    await expect(feedSortCard.getByRole("button", { name: "Dry-run behavior change" })).toBeEnabled();

    await page.locator(".vop-sidebarNavItem").filter({ hasText: "Audit & History" }).click();
    await expect(page.getByRole("heading", { name: "Recent owner action history" })).toBeVisible();
    await expect(page.getByText("Owner updated identity and behavior settings")).toBeVisible();
    await expect(page.getByText("Member joined through invite")).toBeVisible();
    await stabilizeForScreenshot(page);
    await page.screenshot({
      path: phase11EvidencePath("phase11b-owner-audit-history.png"),
      fullPage: true,
      animations: "disabled",
    });

    await page.locator(".vop-sidebarNavItem").filter({ hasText: "Experience" }).click();
    await feedSortCard.getByRole("button", { name: "Dry-run behavior change" }).click();
    await expect(page.getByText("Confirm action")).toBeVisible();
    await expect(page.getByText("Review behavior policy")).toBeVisible();
  });
});
