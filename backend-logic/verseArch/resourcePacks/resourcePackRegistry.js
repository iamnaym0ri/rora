// CROSS-VERSE RESOURCE PACKS — XR-R1 Official Static Registry (backend)
// Owner: the single source of truth for the OFFICIAL starter packs. Pack source
// definitions live in code (Option C, XR-R0 §7) — there are NO resource_packs /
// resource_pack_items source tables in this phase. Every pack is validated once
// at module load through resourcePackSchemas.validatePackDefinition, so a
// malformed pack fails fast (and the registry contract test asserts it).
//
// Packs carry link/text inline content AND file/image/pdf items (XR-R2), whose
// `asset` descriptor sources repo-local official bytes (resourcePacks/assets) at
// import time. Items declare PLACEMENT INTENTS, never raw DB scope ids — the
// placement resolver maps an intent to a concrete Resource Core scope at import
// time against the live target Verse. File-backed item visibility drives storage
// privacy through Resource Core (members/owner_only → private signed access).

import { validatePackDefinition, COMPATIBILITY_WILDCARD } from "./resourcePackSchemas.js";

// ─── Official pack definitions ───────────────────────────────────────────────
// Keep this list small + reviewable. New packs are added here through normal
// code review (no marketplace, no user authoring in XR-R1).
const PACK_DEFINITIONS = [
  // 7.1 — Generic Verse Starter Kit. Compatible with ANY archetype/recipe
  // because every placement is recipe-neutral (verse.library only).
  {
    slug: "verse-starter-kit",
    version: "1.0.0",
    title: "Verse Starter Kit",
    description: "A neutral starting set — a welcome note, community guidelines, and an owner checklist — for any new Verse.",
    status: "active",
    sourceType: "official",
    compatibleArchetypes: [COMPATIBILITY_WILDCARD],
    compatibleRecipeKeys: [COMPATIBILITY_WILDCARD],
    tags: ["starter", "generic", "welcome"],
    sortIndex: 10,
    createdByLabel: "Rora",
    items: [
      {
        key: "welcome-note",
        resourceType: "text",
        title: "Welcome to this space",
        description: "A short welcome note new members see in the library.",
        body: "Welcome! This is a shared space. Take a moment to read the guidelines, say hello, and explore what's here.",
        visibility: "members",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["welcome"] },
        sortIndex: 10,
      },
      {
        key: "community-guidelines",
        resourceType: "text",
        title: "Community guidelines",
        description: "Baseline norms every member can reference.",
        body: "Be kind. Stay on topic. No spam, harassment, or hate. Report anything that doesn't belong — moderators are here to help.",
        visibility: "members",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["guidelines"] },
        sortIndex: 20,
      },
      {
        key: "owner-checklist",
        resourceType: "text",
        title: "Owner setup checklist",
        description: "A quick checklist for the owner setting up the Verse.",
        body: "1. Set your Verse name and description. 2. Invite a co-host. 3. Pin a welcome message. 4. Add your first resources. 5. Decide your moderation norms.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["owner", "checklist"] },
        sortIndex: 30,
      },
      {
        // File-backed (markdown), owner_only → private signed access. Proves a
        // file item imports into a recipe-neutral Verse and stays hidden from
        // members (parking2 §13 owner_only).
        key: "owner-onboarding-checklist-file",
        resourceType: "file",
        title: "Owner onboarding checklist (file)",
        description: "A downloadable onboarding checklist for the owner.",
        visibility: "owner_only",
        asset: {
          source: "repo",
          path: "generic/1.0.0/owner-onboarding-checklist.md",
          filename: "owner-onboarding-checklist.md",
          mimeType: "text/markdown",
        },
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["owner", "checklist", "file"] },
        sortIndex: 40,
      },
    ],
  },

  // 7.2 — Open Hours Host Kit (hybrid_club / open_hours).
  {
    slug: "open-hours-host-kit",
    version: "1.0.0",
    title: "Open Hours Host Kit",
    description: "Starter notes and links for running an Open Hours session — agenda, norms, a prompt bank, and a reflection template.",
    status: "active",
    sourceType: "official",
    compatibleArchetypes: ["hybrid_club"],
    compatibleRecipeKeys: ["open_hours"],
    tags: ["starter", "host", "open_hours"],
    sortIndex: 20,
    createdByLabel: "Rora",
    items: [
      {
        key: "host-agenda",
        resourceType: "text",
        title: "Session agenda",
        description: "A lightweight run-of-show for the host.",
        body: "Welcome (5m) · Today's prompt (5m) · Open discussion (30m) · Reflection + wrap-up (10m).",
        visibility: "members",
        placements: [{ intent: "verse.library" }, { intent: "open_hours.main" }],
        metadata: { tags: ["agenda", "host"] },
        sortIndex: 10,
      },
      {
        key: "session-norms",
        resourceType: "text",
        title: "Session norms",
        description: "How we show up during Open Hours.",
        body: "Arrive curious. One voice at a time. Make room for quieter members. What's shared here, stays here.",
        visibility: "members",
        placements: [{ intent: "verse.library" }, { intent: "open_hours.main" }],
        metadata: { tags: ["norms"] },
        sortIndex: 20,
      },
      {
        key: "prompt-bank",
        resourceType: "link",
        title: "Prompt bank",
        description: "A reference list of prompts to draw from each session.",
        url: "https://rora.example/open-hours/prompt-bank",
        visibility: "members",
        placements: [{ intent: "verse.library" }, { intent: "open_hours.main" }],
        metadata: { tags: ["prompts"] },
        sortIndex: 30,
      },
      {
        key: "reflection-template",
        resourceType: "text",
        title: "Reflection template",
        description: "A short template members can use to reflect after a ritual.",
        body: "One thing I noticed · One thing I'm taking with me · One question I'm still sitting with.",
        visibility: "members",
        placements: [
          { intent: "verse.library" },
          { intent: "open_hours.main" },
          { intent: "open_hours.active_cadence" },
        ],
        metadata: { tags: ["reflection", "ritual"] },
        sortIndex: 40,
      },
      {
        // File-backed (PDF), members → private signed access. Proves a pdf item
        // imports, lands on the Open Hours shelf, and opens through a signed URL.
        key: "session-packet",
        resourceType: "pdf",
        title: "Session packet",
        description: "A printable session packet hosts can hand out before Open Hours.",
        visibility: "members",
        asset: {
          source: "repo",
          path: "open-hours-host-kit/1.0.0/session-packet.pdf",
          filename: "session-packet.pdf",
          mimeType: "application/pdf",
        },
        placements: [{ intent: "verse.library" }, { intent: "open_hours.main" }],
        metadata: { tags: ["packet", "host", "pdf"] },
        sortIndex: 50,
      },
    ],
  },

  // 7.3 — Hearth Room Starter Kit (hybrid_club / hearth).
  {
    slug: "hearth-room-starter-kit",
    version: "1.0.0",
    title: "Hearth Room Starter Kit",
    description: "Durable room materials for a Hearth — a room welcome note, host references, and a warmth guide.",
    status: "active",
    sourceType: "official",
    compatibleArchetypes: ["hybrid_club"],
    compatibleRecipeKeys: ["hearth"],
    tags: ["starter", "hearth", "room"],
    sortIndex: 30,
    createdByLabel: "Rora",
    items: [
      {
        key: "room-welcome-note",
        resourceType: "text",
        title: "Room welcome note",
        description: "The first thing members read when they enter the Hearth.",
        body: "Pull up a chair. This is a slow, warm room — drop a trace, leave a thought, and come back whenever you like.",
        visibility: "members",
        placements: [{ intent: "verse.library" }, { intent: "hearth.main" }],
        metadata: { tags: ["welcome", "hearth"] },
        sortIndex: 10,
      },
      {
        key: "host-references",
        resourceType: "link",
        title: "Host references",
        description: "A reference link hosts can keep handy for the room.",
        url: "https://rora.example/hearth/host-references",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }, { intent: "hearth.main" }],
        metadata: { tags: ["host", "reference"] },
        sortIndex: 20,
      },
      {
        key: "community-warmth-guide",
        resourceType: "text",
        title: "Community warmth guide",
        description: "How we keep the room kind.",
        body: "Greet newcomers. Notice when someone is quiet. Small warmth compounds — a single thoughtful reply keeps a room alive.",
        visibility: "members",
        placements: [{ intent: "verse.library" }, { intent: "hearth.main" }],
        metadata: { tags: ["warmth", "norms"] },
        sortIndex: 30,
      },
      {
        // File-backed (PNG image), members → private signed access. Proves an
        // image item imports and lands on the Hearth shelf.
        key: "warmth-card",
        resourceType: "image",
        title: "Warmth card",
        description: "A small printable warmth card for the room.",
        visibility: "members",
        asset: {
          source: "repo",
          path: "hearth-room-starter-kit/1.0.0/warmth-card.png",
          filename: "warmth-card.png",
          mimeType: "image/png",
        },
        placements: [{ intent: "verse.library" }, { intent: "hearth.main" }],
        metadata: { tags: ["warmth", "image"] },
        sortIndex: 40,
      },
    ],
  },

  // 7.4 — Channel Hub Starter Kit (channel_hub). Channel placements resolve to a
  // live default channel when one exists, else fall back to the Verse Library
  // with a preview warning (parking2 §7.4).
  {
    slug: "channel-hub-starter-kit",
    version: "1.0.0",
    title: "Channel Hub Starter Kit",
    description: "Starter materials for a Channel Hub — channel norms, an announcement template, and a resource guide.",
    status: "active",
    sourceType: "official",
    compatibleArchetypes: [],
    compatibleRecipeKeys: ["channel_hub"],
    tags: ["starter", "channel_hub", "channels"],
    sortIndex: 40,
    createdByLabel: "Rora",
    items: [
      {
        key: "channel-norms",
        resourceType: "text",
        title: "Channel norms",
        description: "Posting norms for the default channel.",
        body: "Keep posts on-topic for the channel. Use threads for side conversations. Pin what matters.",
        visibility: "members",
        placements: [{ intent: "verse.library" }, { intent: "channel.default" }],
        metadata: { tags: ["norms", "channels"] },
        sortIndex: 10,
      },
      {
        key: "announcement-template",
        resourceType: "text",
        title: "Announcement template",
        description: "A reusable template for channel announcements.",
        body: "📣 [Title] — What's happening · Why it matters · What to do next · When.",
        visibility: "members",
        placements: [{ intent: "verse.library" }, { intent: "channel.default" }],
        metadata: { tags: ["announcement", "template"] },
        sortIndex: 20,
      },
      {
        key: "resource-guide",
        resourceType: "link",
        title: "Resource guide",
        description: "A guide link for members finding their way around.",
        url: "https://rora.example/channel-hub/resource-guide",
        visibility: "members",
        placements: [{ intent: "verse.library" }, { intent: "channel.default" }],
        metadata: { tags: ["guide"] },
        sortIndex: 30,
      },
      {
        // File-backed (markdown), members → private signed access. Proves a file
        // item resolves a channel.default placement (or warns/falls back to the
        // library when no live channel exists).
        key: "announcement-kit-file",
        resourceType: "file",
        title: "Announcement kit (file)",
        description: "A downloadable announcement format for channel posts.",
        visibility: "members",
        asset: {
          source: "repo",
          path: "channel-hub-starter-kit/1.0.0/announcement-kit.md",
          filename: "announcement-kit.md",
          mimeType: "text/markdown",
        },
        placements: [{ intent: "verse.library" }, { intent: "channel.default" }],
        metadata: { tags: ["announcement", "file"] },
        sortIndex: 40,
      },
    ],
  },

  // Reader Reference Starter Kit (editorial_journal / reader). Reader uses the
  // existing Verse Library only (`verse.library`); no recipe-specific resource
  // scope is introduced here.
  {
    slug: "reader-reference-starter-kit",
    version: "1.0.0",
    title: "Reader Reference Starter Kit",
    description: "Starter notes for a Reader archive — structure, source logging, citation placeholders, and a first publication checklist.",
    status: "active",
    sourceType: "official",
    compatibleArchetypes: ["editorial_journal"],
    compatibleRecipeKeys: ["reader"],
    tags: ["starter", "reader", "references"],
    sortIndex: 50,
    createdByLabel: "Rora",
    items: [
      {
        key: "archive-structure",
        resourceType: "text",
        title: "How to structure this archive",
        description: "A short note for shaping topics, works, and references.",
        body: "Start with a few topics, publish one defining work, attach sources through the Reference Shelf, and feature the work that best explains the archive.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["reader", "archive", "structure"] },
        sortIndex: 10,
      },
      {
        key: "source-log-template",
        resourceType: "text",
        title: "Source log template",
        description: "A simple template for tracking source links and PDFs.",
        body: "Source title:\nURL or file:\nAuthor / publisher:\nDate accessed:\nUsed by work:\nNotes:",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["reader", "sources", "template"] },
        sortIndex: 20,
      },
      {
        key: "citation-placeholder",
        resourceType: "text",
        title: "Example citation/reference placeholder",
        description: "A placeholder reference entry you can replace with a real source.",
        body: "Author. \"Title of source.\" Publisher or archive, year. Link or file reference. Short note on why it matters.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["reader", "citation", "reference"] },
        sortIndex: 30,
      },
      {
        key: "first-publication-checklist",
        resourceType: "text",
        title: "First publication checklist",
        description: "A checklist for the first Reader work.",
        body: "1. Add archive description. 2. Complete author bio. 3. Pick a topic. 4. Add title and excerpt. 5. Attach references. 6. Publish. 7. Feature or share the work.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["reader", "checklist"] },
        sortIndex: 40,
      },
    ],
  },
];

// Validate + freeze the registry once at module load. A malformed pack throws
// here (caught by the registry contract test) so a bad definition can never ship.
const VALIDATED_PACKS = PACK_DEFINITIONS.map((def) => {
  const result = validatePackDefinition(def);
  if (!result.ok) {
    throw new Error(`Invalid resource pack "${def?.slug || "?"}": ${result.error}`);
  }
  return Object.freeze(result.value);
});

const BY_SLUG = new Map();
for (const pack of VALIDATED_PACKS) {
  // XR-R1 carries one version per slug. A future multi-version registry would
  // key by slug+version; for now last-wins per slug with a single active row.
  BY_SLUG.set(pack.slug, pack);
}

// ─── Public accessors ────────────────────────────────────────────────────────

export function listPacks() {
  return VALIDATED_PACKS.slice();
}

// Resolve a pack by slug (+ optional version). Returns null for unknown slug, a
// version mismatch, or a non-active pack — the service turns null into the
// appropriate UNKNOWN_PACK / PACK_VERSION_MISMATCH / PACK_INACTIVE response
// (it disambiguates via getPackAnyStatus).
export function getPack(slug, version = null) {
  const pack = BY_SLUG.get(String(slug || "").trim());
  if (!pack) return null;
  if (version != null && String(version).trim() && String(version).trim() !== pack.version) {
    return null;
  }
  if (pack.status !== "active") return null;
  return pack;
}

export function getPackAnyStatus(slug) {
  return BY_SLUG.get(String(slug || "").trim()) || null;
}

// Item count for list/preview summaries.
export function packItemCount(pack) {
  return Array.isArray(pack?.items) ? pack.items.length : 0;
}
