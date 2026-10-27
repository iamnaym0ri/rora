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
  // 7.1 — Verse Starter Kit. Its placements are recipe-neutral (verse.library
  // only), but its words are a chat community's: "say hello", moderators,
  // "Pin a welcome message" (Channel Hub's own `pin-welcome` setup step),
  // inviting a co-host. VERSE-B6S2 owner O10 (compatible packs only;
  // SR-PACK-GENERIC-01, coordinator decision): it is offered to Channel Hub
  // only. Every other recipe has its own kit (Reader, Showcase, Hearth, Open
  // Hours, Collection Atlas, Discovery Loop), and earlier imports stay as they
  // are (one completed import per slug@version; the items are unchanged).
  {
    slug: "verse-starter-kit",
    version: "1.0.0",
    title: "Verse Starter Kit",
    description: "A starting set for a chat community — a welcome note, community guidelines, and an owner checklist.",
    status: "active",
    sourceType: "official",
    // The recipe decides (channel_hub exists only under chat_community); the
    // archetype stays open so a Verse whose instance lacks one isn't refused.
    compatibleArchetypes: [COMPATIBILITY_WILDCARD],
    compatibleRecipeKeys: ["channel_hub"],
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

  // Showcase Wall Starter Kit (gallery_showcase / showcase_wall). Text-only
  // authoring templates that land in the existing Verse Library only
  // (`verse.library`) — no work scope, no exhibit scope, no file/signed-URL
  // items, no new resource scope. These are private owner drafts the artist
  // edits into a wall statement, credits, bio, press, licensing, and process /
  // exhibit notes that back the showcase materials shelf.
  {
    slug: "showcase-wall-starter-kit",
    version: "1.0.0",
    title: "Showcase Wall Starter Kit",
    description: "Starter authoring templates for a Showcase Wall — a wall statement, artist bio, credits, press contact, licensing, and process / exhibit notes.",
    status: "active",
    sourceType: "official",
    compatibleArchetypes: ["gallery_showcase"],
    compatibleRecipeKeys: ["showcase_wall"],
    tags: ["starter", "showcase", "gallery", "materials"],
    sortIndex: 60,
    createdByLabel: "Rora",
    items: [
      {
        key: "wall-statement-template",
        resourceType: "text",
        title: "Wall statement template",
        description: "A short template for the statement that frames the whole wall.",
        body: "This wall presents [body of work / theme]. The pieces here explore [idea or question] through [medium / approach]. [One or two sentences on what visitors are looking at and why it matters.]",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["statement", "about"] },
        sortIndex: 10,
      },
      {
        key: "artist-bio-note",
        resourceType: "text",
        title: "Artist / studio bio note",
        description: "A reusable short bio for the artist or studio behind the wall.",
        body: "[Name] is a [discipline] working in [place]. Their work focuses on [themes / materials]. [Optional: exhibitions, background, or current focus.] Contact: [link or email].",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["bio", "artist"] },
        sortIndex: 20,
      },
      {
        key: "credits-template",
        resourceType: "text",
        title: "Credits template",
        description: "A template for crediting collaborators on a work or series.",
        body: "Work / series: [title]\nArtist: [name]\nCollaborators: [name — role]\nMaterials / fabrication: [credit]\nPhotography: [credit]\nYear: [year]",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["credits", "template"] },
        sortIndex: 30,
      },
      {
        key: "press-contact-note",
        resourceType: "text",
        title: "Press contact note",
        description: "Who to reach for press, prints, or inquiries about the wall.",
        body: "For press, prints, or inquiries: [name], [email]. Studio / representation: [gallery or studio]. Please credit [name] and link back to this wall when sharing.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["press", "contact"] },
        sortIndex: 40,
      },
      {
        key: "usage-licensing-note",
        resourceType: "text",
        title: "Usage / licensing note",
        description: "Baseline usage and licensing terms for the images on the wall.",
        body: "All works © [name], [year]. Images may not be reproduced, reused, or trained on without written permission. For licensing or commission terms, contact [email].",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["licensing", "usage", "rights"] },
        sortIndex: 50,
      },
      {
        key: "process-note-template",
        resourceType: "text",
        title: "Process note template",
        description: "A template for describing how a work or series was made.",
        body: "Starting point: [idea / reference]\nMaterials & method: [process]\nWhat changed along the way: [notes]\nWhat the finished piece is about: [resolution]",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["process", "template"] },
        sortIndex: 60,
      },
      {
        key: "exhibit-statement-template",
        resourceType: "text",
        title: "Exhibit / series statement template",
        description: "A template for a statement that introduces a set or series.",
        body: "[Series title] gathers [N] works made between [years]. Together they [what the series does / asks]. Read them as [sequence / themes]. [Optional: where they've shown.]",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["exhibit", "series", "statement"] },
        sortIndex: 70,
      },
    ],
  },

  // Collection Atlas Starter Kit (boards_collections / collection_atlas — "The
  // Field Table"). Text-only authoring templates that land in the existing Verse
  // Library only (`verse.library`) — no new resource scope, no file/signed-URL
  // items, no external URLs. These are private owner drafts the curator edits
  // into a brief, a section plan, a source log, credit/rights notes, a first-
  // entry checklist, and collection-method guidance that back the atlas's source
  // cabinet. Saved import is deferred (parking3), so `saved-import-notes`
  // documents that honestly rather than shipping a broken affordance.
  {
    slug: "collection-atlas-starter-kit",
    version: "1.0.0",
    title: "Collection Atlas Starter Kit",
    description: "Starter authoring templates for a Collection Atlas — an atlas brief, a section plan, a source log, a credit & rights checklist, a first-entry checklist, and collection-method notes.",
    status: "active",
    sourceType: "official",
    compatibleArchetypes: ["boards_collections"],
    compatibleRecipeKeys: ["collection_atlas"],
    tags: ["starter", "collection", "atlas", "boards", "sources"],
    sortIndex: 70,
    createdByLabel: "Rora",
    items: [
      {
        key: "atlas-brief-template",
        resourceType: "text",
        title: "Atlas Brief Template",
        description: "Define what this atlas is collecting and why.",
        body: "What this atlas collects: [subject / theme]\nWhy it matters: [purpose]\nWho it's for: [audience]\nWhat belongs here: [inclusion rules]\nWhat doesn't: [exclusions]\nHow entries should be captured: [note vs reference vs image]",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["brief", "atlas"] },
        sortIndex: 10,
      },
      {
        key: "section-plan-template",
        resourceType: "text",
        title: "Section Plan Template",
        description: "Plan the atlas's regions / sections before you fill them.",
        body: "Section: [label] — what goes here: [scope]\nSection: [label] — what goes here: [scope]\nSection: [label] — what goes here: [scope]\nUncategorized: entries still waiting for a home.\nTip: a section is just the Section label on an entry — name a few up front so the map reads clearly.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["sections", "plan"] },
        sortIndex: 20,
      },
      {
        key: "source-log-template",
        resourceType: "text",
        title: "Source Log Template",
        description: "Track where each reference came from.",
        body: "Entry: [title]\nSource: [where it came from]\nURL or file: [link / filename]\nAuthor / creator: [credit]\nDate captured: [date]\nRights / usage: [note]\nWhy it's here: [short note]",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["sources", "log", "template"] },
        sortIndex: 30,
      },
      {
        key: "credit-rights-checklist",
        resourceType: "text",
        title: "Credit & Rights Checklist",
        description: "Track credit and source use across the atlas.",
        body: "[ ] Every borrowed reference names its creator.\n[ ] Sources link back to their origin where possible.\n[ ] Usage / licensing is noted for anything reused.\n[ ] Nothing here is passed off as your own without credit.\n[ ] Sensitive or private material is set to the right visibility.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["credit", "rights", "checklist"] },
        sortIndex: 40,
      },
      {
        key: "first-entry-checklist",
        resourceType: "text",
        title: "First Entry Checklist",
        description: "Create your first complete atlas entry.",
        body: "1. Add a title and a short note.\n2. Give it a Section label so it charts a region.\n3. Attach a source (link, note, or file) from the cabinet.\n4. Add a couple of tags.\n5. Pin or feature it if it defines the atlas.\n6. Set its visibility.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["first-entry", "checklist"] },
        sortIndex: 50,
      },
      {
        key: "saved-import-notes",
        resourceType: "text",
        title: "Saved Import Notes",
        description: "How importing saved items into this atlas will work later.",
        body: "Importing your existing saved items / boards into this atlas is not available yet — it's planned for a later release. For now, log entries by hand and attach sources through the source cabinet. This note is a placeholder so you know the feature is coming, not missing by mistake.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["saved-import", "deferred"] },
        sortIndex: 60,
      },
      {
        key: "collection-method-note",
        resourceType: "text",
        title: "Collection Method Note",
        description: "A lightweight guide for collecting references consistently.",
        body: "Collect in one pass, sort in another. When something catches your eye, log it fast with a title and where it came from — don't stop to file it. Come back later to add a Section label, tags, and a note on why it matters. The atlas gets its shape from revisiting, not from getting every entry perfect the first time.",
        visibility: "owner_only",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["method", "guide"] },
        sortIndex: 70,
      },
    ],
  },

  // Discovery Loop Starter Kit (media_social / discovery_loop — "The Signal
  // Room"). A lightweight member-visible starter set that lands in the existing
  // Verse Library only (`verse.library`) — NO new resource scope, NO video type,
  // NO signed-URL/file bytes, NO copyrighted sample media. Three text guides plus
  // one placeholder guidance link (rora.example, like the Open Hours / Hearth
  // kits) give a new loop its posting guide, prompt ideas, a source-and-credit
  // checklist, and Signal Room community rules. Visibility is `members` (not
  // owner_only) so the guidance is visible to the people posting into the loop —
  // "no private resources by default" (parking3). The loop stays transparent: no
  // adaptive/personalization copy anywhere in the pack.
  {
    slug: "discovery-loop-starter-kit",
    version: "1.0.0",
    title: "Discovery Loop Starter Kit",
    description: "Starter materials for a Discovery Loop — a loop posting guide, prompt ideas, a source and credit checklist, and Signal Room rules.",
    status: "active",
    sourceType: "official",
    compatibleArchetypes: ["media_social"],
    compatibleRecipeKeys: ["discovery_loop"],
    tags: ["starter", "discovery", "prompts", "sources", "rules"],
    sortIndex: 80,
    createdByLabel: "Rora",
    items: [
      {
        key: "loop-posting-guide",
        resourceType: "text",
        title: "Loop posting guide",
        description: "How to post media, prompts, tags, and sources to the loop.",
        body: "Posting to the loop:\n1. Add media (image, video, or a captioned text post) — media or a caption is required.\n2. Write a short caption that says what it is.\n3. Add a few interest tags so members can browse the loop by tag.\n4. Tie the post to a prompt or drop label if it belongs to one.\n5. Credit your source in the source / credit field.\n6. Owners can Feature or Pin a post that should define the loop.",
        visibility: "members",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["discovery", "posting", "guide"] },
        sortIndex: 10,
      },
      {
        key: "prompt-ideas",
        resourceType: "text",
        title: "Prompt ideas",
        description: "A handful of reusable prompt and drop examples to seed the loop.",
        body: "Reusable prompts & drops:\n- Weekly drop: one piece of media that stuck with you this week.\n- Prompt: a color you can't stop noticing.\n- Prompt: something you made vs. something you found.\n- Drop: the source behind a piece you love (with credit).\n- Prompt: a texture, a sound, a place.\nRename these to fit your loop — a prompt is just the label members post into.",
        visibility: "members",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["prompts", "drops"] },
        sortIndex: 20,
      },
      {
        key: "source-credit-checklist",
        resourceType: "link",
        title: "Source and credit checklist",
        description: "A reminder to credit references and sources for everything you post.",
        url: "https://rora.example/discovery-loop/source-credit-checklist",
        visibility: "members",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["sources", "credit", "checklist"] },
        sortIndex: 30,
      },
      {
        key: "signal-room-rules",
        resourceType: "text",
        title: "Signal Room rules",
        description: "Community tone and safety guidance for the loop.",
        body: "Signal Room rules:\n- Post what you'd be glad to sign your name to.\n- Credit the source of anything you didn't make.\n- Keep it safe for work unless the loop is clearly marked otherwise.\n- No harassment, hate, or spam — report anything that doesn't belong.\n- The loop ranks on visible signals and tags only — nothing hidden, nothing reshuffled behind the scenes.",
        visibility: "members",
        placements: [{ intent: "verse.library" }],
        metadata: { tags: ["rules", "safety", "tone"] },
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
