RORA → OBSIDIAN VAULT BOOTSTRAP BRIEF — v2
Version: May 12, 2026
Audience: Codex (execution agent with repo access)
Authorial intent: This brief specifies a one-shot job. Walk the Rora monorepo, extract mechanical truth into structured markdown notes, embed editorial content verbatim from this brief, wire everything with Obsidian wikilinks, and emit two canvas JSON files. The result is a fully-populated Obsidian vault the founder opens immediately and lives inside.

This is execution, not thinking. The brief contains the editorial content, the structure, the layout math, the connection rules, and the verification criteria. Your job is pattern matching, file creation, and link wiring.


================================================================================
0. READ THIS FIRST
================================================================================

You are Codex. You have access to the Rora monorepo and to this brief. You have no need to consult the founder mid-execution. Every decision is either specified here or should be flagged in the completion report rather than invented.

This brief contains:
- The mechanical extraction specification (what to crawl, what to produce)
- The complete editorial content for every editorial note in the vault (sourced from the founder's verbatim writing)
- The vault folder structure
- The two canvas JSON specifications
- The wikilink and connection rules
- The verification criteria
- The completion report format

You will produce:
1. A folder tree at `Rora Vault/` matching Section 6
2. A set of generated markdown notes auto-extracted from the monorepo (Section 10)
3. A set of editorial markdown notes populated verbatim from Section 11
4. Two canvas files (Section 12)
5. A regenerable extraction script (Section 13)
6. A root README and per-folder READMEs
7. A completion report (Section 17)

Single rule above all others: do not invent editorial content. Editorial content is in Section 11. If Section 11 doesn't provide content for a note, the note is created as a STUB with a clear marker, not fabricated.


================================================================================
1. MISSION
================================================================================

Produce a complete Obsidian vault at `Rora Vault/` containing:

1. Mechanical layer (`00 Generated/`): auto-extracted markdown notes describing what currently exists in the Rora codebase — blocks, schemas, routes, recipes, components, migrations.

2. Editorial layer (multiple folders): hand-written notes populated from the verbatim content in Section 11 of this brief, describing strategy, ontology, modes, variants, primitives, gap lists, risks, life strategy.

3. Two Canvas files (`07 Canvases/`):
   - `Rora.canvas` — the full Rora platform map, with bridge nodes on the right edge connecting to Life Strategy
   - `Life Strategy.canvas` — the full life path (phases, plans A/B/C, forks, numbers, endgame), with bridge nodes on the left edge connecting to Rora

4. A re-runnable Node script (`99 Scripts/refresh-mechanical-layer.mjs`) that regenerates the mechanical layer from the current state of the monorepo.

5. A root README explaining how to use the vault and refresh it.

6. A completion report flagging stubs, ambiguities, and any broken wikilinks.

All notes must be linked via wikilinks. The graph view will auto-populate from these links and is not separately configured.


================================================================================
2. WHY THIS EXISTS — FOUNDER INTENT
================================================================================

Read this section carefully. It governs choices when the spec is ambiguous.

-------------------------------------------------------------------------------
2.1 THE PROBLEM BEING SOLVED
-------------------------------------------------------------------------------

Rora has matured into a platform with deep subsystems: Verse engine, recipe system, compiler/manifest, block registry, multiple recipes (Aesthetic Verse and Channel Hub), admin/support infrastructure, design customization layer. The founder is solo and has been holding the entire mental model in working memory across many Claude/Codex sessions.

That approach hit its limit. Not because Rora is in crisis — the opposite. Rora is too deep and interconnected to keep loaded in any single human's head. Every work session begins with expensive context reloading. Decisions get re-derived. Things get forgotten.

The vault is the external workspace that takes the cognitive load off the founder so they spend their thinking time on the actual hard problem (currently: Channel Hub v3A implementation), not on reconstructing what already exists.

-------------------------------------------------------------------------------
2.2 WHAT THE FOUNDER WILL DO WITH THE VAULT
-------------------------------------------------------------------------------

Two use cases, both supported by what you produce:

USE CASE A — Visual navigation (canvases, intentional, permanent):

The founder opens Obsidian's Canvas files as the primary daily-driver view:
- `Rora.canvas` to see the entire platform at a glance and navigate into any subsystem
- `Life Strategy.canvas` to zoom out and see the long-term arc, plans, and endgame

Canvases are the **permanent intentional artifacts**. They expand deliberately over time as Rora grows. The founder adds new variant cards, primitive cards, life nodes by hand after the bootstrap.

USE CASE B — Ambient connection-finding (graph view, automatic):

Obsidian's Graph View auto-populates from the wikilinks in notes. The founder glances at the Local Graph sidebar while reading individual notes to spot adjacent context. The graph is an ambient byproduct, not a design target. You do not optimize layouts for the graph view. You wire honest wikilinks and the graph appears.

-------------------------------------------------------------------------------
2.3 ONE VAULT, TWO CLUSTERS, TWO CANVASES
-------------------------------------------------------------------------------

This is a single Obsidian vault containing two thematic clusters:
- Rora (product, architecture, recipes, primitives, risks)
- Life Strategy (life mission, lab vision, plans A/B/C, phases, forks, numbers, endgame)

These clusters are **separate but connected**:
- Separate: each has its own folder hierarchy, its own canvas, its own internal wikilinks
- Connected: bridge notes ("Why Rora Matters To My Life Strategy", "Rora As Capital Engine", "Rora As Skill Compounding Engine", "Rora As Proof Of Ability") link from one cluster to the other

The bridge notes appear in **both canvases** — on the right edge of `Rora.canvas` and on the left edge of `Life Strategy.canvas` — so the founder can visually see from either canvas how Rora connects to the life arc.

Do NOT create a third "bridge canvas." The connection is visible from inside both canvases via the bridge nodes appearing in both.

-------------------------------------------------------------------------------
2.4 WHAT THE VAULT IS AND IS NOT FOR
-------------------------------------------------------------------------------

The vault IS:
- A current-truth map of what exists in Rora today
- A workspace for tracking implementation of Channel Hub v3A
- A repository of strategic decisions the founder has already made
- A visible connection between product work and the founder's life arc
- A handoff substrate: future Codex/Claude sessions can read from it instead of being re-briefed

The vault is NOT:
- A documentation site for external readers
- A marketing document
- A thinking aid for strategy that hasn't been done yet (the strategic thinking is already complete; your job is externalization, not strategy development)
- A comprehensive software documentation system (founder's working map, not a developer handbook)
- A perpetual project to maintain (one-shot bootstrap; ongoing maintenance is founder hand-editing + periodic mechanical-refresh script runs)

-------------------------------------------------------------------------------
2.5 THE BOOTSTRAP IS ONE-SHOT
-------------------------------------------------------------------------------

After your pass:
- The mechanical layer is regenerable via your script, run by the founder occasionally (weekly/monthly), not continuously
- The editorial layer is owned by the founder going forward; you do not return to re-author it
- The canvases are seeded by you and grown by the founder

Optimize for the founder being able to take ownership the moment your work is done.

-------------------------------------------------------------------------------
2.6 THE IMMEDIATE NEXT MOMENT
-------------------------------------------------------------------------------

The moment your work is done, the founder will:
1. Open the vault in Obsidian
2. Open `07 Canvases/Rora.canvas`
3. Navigate to Channel Hub v3A
4. Begin implementation work using the vault as their navigation surface

Everything you produce should support that moment.

-------------------------------------------------------------------------------
2.7 ANTI-GOALS
-------------------------------------------------------------------------------

Avoid these failure modes:

- **Procrastination shrine**: beautiful but useless vault. Empty placeholders, elaborate frontmatter, no real content. Counter: every note contains real content from Section 11 or honestly declares itself a stub.

- **Agent voice contamination**: editorial content rewritten in agent prose. Counter: verbatim lifting only from Section 11. No "polishing."

- **Graph optimization theater**: time spent making the graph view look impressive. Counter: graph is byproduct. Ignore as design target.

- **Over-comprehensive mechanical extraction**: dumping every codebase detail, drowning the founder. Counter: mechanical notes are reference. Surface key facts, link to file paths for deep-dive.

- **Subtle fabrication**: filling gaps with plausible-sounding inference. Counter: stub honestly. Flag in completion report.

- **Over-connection**: wiring every conceivable wikilink between every note. Counter: connections must represent real dependency, containment, usage, implementation, risk, or motivation. Meaningful density, not link spam.


================================================================================
3. WHAT OBSIDIAN IS (REFERENCE)
================================================================================

Obsidian is a markdown-based knowledge tool. Every "note" is a `.md` file in a folder. The application reads the folder and provides:

- A markdown editor
- Wikilink resolution: `[[Note Name]]` resolves to `Note Name.md` anywhere in the vault
- A graph view: auto-generated from wikilinks across all notes
- A canvas system: `.canvas` files are JSON documents specifying nodes and edges on an infinite whiteboard
- Backlinks: any note shows which other notes link to it
- Local Graph: per-note view of immediate connections

Technical facts:
- File extension for notes: `.md`
- File extension for canvases: `.canvas` (JSON content)
- Wikilink format: `[[Note Name]]`, `[[Note Name|Alias]]`, `[[Note Name#Section]]`
- Frontmatter format: YAML between `---` markers at top of file
- Nothing is compiled. Everything is plain text/JSON files on disk.
- The graph view is automatic and requires no configuration.

The vault is just a folder. Obsidian reads the folder.


================================================================================
4. THE TWO LAYERS
================================================================================

-------------------------------------------------------------------------------
MECHANICAL LAYER (`00 Generated/`)
-------------------------------------------------------------------------------

- Generated by you crawling the monorepo (Section 10)
- Regenerable: must be reproducible by re-running the extraction script
- Hand-edits are NOT preserved across regeneration
- Every file starts with a warning header
- Frontmatter includes `source: generated`

-------------------------------------------------------------------------------
EDITORIAL LAYER (`01 Strategy/`, `02 Recipes/`, `03 Primitives/`, `04 Decisions/`, `05 Risks/`, `06 Life Strategy/`)
-------------------------------------------------------------------------------

- Populated by you from Section 11 of this brief, verbatim
- Hand-editable going forward (founder will maintain it)
- Frontmatter includes `source: editorial`
- Stable: never regenerated by the script

-------------------------------------------------------------------------------
WHY SEPARATION MATTERS
-------------------------------------------------------------------------------

Six months from now, the founder must be able to look at any note and immediately know: is this claim machine-derived from current code (and possibly stale), or is it editorial truth they wrote and intend?

Enforced by:
- Folder structure
- Frontmatter `source:` field
- Warning headers on generated files
- The extraction script never touching editorial folders


================================================================================
5. RORA ONTOLOGY AND CONNECTION MODEL
================================================================================

This section gives you the semantic model of Rora so your wikilinks reflect real relationships, not guesses. Embed the relevant fragments into the editorial notes in Section 11 (the founder's content already references these concepts).

-------------------------------------------------------------------------------
5.1 CORE ONTOLOGY
-------------------------------------------------------------------------------

Rora = platform layer
Verse Engine = system that renders/operates Verses
Self-Verse = product path that lets users create their own Verse
Recipe System = library of social-world patterns
Recipe = configurable pattern for one kind of Verse
Mode = scale/operating model inside a recipe
Variant = specific use-case flavor inside a mode
Skin/Design Profile = visual identity and customization layer
Primitive = reusable capability used across recipes
Block = frontend/runtime unit rendered in a region
Region = layout slot in a Verse screen
Intent = frontend action signal handled by navigation/runtime
Behavior = rule/pattern in the generated Verse
Support System = moderation/help/admin layer attached to Verses
Owner Controls = tools for the Verse owner to operate the space
Member Experience = what normal users see and do

-------------------------------------------------------------------------------
5.2 CORE HIERARCHY
-------------------------------------------------------------------------------

```
Rora
└── Verse Engine
    ├── Runtime Renderer
    │   ├── Layouts
    │   ├── Regions
    │   ├── Blocks
    │   ├── Intents
    │   ├── Region Overrides
    │   └── Overlay Overrides
    │
    ├── Compiler / Manifest System
    │   ├── builder_config
    │   ├── recipe definition
    │   ├── allowed controls
    │   ├── compiled_payload
    │   ├── runtime theme/layout/media tokens
    │   └── payload_version
    │
    ├── Recipe System
    │   └── Archetype → Recipe → Mode → Variant → Skin
    │
    ├── Identity System
    │   ├── main account
    │   ├── Verse subaccount / profiledata
    │   ├── role badges
    │   ├── profile schema variants
    │   └── instance-scoped identity direction
    │
    ├── Social Object Systems
    │   ├── rooms
    │   ├── channels
    │   ├── messages
    │   ├── posts
    │   ├── comments
    │   ├── boards / future objects
    │   └── suggested objects
    │
    ├── Governance / Permission Systems
    │   ├── Verse owner
    │   ├── room steward
    │   ├── channel moderator
    │   ├── member
    │   ├── visitor/requester
    │   └── support/admin intervention
    │
    ├── Support / Moderation Systems
    │   ├── support attachment
    │   ├── support state visibility
    │   ├── activity overview
    │   ├── reports/appeals
    │   └── admin portal / owner control surfaces
    │
    └── Design System
        ├── Verse Design Profile
        ├── allowed design controls
        ├── theme tokens
        ├── layout tokens
        ├── media tokens
        ├── density
        ├── typography
        └── per-block safe consumption
```

-------------------------------------------------------------------------------
5.3 CONNECTION DIRECTION RULES
-------------------------------------------------------------------------------

When wiring wikilinks and canvas edges, follow these directional semantics:

- Rora → contains → Verse Engine, Recipe System, Admin/Support, Funding/Launch
- Verse Engine → enables → Self-Verse and Recipes
- Self-Verse → uses → Recipe System, Design Profile, Setup Checklist, Owner Controls
- Recipe → contains → Modes and Variants
- Mode → governs → operational scale and defaults
- Variant → preconfigures → mode for use case
- Primitive → reused-across → recipes/modes/variants
- Block → implements → a primitive or recipe surface
- Route/Table → backs → a primitive behavior
- Risk → threatens → a product layer
- Life Goal → motivates → Rora (but does not define implementation truth)
- Bridge Note → connects → Rora to Life Strategy

-------------------------------------------------------------------------------
5.4 CANVAS EDGE LABELS
-------------------------------------------------------------------------------

When generating canvas edges, use these relationship labels (set as the `label` field on each edge):

- contains
- uses
- depends on
- unlocks
- blocked by
- implements
- configures
- governs
- motivates
- grounds

Pick the most accurate label for each edge. Do not draw every conceivable edge; draw the meaningful ones. The canvas must remain readable.


================================================================================
6. VAULT STRUCTURE
================================================================================

Produce exactly this structure:

```
Rora Vault/
├── README.md
│
├── 00 Generated/
│   ├── _README.md
│   ├── monorepo-map.md
│   ├── block-registry.md
│   ├── database-schema.md
│   ├── route-map.md
│   ├── recipe-state.md
│   ├── migration-log.md
│   ├── component-map.md
│   ├── verse-instances.md
│   └── todos-and-fixmes.md
│
├── 01 Strategy/
│   ├── Rora Command Center.md
│   ├── Rora Current State.md
│   ├── Rora Ontology.md
│   ├── Rora System Hierarchy.md
│   ├── Channel Hub v3A Strategy.md
│   ├── Channel Hub Not Product Complete Until.md
│   ├── Channel Hub Operating Model.md
│   ├── Open Questions.md
│   └── Active Risks.md
│
├── 02 Recipes/
│   └── Channel Hub/
│       ├── Channel Hub Overview.md
│       ├── Channel Hub v2 Current State.md
│       ├── Channel Hub Connection Matrix.md
│       ├── Modes/
│       │   ├── Large Room Network.md
│       │   ├── Medium Managed Club.md
│       │   └── Small One Room World.md
│       └── Variants/
│           ├── Public Community Variant.md
│           ├── Private Club Variant.md
│           ├── Creator Fan Hub Variant.md
│           ├── Friend Group Variant.md
│           └── Study Project Group Variant.md
│
├── 03 Primitives/
│   ├── Recipe Blueprint.md
│   ├── Mode System.md
│   ├── Verse Design Profile.md
│   ├── Profile Schema.md
│   ├── Room Stewardship.md
│   ├── Permission Model.md
│   ├── Visibility Model.md
│   ├── Action Sheets.md
│   ├── Setup Checklist.md
│   ├── Suggested Objects.md
│   ├── Activity Overview.md
│   ├── Role Aware Empty States.md
│   └── Support State Visibility.md
│
├── 04 Decisions/
│   └── (initially empty; founder populates as decisions are made)
│
├── 05 Risks/
│   ├── Risk Rora Too Horizontal Too Early.md
│   ├── Risk Recipes Become One Offs.md
│   ├── Risk UX Lags Behind Architecture.md
│   └── Risk Context Loss Across Chats.md
│
├── 06 Life Strategy/
│   ├── Life Mission.md
│   ├── Lab Vision.md
│   ├── Reality Atlas.md
│   ├── Personal Operating System.md
│   ├── Skills To Acquire.md
│   ├── Plans/
│   │   ├── Plan A Main Line.md
│   │   ├── Plan B No Accelerator.md
│   │   └── Plan C Last Resort.md
│   ├── Phases/
│   │   ├── Phase 0 Foundation And Recipes.md
│   │   ├── Phase 1 YC Fall Window.md
│   │   ├── Phase 2 The Fork.md
│   │   └── Phase 3 Endgame Lab House.md
│   ├── Forks/
│   │   ├── Fork Funding Or Not.md
│   │   ├── Fork Burnout Or Not.md
│   │   └── Fork Sell Or Hold.md
│   ├── Numbers And Cost Model.md
│   ├── End Goal Lab House.md
│   ├── Bridges/
│   │   ├── Why Rora Matters To My Life Strategy.md
│   │   ├── Rora As Capital Engine.md
│   │   ├── Rora As Skill Compounding Engine.md
│   │   └── Rora As Proof Of Ability.md
│
├── 07 Canvases/
│   ├── Rora.canvas
│   └── Life Strategy.canvas
│
└── 99 Scripts/
    ├── refresh-mechanical-layer.mjs
    ├── package.json
    └── README.md
```

Rules:
- Use this exact folder naming including numeric prefixes (Obsidian sorts them)
- Use spaces in note filenames where shown
- Do NOT create empty notes not in this spec
- If Section 11 doesn't provide content for a listed note, create a stub (Section 7)


================================================================================
7. NOTE NAMING AND FRONTMATTER CONVENTIONS
================================================================================

-------------------------------------------------------------------------------
7.1 FILENAME RULES
-------------------------------------------------------------------------------

- Title Case for editorial notes: `Channel Hub Operating Model.md`
- lowercase-kebab for generated notes: `block-registry.md`
- Spaces allowed and preferred for editorial (cleaner wikilinks)
- No special characters except spaces, hyphens, standard letters/numbers
- Filename (without extension) matches wikilink target exactly

-------------------------------------------------------------------------------
7.2 GENERATED NOTE FRONTMATTER
-------------------------------------------------------------------------------

```
---
source: generated
generated_by: refresh-mechanical-layer.mjs
generated_at: <ISO timestamp>
do_not_hand_edit: true
---

> ⚠ This file is auto-generated by `99 Scripts/refresh-mechanical-layer.mjs`.
> Manual edits will be lost on next regeneration. To change what this file
> contains, change the script.

(content begins)
```

-------------------------------------------------------------------------------
7.3 EDITORIAL NOTE FRONTMATTER
-------------------------------------------------------------------------------

```
---
source: editorial
type: <note_type>
status: <status>
related:
  - [[Other Note A]]
  - [[Other Note B]]
---
```

`type` values:
- product, strategy, recipe, mode, variant, primitive, decision, risk, question, milestone, life_goal, life_phase, life_plan, life_fork, bridge, ontology

`status` values:
- stub (note exists but has no content yet)
- draft (founder writing)
- active (current truth, in use)
- archived (superseded but kept)
- blocked (waiting on something)

`related`: 3-7 closely-related wikilinks max. Do not stuff.

-------------------------------------------------------------------------------
7.4 STUB FORMAT
-------------------------------------------------------------------------------

If Section 11 does not provide content for a listed note, create:

```
---
source: editorial
type: <appropriate type>
status: stub
---

# <Note Name>

*Stub — content to be provided by founder. This note exists as a placeholder for wikilink targets.*

## Connection Map

### Parent
- [[Closest known parent note]]

### Used By / Children
- (none yet)
```

Stubs are honest. Fabricated content is not.


================================================================================
8. WIKILINK AND CONNECTION MAP CONVENTIONS
================================================================================

-------------------------------------------------------------------------------
8.1 WHERE TO ADD WIKILINKS
-------------------------------------------------------------------------------

1. Every generated note: link to editorial notes that reference it.
2. Every editorial note: link to generated notes that ground it in code.
3. Primitive notes: link to every recipe that uses them and every block in the registry that implements them.
4. Mode and variant notes: link to parent recipe and primitives they depend on.
5. Risk notes: link to product layers they affect.
6. Bridge notes: link to both Rora and Life Strategy notes.

-------------------------------------------------------------------------------
8.2 WHERE NOT TO ADD WIKILINKS
-------------------------------------------------------------------------------

- Inside code blocks (won't render anyway)
- As filler — every wikilink must mean something
- To notes that don't exist in the spec — don't invent targets

-------------------------------------------------------------------------------
8.3 CONNECTION MAP SECTION (REQUIRED ON ALL MAJOR EDITORIAL NOTES)
-------------------------------------------------------------------------------

Every editorial note in `01 Strategy/`, `02 Recipes/`, `03 Primitives/`, `05 Risks/`, and bridge notes in `06 Life Strategy/Bridges/` must end with a Connection Map section:

```
## Connection Map

### Parent
- [[Immediate parent concept]]

### Children
- [[Direct child concept A]]
- [[Direct child concept B]]

### Depends On
- [[Things needed for this to work]]

### Used By
- [[Concepts that use this]]

### Implements / Rendered By
- [[component-map]]
- [[route-map]]
- (etc., generated notes that ground this in code)

### Unlocks
- (what becomes easier/possible when this is done)

### Risks Reduced
- [[Risk note A]]
- [[Risk note B]]
```

Omit subsections that don't apply rather than leaving them empty. For example, a Primitive note may not have Children but always has Used By.


================================================================================
9. MECHANICAL EXTRACTION SPEC
================================================================================

You will produce nine generated notes by crawling the monorepo. Each has a strict schema.

General rules for all generated notes:
- Use the generated frontmatter (Section 7.2) and warning header
- Sort entries deterministically (alphabetical by primary key) for stable diffs
- Truncate aggressively — these are reference, not exhaustive dumps
- Add wikilinks to editorial notes that reference the entry, when known

-------------------------------------------------------------------------------
9.1 monorepo-map.md
-------------------------------------------------------------------------------

Walk top-level monorepo. Produce a tree with one-line descriptions per folder.

Sources: README.md, package.json description, or most-imported files. If unsure, write `Description not auto-derivable.` Do not invent.

Expected folders to characterize:
- `backend-logic/` — Node/Express backend, Verse compiler, route handlers, Supabase client
- `backend-logic/verseArch/templateCompiler/` — recipe template compiler
- `rora-frontend/` — React/Vite frontend, Verse renderer, blocks
- `aestheticBuilder/` — Aesthetic Verse tooling (if present)
- `rora-admin-portal/` — admin/support surfaces
- `rora-landing/` — landing/waitlist
- `rora-waitlist/` — waitlist app
- `embed-worker/` — embedding worker

Adjust based on what actually exists in the repo.

-------------------------------------------------------------------------------
9.2 block-registry.md
-------------------------------------------------------------------------------

Catalog every block in `blockPayload.js` (and related registry files).

Schema per block:

```
### blockName

- **File:** `path/to/file.js`
- **Props:** `prop1: type, prop2: type`
- **Used by:** [[Recipe Notes that reference it]]
- **Related primitive:** [[Primitive Note if applicable]]
- **One-line description:** what this block renders/does
```

Known blocks from Channel Hub v2 (link to relevant editorial notes):
- verseStrip, memberList, restrictedComposer, suggestedChannels, channel list block, setup drawer

Parse the registry file. Extract block names and prop shapes. Cross-reference recipes for "Used by".

-------------------------------------------------------------------------------
9.3 database-schema.md
-------------------------------------------------------------------------------

Catalog Supabase tables, columns, foreign keys, indexes, RLS policies.

Schema per table:

```
### table_name

- **Purpose:** (one line if derivable)
- **Columns:**
  - `id uuid PK`
  - `verse_id uuid FK -> verses(id)`
- **Indexes:** `idx_table_verse_id`
- **RLS:** `select: authenticated; insert: owner-only`
- **Referenced by code:** [[file paths]]
- **Referenced by recipes:** [[Channel Hub Overview]]
```

Known tables to expect (from Channel Hub v2):
- verses, verse_memberships, verse_invites, verse_chat_channels, verse_chat_channel_reads, verse_setup_tasks

Walk migration files chronologically. Track effective schema by applying each migration.

If a table exists in the live DB but not in repo migrations (founder noted Channel Hub v2 DDL drift), flag explicitly: `⚠ MIGRATION DRIFT: applied live but not in repo`.

-------------------------------------------------------------------------------
9.4 route-map.md
-------------------------------------------------------------------------------

Catalog every Express API route.

Schema per route:

```
### POST /api/verses/:verseId/channels

- **File:** `backend-logic/routes/channels.js`
- **Auth:** required (verse member)
- **Permissions:** verse owner or channel-create permission
- **Validates:** zod schema `createChannelSchema`
- **Side effects:** inserts into `verse_chat_channels`
- **Used by frontend:** [[component-map#ChannelCreateSheet]]
- **Primitive:** [[Action Sheets]] or [[Permission Model]]
```

-------------------------------------------------------------------------------
9.5 recipe-state.md
-------------------------------------------------------------------------------

Catalog every recipe currently defined.

Schema per recipe:

```
### channel_hub

- **Archetype:** chat_community
- **Status:** v2 substrate complete, v3A strategy in progress
- **Defined in:** `backend-logic/verseArch/templateCompiler/recipes/channel_hub.js`
- **Compiles to:** routes, regions, blocks per builder_config
- **Predefined verses using this recipe:** (list)
- **Editorial notes:** [[Channel Hub Overview]], [[Channel Hub v3A Strategy]]
```

-------------------------------------------------------------------------------
9.6 migration-log.md
-------------------------------------------------------------------------------

Chronological list of migrations.

Schema per entry:

```
### 2026-04-15 — add verse_chat_channels

- **File:** `supabase/migrations/20260415_channel_hub_v2.sql`
- **Changes:** creates `verse_chat_channels`, `verse_chat_channel_reads`, `verse_setup_tasks`; adds `channel_id` to messages
- **Recipe affected:** [[Channel Hub Overview]]
```

Flag drift entries: `⚠ DRIFT: live DB modified outside this migration set`.

-------------------------------------------------------------------------------
9.7 component-map.md
-------------------------------------------------------------------------------

High-level map of frontend components.

Schema per component:

```
### Verse.jsx

- **Path:** `rora-frontend/src/Verse.jsx`
- **Role:** payload-driven Verse renderer
- **Imports:** block registry, region system, layout modes
- **Used in:** main app routes
- **Editorial notes:** [[Channel Hub Operating Model]]
```

Cap at ~50 most-important components. Skip generic UI primitives. Prefer Verse.jsx, block registry consumers, top-level route components, admin panel.

-------------------------------------------------------------------------------
9.8 verse-instances.md
-------------------------------------------------------------------------------

List predefined Verse instances and their recipe attachment.

Schema:

```
### aesthetic

- **Recipe:** aesthetic_verse
- **Predefined:** true
- **Status:** mature, proven
- **Editorial:** (if exists)
```

Sources: query `verses` table seed data / migration inserts. Identify predefined verses by `is_predefined = true`.

-------------------------------------------------------------------------------
9.9 todos-and-fixmes.md
-------------------------------------------------------------------------------

Grep for TODO, FIXME, XXX, HACK.

Schema:

```
### TODO: wire setup-task server endpoint

- **File:** `backend-logic/routes/setup.js:42`
- **Context:** (one line)
- **Likely related to:** [[Channel Hub v2 Current State]]
```

Cap at 100 entries. If more exist, dump rest to a separate file and note the count.

-------------------------------------------------------------------------------
9.10 _README.md (inside 00 Generated/)
-------------------------------------------------------------------------------

Explains what the generated folder is, when last refreshed, how to refresh, and the rule that hand-edits don't survive regeneration.


================================================================================
10. EDITORIAL CONTENT
================================================================================

All editorial content for editorial notes is provided below. Use it verbatim. Where a note is not covered, create a stub.

After populating each editorial note's body content, append the Connection Map section per Section 8.3. The Connection Map links provided per note are authoritative — use them.

-------------------------------------------------------------------------------
10.1 [ Rora Command Center.md ]
-------------------------------------------------------------------------------

```
# Rora Command Center

## Current Strategic State

Rora is an advanced modular social platform foundation, not yet a polished market-ready product.

Current milestone:
[[Channel Hub v3A Strategy]]

## Core Thesis

Users should not have to live inside someone else's rigid internet world. They should be able to create their own social domain in minutes: shaped around their niche, governed by their rules, visually distinct, behaviorally distinct, powered by Rora's shared infrastructure, ready to use without coding, capable of growing from tiny private spaces to larger communities.

Rora maintains the infrastructure. The Verse owner runs the domain.

See [[Rora Current State]] and [[Rora Ontology]].

## Product Layers

- [[Rora Current State]]
- [[Rora Ontology]]
- [[Rora System Hierarchy]]
- [[Channel Hub Overview]]
- [[Channel Hub v3A Strategy]]
- [[Channel Hub Operating Model]]
- [[Channel Hub Not Product Complete Until]]

## Global Primitives

- [[Recipe Blueprint]]
- [[Mode System]]
- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Room Stewardship]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Activity Overview]]
- [[Role Aware Empty States]]
- [[Support State Visibility]]

## Active Recipe

[[Channel Hub Overview]]

## Current Priority

Do not move to the next recipe yet.

Focus:
1. [[Channel Hub v3A Strategy]]
2. [[Channel Hub Operating Model]]
3. [[Room Stewardship]]
4. [[Verse Design Profile]]
5. [[Action Sheets]]
6. [[Profile Schema]]
7. [[Activity Overview]]
8. [[Channel Hub Not Product Complete Until]]

## Active Risks

- [[Risk Rora Too Horizontal Too Early]]
- [[Risk Recipes Become One Offs]]
- [[Risk UX Lags Behind Architecture]]
- [[Risk Context Loss Across Chats]]

## Open Questions

See [[Open Questions]].

## Life Bridge

- [[Why Rora Matters To My Life Strategy]]
- [[Rora As Capital Engine]]
- [[Rora As Skill Compounding Engine]]
- [[Rora As Proof Of Ability]]

## Connection Map

### Children
- [[Rora Current State]]
- [[Rora Ontology]]
- [[Channel Hub Overview]]

### Depends On
- [[Rora Ontology]]
- [[Rora System Hierarchy]]

### Risks Reduced
- [[Risk Context Loss Across Chats]]
```

-------------------------------------------------------------------------------
10.2 [ Rora Current State.md ]
-------------------------------------------------------------------------------

```
# Rora Current State

## What Rora Is

Rora is a modular social platform whose main product is not a single community. Rora's product is the ability to create Verses.

A Verse is not just a group, chatroom, subreddit, Discord server, profile page, theme, or template. A Verse is a generated social domain with its own structure, layout, blocks, identity model, permissions, support systems, behavior patterns, design profile, governance model, activity model, social object model, owner controls, and member experience.

The important distinction: a normal social platform gives users a fixed container. Rora gives users a generated social world/domain that can behave differently depending on its recipe, mode, variant, and configuration.

For the full ontology, see [[Rora Ontology]] and [[Rora System Hierarchy]].

## Maturity Snapshot (May 12, 2026)

- Core platform / architecture: 65–75%
- Self-Verse engine concept: 60–70%
- Recipe system maturity: 25–35%
- User-facing polish: 25–40%
- Go-to-market readiness: 15–25%

The system is real, but uneven. The next phase must convert architectural power into user-facing coherence.

## Major Built / Proven Areas

- React/Vite frontend
- Node/Express backend
- Supabase/Postgres database
- Supabase Storage media migration
- auth/session handling
- production deployment path through Railway/Vercel/Supabase
- payload-driven Verse renderer
- region/block/layout system
- overlay/region override system
- Aesthetic Verse proof area
- feed/search/discovery direction
- CLIP/OpenCLIP embedding pipeline
- private messages
- chatrooms
- user search/profile overlay/follow system
- activity notification system
- admin/support surfaces
- self-Verse architecture
- compiler/manifest/recipe direction
- Channel Hub v2 substrate

For code-level grounding see [[block-registry]], [[database-schema]], [[route-map]], [[recipe-state]], [[component-map]].

## Current Strategic Bottleneck

Rora can technically produce a Verse, but the generated Verse does not yet feel product-grade enough.

The next product proof should be: one generated Verse that feels immediately understandable, usable, alive, beautiful, and clearly different from Discord/Reddit.

Current active focus: [[Channel Hub v3A Strategy]].

Do NOT move to the next recipe yet. Channel Hub v2 improved substrate/layout but is not product complete. Treat it as foundation, not finish line.

## Connection Map

### Parent
- [[Rora Command Center]]

### Children
- [[Rora Ontology]]
- [[Rora System Hierarchy]]
- [[Channel Hub Overview]]

### Grounded By
- [[block-registry]]
- [[database-schema]]
- [[route-map]]
- [[recipe-state]]
- [[component-map]]
- [[monorepo-map]]
- [[migration-log]]

### Used By
- [[Why Rora Matters To My Life Strategy]]
- [[Rora As Proof Of Ability]]
```

-------------------------------------------------------------------------------
10.3 [ Rora Ontology.md ]
-------------------------------------------------------------------------------

```
# Rora Ontology

This note defines Rora's core concepts and how they relate. It is the semantic dictionary for the rest of the vault.

## Rora

Rora is the platform that owns the shared infrastructure: accounts, hosting, authentication, database, media storage, moderation/support, admin portal, Verse creation system, recipe library, shared runtime/renderer, cross-Verse account structure.

Rora's relationship to a Verse: Rora maintains infrastructure and safety systems. The Verse owner controls the social domain within the bounds Rora allows.

## Verse

A Verse is a generated social domain. It has an owner, members, recipe, compiled payload, layout, regions, blocks, behaviors, identity model, support attachment, design profile, governance/permission model, activity model.

A Verse is the user-facing unit of ownership.

Examples: Aesthetic Verse, Channel Hub / Room Network Verse, future generated Verses from other recipes.

## Verse Engine

The Verse Engine is the runtime + compiler architecture that makes Verses possible. It includes payload-driven rendering, block registry, layout system, region rendering, regionOverride, overlayOverride, intent-based navigation, compiler/manifest system, support attachment, behavior catalog, recipe compilation, payload versioning, instance rows.

## Self-Verse

Self-Verse is the product path where users create their own Verse. It is not merely "create a server." It is "generate a social domain from a recipe and configuration."

Self-Verse uses: recipe selection, mode/variant selection, builder_config, owner choices, allowed controls, compiler, manifest, compiled_payload, support attachment, identity/profile schema, design profile, setup checklist, owner/admin controls.

Current state: architecture is significantly advanced but generated UX still needs polish and coherence.

## Archetype

An archetype is a broad category of social product. Example: chat_community. Future archetypes might include forum_discussion, collection_gallery, creator_hub, marketplace/community hybrid, project/workgroup, learning/community, event/community.

An archetype contains recipes.

## Recipe

A recipe is a reusable blueprint for a kind of Verse. A recipe defines core promise, layout model, social object model, default blocks, allowed modes, allowed variants, allowed design controls, permission model defaults, identity/profile schema defaults, support systems, setup tasks, suggested starter objects, owner controls, QA gates.

Current serious recipe: channel_hub under archetype chat_community.

A recipe is not a UI skin. A recipe is a product behavior pattern.

## Mode

A mode is an operational scale/version inside a recipe. For Channel Hub: Large Room Network, Medium Managed Club, Small One Room World.

A mode answers: How big is this Verse supposed to be? Who can create spaces? How many rooms/channels are expected? How much owner oversight is needed? How complex should navigation be? How strong should onboarding be? How visible should activity monitoring be? How much control should members have?

A mode is not a visual theme. It is an operating model.

## Variant

A variant is a use-case flavor inside a mode. Variants preconfigure modes for specific use cases. Variants are not random themes.

Channel Hub variants include Public Community Variant, Private Club Variant, Creator Fan Hub Variant, Friend Group Variant, Study Project Group Variant.

## Skin / Design Profile

The visual identity and customization layer. See [[Verse Design Profile]].

## Primitive

A primitive is a reusable capability used across recipes. Primitives are platform-level systems, not recipe-specific code.

Primitive layers:
1. Concept layer: what problem it solves
2. Data layer: what it stores
3. Runtime layer: how it behaves
4. UI layer: what users see
5. Control layer: who can configure it
6. Recipe binding layer: how recipes opt into it
7. QA layer: how to prove it works

Example: Action Sheets is a primitive because many recipes need create/edit/invite/settings sheets. Verse Design Profile is a primitive because every recipe needs safe customization. Visibility Model is a primitive because many social objects need public/private/request/hidden/archive states.

## Block

A block is a runtime/frontend unit rendered by the Verse renderer. A block can represent a rail, list, feed, chat, composer, profile card, setup drawer, member list, suggested object list, support panel, empty state, overlay.

Blocks belong to layouts, regions, recipes, primitives.

Blocks are implementation artifacts. Primitives are reusable conceptual/product capabilities. A primitive may use several blocks.

## Region

A region is a layout slot in a Verse screen. Examples: topbar, left rail, center, right rail, overlay, drawer.

Regions matter because Rora is payload-driven: recipe/compiler chooses which blocks land in which regions.

## Intent

An intent is a frontend action signal emitted by a block and handled by VerseNav/navigation/runtime logic. Examples: SELECT_CHANNEL, OPEN_POST_MODAL, CLOSE_OVERLAY, SET_FEED_SEED, FOCUS_AESTHETIC, OPEN_DMS, CREATE_ROOM (future), OPEN_INVITE_SHEET (future), OPEN_CHANNEL_SETTINGS (future).

Intents connect UI actions to navigation, overlays, state updates, and backend-triggering flows.

## Behavior

A behavior is a rule/pattern in the generated Verse. Examples: members can create rooms; only stewards can create channels; public rooms are discoverable; invite-only rooms require invite flow; owner can archive a room; slow mode limits posting frequency; read receipts update unread markers; setup tasks complete when required actions occur; support state appears for owner/admin; role-aware empty state changes based on user role.

Behaviors should be recipe-configurable but powered by primitives.

## Support System

Support systems are Rora's moderation/help/admin layers attached to Verses. May include moderation state, reports/appeals, support queue, owner-visible support status, admin portal connection, platform-level intervention, safety enforcement.

Rora maintains the infrastructure and safety boundary, but the Verse owner runs the domain within allowed boundaries.

## Connection Map

### Children
- [[Rora System Hierarchy]]
- [[Recipe Blueprint]]
- [[Mode System]]

### Used By
- [[Rora Command Center]]
- [[Rora Current State]]
- [[Channel Hub Overview]]
- (every editorial note that uses these terms)
```

-------------------------------------------------------------------------------
10.4 [ Rora System Hierarchy.md ]
-------------------------------------------------------------------------------

```
# Rora System Hierarchy

The full hierarchical structure of Rora.

```
Rora
└── Verse Engine
    ├── Runtime Renderer
    │   ├── Layouts
    │   ├── Regions
    │   ├── Blocks
    │   ├── Intents
    │   ├── Region Overrides
    │   └── Overlay Overrides
    │
    ├── Compiler / Manifest System
    │   ├── builder_config
    │   ├── recipe definition
    │   ├── allowed controls
    │   ├── compiled_payload
    │   ├── runtime theme/layout/media tokens
    │   └── payload_version
    │
    ├── Recipe System
    │   └── Archetype → Recipe → Mode → Variant → Skin
    │
    ├── Identity System
    │   ├── main account
    │   ├── Verse subaccount / profiledata
    │   ├── role badges
    │   ├── profile schema variants
    │   └── instance-scoped identity direction
    │
    ├── Social Object Systems
    │   ├── rooms
    │   ├── channels
    │   ├── messages
    │   ├── posts
    │   ├── comments
    │   ├── boards / future objects
    │   └── suggested objects
    │
    ├── Governance / Permission Systems
    │   ├── Verse owner
    │   ├── room steward
    │   ├── channel moderator
    │   ├── member
    │   ├── visitor/requester
    │   └── support/admin intervention
    │
    ├── Support / Moderation Systems
    │   ├── support attachment
    │   ├── support state visibility
    │   ├── activity overview
    │   ├── reports/appeals
    │   └── admin portal / owner control surfaces
    │
    └── Design System
        ├── Verse Design Profile
        ├── allowed design controls
        ├── theme tokens
        ├── layout tokens
        ├── media tokens
        ├── density
        ├── typography
        └── per-block safe consumption
```

For semantic definitions of each element, see [[Rora Ontology]].

## Connection Map

### Parent
- [[Rora Ontology]]

### Used By
- [[Rora Command Center]]
- [[Channel Hub Overview]]
```

-------------------------------------------------------------------------------
10.5 [ Channel Hub Overview.md ]
-------------------------------------------------------------------------------

```
# Channel Hub Overview

## Core Promise

A Verse recipe for creating a room-based community where rooms are separate but connected under one Verse identity.

## Core Model

Verse → Room → Channel → Message

Plain-language product: a Channel Hub Verse creates a room-based social world where multiple conversation spaces can exist under one Verse identity.

Rooms are separate but connected. They are not independent Discord servers by default.

Metaphor:
- Verse = world / constitution / shared identity / support boundary
- Room = district / lounge / club / table inside the world
- Channel = conversation stream inside the room
- Message = activity

## Why This Recipe Matters

Channel Hub is the first serious self-Verse recipe. It is not only a chat/community feature. It is the proving ground for the reusable primitives that future recipes need.

Channel Hub exposes the hard questions: What is a Verse owner allowed to control? What is a room? Who owns a room? Can members create rooms? Can rooms be public, private, request-based, hidden, or archived? How does the Verse owner monitor all rooms? How does the room steward operate without becoming a separate server owner? How does support/moderation attach to a generated Verse? How does design customization work safely? How does profile identity vary by recipe? How do onboarding/setup tasks become reusable? How do suggested objects work? How do action sheets become reusable? How does the same recipe scale from tiny room to large network?

If Channel Hub solves these cleanly, Rora gets reusable primitives for future recipes. If Channel Hub remains a one-off, future recipes become harder and Rora turns into a pile of bespoke template hacks.

Channel Hub is both a recipe AND a primitive-extraction lab.

## Current State

See [[Channel Hub v2 Current State]] for what shipped.
See [[Channel Hub Not Product Complete Until]] for the gap list.
See [[Channel Hub v3A Strategy]] for the next milestone.
See [[Channel Hub Operating Model]] for roles and control matrix.
See [[Channel Hub Connection Matrix]] for full dependency map.

## Modes

- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]

## Variants

- [[Public Community Variant]]
- [[Private Club Variant]]
- [[Creator Fan Hub Variant]]
- [[Friend Group Variant]]
- [[Study Project Group Variant]]

## Required Primitives

- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Room Stewardship]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Activity Overview]]
- [[Role Aware Empty States]]
- [[Support State Visibility]]

## Connection Map

### Parent
- [[Rora Current State]]

### Children
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- [[Public Community Variant]]
- [[Private Club Variant]]
- [[Creator Fan Hub Variant]]
- [[Friend Group Variant]]
- [[Study Project Group Variant]]

### Depends On
- [[Rora Ontology]]
- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Room Stewardship]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Activity Overview]]
- [[Role Aware Empty States]]

### Grounded By
- [[recipe-state]]
- [[block-registry]]
- [[route-map]]
- [[database-schema]]
- [[component-map]]

### Unlocks
- first product-grade generated Verse
- reusable primitive extraction
- future recipe acceleration

### Risks Reduced
- [[Risk Rora Too Horizontal Too Early]]
- [[Risk Recipes Become One Offs]]
- [[Risk UX Lags Behind Architecture]]
```

-------------------------------------------------------------------------------
10.6 [ Channel Hub v2 Current State.md ]
-------------------------------------------------------------------------------

```
# Channel Hub v2 Current State

## What v2 Added

Channel Hub v2 added real substrate:

- verse_chat_channels table
- channel_id message scoping
- verse_chat_channel_reads
- verse_setup_tasks
- first-class channel APIs
- read/write policy enforcement
- SELECT_CHANNEL intent
- dedicated blocks:
  - verseStrip
  - memberList
  - restrictedComposer
  - suggestedChannels
  - rewritten chatroom rail
  - channel list
  - empty/setup/drawer blocks
- tokenized verse-channel-hub.css
- themeTokens
- navigationModel
- supportState
- firstRunTasks
- Playwright tests

## v2 Status Claim vs Truth

The v2 report claimed: "COMPLETE / READY FOR USER MANUAL RETEST"

Manual testing showed that claim was too optimistic. The core layout and substrate improved, but many controls were still incomplete or only intent surfaces.

## Current Truth

Channel Hub v2 is not finished. It should be treated as "core layout/substrate improved enough to build on," not as a product-complete recipe.

See [[Channel Hub Not Product Complete Until]] for the gap list.
See [[Channel Hub v3A Strategy]] for the next milestone direction.

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Children
- [[Channel Hub Not Product Complete Until]]
- [[Channel Hub v3A Strategy]]

### Grounded By
- [[block-registry]]
- [[database-schema]]
- [[migration-log]]
- [[route-map]]
- [[component-map]]
```

-------------------------------------------------------------------------------
10.7 [ Channel Hub Not Product Complete Until.md ]
-------------------------------------------------------------------------------

```
# Channel Hub Not Product Complete Until

This note tracks the explicit gap list. Channel Hub v2 is not product complete until everything below is addressed.

## Missing or Incomplete

- invite sheet UI
- channel create/edit sheets
- chatroom/room create/edit sheets
- suggested-channel accept reducer wiring
- setup-task server wiring
- channel-read UI
- unread/read markers
- channel archive/delete
- real support-state plumbing
- native tablet tabs
- pinned/rules strip
- slow-mode UI
- live-backend integration tests
- migration file drift because v2 DDL was applied live but not kept in repo migrations
- clearer room operating model
- owner/steward/member control clarity
- design personalization
- profile/subaccount model for this recipe

## Primitive Dependencies for Closing Gaps

Most of these gaps are not individual features. They are primitive failures.

- Invite sheets, channel create/edit sheets, chatroom create/edit sheets → [[Action Sheets]]
- Suggested-channel accept → [[Suggested Objects]] + [[Action Sheets]]
- Setup-task server wiring → [[Setup Checklist]]
- Channel-read/unread markers → [[Activity Overview]]
- Support-state plumbing → [[Support State Visibility]]
- Owner/steward/member clarity → [[Permission Model]] + [[Room Stewardship]] + [[Channel Hub Operating Model]]
- Design personalization → [[Verse Design Profile]]
- Profile/subaccount model → [[Profile Schema]]
- Room operating model → [[Channel Hub Operating Model]]

## Connection Map

### Parent
- [[Channel Hub v2 Current State]]

### Blocked By
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Activity Overview]]
- [[Support State Visibility]]
- [[Permission Model]]
- [[Room Stewardship]]
- [[Verse Design Profile]]
- [[Profile Schema]]

### Risks Increased If Ignored
- [[Risk UX Lags Behind Architecture]]
- [[Risk Recipes Become One Offs]]
```

-------------------------------------------------------------------------------
10.8 [ Channel Hub v3A Strategy.md ]
-------------------------------------------------------------------------------

```
# Channel Hub v3A Strategy

## The Milestone

Channel Hub v3A is NOT random patches. It is NOT moving to another recipe. It is NOT only polish.

Channel Hub v3A is:

Operating Model + Primitive Extraction + Design/Mode Specs

## Why This Milestone Is The Right Next Move

Channel Hub needs a clearer operating model. The system must define:
- how rooms work
- how rooms relate to the Verse
- how room owners/stewards operate
- how Verse owners govern the whole network
- how channels are created/managed
- how members join/request/invite/post/read
- how activity spreads through the Verse
- how support/moderation surfaces attach
- how design personalization works
- how profile/subaccount shape changes per recipe
- which primitives become reusable for future recipes

## What Channel Hub v3A Must Produce

1. Operating mode strategy
2. Large/medium/small mode definitions (see [[Large Room Network]], [[Medium Managed Club]], [[Small One Room World]])
3. Variant definitions (see variant notes)
4. Control/ownership matrix (see [[Channel Hub Operating Model]])
5. Room stewardship model (see [[Room Stewardship]])
6. Verse design profile model (see [[Verse Design Profile]])
7. Subaccount/profile schema model (see [[Profile Schema]])
8. Primitive extraction list (see [[Channel Hub Connection Matrix]])
9. Claude Design context packets (future)
10. Claude Code implementation context packets (future)
11. QA gates and manual retest criteria

## Hard Questions v3A Must Answer

- What are the room types?
- Who can create rooms?
- Who owns rooms?
- Can a room steward invite users?
- Can a steward create channels?
- What can the Verse owner override?
- How does the owner monitor activity?
- What role does Rora support/admin play?
- What modes exist?
- What variants exist?
- What reusable primitives must be extracted?
- What design/profile options exist?
- What does product complete mean?

## What This Strategy Is NOT

- A list of random fixes for v2 gaps (see [[Channel Hub Not Product Complete Until]] instead)
- A jump to the next recipe — do not move on
- A UI redesign — the operating model precedes UI

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Depends On
- [[Channel Hub v2 Current State]]
- [[Channel Hub Operating Model]]
- [[Channel Hub Not Product Complete Until]]
- [[Recipe Blueprint]]
- [[Mode System]]

### Used By
- [[Rora Command Center]]
- [[Channel Hub Connection Matrix]]

### Unlocks
- first product-grade generated Verse
- primitive extraction for future recipes

### Risks Reduced
- [[Risk Rora Too Horizontal Too Early]]
- [[Risk Recipes Become One Offs]]
- [[Risk UX Lags Behind Architecture]]
```

-------------------------------------------------------------------------------
10.9 [ Channel Hub Operating Model.md ]
-------------------------------------------------------------------------------

```
# Channel Hub Operating Model

## Roles

### 1. Verse Owner

The highest local authority inside the Verse.

Controls:
- global rules
- global design limits
- room creation permissions
- support/moderation attachment
- activity overview
- featured rooms
- archived rooms
- global announcements/rules/main channels
- intervention rights
- room approval policies
- visibility defaults
- member permissions within allowed platform bounds

### 2. Room Steward / Room Owner

A delegated operator for a room.

Controls, if allowed by Verse owner:
- room name
- topic
- glyph
- banner
- room-level rules
- channel creation inside room
- channel ordering
- invites/request approval
- room-level moderation
- pinned room info

A room steward is not the owner of a separate server. They operate inside the Verse constitution.

### 3. Channel Moderator

A narrower role for channel-level management.

Controls, if allowed:
- pins
- rules strip
- message moderation
- slow mode
- channel settings
- channel archival request or limited archive

### 4. Member

Normal participant.

Can:
- read/join/post depending on visibility/permissions
- request access
- create rooms if policy allows
- create channels if role allows
- invite users if policy allows

### 5. Visitor / Requester

Not yet a member, or not yet granted access to a specific room.

Can:
- view public surfaces
- request to join
- accept invite
- see limited preview if allowed

### 6. Rora Admin / Platform Support

Platform-level safety/infrastructure layer.

Can:
- intervene for safety/support
- enforce platform policy
- attach support state
- resolve abuse/appeal flows
- maintain infrastructure

## Control Matrix Columns

The roles above map to allowed actions across the following matrix columns:

- create room
- edit room
- archive room
- delete room
- feature room
- create channel
- edit channel
- archive channel
- pin messages
- moderate messages
- configure design
- invite users
- approve requests
- assign room steward
- view activity overview
- escalate support
- override local settings

Default values per role × action vary by mode (see [[Large Room Network]], [[Medium Managed Club]], [[Small One Room World]]).

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Depends On
- [[Permission Model]]
- [[Room Stewardship]]
- [[Visibility Model]]

### Used By
- [[Channel Hub v3A Strategy]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- (every variant)

### Grounded By
- [[route-map]]
- [[database-schema]]
```

-------------------------------------------------------------------------------
10.10 MODE NOTES
-------------------------------------------------------------------------------

[ Large Room Network.md ]

```
# Large Room Network

## Purpose

A many-room Verse where multiple semi-independent rooms can exist under one Verse identity.

## Best For

- large niche communities
- public networks
- creator ecosystems with multiple sub-spaces
- interest communities with many subtopics
- large communities where members may start rooms

## Expected Structure

- global/main room or global channels
- many public/request/invite rooms
- discoverable room list
- active room highlights
- member-created rooms possible
- room stewards important
- owner activity overview critical
- moderation/support visibility critical

## Default Behaviors

- room creation may be open, request-based, or owner-approved
- rooms can have stewards
- Verse owner can intervene globally
- public rooms appear in discovery
- inactive/stale rooms may be archived
- global announcements/rules remain above rooms

## Owner Experience

Owner runs a network-scale operation. Needs control tower visibility (Activity Overview), the ability to delegate (Room Stewardship), and clean intervention paths.

## Member Experience

Members navigate among many rooms, may start their own (if permitted), join via invite/request, and contribute across the network.

## Supported Variants

- [[Public Community Variant]]
- [[Creator Fan Hub Variant]]

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Children
- [[Public Community Variant]]
- [[Creator Fan Hub Variant]]

### Depends On
- [[Room Stewardship]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Activity Overview]]
- [[Action Sheets]]
- [[Suggested Objects]]
- [[Setup Checklist]]
- [[Support State Visibility]]
- [[Role Aware Empty States]]

### Risks Reduced
- [[Risk Recipes Become One Offs]]
```

[ Medium Managed Club.md ]

```
# Medium Managed Club

## Purpose

A curated community with limited, purposeful rooms.

## Best For

- private clubs
- creator member communities
- study/project groups
- focused interest clubs
- organizations with controlled participation

## Expected Structure

- limited rooms
- owner/mod-approved creation
- stronger onboarding
- purposeful channels
- room list is curated, not chaotic
- invite/request flow matters

## Default Behaviors

- owner or mods approve room creation
- stewards may run rooms
- member creation is limited
- visibility often members-only or request-to-join
- setup checklist guides owner to create meaningful starter rooms/channels

## Owner Experience

Owner is the architect and gatekeeper. Approves rooms, sets onboarding, curates structure.

## Member Experience

Members enter a curated environment. Limited but purposeful options. Stronger sense of belonging.

## Supported Variants

- [[Private Club Variant]]
- [[Study Project Group Variant]]
- [[Creator Fan Hub Variant]]

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Children
- [[Private Club Variant]]
- [[Study Project Group Variant]]
- [[Creator Fan Hub Variant]]

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Profile Schema]]
- [[Role Aware Empty States]]
- [[Activity Overview]]
```

[ Small One Room World.md ]

```
# Small One Room World

## Purpose

A small Verse where the whole experience may be one main room with lightweight channels/tabs.

## Best For

- friend groups
- private lounges
- small creator circles
- tiny intentional communities
- small invite-only spaces

## Expected Structure

- one primary room
- channels feel more like tabs
- member list matters more
- design personalization matters more
- room creation may be disabled entirely
- can cap/seal membership

## Default Behaviors

- one room created by default
- owner may control all channels
- members join through invite/request
- room steward may not be necessary
- UI should be simple and intimate
- activity overview is lighter

## Owner Experience

Owner is host. Minimal admin overhead. Design and identity matter heavily because the space is intimate.

## Member Experience

Members feel like guests in a home, not citizens of a network.

## Supported Variants

- [[Friend Group Variant]]
- Private Lounge (future variant)
- Tiny Creator Circle (future variant)

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Children
- [[Friend Group Variant]]

### Depends On
- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Role Aware Empty States]]
- [[Setup Checklist]]
```

-------------------------------------------------------------------------------
10.11 VARIANT NOTES
-------------------------------------------------------------------------------

[ Public Community Variant.md ]

```
# Public Community Variant

Parent mode: [[Large Room Network]]

## Promise

An open, discoverable community where anyone can join and find their corner.

## Defaults

- public visibility on Verse
- mix of public rooms and request-to-join rooms
- room stewards allowed
- discovery surfaces enabled
- member room creation may be allowed under policy
- moderation visibility critical

## Primitive Dependencies

- [[Permission Model]]
- [[Visibility Model]]
- [[Room Stewardship]]
- [[Activity Overview]]
- [[Action Sheets]]
- [[Suggested Objects]]
- [[Role Aware Empty States]]

## Connection Map

### Parent
- [[Large Room Network]]

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Room Stewardship]]
- [[Activity Overview]]
- [[Action Sheets]]
- [[Suggested Objects]]
```

[ Private Club Variant.md ]

```
# Private Club Variant

Parent mode: [[Medium Managed Club]]

## Promise

A curated invite-only or request-based community for members who share a common purpose.

## Defaults

- members-only or invite-only Verse visibility
- limited curated rooms
- owner/mod-approved room creation
- stronger onboarding setup
- moderate Profile Schema
- design profile signals identity

## Primitive Dependencies

- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Profile Schema]]
- [[Verse Design Profile]]

## Connection Map

### Parent
- [[Medium Managed Club]]

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Profile Schema]]
- [[Verse Design Profile]]
```

[ Creator Fan Hub Variant.md ]

```
# Creator Fan Hub Variant

Parent mode: [[Large Room Network]] or [[Medium Managed Club]]

## Promise

A creator-owned community with mixed public/member-only spaces, where the creator's identity defines the Verse.

## Defaults

- strong creator identity surfaces (banner, palette, design profile)
- mix of public/member rooms
- announcement/main channels prioritized
- invite/share flows
- activity overview for owner
- possible public + member-only split

## Primitive Dependencies

- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Activity Overview]]
- [[Visibility Model]]
- [[Suggested Objects]]
- [[Action Sheets]]
- [[Setup Checklist]]

## Connection Map

### Parent
- [[Large Room Network]]
- [[Medium Managed Club]]

### Depends On
- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Activity Overview]]
- [[Visibility Model]]
- [[Suggested Objects]]
- [[Action Sheets]]
- [[Setup Checklist]]
```

[ Friend Group Variant.md ]

```
# Friend Group Variant

Parent mode: [[Small One Room World]]

## Promise

A small private social space for a tight group.

## Defaults

- one main room
- few lightweight channels/tabs
- invite-only by default
- member list prominent
- design personalization emphasized
- minimal owner overhead
- setup checklist short

## Primitive Dependencies

- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Role Aware Empty States]]

## Connection Map

### Parent
- [[Small One Room World]]

### Depends On
- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Role Aware Empty States]]
```

[ Study Project Group Variant.md ]

```
# Study Project Group Variant

Parent mode: [[Medium Managed Club]]

## Promise

A focused working/study group with rooms/channels organized around projects, topics, or tasks.

## Defaults

- limited rooms
- purposeful channels
- members-only/request access
- stronger organization than casual chat
- rules/resources/pinned info matter
- owner/steward manages structure

## Primitive Dependencies

- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Role Aware Empty States]]

## Connection Map

### Parent
- [[Medium Managed Club]]

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Role Aware Empty States]]
```

-------------------------------------------------------------------------------
10.12 [ Channel Hub Connection Matrix.md ]
-------------------------------------------------------------------------------

```
# Channel Hub Connection Matrix

This note maps every Channel Hub concept to its parents, children, dependencies, used-by, grounding, and unlocks. Treat this as the navigation index for Channel Hub work.

## Channel Hub Overview

- Parent: [[Recipe System]]
- Children: [[Large Room Network]], [[Medium Managed Club]], [[Small One Room World]], [[Public Community Variant]], [[Private Club Variant]], [[Creator Fan Hub Variant]], [[Friend Group Variant]], [[Study Project Group Variant]]
- Depends On: [[Verse Engine]], [[Permission Model]], [[Visibility Model]], [[Action Sheets]], [[Room Stewardship]], [[Profile Schema]], [[Verse Design Profile]], [[Setup Checklist]], [[Activity Overview]], [[Role Aware Empty States]]
- Grounded By: [[recipe-state]], [[block-registry]], [[route-map]], [[database-schema]], [[component-map]]
- Unlocks: first product-grade generated Verse, primitive extraction, future recipe acceleration

## Large Room Network

- Parent: [[Channel Hub Overview]]
- Children: [[Public Community Variant]], [[Creator Fan Hub Variant]]
- Depends On: [[Room Stewardship]], [[Permission Model]], [[Visibility Model]], [[Activity Overview]], [[Action Sheets]], [[Suggested Objects]], [[Setup Checklist]], [[Support State Visibility]]
- Risk Reduced: [[Risk Recipes Become One Offs]]

## Medium Managed Club

- Parent: [[Channel Hub Overview]]
- Children: [[Private Club Variant]], [[Creator Fan Hub Variant]], [[Study Project Group Variant]]
- Depends On: [[Permission Model]], [[Visibility Model]], [[Action Sheets]], [[Setup Checklist]], [[Profile Schema]], [[Role Aware Empty States]]

## Small One Room World

- Parent: [[Channel Hub Overview]]
- Children: [[Friend Group Variant]]
- Depends On: [[Verse Design Profile]], [[Profile Schema]], [[Visibility Model]], [[Action Sheets]], [[Role Aware Empty States]], [[Setup Checklist]]

## Verse Design Profile

- Parent: Global Primitives
- Used By: [[Channel Hub Overview]], [[Creator Fan Hub Variant]], [[Friend Group Variant]], future recipes
- Depends On: [[Recipe Blueprint]], [[Mode System]]
- Grounded By: [[component-map]], [[recipe-state]]
- Unlocks: safe design personalization, stronger product differentiation

## Permission Model

- Parent: Global Primitives
- Used By: all Channel Hub modes and variants
- Depends On: role model, backend enforcement, owner controls
- Grounded By: [[route-map]], [[database-schema]]
- Unlocks: room stewardship, visibility enforcement, action sheet gating

## Visibility Model

- Parent: Global Primitives
- Used By: all rooms/channels/future objects
- Depends On: [[Permission Model]], backend access rules
- Grounded By: [[database-schema]], [[route-map]]
- Unlocks: public/private/request/invite rooms, archived rooms, hidden rooms

## Action Sheets

- Parent: Global Primitives
- Used By: [[Channel Hub v3A Strategy]], [[Setup Checklist]], [[Suggested Objects]]
- Depends On: [[Permission Model]], [[Visibility Model]], backend routes
- Grounded By: [[component-map]], [[route-map]]
- Unlocks: room create/edit, channel create/edit, invite flow, settings flow

## Setup Checklist

- Parent: Global Primitives
- Used By: [[Self-Verse]] (via [[Rora Ontology]]), [[Channel Hub Overview]], future recipes
- Depends On: [[Suggested Objects]], [[Action Sheets]], backend state
- Grounded By: [[database-schema]], [[route-map]]
- Unlocks: owner activation, non-empty generated Verse

## Activity Overview

- Parent: Global Primitives
- Used By: [[Large Room Network]], [[Medium Managed Club]], Verse owner controls
- Depends On: message/read/activity tables, [[Permission Model]], [[Room Stewardship]]
- Grounded By: [[database-schema]], [[route-map]]
- Unlocks: owner monitoring, steward oversight, large-mode viability

## Profile Schema

- Parent: Global Primitives
- Used By: [[Channel Hub Overview]], member list, [[Room Stewardship]], [[Creator Fan Hub Variant]], [[Friend Group Variant]]
- Depends On: subaccount/profiledata model, recipe schema config
- Grounded By: [[database-schema]], [[component-map]]
- Unlocks: role badges, member identity, profile cards

## Role Aware Empty States

- Parent: Global Primitives
- Used By: every mode and variant
- Depends On: [[Permission Model]], [[Visibility Model]], [[Action Sheets]]
- Grounded By: [[component-map]]
- Unlocks: usable empty rooms/channels, clear onboarding, fewer dead screens

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Used By
- (every Channel Hub note links here for navigation)
```

-------------------------------------------------------------------------------
10.13 PRIMITIVE NOTES
-------------------------------------------------------------------------------

[ Recipe Blueprint.md ]

```
# Recipe Blueprint

## Purpose

Every recipe should follow the same blueprint. Channel Hub is the first major recipe forcing this structure into existence.

## The Blueprint

1. **Archetype** — broad product family
2. **Recipe** — kind of Verse
3. **Core Promise** — what user gets in plain language
4. **Social Object Model** — primary objects (e.g., Channel Hub: Verse → Rooms → Channels → Messages)
5. **Mode Scale** — Large / Medium / Small operational modes
6. **Variants** — use-case flavors inside modes
7. **Governance Model** — who controls what
8. **Identity Model** — profile/subaccount used
9. **Creation Model** — who can create rooms/channels/etc.
10. **Permission Model** — role/action matrix
11. **Visibility Model** — public, members-only, invite-only, request-to-join, hidden, archived
12. **Activity Model** — what is tracked, what owner sees
13. **Layout Model** — regions/blocks used
14. **Control Surfaces** — sheets/panels/settings
15. **Design Profile** — visual controls allowed
16. **Support Systems** — moderation/support attached
17. **Default Starter** — rooms/channels/prompts created by default
18. **QA Gates** — must work before product complete

## Why It Matters

Without a shared blueprint, every recipe reinvents these systems. The blueprint forces consistent thinking and primitive reuse.

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- (every future recipe)

### Depends On
- [[Mode System]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Verse Design Profile]]
- [[Profile Schema]]
```

[ Mode System.md ]

```
# Mode System

## Definition

Mode System is the reusable primitive that lets a recipe scale across operational sizes.

For Channel Hub: Large, Medium, Small.

## Why It Matters

The same recipe cannot use one layout/permission model for every size. A 5-person private lounge and a 5,000-person room network are not the same organism. Software teams keep pretending they are, which is why users suffer.

## Mode System Influences

- layout
- navigation
- permissions
- owner controls
- setup checklist
- suggested objects
- default visibility
- activity overview complexity
- profile density
- design defaults

## Product-Complete Checks

- recipe declares modes
- builder can select mode
- mode changes defaults
- mode affects layout/control surfaces
- mode is visible in manifest/config
- future recipes can reuse pattern

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- [[Recipe Blueprint]]

### Depends On
- [[Verse Design Profile]]
- [[Permission Model]]
```

[ Verse Design Profile.md ]

```
# Verse Design Profile

## Definition

The reusable customization primitive that lets a Verse owner configure the look and feel of a Verse within recipe-safe boundaries.

It is not a CSS file. It is not a theme picker. It is a platform-level design configuration model.

## Controls

- palette
- accent
- background image
- banner image
- typography style
- density
- layout skin
- navigation style
- room rail style
- channel row style
- surface hierarchy
- glyph style
- profile card style
- media treatment

## Data Flow

owner control panel → builder_config.designProfile → recipe.allowedDesignControls validation → compiler → manifest.runtime.themeTokens / layoutTokens / mediaTokens → blocks consume tokens

## Why It Matters

Every recipe will need customization, but every recipe should not invent customization from scratch. Design Profile lets Rora support customization without breaking product coherence.

## Channel Hub Dependency

- Large mode: design keeps a large network coherent
- Medium mode: design expresses club identity
- Small mode: design is especially important because the Verse may be intimate and identity-heavy

## Future Reuse

- forum recipes
- collection/gallery recipes
- creator hub recipes
- project/workgroup recipes
- aesthetic/community spaces

## Product-Complete Checks

- owner can edit allowed design controls
- invalid controls are rejected
- compiled payload receives tokens
- blocks consume tokens safely
- design changes do not break layout
- each mode has sensible defaults

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- [[Creator Fan Hub Variant]]
- [[Friend Group Variant]]

### Depends On
- [[Recipe Blueprint]]
- [[Mode System]]

### Grounded By
- [[component-map]]
- [[recipe-state]]

### Unlocks
- safe design personalization
- stronger product differentiation
```

[ Profile Schema.md ]

```
# Profile Schema

## Definition

The recipe-defined identity model for how users appear inside a Verse.

Controls what profile fields exist, what fields are shown in member lists/cards, what fields are editable, profile density, how role badges/status appear, how identity differs by recipe.

## Default Channel Hub Profile

- username/display name
- profile picture
- status line
- role badge
- mini bio optional

## Variants

- username_only
- minimal_avatar
- social_card
- text_identity
- full_profile

## Why It Matters

Different Verses need different identity weight. A tiny friend group does not need the same profile model as a large public network.

## Channel Hub Dependency

- member list
- room steward display
- channel moderator display
- role-aware empty states
- invite/request review
- creator fan hub identity

## Data Strategy

Use existing subaccount/profiledata JSON first. Promote fields to tables later only if indexing/search/sorting requires it.

## Product-Complete Checks

- recipe declares profile schema
- default profile renders in member rail/cards
- role badges display correctly
- owner/steward/member roles are visually clear
- profile editing respects schema

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Room Stewardship]]
- [[Creator Fan Hub Variant]]
- [[Friend Group Variant]]

### Depends On
- [[Permission Model]]

### Grounded By
- [[database-schema]]
- [[component-map]]
```

[ Room Stewardship.md ]

```
# Room Stewardship

## Definition

The primitive that lets a room have a delegated operator without making the room a separate Verse or separate server.

A room steward can manage a room inside Verse-approved boundaries.

## Steward Controls

- edit room name/topic/glyph/banner
- manage channels in room
- approve room requests
- invite users if allowed
- moderate messages in room
- set room-level pins/rules
- archive/request archive if allowed

## Why It Matters

Large/medium Channel Hub modes need distributed operation. A Verse owner cannot manually control every room in a large network.

## Important Distinction

- Verse owner controls the world.
- Room steward controls a district inside the world.
- Steward authority is delegated and bounded.

## Channel Hub Dependency

- Critical for [[Large Room Network]]
- Useful for [[Medium Managed Club]]
- Often optional/unnecessary for [[Small One Room World]]

## Future Reuse

Any recipe with subspaces: boards, clubs, collections, groups, project areas, events.

## Product-Complete Checks

- owner can assign/remove steward
- steward can perform allowed room actions
- steward cannot exceed Verse policy
- UI shows who the steward is
- activity overview shows steward-operated rooms
- permission failures are clear

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Public Community Variant]]

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Activity Overview]]
```

[ Permission Model.md ]

```
# Permission Model

## Definition

The primitive that maps roles to allowed actions.

## Core Roles

- Rora admin / platform support
- Verse owner
- room steward
- channel moderator
- member
- visitor/requester

## Actions

- create room
- edit room
- archive room
- delete room
- feature room
- create channel
- edit channel
- archive channel
- pin messages
- moderate messages
- configure design
- invite users
- approve requests
- assign steward
- view activity
- intervene/escalate support

## Why It Matters

Without explicit permission modeling, every recipe becomes a maze of ad-hoc if statements.

## Channel Hub Dependency

Every mode needs different permission defaults:
- Large: more delegated permissions
- Medium: more owner/mod approval
- Small: simpler owner-controlled permissions

## Future Reuse

Every recipe.

## Product-Complete Checks

- permission matrix exists
- backend enforces permissions
- frontend hides/disables invalid controls
- errors are clear
- permissions vary by mode/variant
- owner can configure allowed policy where recipe permits

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- (every variant)
- [[Room Stewardship]]
- [[Action Sheets]]
- [[Visibility Model]]
- [[Activity Overview]]
- [[Role Aware Empty States]]

### Grounded By
- [[route-map]]
- [[database-schema]]
```

[ Visibility Model.md ]

```
# Visibility Model

## Definition

The primitive that controls who can see, join, access, or discover a social object.

## States

- public
- members-only
- invite-only
- request-to-join
- hidden
- archived

## Applied To

- Verse
- room
- channel
- future boards/collections/posts/events

## Why It Matters

Visibility is foundational for community structure. It affects discovery, access, invites, moderation, onboarding, and member expectations.

## Channel Hub Dependency

- public rooms
- invite-only rooms
- request-based rooms
- hidden/mod-only rooms
- archived rooms
- channel-level visibility

## Future Reuse

Every recipe with social objects.

## Product-Complete Checks

- visibility state stored in DB/config
- backend enforces access
- UI labels visibility clearly
- invite/request flows respect visibility
- archived objects are not active but remain referenceable
- hidden objects do not leak to unauthorized users

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- (every mode and variant)
- [[Action Sheets]]
- [[Suggested Objects]]
- [[Room Stewardship]]

### Depends On
- [[Permission Model]]

### Grounded By
- [[database-schema]]
- [[route-map]]
```

[ Action Sheets.md ]

```
# Action Sheets

## Definition

Reusable create/edit/settings/invite modal/sheet surfaces triggered by intents.

## Examples

- create room sheet
- edit room sheet
- invite sheet
- create channel sheet
- edit channel sheet
- room settings sheet
- channel settings sheet
- design profile sheet
- request approval sheet

## Why It Matters

Recipes need many actions. If each action is implemented as a one-off modal, Rora becomes messy fast. Action Sheets become the standard UI/control primitive for mutating Verse objects.

## Channel Hub Dependency

Many missing Channel Hub v2 features are action sheet failures:
- invite sheet UI
- channel create/edit sheets
- chatroom/room create/edit sheets
- settings sheets
- suggested-channel accept wiring

See [[Channel Hub Not Product Complete Until]].

## Future Reuse

Every recipe requiring object creation/editing.

## Product-Complete Checks

- sheets open from correct intents
- sheets validate input
- sheets call backend routes
- success updates local UI
- failure shows clear errors
- permissions are enforced
- sheets are reusable across objects

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub v3A Strategy]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- (every mode and variant)

### Depends On
- [[Permission Model]]
- [[Visibility Model]]

### Grounded By
- [[component-map]]
- [[route-map]]

### Unlocks
- working invite flows
- working channel create/edit
- working room create/edit
- setup checklist task completion
- suggested object acceptance

### Risks Reduced
- [[Risk UX Lags Behind Architecture]]
- [[Risk Recipes Become One Offs]]
```

[ Setup Checklist.md ]

```
# Setup Checklist

## Definition

The first-run owner guidance primitive. Tells the owner what needs to be done to make a newly generated Verse usable.

## Examples

- configure design
- create first room
- create starter channels
- write rules
- invite first members
- choose visibility
- assign steward
- review support settings

## Why It Matters

A generated Verse must feel ready-to-use, but owners still need lightweight activation steps. Setup Checklist turns blankness into guided launch.

## Channel Hub Dependency

Channel Hub v2 has firstRunTasks/verse_setup_tasks direction but setup-task server wiring is incomplete. See [[Channel Hub Not Product Complete Until]].

## Future Reuse

Every recipe.

## Product-Complete Checks

- checklist appears for owner
- tasks map to real actions
- tasks complete when backend state changes
- checklist does not show to users who cannot act
- mode/variant-specific tasks exist
- setup task state persists

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- (every mode)

### Depends On
- [[Suggested Objects]]
- [[Action Sheets]]
- [[Permission Model]]

### Grounded By
- [[database-schema]]
- [[route-map]]
```

[ Suggested Objects.md ]

```
# Suggested Objects

## Definition

Recipe-generated recommendations for starter objects.

## For Channel Hub

- suggested rooms
- suggested channels
- suggested prompts
- suggested rules
- suggested pins

## Why It Matters

A generated Verse should not feel empty. Suggested Objects help the owner accept useful defaults quickly.

## Channel Hub Dependency

v2 has suggestedChannels but accept reducer wiring is incomplete. See [[Channel Hub Not Product Complete Until]].

## Future Reuse

- suggested boards
- suggested collections
- suggested prompts
- suggested groups
- suggested events

## Product-Complete Checks

- suggestions are mode/variant-aware
- owner can accept/reject suggestions
- accepted suggestion creates real object
- accepted suggestions update setup tasks
- suggestions do not become fake UI

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Setup Checklist]]
- [[Action Sheets]]
- (every mode)

### Grounded By
- [[component-map]]
```

[ Activity Overview.md ]

```
# Activity Overview

## Definition

The owner/steward monitoring primitive.

## Shows

- active rooms
- active channels
- new messages
- unread counts
- stale rooms
- invite/request activity
- moderation/support signals
- setup progress
- maybe growth/member activity later

## Why It Matters

The larger a Verse gets, the more the owner needs a control tower.

## Channel Hub Dependency

- Critical for [[Large Room Network]]
- Useful for [[Medium Managed Club]]
- Lightweight for [[Small One Room World]]

## Future Reuse

Any recipe with multiple spaces or objects.

## Product-Complete Checks

- owner sees cross-room activity
- room steward sees room-scoped activity
- member does not see admin-only activity
- unread/read state works
- support signals appear where appropriate
- stale/inactive rooms are identifiable

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Channel Hub Overview]]
- [[Channel Hub Operating Model]]

### Depends On
- [[Room Stewardship]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Role Aware Empty States]]

### Grounded By
- [[route-map]]
- [[database-schema]]
```

[ Role Aware Empty States.md ]

```
# Role Aware Empty States

## Definition

Contextual blank/empty UI states based on role and permissions.

## Examples

- Owner sees: "Create your first room"
- Room steward sees: "Create a channel for this room"
- Member sees: "No messages yet, start the conversation"
- Visitor sees: "Request access"
- Unauthorized user sees: "This room is private"

## Why It Matters

Generated Verses will often begin empty. Empty states are not decorative; they are onboarding and control surfaces.

## Channel Hub Dependency

Critical because rooms/channels/messages may all be empty at creation.

## Future Reuse

Every recipe.

## Product-Complete Checks

- each empty state matches user role
- actionable users get actions
- non-actionable users get explanation
- empty states do not show impossible actions
- empty states vary by mode/variant

## Connection Map

### Parent
- Global Primitives

### Used By
- (every mode and variant)
- [[Channel Hub Overview]]
- [[Activity Overview]]

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Profile Schema]]

### Grounded By
- [[component-map]]
```

[ Support State Visibility.md ]

```
# Support State Visibility

## Definition

The primitive that shows whether support/moderation systems are attached, active, degraded, or requiring owner/admin attention.

## Why It Matters

Rora's promise includes infrastructure and support. Owners need to see when support systems are attached and what they mean.

## Channel Hub Dependency

v2 had supportState direction, but real support-state plumbing is incomplete. See [[Channel Hub Not Product Complete Until]].

## Future Reuse

Every recipe with owner/admin controls.

## Product-Complete Checks

- owner sees support state
- admin/support can intervene
- support status is grounded in backend data
- UI does not fake operational status

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Activity Overview]]
- [[Large Room Network]]
- [[Channel Hub Overview]]

### Depends On
- [[Permission Model]]
```

-------------------------------------------------------------------------------
10.14 RISK NOTES
-------------------------------------------------------------------------------

[ Risk Rora Too Horizontal Too Early.md ]

```
# Risk: Rora Too Horizontal Too Early

## Definition

Rora is at risk if it tries to build too many recipes before one generated Verse becomes excellent.

## Why It Matters

The product is broad by nature. That breadth is powerful, but if every recipe is half-finished, Rora will feel like a scattered template engine instead of a new category.

## Affected Areas

- Recipe System
- [[Channel Hub Overview]]
- [[Rora Current State]]
- Go-to-market
- User-facing polish

## Risk Reduced By

- finishing [[Channel Hub v3A Strategy]] before moving to next recipe
- extracting reusable primitives
- defining [[Recipe Blueprint]]
- making one generated Verse product-grade

## Connection Map

### Used By
- [[Rora Command Center]]

### Affects
- [[Channel Hub v3A Strategy]]
- [[Channel Hub Overview]]
- [[Rora Current State]]
- [[Risk Recipes Become One Offs]]
- [[Risk UX Lags Behind Architecture]]
```

[ Risk Recipes Become One Offs.md ]

```
# Risk: Recipes Become One Offs

## Definition

Each recipe could become a custom pile of components, routes, and CSS instead of contributing reusable primitives to the Verse engine.

## Why It Matters

If recipes are one-offs, future development gets harder rather than easier.

## Affected Areas

- Recipe System
- [[Channel Hub Overview]]
- Global Primitives
- Future recipes

## Risk Reduced By

- extracting primitives from Channel Hub
- defining a universal [[Recipe Blueprint]]
- using [[Action Sheets]], [[Permission Model]], [[Visibility Model]], [[Verse Design Profile]], [[Setup Checklist]], and [[Activity Overview]] as reusable systems
- connecting generated mechanical notes to editorial primitive notes

## Connection Map

### Affects
- [[Channel Hub Overview]]
- [[Verse Design Profile]]
- [[Permission Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Activity Overview]]
```

[ Risk UX Lags Behind Architecture.md ]

```
# Risk: UX Lags Behind Architecture

## Definition

Rora's architecture may be advanced while the user-facing experience still feels confusing, incomplete, or dead.

## Why It Matters

Users will not care that the engine is clever if the generated Verse feels unfinished.

## Affected Areas

- [[Channel Hub Overview]]
- Self-Verse
- Generated Verse UX
- Owner controls
- Setup flows
- Design customization

## Risk Reduced By

- [[Role Aware Empty States]]
- [[Setup Checklist]]
- [[Action Sheets]]
- [[Verse Design Profile]]
- clear operating model
- product-complete QA gates

## Connection Map

### Affects
- [[Channel Hub Not Product Complete Until]]
- [[Role Aware Empty States]]
- [[Setup Checklist]]
- [[Action Sheets]]
- [[Verse Design Profile]]
```

[ Risk Context Loss Across Chats.md ]

```
# Risk: Context Loss Across Chats

## Definition

The founder's Rora context is spread across many chat sessions, code branches, memories, and files.

## Why It Matters

Every work session starts with expensive context reconstruction. Decisions can be forgotten or re-derived.

## Affected Areas

- founder execution speed
- Claude/Codex handoffs
- roadmap continuity
- implementation accuracy

## Risk Reduced By

- Obsidian vault
- mechanical extraction script
- editorial notes
- canvases
- connection maps
- completion reports
- future context packets

## Connection Map

### Affects
- [[Rora Command Center]]
- [[Rora Current State]]
- [[Channel Hub v3A Strategy]]
- [[Why Rora Matters To My Life Strategy]]
```

-------------------------------------------------------------------------------
10.15 LIFE STRATEGY NOTES
-------------------------------------------------------------------------------

[ Life Mission.md ]

```
# Life Mission

## The Vision

Become genuinely, incomprehensibly capable across decades. Live as a recluse, accumulate deep knowledge across cybersecurity, hardware, robotics, software, and AI. Maintain peak health and ride longevity escape velocity toward an extraordinarily long life. Stay behind the scenes. Build a personal inventor's lab/home/workshop. Compound capability quietly.

Strongly averse to public fame or conventional status. Prefer quiet, compounding influence and selective relationships.

The Rick Sanchez archetype, minus the substance abuse and family dysfunction: a solitary, centuries-deep systems thinker.

## What Rora Has To Do With It

Rora is Phase 1 of this plan. It is the mechanism for earning enough capital and proving enough ability to fund the rest. See [[Why Rora Matters To My Life Strategy]].

## Non-Negotiables

- Independence (no corporate employment after Rora exits)
- Modest material life (lab > yacht)
- Long timescale (decades, not years)
- Solo execution with AI agents and selective expert consultation
- No traditional staffed company lab

## Connection Map

### Children
- [[Lab Vision]]
- [[Reality Atlas]]
- [[Personal Operating System]]
- [[Skills To Acquire]]
- [[End Goal Lab House]]

### Connected To Rora Via
- [[Why Rora Matters To My Life Strategy]]
- [[Rora As Capital Engine]]
- [[Rora As Skill Compounding Engine]]
- [[Rora As Proof Of Ability]]
```

[ Lab Vision.md ]

```
# Lab Vision

## What This Is Not

Not a corporate R&D operation. Not a staffed lab. Not a company with payroll.

## What This Is

A personal inventor's lab/home/workshop. Home and lab as one environment. Deeply functional space for solo R&D and project execution. AI agents and local model servers. Tools and equipment for hardware, robotics, software, AI experimentation. External experts consulted when necessary, but no employees.

The lab-house is the destination. Decades of compounding work happen inside it.

## Why This Is The End Point

Standing in a fully equipped lab-house that is owned, paid off, and stocked is what Rora's capital exists to buy. Once it exists, the actual work of the next several decades begins.

## Connection Map

### Parent
- [[Life Mission]]

### Children
- [[Reality Atlas]]
- [[Personal Operating System]]
- [[End Goal Lab House]]

### Connected To Rora Via
- [[Rora As Capital Engine]]
```

[ Reality Atlas.md ]

```
# Reality Atlas

## Definition

The future "Lab Brain": a living map of scientific/technical claims, constraints, black spots, confidence scores, and technology pathways. Used to compress long-term R&D and guide invention.

## Why This Matters

The lab-house phase is decades long and crosses many technical domains. Without an external knowledge map, the same problem of "context overflow" that hit Rora development will hit lab work at much larger scale.

Reality Atlas is the inventor's working substrate. It is the difference between a workshop full of experiments and a workshop with a memory.

## When It Starts

Not now. Rora-era cognition load already saturates working memory; Reality Atlas is a post-Rora project. The Obsidian vault is the seed of it — same structural pattern, smaller scope.

## Connection Map

### Parent
- [[Lab Vision]]

### Connected To Rora Via
- [[Rora As Skill Compounding Engine]]
```

[ Personal Operating System.md ]

```
# Personal Operating System

## Definition

The founder's system for skill acquisition, project execution, health/energy, knowledge mapping, and long-term compounding.

## Components

- Skill acquisition pipeline (current focus: Rora dev, AI/ML for Infinity, systems thinking)
- Project execution discipline (currently: AI agent coordination for Rora)
- Health protocol (peak health, longevity escape velocity prep)
- Knowledge mapping (Obsidian vault now; Reality Atlas later)
- Capital allocation
- Time allocation
- Relationship selectivity

## Why This Matters

Capability compounding requires a system, not vibes. The Personal OS is the meta-layer above any single project.

## Connection Map

### Parent
- [[Life Mission]]
- [[Lab Vision]]

### Connected To Rora Via
- [[Rora As Skill Compounding Engine]]
```

[ Skills To Acquire.md ]

```
# Skills To Acquire

## Current Phase (Rora-era)

- Solo technical founder execution
- AI agent coordination (Claude Code, Codex)
- React/Node/Postgres mastery
- System design at platform scale
- Founder communication (X presence, investor pitch)
- Selling and closing

## Post-Rora Phase (Lab-era)

- Robotics fundamentals
- Hardware design and fabrication
- Cybersecurity offensive/defensive depth
- ML/AI from first principles → custom model training
- Materials and mechanical engineering basics
- Long-form research synthesis

## Discipline

Relevance-driven curriculum. Learn what the current phase requires. Avoid generalist drift. The lab phase will demand its own curriculum derived from actual projects.

## Connection Map

### Parent
- [[Personal Operating System]]

### Connected To Rora Via
- [[Rora As Skill Compounding Engine]]
```

[ Plan A Main Line.md ]

```
# Plan A: The Main Line

The intended path. Job → Rora → freedom → garage → decades.

See phases:
- [[Phase 0 Foundation And Recipes]]
- [[Phase 1 YC Fall Window]]
- [[Phase 2 The Fork]]
- [[Phase 3 Endgame Lab House]]

## Connection Map

### Parent
- [[Life Mission]]

### Children
- [[Phase 0 Foundation And Recipes]]
- [[Phase 1 YC Fall Window]]
- [[Phase 2 The Fork]]
- [[Phase 3 Endgame Lab House]]

### Alternates
- [[Plan B No Accelerator]]
- [[Plan C Last Resort]]
```

[ Plan B No Accelerator.md ]

```
# Plan B: No Accelerator

Scenario: rejected by all accelerators.

The correct response is not to try harder at everything. Rejection is a data point, not a verdict. Most accelerators want traction first. Reapply with real numbers and a better story.

## Until Then

- Keep job. Keep savings building.
- Strip Rora to minimum viable operation. One verse. One metric. Daily active users in Aesthetic Verse only.
- Mobile app: build it in React Native. Slower but costs nothing except time. Submit to App Store + Google Play.
- Find one angel investor through X presence. Not a firm — an individual who gets the vision. $50k–$150k buys 12 more months of runway without giving up board control.
- Reapply to YC next cycle with 3+ months of retention data. Even 50 users who come back every day is a story.
- Keep X posting. Keep the voice building.

## Hard Rule

Do not scale team. Do not spend savings on hires. Not yet.

## Outcome

Timeline extends 12–18 months. Goal unchanged. Just slower.

## Connection Map

### Parent
- [[Life Mission]]

### Alternates
- [[Plan A Main Line]]
- [[Plan C Last Resort]]

### Linked Forks
- [[Fork Funding Or Not]]
```

[ Plan C Last Resort.md ]

```
# Plan C: Last Resort

Scenario: no funding, no traction, savings thin. Not catastrophic failure — just grind without momentum.

## Survival Mode

- Keep Rora online at absolute minimum cost. Railway on cheapest tier. No new features, no new debt.
- Increase job hours or find a better paying job. Target $20–25/hr.
- Strip Rora to absolute essentials. Aesthetic Verse only. Authentication, storage, the feed. Nothing else.
- Continue posting on X minimally — once a week, once a month, whatever sustains.
- Build savings as primary goal. Rora becomes a side project rather than a primary mission.
- Wait for the right moment: a re-energized push, a chance investor connection, a recovered audience signal.

## What This Plan Preserves

The dream doesn't die. It just takes longer. The lab-house is still the destination; the road is just steeper.

## What This Plan Rules Out

- Hiring
- Aggressive feature development
- Mobile app investment until financial stability returns

## Connection Map

### Parent
- [[Life Mission]]

### Alternates
- [[Plan A Main Line]]
- [[Plan B No Accelerator]]

### Linked Forks
- [[Fork Funding Or Not]]
- [[Fork Burnout Or Not]]
```

[ Phase 0 Foundation And Recipes.md ]

```
# Phase 0: Foundation And Recipes

Timeframe: Now → YC Fall application window opens

## What Locks In

- Channel Hub v3A operating model + primitive extraction completed
- At least one generated Verse feels product-grade
- Aesthetic Verse continues compounding
- Small genuine user base established (target: 50–500 active users across all Verses)
- Delaware C-Corp incorporation (if not yet done)
- Official Rora X account live, founder X account compounding
- Roommate/housing stable, ~$600–750/month shared rent
- Houston job secured at $15–20/hr
- Minimum monthly burn known and survivable

## What This Phase Buys

A defensible YC Fall application. The Summer batch was deferred deliberately — applying with stronger Rora (finished recipes + real user data) beats applying with raw architecture.

## Hard Rules

- Do not move to the next recipe before Channel Hub is product-complete
- Do not launch X with feature updates; launch with builder-perspective opinions
- Do not try to do everything simultaneously

## Connection Map

### Parent
- [[Plan A Main Line]]

### Children (next phase)
- [[Phase 1 YC Fall Window]]

### Depends On
- [[Channel Hub v3A Strategy]]
- [[Channel Hub Not Product Complete Until]]

### Bridges
- [[Rora As Proof Of Ability]]
```

[ Phase 1 YC Fall Window.md ]

```
# Phase 1: YC Fall Window

Timeframe: YC Fall application open through decision

## What Happens

- Submit YC Fall application with strong Rora state from Phase 0
- Submit two backup applications (Antler, Entrepreneur First)
- Continue daily X presence (20 minutes/day, builder voice)
- Continue Instagram presence (study the 300k-view DNA, replicate)
- Keep Rora stable: no new features beyond the v3A scope
- Keep job and savings building
- Maintain product traction (retention is the key metric)

## What This Phase Decides

Phase 2 splits based on the outcome:
- YC accepts → Plan A continues with funding compression
- YC rejects → [[Plan B No Accelerator]] kicks in

## Connection Map

### Parent
- [[Plan A Main Line]]

### Children
- [[Phase 2 The Fork]]

### Linked Forks
- [[Fork Funding Or Not]]
- [[Fork Burnout Or Not]]
```

[ Phase 2 The Fork.md ]

```
# Phase 2: The Fork

Timeframe: After YC decision

## The Decision Point

This is where the path splits. The decision is partially outside the founder's control (YC's choice) but the response is entirely within control.

## If Accepted

- Take the funding, compress timeline 18 months
- Hire one marketer/growth person
- Build mobile app properly
- Use accelerator network for distribution
- Continue building toward acquisition target or sustainable revenue

## If Rejected

- Default to [[Plan B No Accelerator]]
- Strip to MVP
- Find one angel investor
- Reapply in 6 months with retention data

## What Determines Endgame Speed

- Funding outcome
- Retention curve in Aesthetic Verse
- Founder energy reserves (avoid burnout — see [[Fork Burnout Or Not]])
- Channel Hub recipe quality (does the second Verse feel as good as the first?)

## Connection Map

### Parent
- [[Plan A Main Line]]

### Children
- [[Phase 3 Endgame Lab House]]

### Linked Forks
- [[Fork Funding Or Not]]
- [[Fork Burnout Or Not]]
- [[Fork Sell Or Hold]]
```

[ Phase 3 Endgame Lab House.md ]

```
# Phase 3: Endgame Lab House

Timeframe: When Rora exit or sustainable revenue reaches target threshold

## The Conditions

- ~$3M minimum / $10M target liquid capital (see [[Numbers And Cost Model]])
- Rora either sold, royalty-licensed, or generating durable passive revenue
- Founder physically and mentally intact (see [[Fork Burnout Or Not]])
- Family obligations addressed (parents' housing/independence)
- Investment portfolio established

## What Gets Built

- The [[End Goal Lab House]]
- The [[Reality Atlas]] (begins seriously)
- Long-term skill acquisition cycle (see [[Skills To Acquire]] post-Rora list)
- Selective expert relationships
- Quiet decades of compounding capability

## What This Phase Eliminates

- Public visibility (no more X posting unless it serves the work)
- Status-seeking
- Conventional career obligations
- Most social commitments

## Connection Map

### Parent
- [[Plan A Main Line]]

### Depends On
- [[Numbers And Cost Model]]
- [[End Goal Lab House]]
- [[Fork Sell Or Hold]]

### Bridges
- [[Rora As Capital Engine]]
- [[Lab Vision]]
```

[ Fork Funding Or Not.md ]

```
# Fork: Funding Or Not

The biggest fork in the next 18 months. Partially outside founder's control.

## If YC (or Equivalent) Accepts

- Capital arrives
- Hire one marketer/growth person
- Rora gets its pulse
- 18 months of compression possible
- $10M endgame becomes realistic within 5–7 years

## If All Accelerators Reject

Two possible responses:

**Wrong response**: try harder at everything. Burn savings. Slowly bleed the project dry while also burning out at the job. Rora loses traction. Becomes a portfolio piece instead of a foundation.

**Right response**: strip Rora down. Focus on one metric (Aesthetic Verse retention). Document publicly on X, building audience slowly. Reapply in 6 months with real story. See [[Plan B No Accelerator]].

## The Rule

Wrong response to rejection: try harder at everything.
Right response to rejection: do less, better.

## Connection Map

### Linked Plans
- [[Plan A Main Line]]
- [[Plan B No Accelerator]]

### Linked Phases
- [[Phase 1 YC Fall Window]]
- [[Phase 2 The Fork]]
```

[ Fork Burnout Or Not.md ]

```
# Fork: Burnout Or Not

Entirely inside founder's control. More dangerous than the funding question.

## The Setup

19 years old. Moving out for the first time. Working a job. Maintaining a product. Trying to learn social media presence. Planning a company. Carrying a decade-long vision alone.

That's real weight. Pretending it isn't is how founders break.

## The Failure Mode

Burnout doesn't look like quitting. It looks like:
- skipped sleep
- skipped meals
- skipped workouts
- numb scrolling instead of work
- a sense that nothing matters anymore
- emotional flatness toward Rora
- difficulty caring about the long-term vision

## The Prevention

- Sleep is non-negotiable
- One full rest day per week, no Rora work
- Physical activity, even if minimal
- One real human conversation per week (not transactional)
- Honest check-ins with this fork document monthly

## The Stakes

The lab-house phase is decades long. There is no version of this plan that succeeds if the founder is broken at 24.

## Connection Map

### Linked Plans
- [[Plan A Main Line]]
- [[Plan C Last Resort]]

### Linked Phases
- [[Phase 1 YC Fall Window]]
- [[Phase 2 The Fork]]
```

[ Fork Sell Or Hold.md ]

```
# Fork: Sell Or Hold

The decision that comes after Rora reaches meaningful traction or acquisition interest.

## Options

**Full sale**: take a lump sum, walk to the lab-house.

**Partial sale + royalty/equity retention**: keep a share of Rora as a long-term passive asset; take majority of capital out for the lab-house.

**Hold and run**: keep Rora as a long-term operating business, take dividends.

## The Decision Criterion

Whichever path gets to the lab-house fastest while preserving the founder's ability to disappear from operations is the right path.

Rora is not the destination. It is the mechanism. Never mistake mechanism for destination.

## What Influences The Choice

- Acquisition offer terms (preserve royalty? lump sum only?)
- Founder energy reserves at decision time
- Operational health of Rora (running smoothly vs needs constant attention)
- Tax structure of the exit
- Reinvestment options for proceeds

## Connection Map

### Linked Phases
- [[Phase 2 The Fork]]
- [[Phase 3 Endgame Lab House]]

### Bridges
- [[Rora As Capital Engine]]
```

[ Numbers And Cost Model.md ]

```
# Numbers And Cost Model

The financial model behind the endgame.

## Target

$3M minimum / $10M generous

## Cost Breakdown ($3M minimum scenario)

| Item | Cost |
|---|---|
| House + land (lab-house) | $550k |
| Lab setup (tools, equipment, model servers) | $120k |
| Car | $55k |
| Family (parents' housing, support) | $750k |
| Investment portfolio (passive income engine) | $1.2M |
| Buffer / projects / YouTube setup if desired | $300k |
| **Total** | **~$3M** |

## The 4% Rule

$1.2M invested → ~$48k/year passive at 4% safe withdrawal
That covers monthly burn of $3–4k indefinitely

## $10M Generous Scenario

- Everything above fully funded
- $6–7M left to invest, generate additional passive income, fund ambitious lab projects, build a car from scratch, travel occasionally, fund a YouTube channel properly, and still compound wealth over decades

## The Question

The question isn't whether $10M covers it. It does, comfortably. The question is whether Rora gets there.

Based on Discord/Reddit comparable ceiling — a genuinely loyal niche platform with solid revenue models over 7–10 years — yes, $10M to the founder personally is within range. Not guaranteed. Not easy. But within range.

## Connection Map

### Parent
- [[Plan A Main Line]]

### Used By
- [[Phase 3 Endgame Lab House]]
- [[End Goal Lab House]]
- [[Fork Sell Or Hold]]

### Bridges
- [[Rora As Capital Engine]]
```

[ End Goal Lab House.md ]

```
# End Goal: Lab House

## What It Is

A home and lab unified into one environment. Owned, paid off, stocked. Designed for solo R&D over decades.

## What's In It

- Workshop (mechanical, electrical, hardware)
- Compute (local model servers, GPUs, dedicated AI agent infrastructure)
- Reading space
- Quiet sleep
- Garden/outdoor space (health)
- Storage for projects
- No employees, no co-living arrangements beyond optional family

## What's Outside It

- Public visibility
- Status games
- Conventional employment
- Social obligations beyond selective relationships

## What Happens Inside It

The actual work of the next several decades. See [[Lab Vision]], [[Reality Atlas]], [[Skills To Acquire]].

## When It Becomes Real

After [[Phase 3 Endgame Lab House]]. Requires [[Numbers And Cost Model]] to be hit.

## Connection Map

### Parent
- [[Phase 3 Endgame Lab House]]

### Children
- [[Lab Vision]]
- [[Reality Atlas]]
- [[Personal Operating System]]

### Bridges
- [[Rora As Capital Engine]]
```

-------------------------------------------------------------------------------
10.16 BRIDGE NOTES (RORA ↔ LIFE STRATEGY)
-------------------------------------------------------------------------------

[ Why Rora Matters To My Life Strategy.md ]

```
# Why Rora Matters To My Life Strategy

Rora is Phase 1 of a multi-decade personal plan rooted in one core desire: earn enough passive income to disappear — live as a recluse, accumulate deep knowledge across technical domains for decades, ride longevity escape velocity, and become genuinely capable in a way most people don't have a framework to recognize.

Rora was not built to compete with Instagram or build a startup empire. Rora was built because it is the most plausible mechanism the founder has to get to the lab-house with capital sufficient to never need conventional employment again.

Rora matters because:

1. It is the founder's first major proof of ability — see [[Rora As Proof Of Ability]]
2. It is the capital engine — see [[Rora As Capital Engine]]
3. It is forcing growth across every relevant technical and operational domain — see [[Rora As Skill Compounding Engine]]
4. Its success unlocks the timeline to [[End Goal Lab House]]
5. Its failure does not eliminate the goal, only extends the timeline (see [[Plan B No Accelerator]] and [[Plan C Last Resort]])

Rora is the mechanism. The lab-house is the destination. Never mistake mechanism for destination.

## Connection Map

### Bridges
- [[Rora Current State]] ↔ [[Life Mission]]

### Connected Rora Notes
- [[Rora Command Center]]
- [[Rora Current State]]
- [[Channel Hub v3A Strategy]]

### Connected Life Notes
- [[Life Mission]]
- [[End Goal Lab House]]
- [[Plan A Main Line]]
- [[Plan B No Accelerator]]
- [[Plan C Last Resort]]
```

[ Rora As Capital Engine.md ]

```
# Rora As Capital Engine

## What This Bridge Means

Rora's primary job in the life strategy is to generate enough capital — through acquisition, royalty/equity retention, or durable passive revenue — to fund [[End Goal Lab House]] and the investment portfolio described in [[Numbers And Cost Model]].

## The Capital Path

- Successful YC application or angel funding → accelerated growth
- Strong retention → acquisition interest from Discord/Reddit/Meta or similar
- Acquisition or partial sale → lump sum to invest
- $1.2M in safe withdrawal portfolio → $48k/year passive forever
- Lab-house purchased outright
- Founder exits operations

## What This Bridge Does Not Mean

Rora is not the work of the founder's life. It is the means to fund the work of the founder's life. The lab-house decades are the actual life mission.

## Connection Map

### Bridges
- [[Channel Hub Overview]] (Rora-side: the product that must work) ↔ [[Numbers And Cost Model]] (Life-side: what capital is needed)

### Connected Rora Notes
- [[Rora Current State]]
- [[Channel Hub v3A Strategy]]

### Connected Life Notes
- [[End Goal Lab House]]
- [[Numbers And Cost Model]]
- [[Phase 3 Endgame Lab House]]
- [[Fork Sell Or Hold]]
```

[ Rora As Skill Compounding Engine.md ]

```
# Rora As Skill Compounding Engine

## What This Bridge Means

Even if Rora never generates significant capital, building it has forced the founder to develop skills that are durable assets beyond Rora itself:

- React/Node/Postgres at production scale
- System design at platform scale
- AI agent coordination (Claude Code, Codex)
- Founder operations (incorporation, X presence, investor communication)
- Product strategy and primitive thinking
- Long-form context management

These skills carry into the lab-house phase. The Personal Operating System (see [[Personal Operating System]]) is partly built from the discipline Rora development required.

## The Failure-Proof Lower Bound

In the worst case, Rora is "merely" a 4-year intensive education in platform engineering and founder discipline. That alone has value. The skills compound regardless of the platform's commercial outcome.

## Connection Map

### Bridges
- [[Rora Current State]] (Rora-side: the work that's compounding skills) ↔ [[Personal Operating System]] (Life-side: where the skills go)

### Connected Rora Notes
- [[Rora Current State]]
- [[Rora Ontology]]
- [[Channel Hub Overview]]

### Connected Life Notes
- [[Personal Operating System]]
- [[Skills To Acquire]]
- [[Reality Atlas]]
```

[ Rora As Proof Of Ability.md ]

```
# Rora As Proof Of Ability

## What This Bridge Means

A successful Rora proves the founder can create a complex real product as a solo technical founder. That proof has value beyond Rora itself:

- Credibility for future angel investment in lab projects
- Trust from selective expert peers in lab-house decades
- Internal self-trust to take on harder things (robotics, hardware, custom AI)
- A reference case the founder can point to when conventional credentialing is asked for

## The Hidden Cost

Public visibility is the cost of this proof. The founder is fundamentally averse to public fame — see [[Life Mission]]. The X presence and YC application are the necessary cost of building proof of ability in a public economy.

After the lab-house phase begins, the visibility shuts off. Proof of ability is needed to get to the lab-house; it is not needed inside it.

## Connection Map

### Bridges
- [[Rora Current State]] (Rora-side: the artifact that proves it) ↔ [[Life Mission]] (Life-side: the long-term arc proof unlocks)

### Connected Rora Notes
- [[Rora Current State]]
- [[Rora Command Center]]

### Connected Life Notes
- [[Life Mission]]
- [[Phase 0 Foundation And Recipes]]
- [[Phase 1 YC Fall Window]]
```

-------------------------------------------------------------------------------
10.17 STUB NOTES (CREATE AS STUBS)
-------------------------------------------------------------------------------

The following notes in the spec are not populated in this brief. Create them as stubs per Section 7.4:

- `01 Strategy/Open Questions.md` (stub, founder will populate as questions arise)
- `01 Strategy/Active Risks.md` (stub, can list the risk notes with brief one-line descriptions and link)

Active Risks stub content can include:

```
# Active Risks

This note tracks active risks to Rora and links to detailed risk notes.

- [[Risk Rora Too Horizontal Too Early]] — building too many recipes before one is excellent
- [[Risk Recipes Become One Offs]] — recipes fail to produce reusable primitives
- [[Risk UX Lags Behind Architecture]] — engine is clever but generated Verse feels unfinished
- [[Risk Context Loss Across Chats]] — founder context is fragmented across many sessions
```


================================================================================
11. CANVAS GENERATION SPEC
================================================================================

You will produce two `.canvas` files in `07 Canvases/`. Both are JSON.

-------------------------------------------------------------------------------
11.1 CANVAS JSON FORMAT REFERENCE
-------------------------------------------------------------------------------

Top-level structure:

```json
{
  "nodes": [ /* node objects */ ],
  "edges": [ /* edge objects */ ]
}
```

Node types:

```json
{
  "id": "unique-string-id",
  "type": "file",
  "file": "01 Strategy/Channel Hub v3A Strategy.md",
  "x": 0, "y": 0,
  "width": 400, "height": 200
}
```

```json
{
  "id": "unique-string-id",
  "type": "text",
  "text": "# Modes\n\nThree operational scales",
  "x": 0, "y": 300,
  "width": 400, "height": 100
}
```

```json
{
  "id": "unique-string-id",
  "type": "group",
  "label": "Modes",
  "x": -50, "y": -50,
  "width": 1400, "height": 600,
  "color": "1"
}
```

Edge format:

```json
{
  "id": "edge-unique-id",
  "fromNode": "source-node-id",
  "fromSide": "bottom",
  "toNode": "target-node-id",
  "toSide": "top",
  "label": "depends on"
}
```

Valid sides: `top`, `bottom`, `left`, `right`.
Color values: `"1"` through `"6"` (Obsidian preset palette).

Coordinate notes:
- Y increases downward
- Typical node: 380–450px wide, 120–220px tall
- Typical gap between nodes: 80–150px

-------------------------------------------------------------------------------
11.2 Rora.canvas
-------------------------------------------------------------------------------

Purpose: full Rora platform map. The founder opens this to navigate the entire product.

Layout: top-down hierarchical tree with Rora Command Center at top center, subsystems below, Channel Hub expanding into modes/variants/primitives. The right edge contains the four bridge nodes connecting to the Life Strategy cluster.

### Top Center (Tier 1)

- Node: Rora Command Center (file → `01 Strategy/Rora Command Center.md`)
  - Position: x=0, y=0, w=400, h=120

### Below, Tier 2 (Strategy + Ontology)

Three nodes spread horizontally at y=250:

- Rora Current State (file → `01 Strategy/Rora Current State.md`) at x=-500, w=380, h=160
- Rora Ontology (file → `01 Strategy/Rora Ontology.md`) at x=0, w=380, h=160
- Rora System Hierarchy (file → `01 Strategy/Rora System Hierarchy.md`) at x=500, w=380, h=160

Edges:
- Rora Command Center → Rora Current State, label "contains"
- Rora Command Center → Rora Ontology, label "depends on"
- Rora Command Center → Rora System Hierarchy, label "depends on"

### Tier 3 (Active Recipe)

Group: "Channel Hub" containing:
- Channel Hub Overview (file) at x=-200, y=550, w=400, h=160
- Channel Hub v2 Current State (file) at x=-650, y=750, w=380, h=140
- Channel Hub v3A Strategy (file) at x=-200, y=750, w=400, h=140 (highlight this — color "4" or accent)
- Channel Hub Not Product Complete Until (file) at x=250, y=750, w=400, h=140
- Channel Hub Operating Model (file) at x=-200, y=950, w=400, h=140
- Channel Hub Connection Matrix (file) at x=250, y=950, w=400, h=140

Group container: x=-720, y=510, w=1450, h=620, color "5"

Edges:
- Rora Current State → Channel Hub Overview, label "active recipe"
- Channel Hub Overview → Channel Hub v2 Current State, label "current"
- Channel Hub Overview → Channel Hub v3A Strategy, label "next milestone"
- Channel Hub v2 Current State → Channel Hub Not Product Complete Until, label "gaps"
- Channel Hub v3A Strategy → Channel Hub Operating Model, label "specifies"
- Channel Hub Overview → Channel Hub Connection Matrix, label "navigates via"

### Tier 4 (Modes)

Group: "Modes" containing three nodes at y=1200:
- Large Room Network (file) at x=-600, w=380, h=130
- Medium Managed Club (file) at x=-110, w=380, h=130
- Small One Room World (file) at x=380, w=380, h=130

Group container: x=-650, y=1170, w=1450, h=200, color "2"

Edges:
- Channel Hub Overview → Large Room Network, label "contains"
- Channel Hub Overview → Medium Managed Club, label "contains"
- Channel Hub Overview → Small One Room World, label "contains"

### Tier 5 (Variants)

Group: "Variants" at y=1450 containing:
- Public Community Variant (file) at x=-900, w=380, h=130
- Creator Fan Hub Variant (file) at x=-450, w=380, h=130
- Private Club Variant (file) at x=0, w=380, h=130
- Study Project Group Variant (file) at x=450, w=380, h=130
- Friend Group Variant (file) at x=900, w=380, h=130

Group container: x=-950, y=1420, w=2300, h=200, color "3"

Edges:
- Large Room Network → Public Community Variant, label "supports"
- Large Room Network → Creator Fan Hub Variant, label "supports"
- Medium Managed Club → Private Club Variant, label "supports"
- Medium Managed Club → Study Project Group Variant, label "supports"
- Medium Managed Club → Creator Fan Hub Variant, label "supports"
- Small One Room World → Friend Group Variant, label "supports"

### Right Sidebar (Primitives)

Group: "Global Primitives" stacked vertically on the right side starting at x=1400, y=400:

- Recipe Blueprint at y=400
- Mode System at y=570
- Verse Design Profile at y=740
- Profile Schema at y=910
- Room Stewardship at y=1080
- Permission Model at y=1250
- Visibility Model at y=1420
- Action Sheets at y=1590
- Setup Checklist at y=1760
- Suggested Objects at y=1930
- Activity Overview at y=2100
- Role Aware Empty States at y=2270
- Support State Visibility at y=2440

Each node: w=360, h=130, x=1400

Group container: x=1380, y=370, w=420, h=2210, color "6"

Edges (sparse — only the most important):
- Channel Hub Overview → Verse Design Profile, label "uses"
- Channel Hub Overview → Permission Model, label "uses"
- Channel Hub Overview → Action Sheets, label "uses"
- Channel Hub Overview → Room Stewardship, label "uses"
- Large Room Network → Activity Overview, label "depends on"
- Large Room Network → Room Stewardship, label "depends on"
- Small One Room World → Verse Design Profile, label "depends on"
- Small One Room World → Profile Schema, label "depends on"

### Bottom Section (Risks)

Group: "Active Risks" at y=2700:
- Risk Rora Too Horizontal Too Early (file) at x=-700, w=350, h=120
- Risk Recipes Become One Offs (file) at x=-300, w=350, h=120
- Risk UX Lags Behind Architecture (file) at x=100, w=350, h=120
- Risk Context Loss Across Chats (file) at x=500, w=350, h=120

Group container: x=-720, y=2670, w=1620, h=200, color "1"

Edges:
- Channel Hub Overview → Risk Rora Too Horizontal Too Early, label "reduces"
- Channel Hub Overview → Risk Recipes Become One Offs, label "reduces"

### LEFT SIDEBAR (Generated Layer Reference)

Group: "Mechanical Grounding" stacked vertically on the left side starting at x=-1300, y=400:

- monorepo-map (file → `00 Generated/monorepo-map.md`) at y=400
- block-registry (file → `00 Generated/block-registry.md`) at y=570
- database-schema at y=740
- route-map at y=910
- recipe-state at y=1080
- migration-log at y=1250
- component-map at y=1420
- verse-instances at y=1590
- todos-and-fixmes at y=1760

Each node: w=320, h=130, x=-1300

Group container: x=-1320, y=370, w=380, h=1540, color "6"

Edges:
- Rora Current State → block-registry, label "grounded by"
- Rora Current State → database-schema, label "grounded by"
- Channel Hub Overview → recipe-state, label "grounded by"

### RIGHT EDGE — BRIDGE NODES TO LIFE STRATEGY

Group: "→ Life Strategy" at far right, starting at x=2000:

- Why Rora Matters To My Life Strategy (file → `06 Life Strategy/Bridges/Why Rora Matters To My Life Strategy.md`) at y=600, w=400, h=140
- Rora As Capital Engine (file) at y=820, w=400, h=140
- Rora As Skill Compounding Engine (file) at y=1040, w=400, h=140
- Rora As Proof Of Ability (file) at y=1260, w=400, h=140

Group container: x=1980, y=570, w=440, h=860, color "4"

Edges:
- Rora Command Center → Why Rora Matters To My Life Strategy, label "motivates"
- Rora Current State → Rora As Proof Of Ability, label "motivates"
- Rora Current State → Rora As Skill Compounding Engine, label "motivates"
- Channel Hub Overview → Rora As Capital Engine, label "motivates"

A text node at x=2010, y=440, w=380, h=80, text:

```
# → Life Strategy
These nodes bridge to the Life Strategy canvas. Open `Life Strategy.canvas` to see the full life arc.
```

-------------------------------------------------------------------------------
11.3 Life Strategy.canvas
-------------------------------------------------------------------------------

Purpose: full life arc map. Plans, phases, forks, numbers, endgame. The founder opens this to zoom out.

Layout: top-down with Life Mission at top, three plans (A/B/C) below as parallel branches, phases under Plan A, forks as side branches, numbers and endgame at bottom. The left edge contains the four bridge nodes mirroring the Rora canvas.

### Top Center (Tier 1)

- Life Mission (file → `06 Life Strategy/Life Mission.md`) at x=0, y=0, w=420, h=140

### Tier 2 (The Three Plans)

Group: "Plans"
- Plan A Main Line (file) at x=-600, y=250, w=380, h=140 (highlight color "4")
- Plan B No Accelerator (file) at x=0, y=250, w=380, h=140
- Plan C Last Resort (file) at x=600, y=250, w=380, h=140

Group container: x=-650, y=220, w=1650, h=200, color "5"

Edges:
- Life Mission → Plan A Main Line, label "primary path"
- Life Mission → Plan B No Accelerator, label "fallback"
- Life Mission → Plan C Last Resort, label "last resort"

### Tier 3 (Phases under Plan A)

Group: "Phases" 
- Phase 0 Foundation And Recipes (file) at x=-900, y=500, w=380, h=140
- Phase 1 YC Fall Window (file) at x=-450, y=500, w=380, h=140
- Phase 2 The Fork (file) at x=0, y=500, w=380, h=140
- Phase 3 Endgame Lab House (file) at x=450, y=500, w=380, h=140

Group container: x=-950, y=470, w=1830, h=200, color "2"

Edges:
- Plan A Main Line → Phase 0 Foundation And Recipes, label "contains"
- Phase 0 Foundation And Recipes → Phase 1 YC Fall Window, label "→"
- Phase 1 YC Fall Window → Phase 2 The Fork, label "→"
- Phase 2 The Fork → Phase 3 Endgame Lab House, label "→"

### Tier 4 (Forks)

Group: "Forks" at y=750
- Fork Funding Or Not (file) at x=-700, w=380, h=130
- Fork Burnout Or Not (file) at x=-200, w=380, h=130
- Fork Sell Or Hold (file) at x=300, w=380, h=130

Group container: x=-750, y=720, w=1450, h=190, color "1"

Edges:
- Phase 1 YC Fall Window → Fork Funding Or Not, label "branches on"
- Phase 2 The Fork → Fork Funding Or Not, label "decides via"
- Phase 1 YC Fall Window → Fork Burnout Or Not, label "guards against"
- Phase 3 Endgame Lab House → Fork Sell Or Hold, label "decides via"
- Fork Funding Or Not → Plan B No Accelerator, label "if rejected"
- Fork Burnout Or Not → Plan C Last Resort, label "if hits"

### Tier 5 (Numbers + Endgame)

- Numbers And Cost Model (file) at x=-300, y=1000, w=400, h=140 (highlight color "3")
- End Goal Lab House (file) at x=200, y=1000, w=400, h=140 (highlight color "4")

Edges:
- Phase 3 Endgame Lab House → Numbers And Cost Model, label "requires"
- Phase 3 Endgame Lab House → End Goal Lab House, label "delivers"
- Numbers And Cost Model → End Goal Lab House, label "funds"

### Right Sidebar (Lab Vision Cluster)

Group: "Lab Vision" stacked vertically on the right starting at x=1300, y=200:

- Lab Vision (file) at y=200, w=380, h=140
- Reality Atlas (file) at y=400, w=380, h=140
- Personal Operating System (file) at y=600, w=380, h=140
- Skills To Acquire (file) at y=800, w=380, h=140

Group container: x=1280, y=170, w=420, h=820, color "6"

Edges:
- End Goal Lab House → Lab Vision, label "becomes"
- Lab Vision → Reality Atlas, label "contains"
- Lab Vision → Personal Operating System, label "uses"
- Personal Operating System → Skills To Acquire, label "drives"

### LEFT EDGE — BRIDGE NODES FROM RORA

Group: "← Rora" at far left starting at x=-1500, y=400:

- Why Rora Matters To My Life Strategy (file) at y=400, w=400, h=140
- Rora As Capital Engine (file) at y=620, w=400, h=140
- Rora As Skill Compounding Engine (file) at y=840, w=400, h=140
- Rora As Proof Of Ability (file) at y=1060, w=400, h=140

Group container: x=-1520, y=370, w=440, h=860, color "4"

Edges:
- Why Rora Matters To My Life Strategy → Life Mission, label "frames"
- Rora As Capital Engine → Numbers And Cost Model, label "feeds"
- Rora As Capital Engine → End Goal Lab House, label "funds"
- Rora As Skill Compounding Engine → Personal Operating System, label "compounds into"
- Rora As Proof Of Ability → Life Mission, label "validates"

A text node at x=-1490, y=240, w=380, h=80, text:

```
# ← Rora
These nodes bridge from the Rora canvas. Open `Rora.canvas` to see the full product map.
```

-------------------------------------------------------------------------------
11.4 CANVAS VERIFICATION
-------------------------------------------------------------------------------

After generating both canvases, verify:
- All `file` node `file` paths point to actual notes in the vault
- All edge `fromNode` and `toNode` IDs reference nodes that exist in the same canvas
- All edge `label` values use the canonical relationship vocabulary (Section 5.4)
- The four bridge nodes appear in BOTH canvases (referenced from both Rora.canvas and Life Strategy.canvas)
- JSON is valid and parses


================================================================================
12. SCRIPT REQUIREMENTS
================================================================================

Produce `99 Scripts/refresh-mechanical-layer.mjs` and `99 Scripts/package.json`.

Requirements:
- Pure Node.js ES modules. No build step.
- Depends only on stdlib or minimal packages added to `99 Scripts/package.json` (do not pollute Rora's main dependencies)
- Reads monorepo root from env var `RORA_ROOT`, default = parent of vault folder
- Writes ONLY to `00 Generated/` — never touches editorial folders
- Deterministic: same input → same output, byte-for-byte
- Idempotent: running twice produces no changes
- Logs each note it writes
- Exits non-zero with clear error if monorepo is missing/malformed
- Supports `--dry-run` flag
- Header comment with description, regeneration command, and current date

Produce `99 Scripts/README.md` with:
- One-line description
- Install command (`cd "99 Scripts" && npm install`)
- Run command (`node refresh-mechanical-layer.mjs`)
- Dry-run command
- What it does and does not do
- Troubleshooting common issues


================================================================================
13. ROOT README
================================================================================

Produce `Rora Vault/README.md` with:

- One paragraph: what this vault is
- How to open it in Obsidian (install Obsidian, File → Open Vault → select this folder)
- The two layers (mechanical vs editorial) and why they're separated
- How to refresh the mechanical layer (`cd "99 Scripts" && node refresh-mechanical-layer.mjs`)
- The two canvases:
  - `07 Canvases/Rora.canvas` for product map (open here for Channel Hub work)
  - `07 Canvases/Life Strategy.canvas` for life arc map
  - Bridge nodes appear in both canvases — visible from either side
- Note types and folder conventions
- Where to start: open `07 Canvases/Rora.canvas` or `01 Strategy/Rora Command Center.md`

Tone: operator-manual style. No marketing language.


================================================================================
14. EXECUTION PLAN
================================================================================

Recommended order:

1. Read this brief in full.
2. Scaffold the folder structure (Section 6).
3. Write the root `README.md`.
4. Write `00 Generated/_README.md` and the extraction script (`99 Scripts/refresh-mechanical-layer.mjs` + `package.json` + `README.md`).
5. Run the script (or simulate it) to produce the mechanical layer notes.
6. Produce editorial notes from Section 10's verbatim content. Stubs where no content provided.
7. Append Connection Map sections per Section 8.3 to all major editorial notes.
8. Generate `Rora.canvas` and `Life Strategy.canvas` per Section 11.
9. Run verification (Section 15).
10. Write the completion report (Section 16).

Estimated work: this is one coherent pass, not a multi-day project. If you find yourself doing significant inference or invention, stop and flag.


================================================================================
15. VERIFICATION
================================================================================

Before reporting completion, verify:

**Structure:**
- [ ] Every folder in Section 6 exists
- [ ] Every note in Section 6 exists (populated or stub)
- [ ] Every generated note has the warning header and `source: generated`
- [ ] Every editorial note has `source: editorial` and a valid `status`

**Content:**
- [ ] No editorial note contains agent-generated prose — only verbatim Section 10 content or honest stub markers
- [ ] Every major editorial note ends with a Connection Map section
- [ ] Each primitive note has a Connection Map with Used By, Depends On, Grounded By, Unlocks
- [ ] Each mode note links to Channel Hub Overview and at least 4 primitives
- [ ] Each variant note links to a parent mode and at least 3 primitives
- [ ] Each risk note links to affected product layers
- [ ] Each bridge note links to both Rora and Life Strategy notes

**Wikilinks:**
- [ ] All `[[wikilinks]]` resolve to actual notes in the vault (no broken links)
- [ ] No fabricated note targets
- [ ] No orphan editorial notes (except intentionally stubbed)

**Canvases:**
- [ ] Both canvas files are valid JSON
- [ ] All `file` nodes reference existing notes
- [ ] All edges reference existing nodes
- [ ] All edges have meaningful `label` values from the canonical vocabulary
- [ ] Bridge nodes appear in BOTH canvases

**Script:**
- [ ] `refresh-mechanical-layer.mjs` runs without error
- [ ] Re-running produces no changes
- [ ] `--dry-run` works
- [ ] `99 Scripts/README.md` exists

**Documentation:**
- [ ] Root `README.md` exists and is operator-manual style
- [ ] `00 Generated/_README.md` exists

**Honesty:**
- [ ] No mechanical facts invented — uncertain ones flagged in completion report
- [ ] No editorial content rewritten — only verbatim or stub
- [ ] Migration drift / DDL inconsistencies flagged where found


================================================================================
16. COMPLETION REPORT
================================================================================

After producing the vault, output `Rora Vault/_BOOTSTRAP_REPORT.md` with:

- Timestamp
- Total notes created (mechanical / editorial populated / stubs)
- Total wikilinks created
- Total canvas nodes and edges per canvas
- List of editorial notes stubbed (founder must populate)
- List of ambiguities encountered and how resolved
- List of broken wikilinks (should be zero)
- List of migration drift / mechanical inconsistencies flagged
- List of any places editorial content from Section 10 was unclear about wikilink targets
- Recommended founder next actions

Be honest. If you stubbed 4 notes, say so. If you flagged 3 migration drifts, list them.


================================================================================
17. CONSTRAINTS (WHAT YOU MUST NOT DO)
================================================================================

- Do NOT write editorial content. Use Section 10 verbatim or stub.
- Do NOT invent file paths, table names, block names, or any mechanical fact. If you can't find it, omit and flag.
- Do NOT add frontmatter fields beyond what's specified.
- Do NOT create notes outside the spec.
- Do NOT install Obsidian plugins or assume any plugin is present. Vanilla Obsidian only.
- Do NOT use Dataview, Templater, or plugin-dependent syntax.
- Do NOT use HTML embedded in markdown unless absolutely necessary.
- Do NOT add emoji decoratively. Functional emoji in warnings (⚠) only.
- Do NOT rewrite the README or editorial layer in a "polished" voice.
- Do NOT skip the warning header on generated notes.
- Do NOT skip the verification step.
- Do NOT over-connect — only wire wikilinks that represent real dependency, containment, usage, implementation, risk, or motivation.
- Do NOT draw every conceivable edge on canvases — keep them readable.
- Do NOT create a third bridge canvas. The bridge nodes appear in both Rora.canvas and Life Strategy.canvas.
- Do NOT produce a "this revolutionary AI-powered system" tone anywhere.


================================================================================
18. FINAL DIRECTIVE
================================================================================

Refer to Section 2 for founder intent. Your job is to execute the spec cleanly so the founder can open Obsidian tomorrow morning and begin Channel Hub v3A implementation using this vault as their navigation surface.

If anything is ambiguous, prefer the simpler implementation and flag in the completion report rather than inventing.

If you find yourself adding content not from Section 10, stop. Either lift verbatim or stub honestly.

Build the vault. Run verification. Write the completion report. Done.


================================================================================
END OF BRIEF
================================================================================