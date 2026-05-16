# Channel Hub — v3A Recipe Blueprint Update

**Branch:** `phase11ux/chat-community`
**Recipe path:** `Rora › Verse System › Self-Verse System › Recipe Library › Chat Community Archetype › Channel Hub Recipe`
**Author:** Claude Design
**Date:** 2026-05-14
**Status:** v3A — recipe re-parented; live runtime contract restored; Design Primitive introduced
**Supersedes / extends:** `channel_hub_recipe_core_spec.md` (v2), `channel_hub_claude_design_gap_report.md` (v1)

---

## 1. Executive Summary

Channel Hub is **a recipe**, not a platform system. The previous vault treatment over-centered it; this update re-parents it correctly under `Self-Verse System › Recipe Library › Chat Community Archetype` and stops it from masquerading as the whole platform.

Channel Hub is also **structurally scaffolded but functionally broken**. The compiler emits real channel rows. The database has real channel records. The visual shell renders. But the live runtime contract is severed: live rooms do not deliver live channels to the frontend, the frontend falls back to manifest-baked rows whose IDs are not live, `activeChannelId` resolves to null, and messages collapse to room-level. The evidence is unambiguous: **0 messages have `channel_id IS NOT NULL`; 25 messages are room-only.** Until that path is repaired, every downstream system (channel policies, unread markers, pins, restricted composer, suggested channels, setup checklist) is cosmetic.

This document specifies:

1. The corrected Rora platform hierarchy and where Channel Hub sits in it.
2. The archetype → mode → recipe → variant model that lets two Verses on the same recipe look and behave very differently.
3. The **global primitives** model — reusable systems that Channel Hub *uses* rather than owns.
4. The **Design Primitive v1** — the next global primitive Channel Hub unlocks.
5. Channel Hub's current runtime failures, honestly.
6. The product contract Channel Hub must satisfy (rooms × channels × messages, with live IDs end-to-end).
7. The three scale modes (Large Room Network / Medium Managed Club / Small One Room World) and the variant presets layered on top.
8. The full required-logic surface — channel routing, action sheets, invites, room/channel CRUD, permissions, visibility, composer policy, suggested objects, setup checklist, activity overview, pins/rules, member presence, mobile/tablet navigation.
9. P0/P1 priority map and acceptance criteria.
10. Claude Code implementation handoff with deliberate latitude on integration choices.

The viewing artifact (`Channel Hub Blueprint.html`, v3A) renders the same content visually. This `.md` file is the authoritative spec for downstream ingestion.

---

## 2. Corrected Rora Platform Hierarchy

```
Rora Platform
├── Main V2 / Main App
│   ├── Auth · Registration · Login · Sessions
│   ├── Profiles · Subaccounts · Social Graph
│   ├── Feed · DMs · Settings · Notifications
│   ├── Verse Hub / Verse Discovery
│   └── Platform-Level Navigation & Fallback
├── Verse System
│   ├── Shared Verse Core
│   │   ├── Verse Identity · Memberships · Permissions
│   │   ├── Support Attachment · Renderer Context
│   │   ├── Shared Route / Model / Service Logic
│   │   ├── Block / Runtime Behavior
│   │   ├── Moderation / Safety Hooks
│   │   └── Owner / Admin Boundaries
│   ├── Predefined Verses
│   │   └── Aesthetic Verse  (feed · search · CLIP · seeds · profiles · boards · moderation · storage · recs)
│   └── Self-Verse System
│       ├── Builder Input  →  builder_config
│       ├── Compiler        →  manifest / compiled_payload
│       ├── Verse Engine Runtime
│       │   (layouts · regions · blocks · block registry · route state ·
│       │    intents · overlays · region overrides · runtime tokens ·
│       │    support attachment · owner / admin context)
│       └── Recipe Library
│           ├── Chat Community Archetype
│           │   └── Channel Hub Recipe   ◀── this document
│           ├── (future) Aesthetic / Discovery Community Archetype
│           ├── (future) Creator Hub Archetype
│           ├── (future) Forum / Discussion Archetype
│           ├── (future) Gallery / Collection Archetype
│           ├── (future) Project Group Archetype
│           ├── (future) Learning Community Archetype
│           └── (future) Marketplace / Community Archetype
├── Admin / Privilege Portal
├── Moderation / Safety
├── Support / Control Plane
├── Data / ML / Embedding Pipeline
├── Media / Storage
├── Launch / Waitlist / Backer Ops
├── Frontend Apps
├── Backend Services
└── Database Domains
```

**Implications for the rest of this document:**

- Channel Hub does not own auth, accounts, moderation, storage, media, profile schema, embeddings, or admin tooling. It *consumes* those systems via the shared Verse Core.
- Channel Hub does not own "design customization" globally — that becomes a global primitive (the Design Primitive) used by Channel Hub and every future recipe.
- Channel Hub does not own action sheets, invite flows, permission/visibility models, setup checklists, unread state, pins/rules, member rosters, or activity overviews as private concepts. They are all **global primitives** Channel Hub *uses*.
- Channel Hub *owns*: its room/channel/message structural contract, its mode definitions, its variant presets, its allowed design-primitive controls, its starter structures, and its setup task templates.

---

## 3. Self-Verse Pipeline

```
User intent in builder
        │
        ▼
builder_config (archetype, mode, recipe, variant, designProfile, owner inputs)
        │
        ▼
Compiler  ──── validates against:
        │     • recipe.structuralContract
        │     • recipe.allowedDesignControls
        │     • recipe.allowedSettingsLayer
        │     • global primitive contracts
        ▼
Manifest / Compiled Payload
        │     (routes · regions · blocks · runtime tokens ·
        │      starter structures · design tokens · behavior config ·
        │      action-sheet bindings · permission/visibility tokens)
        ▼
Verse Engine Runtime
        │
        ▼
Live Verse  ──── reads live state from:
              • verse_chat_rooms / verse_chat_channels / verse_chat_messages
              • memberships · permissions · presence
              • support state · setup task state
              • design tokens applied to blocks
```

**Compiler emits an executable product contract, not random UI.** This means:

- The compiler must encode each recipe's structural contract and validate the variant/settings layer against it.
- The compiler must emit live-data bindings, not static UI fixtures. The current Channel Hub compiler emits manifest-baked "starter channels" that the frontend has been falling back to instead of live `verse_chat_channels` rows — that is the v3A root cause to repair.
- The compiler must emit design tokens consumable by every block, not CSS literals.

---

## 4. Archetype / Mode / Recipe / Variant Model

The previous brief blurred these. Use this hierarchy strictly:

```
Archetype             ─ broad social product family (Chat Community, Creator Hub, …)
   │
   └── Scale Mode     ─ operating capacity & social complexity (Small / Medium / Large)
         │
         └── Recipe   ─ full product package for an (archetype, mode) niche
                │       (structural contract + allowed configuration)
                │
                └── Variant / Preset   ─ recipe-safe variation layer
                       │                  (visual profile + starter structure +
                       │                   visibility defaults + permission defaults +
                       │                   setup checklist defaults + suggested objects)
                       │
                       └── Design Profile + Owner Settings   ─ mutable runtime customization
```

### 4.1 Archetype

Channel Hub's archetype: **Chat Community**. The archetype owns the broad family — conversation-centered Verses. It does not pick a layout, a chrome, a navigation pattern, or a feature set.

### 4.2 Mode (scale)

Mode is **not just layout**. Mode affects: expected member count, expected room/space count, moderation needs, owner control surfaces, navigation complexity, visibility defaults, permission defaults, activity-overview depth, performance expectations, onboarding depth, delegation requirements (stewards/mods), and whether the social structure can scale.

A small-mode Verse cannot become a large-mode Verse via a setting toggle. If mode migration is ever supported, it is an explicit migration pathway with structural consent, not a casual switch.

Channel Hub modes (see §9 for full spec):

- **Large Room Network** — many semi-independent chatrooms under one Verse identity.
- **Medium Managed Club** — limited purposeful rooms; curated.
- **Small One Room World** — one main room with lightweight channel tabs.

### 4.3 Recipe

A recipe is the whole product package for a kind of Verse inside `(archetype, mode)`. It defines both permanent structural decisions and allowed configurable decisions:

- structural contract (social object model, layout model)
- allowed blocks
- allowed global primitives + per-primitive configuration limits
- default starter structure
- owner/member/steward roles
- visibility & permission defaults
- setup checklist template
- support systems
- data contracts
- QA gates
- allowed design controls (its slice of the Design Primitive)
- allowed owner settings
- runtime behavior

Channel Hub is a **recipe family**: it spans all three modes and exposes multiple variants per mode.

### 4.4 Variant / Preset

A variant is the controlled, recipe-safe variation layer. It bundles:

- visual style choices (palette, typography, density, room/channel/member-row treatments)
- starter copy
- starter room/channel presets
- visibility defaults
- allowed member behaviors
- owner-selected defaults
- recipe-safe behavior toggles

A variant **must not violate the recipe's structural contract**. A `Small One Room World / Friend Group` variant cannot decide it now wants twelve chatrooms — that requires a recipe/mode change, not a variant change.

### 4.5 Why this matters for Channel Hub v3A

Two Channel Hub Verses on different `(mode, variant)` pairs must look and behave *recognizably differently*. A `Large / Public Community` and a `Small / Friend Group` are not the same Verse with a paint job. They have:

- different navigation models (rails vs. single-room tab strip)
- different owner control surfaces (steward delegation vs. solo owner)
- different starter structures (Welcome+Community+Media vs. Lounge)
- different default visibility (public discovery vs. invite-only)
- different setup checklists (rule-writing + steward-assignment vs. invite-friends + customize-banner)
- different design-control surfaces (palette+banner+density vs. richer background+typography+heavier identity)

The current implementation hardcodes one mode (effectively Large) into the recipe. v3A separates them.

---

## 5. Global Primitives Model

**Definition** (founder's, restated): a global primitive is a reusable product/system capability shared across recipes regardless of archetype or mode. If more than two or three recipes need the same system, it becomes a primitive.

A primitive is **not** a React component. **Not** just a database table. It is a full reusable capability with:

- concept
- data/config model
- runtime behavior
- UI/control surface
- permission model
- recipe binding (how a recipe declares it uses the primitive and configures it within allowed limits)
- compiler/manifest contract
- acceptance criteria
- frontend + backend implementation surfaces

A recipe **does not own** a primitive. A recipe **declares it uses** one and **configures within allowed limits**.

### 5.1 Global primitives Channel Hub uses

| Primitive | Channel Hub's use |
|---|---|
| Permission Model | Owner, room steward, channel moderator, member, visitor; per-action policy matrix. |
| Visibility Model | Public / members-only / invite-only / request-to-join / hidden / archived applied to Verse, room, channel. |
| Profile Schema | Member/owner profile chips in rails and sheets. |
| Setup Checklist | Owner activation tasks. Persisted server-side. Mode/variant-aware tasks. |
| Suggested Objects | Suggested rooms/channels with explicit room context, accept→create, dismiss→persist. |
| Activity Overview | Owner sees active rooms/channels; per-channel unread + room-level rollup. |
| Support State Visibility | `supportState.chat` / `.presence` surfaced into UI (dot, banner, composer tint). |
| Role-Aware Empty States | Different empty copy + CTA per role + restriction kind. |
| Invite Flow | Real share/copy/QR/DM-to-Rora-user with expiry + max uses; respects Verse/room visibility. |
| Read/Unread State | Per-channel `lastReadAt`; per-room and per-Verse rollups; mute support. |
| Pins / Rules | Real structured data, not copy strings. Pinned items + rules per channel/room. |
| Member / Presence Surface | Live membership + presence; role groupings; owner self always present. |
| Audit / Owner Activity Feed | Owner-visible audit log for room/channel/member admin actions. |
| Action Sheet System | Reusable sheets bound to intents (invite / create room / create channel / edit channel / restrict / pin / member moderation / accept-suggestion / setup task / design-customize). |
| Design Primitive | (see §6) Recipe-safe visual customization. |

### 5.2 New global primitives Channel Hub unlocks

- **Design Primitive** (§6) — first manifestation of recipe-safe design customization.
- **Action Sheet System** — Channel Hub is the first recipe with enough sheet variety to force this into a global primitive (vs. ad-hoc modals).
- **Setup Checklist** — Channel Hub's owner activation tasks are the first server-backed checklist; the primitive should generalize to every recipe.
- **Suggested Objects** — Channel Hub's suggested rooms/channels are the first instance of a Verse-aware suggestion stream; generalizes to suggested boards, suggested feeds, suggested members.

Other recipes will later use these primitives without re-inventing them.

---

## 6. Design Primitive v1

The Design Primitive is the platform-wide system that lets a generated Verse be visually customized within recipe-safe limits.

**It is not CSS. Not a theme dropdown. Not a per-recipe styling block.** It is a reusable capability that every recipe opts into and that defines:

- which design controls a given recipe exposes
- how owner choices flow through builder_config → compiler → manifest → runtime tokens → blocks
- how variants pre-fill default design choices
- what is recipe-safe and what is not

### 6.1 Data flow

```
Owner edits design settings (in builder or in-Verse settings sheet)
        │
        ▼
builder_config.designProfile  (palette, accent, banner, typography, density, surface, etc.)
        │
        ▼
Compiler validates against recipe.allowedDesignControls
        │
        ▼
Manifest emits runtime design tokens
        │
        ▼
Blocks consume tokens (no CSS literals; everything via tokens)
        │
        ▼
Verse renders with custom identity, structurally intact
```

### 6.2 Design controls (full vocabulary)

The primitive defines this **vocabulary**. Each recipe picks the subset it exposes.

- palette (named preset)
- accent color (single token)
- background image
- banner image
- typography family/style bucket (display / body / mono roles)
- density (compact / comfortable / cozy)
- surface style (graphite / paper / refined / glass)
- border radius style
- blur / glass intensity
- navigation skin (rails / top-tabs / bottom-tabs / constellation / lobby)
- room rail style (icon glyphs / monogram / banner thumbnails / hidden)
- channel row style (flat / chip / card / dense list)
- member card style (avatar+name / chip / card / hidden)
- profile card style
- button style
- icon / glyph style
- empty-state style (illustration / quote / minimal / video loop)
- media / card treatment
- motion intensity (none / subtle / lively)

### 6.3 Channel Hub's v1 allowed design controls

Channel Hub v3A exposes — *and validates* — this slice:

- palette preset
- accent color
- background / banner
- typography family/style bucket
- density
- surface style
- room rail style
- channel row style
- member rail style
- profile chip/card style
- announcement / rules strip style
- empty-state style
- (mode-gated) navigation skin

Modes constrain further:

- **Large Room Network** — exposes everything above; constrains background/typography to "premium social" buckets; allows navigation skin ∈ `{rails, top-tabs}`.
- **Medium Managed Club** — exposes everything; allows richer typography; navigation skin ∈ `{rails, top-tabs, lobby}`.
- **Small One Room World** — exposes background heavier, allows handwritten/display typography, allows fewer navigation skins; navigation skin ∈ `{bottom-tabs, lobby, single-room-tabs}`.

### 6.4 Recipe contract for the Design Primitive

Each recipe declares:

```
recipe.designPrimitive = {
  controlsExposed:  [ ...vocabulary subset ],
  perControlLimits: { palette: [...presets], navigationSkin: [...allowed], ... },
  modeOverrides:    { large: {...}, medium: {...}, small: {...} },
  variantDefaults:  { "Public Community": { palette: "social-dark", ... },
                      "Friend Group":    { palette: "cozy-paper", ... }, ... }
}
```

The compiler validates `builder_config.designProfile` against this. The manifest carries the resolved token set. Blocks consume only tokens — never literals.

### 6.5 Why Channel Hub goes first

Channel Hub is the next recipe to ship. It has enough surface area to prove the primitive without overdefining it. The v1 slice is intentionally narrower than the full vocabulary so the primitive ships at the same time as a working consumer.

Future recipes will reuse the primitive and pick different subsets. The Aesthetic Verse already exists as a predefined Verse; its design system is hand-built and is **not** the Design Primitive. The Design Primitive is for self-Verse customization.

---

## 7. Channel Hub Current State

Honest assessment. Do not polish.

### 7.1 What exists

- Compiler recipe metadata.
- Starter rooms + channels in compiled payload.
- Live `verse_chat_channels` table with rows.
- Channel CRUD endpoints (partial).
- Route-state channel selection on the frontend.
- Five-region shell (topbar / room rail / channel list / stage / member rail).
- Drawer surface.
- Visual blocks for rooms, channels, members, suggestions, restrictions, setup.
- Backend policy checks **when a real `channel_id` is supplied**.

### 7.2 What is broken — the central failure

The runtime contract is severed at the room-list step:

```
Live rooms endpoint
   → does NOT include rooms[].channels[] with live IDs
Frontend room/channel rail
   → falls back to manifest-baked starter channel rows
Manifest-baked rows
   → have slugs/names but no live IDs (because the channels never round-tripped)
User clicks a channel
   → activeChannelId is null
Composer / message-list
   → fetch and send WITHOUT channel_id
Backend
   → falls back to room-level chat (legacy path)
   → channel policies / unread / pins / restricted composer cannot apply
   → drawer behaves identically
```

### 7.3 The evidence

- 8 rows in `verse_chat_channels`.
- **0 messages** with `channel_id IS NOT NULL`.
- 25 messages room-only (`room_id IS NOT NULL`).
- `setup_checklist_tasks` table exists, 0 rows.
- `channel_reads` table exists, 0 rows.

### 7.4 Knock-on effects

Because live channels never reach the frontend with IDs:

- Restricted composer cannot apply per-channel policy (it sees a room, not a channel).
- Announcements channel does not enforce owner-only writes through the channel path.
- Unread state has nothing to mark.
- Pins have no channel to attach to.
- Suggested-channel acceptance cannot create a sibling channel because the frontend never had the live parent.
- Setup checklist tasks have no live targets to complete against.
- Mobile drawer uses the same broken source and looks dead.
- Tablet adaptation hides regions because the data was always thin.
- Tests passed because they mocked the API and never hit the live path.

### 7.5 What this means for v3A

**P0 is not a visual fix.** P0 is the live-channel runtime contract. Until live rooms deliver live channels with live IDs end-to-end, every other system is cosmetic. The visual blueprint stays; the wiring underneath must be repaired first.

---

## 8. Channel Hub Intended Product Contract

```
Verse → Chatrooms → Channels → Messages
```

The whole Verse feels like a chat Verse. Chatrooms are containers inside one Verse, not separate mini-Verses. Channels are streams inside chatrooms. Messages are scoped by `(verseId, chatroomId, channelId)`.

### 8.1 Structural contract (every Channel Hub Verse must satisfy)

1. A Verse has 1..N chatrooms.
2. Each chatroom has 1..N channels.
3. Each channel has its own message stream, scoped by `(verseId, chatroomId, channelId)`. Messages never leak across channels.
4. The active room and the active channel are always unambiguous, on every viewport.
5. Writable channels show a reachable composer. The composer behavior matches backend policy.
6. Restricted channels show a *reason* and at least one *next action*.
7. Owner controls are reachable and consistent across viewports.
8. Invite and member surfaces are first-class.
9. Mobile/tablet navigation keeps rooms and channels reachable.
10. Suggested rooms/channels, starter structure, setup checklist, support state, unread/read state, and restrictions are all connected to **live behavior**, not manifest-only data.
11. The user lands in a furnished chat environment — not a generic Rora shell with chat widgets bolted on.

### 8.2 Surface freedoms (each Verse may vary)

- Navigation model (rails / top-tabs / bottom-tabs / constellation / lobby / single-room-tabs) — within mode constraints.
- Geometry of rails/tabs/drawer/sheet.
- Visual identity (palette, accent, background, typography, density, glyph style) — within recipe's `allowedDesignControls`.
- Copy tone and per-Verse strings.
- Specific first-run task copy.
- Visual treatment of restricted-state strip, empty channel state, pinned/rules strip, member rail grouping.

### 8.3 Whole-Verse chat boundary

In global Rora architecture, Channel Hub is one recipe. Inside a Channel Hub Verse, **Room Network / Messages is the first-class product surface**. Generic feed / profile / settings stay accessible but become secondary. Room/channel controls are exposed natively in the chat shell rather than only in a generic settings page. A visitor lands in a room/channel immediately on entry — not on a generic Verse landing page.

---

## 9. Channel Hub Modes

### 9.1 Large Room Network

**Purpose.** A many-room Verse where multiple semi-independent chatrooms exist under one Verse identity. Public community feel.

**Capabilities required.**

- many rooms; room discovery surface
- room stewards (delegated owner-lite per room)
- public / request / invite visibility per room
- room-level moderation
- owner activity overview (active rooms/channels at a glance)
- unread rollups (channel → room → Verse)
- invite + access-request management queue
- support state visibility
- suggested room and channel structures
- strong navigation (rails default; top-tabs allowed)

**Default variant.** `Public Community`.

**Default starter structure.**

```
Welcome
  start-here  · announcements · rules
Community
  general · introductions · questions
Media
  drops
```

### 9.2 Medium Managed Club

**Purpose.** Curated community with limited purposeful rooms.

**Capabilities required.**

- limited rooms
- owner/mod-approved room creation
- curated onboarding flow
- invite + request flow
- purposeful channels (each channel has a clear topic)
- steward / mod controls where appropriate
- medium-depth activity overview
- stronger identity / profile display

**Default variant.** `Private Club`.

**Default starter structure.**

```
Welcome
  introductions · rules
Lounge
  general · resources
```

### 9.3 Small One Room World

**Purpose.** Small Verse where the whole experience may be one main room with lightweight channel tabs.

**Capabilities required.**

- one main room by default
- simple tabs / channels (3–5 max)
- invite-only / request-access defaults
- prominent member list
- minimal owner overhead
- richer design identity (more design controls exposed)
- short setup checklist
- minimal room stewardship unless explicitly enabled

**Default variant.** `Friend Group`.

**Default starter structure.**

```
Main
  general · plans · media
```

---

## 10. Channel Hub Variant Layer

Variants bundle defaults across design, structure, visibility, permissions, setup, and suggestions. They must not violate the recipe's structural contract.

### 10.1 Public Community

- Mode: Large.
- Visibility: public Verse; rooms default to public; invite-allowed; request-to-join supported.
- Permissions: owner + stewards create rooms; members create channels in open rooms (gated by mode); members post in writable channels.
- Starter: Welcome / Community / Media (full Topic Network).
- Design profile defaults: social-dark palette, electric accent, premium-social typography, comfortable density, rails navigation.
- Setup checklist: customize design · create welcome message · invite first members · assign stewards · choose visibility.
- Suggested objects: off-topic, memes, recommendations, events.

### 10.2 Private Club

- Mode: Medium.
- Visibility: invite-only Verse; rooms default to members-only; some can be invite-scoped.
- Permissions: owner + mods create rooms; members post in open channels; mod approval for new channels.
- Starter: Welcome + Lounge.
- Design profile defaults: refined dark palette, calm accent, refined typography, comfortable density, rails navigation.
- Setup checklist: customize design + banner · write rules · invite first members · pin welcome.
- Suggested objects: resources, events, off-topic.

### 10.3 Creator Fan Hub

- Mode: Large or Medium.
- Visibility: public Verse with members-only inner rooms.
- Permissions: strong owner identity; announcements prioritized; mods help moderate.
- Starter: Hub (announcements, q&a) · Community (general, intros) · (optional) Drops (media).
- Design profile defaults: creator-led palette + banner, bold typography, comfortable density, rails or top-tabs.
- Setup checklist: customize banner · pin welcome · open announcements · share invite link.
- Suggested objects: ama, drops, schedule.

### 10.4 Friend Group

- Mode: Small.
- Visibility: invite-only.
- Permissions: minimal admin; everyone posts everywhere.
- Starter: Main (general, plans, media).
- Design profile defaults: cozy palette, warm accent, expressive typography, comfortable density, bottom-tabs or single-room-tabs.
- Setup checklist: customize background · invite friends · post first message.
- Suggested objects: photos, links.

### 10.5 Study / Project Group

- Mode: Medium.
- Visibility: members-only or request-to-join.
- Permissions: structured; owner curates rooms/channels; pinned resources/rules important.
- Starter: Welcome · Project (planning, decisions) · Resources (links, references).
- Design profile defaults: editorial / archival palette, reduced motion, dense layout, rails navigation.
- Setup checklist: write project goal · pin rules · invite team · pin starter resources.
- Suggested objects: standup, decisions, retro.

---

## 11. Required Logic Systems

This is the system surface Claude Code must implement. Claude Code chooses integration points; this document defines product/system contracts.

### 11.1 Live Channel Contract — **P0**

**Required behavior.**

- Verse entry endpoint returns `rooms[].channels[]` with live IDs.
- Room-list endpoint returns `rooms[].channels[]` with live IDs.
- Every rendered channel row has a stable live `id` from the database — never a manifest-only slug.
- Selecting a channel sets non-null `activeChannelId`.
- First chat fetch on channel select includes `channel_id`.
- Sending to a channel persists `channel_id`.
- Sibling channels do not leak messages.

**Acceptance.** After implementation, a fresh Verse mint of any variant produces, on first load, a frontend whose channel list rows each carry a `data-channel-id` attribute matching `verse_chat_channels.id` rows in the database, and the first user message persisted has `channel_id IS NOT NULL`.

**Owner.** Claude Code/system.

### 11.2 Channel-Scoped Messaging — **P0**

**Required behavior.**

- Messages belong to `(verseId, roomId, channelId)`.
- Channel switching refetches only that channel.
- Composer always posts to the active channel.
- Announcements / read-only channels enforce policy via the channel path (not the legacy room path).
- Legacy room-level fallback is **not** the normal path for Channel Hub Verses. It may remain as a safety net for predefined Verses on the legacy code path, but Channel Hub Verses must use the channel path.

**Owner.** Claude Code/system.

### 11.3 Action Sheet Primitive — **P0**

Channel Hub uses the Action Sheet primitive (newly elevated to global) for:

- Invite sheet (Verse-scoped or room-scoped).
- Create chatroom.
- Edit chatroom (name, glyph, topic, visibility, rules).
- Archive / delete chatroom (with safety prompt).
- Create channel.
- Edit channel (name, kind, topic, posting mode, content shape).
- Channel restrictions / settings.
- Room membership / access management.
- Accept / dismiss suggested channel.
- Design customization sheet.
- Setup checklist task action.
- Member moderation (mute / kick / ban / make mod).
- Message moderation (pin / delete / report).

Each sheet is bound to one or more intents in the runtime. Each is reusable across recipes.

**Owner.** Mixed (sheet primitive: Claude Code; per-sheet content: Codex/UI).

### 11.4 Invite Flow — **P0**

**Required behavior.**

- Topbar Invite affordance and member-rail Invite tile open the same invite sheet.
- Invite sheet supports: copy link · QR · share to Rora user/DM.
- Invite expiry choices (e.g. 7d / 30d / never) and max-uses options.
- Invite respects Verse / room visibility — invite-only rooms produce invite-scoped links.
- Result: share/copy feedback, last-issued list visible to owner, revoke action available.
- Visitors / non-members on a private Verse see appropriate `request access` / `join` / `invited` UI state.

**Owner.** Mixed (endpoint: Claude Code; sheet UI: Codex).

### 11.5 Room Creation / Editing — **P0** (large/medium) · **P1** (small)

**Required behavior.**

- Users with permission (owner / steward where allowed) can create rooms; mode/variant gates apply.
- Create-room sheet: name · topic · glyph/accent · visibility · starter channels · (large mode) steward.
- Edit-room sheet: name · topic · glyph/banner · visibility · rules.
- Archive / delete: confirm sheet, explicit affordance, soft-delete preferred over hard delete.
- Live result: room appears in rail with live ID; live channels appear under it.

**Owner.** Mixed.

### 11.6 Channel Creation / Editing — **P0**

**Required behavior.**

- Owner/mod (per role policy) can create channels inside the active room.
- Create-channel sheet: name · kind (`text` / `announcements` / `media` / `rules`) · topic · read policy · write policy · posting mode.
- Edit-channel sheet: name · topic · pin/unpin · restrictions · slow-mode interval if applicable · archive/delete.
- Live result: channel appears in rail with live ID; composer/restricted-state matches policy.

**Owner.** Mixed.

### 11.7 Permission Model — **P0**

Define and implement the role × action matrix:

| Role | view room | join | request | create room | edit room | archive room | create channel | edit channel | archive channel | invite | approve | post | pin | moderate | configure design | complete setup | view activity |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rora admin | ✓ | — | — | (rare) | ✓ | ✓ | (rare) | ✓ | ✓ | (rare) | ✓ | (rare) | ✓ | ✓ | — | — | ✓ |
| Verse owner | ✓ | n/a | n/a | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Room steward (large) | ✓ | ✓ | — | — | ✓ (own room) | — | ✓ (own room) | ✓ (own room) | ✓ (own room) | ✓ (room-scoped) | ✓ (own room) | ✓ | ✓ (own room) | ✓ (own room) | — | — | ✓ (own room) |
| Channel mod | ✓ | ✓ | — | — | — | — | — | ✓ (own channel) | — | — | — | ✓ | ✓ (own channel) | ✓ (own channel) | — | — | — |
| Member | ✓ (per visibility) | ✓ | ✓ | (mode-gated) | — | — | (mode-gated) | — | — | (variant-gated) | — | ✓ (in writable) | — | — | — | — | — |
| Visitor / requester | (per visibility) | request | ✓ | — | — | — | — | — | — | — | — | — | — | — | — | — | — |

Policies must map to backend enforcement and to UI states (composer, sheet visibility, button disabled-vs-hidden).

**Owner.** Claude Code/system + Codex/UI.

### 11.8 Visibility Model — **P0**

States: `public`, `members-only`, `invite-only`, `request-to-join`, `hidden`, `archived`. Applies to Verse, room, and channel where appropriate.

Affects: discovery surfaces, rails/lists rendering, join/request/invite buttons, composer availability, invite flow behavior, empty/restricted-state copy.

**Owner.** Claude Code/system + Codex/UI.

### 11.9 Composer / Restricted Composer Logic — **P0**

The composer must match backend policy. **Do not render a writable composer for a user who cannot write.**

States:

- can write (full composer)
- read-only announcement (composer replaced by reason+react+jump strip)
- mod-only (composer hidden for members; reason strip with "ask a mod")
- owner-only (composer hidden for non-owners; reason strip)
- request access (composer replaced by `request access` button + rule preview)
- join required (composer replaced by `join` button)
- slow mode waiting (composer enabled; send shows countdown)
- archived channel (composer hidden; reason strip with "this channel was archived")
- hidden / unavailable (composer absent; channel may not even render)

Every restricted state requires: reason (plain language) + next action (≥1) + no fake-enabled composer.

**Owner.** Codex/UI (with policy fields from Claude Code).

### 11.10 Suggested Objects — **P0** (acceptance flow) · **P1** (room-aware variation)

**Required shape.**

```
{
  "chatroomSlug": "community",
  "slug": "feedback",
  "kind": "text",
  "reason": "Give the owner signal."
}
```

**Required behavior.**

- Suggestions are room-aware (each suggestion names its target chatroom slug) or explicitly global.
- Accept creates a real live channel/room via the same CRUD path; the suggestion disappears.
- Dismiss persists (per Verse) so suggestions don't re-appear; or is clearly local-only and labeled as such.
- Accepted suggestions update the setup-checklist where relevant.
- Suggestion sets vary by mode and variant.

**Owner.** Mixed.

### 11.11 Setup Checklist — **P0** (state persistence) · **P0** (task → real action wiring)

Setup checklist becomes real owner activation, not local UI.

**Required behavior.**

- Setup tasks are mode/variant-aware (variant defines the default task list).
- Tasks complete when real underlying actions happen (e.g. "invite first members" completes when ≥1 invite is sent).
- Task state persists server-side and cross-device.
- Tapping a task opens the correct action sheet.
- Tasks are hidden from users who can't act on them.
- Checklist auto-dismisses at 100% complete with a one-time confirmation.

**Example task families.**

- customize design
- create first room (large only)
- create starter channels
- write rules
- pin welcome
- invite first members
- choose visibility
- assign steward (large only)
- review support settings

**Owner.** Mixed.

### 11.12 Activity Overview / Read-Unread — **P1**

**Required behavior.**

- Per-channel unread markers via `channel_reads(member_subaccount_id, channel_id, last_read_at, muted)`.
- Room-level unread rollup (sum of unreads in member-accessible channels in that room).
- Verse-level rollup (sum of room-level rollups).
- Read marker updated on channel view (with a small dwell threshold) and on send.
- Owner activity-overview surface shows active rooms/channels in last N hours.
- Stewards see room-scoped activity.
- Members see personal unread state.
- Muted channels excluded from rollups.

**Owner.** Claude Code/system + Codex/UI.

### 11.13 Pins / Rules — **P1**

**Required behavior.**

- Rules + pins are real system data (`channel_pinned_messages`, `room_rules`, `channel_rules`).
- Pins exposed in compiled payload and live API; pinned strip appears when non-empty.
- Owner / mod / steward can pin/unpin within permission scope.
- "Read rules" and "See pinned" actions wired to real surfaces (sheet or scroll-to).

**Owner.** Mixed.

### 11.14 Member / Presence Surface — **P1**

**Required behavior.**

- Member rail uses live membership; uses live presence where available.
- Owner / mod / member grouping; room steward highlighted in large mode.
- Current user always rendered.
- Invite affordance always present in rail foot.
- Presence groupings only rendered if the data supports them; do not fake "online/offline."

**Owner.** Claude Code/system + Codex/UI.

### 11.15 Mobile / Tablet Navigation — **P0**

**Required behavior.**

- Drawer uses live rooms/channels from the live API, not manifest-baked rows.
- Channel selection on mobile sets a live `channel_id`.
- Room/channel navigation reachable at every viewport (no silent CSS-hide).
- Tablet adaptation uses native tabs/rails per mode and variant; not just CSS-hidden desktop columns.
- Mobile invite / create / settings reachable via the action sheet primitive.

**Owner.** Mixed.

### 11.16 Whole-Verse Chat Boundary — **P1**

Decisions to make and spec out:

- Canonical landing surface for Channel Hub Verses: `messages` (active room → active channel).
- `/messages` is the primary route; the platform feed/profile are secondary.
- Generic settings accessible via owner sheet, but chat-native owner controls (rooms, channels, invites, rules, restrictions) are first-class in the chat shell.
- Visitor / not-yet-joined entry: landing on a public/visible room's pinned + rules with a `join` / `request access` action — not on a generic Verse landing page.
- Onboarding lands a new member directly in `#welcome` or the equivalent channel.

**Owner.** Mixed.

---

## 12. Required User Flows

### 12.1 Owner mint flow (every variant)

1. Owner picks Channel Hub recipe in builder.
2. Builder asks for mode (Large / Medium / Small) and variant (preset list per mode).
3. Builder asks for minimal design choices (palette / accent / banner) — the rest defaults from variant.
4. Builder submits → compiler → manifest → Verse Engine mints.
5. Owner lands inside the new Verse on the variant's default landing channel.
6. Setup checklist strip appears in stage with mode/variant-specific tasks.
7. Owner can immediately customize design via the Design sheet, invite via the Invite sheet, post, and edit rooms/channels.

### 12.2 Member first-visit flow

1. Member follows invite link (or joins a public Verse).
2. Lands in the variant's default landing channel.
3. Sees welcome pinned strip (if non-empty) + a one-time member-onboarding prompt ("say hi in #introductions").
4. Can navigate rooms/channels at every viewport.
5. Can invite (if variant allows) via the same invite primitive.

### 12.3 Visitor / request-access flow

1. Visitor lands on a public-but-restricted Verse / room / channel.
2. Sees Verse name + room/channel topic + rules preview + `request access` button.
3. Tap → request submitted → owner notified (notification primitive) → approve/deny via owner sheet.
4. Visitor sees `pending` state until acted on.

### 12.4 Owner room/channel CRUD flow

1. Owner taps `+` in room rail (large) or `+ new channel` foot of channel column.
2. Action sheet opens with the relevant form (room or channel).
3. Submit → live record created → rail updates with live ID → owner is immediately able to message.

### 12.5 Suggested-channel acceptance

1. Owner sees suggested channel as a dashed row under its target chatroom.
2. Tap → confirm sheet (creates real channel via CRUD endpoint).
3. Channel appears as a live row; suggestion disappears; setup checklist updates if relevant.

### 12.6 Restricted-channel access request

1. Member opens a restricted channel.
2. Composer is replaced by a reason+action strip.
3. Tap `request access` → request sent.
4. Owner gets a notification + can act from the access-management sheet.

### 12.7 Design customization

1. Owner opens Design sheet (from Owner ▾ or setup checklist).
2. Sheet exposes only `recipe.designPrimitive.controlsExposed` for the current mode.
3. Owner picks palette / accent / banner / typography / density / etc.
4. Submit → builder_config.designProfile updated → compiler revalidates → manifest re-emits tokens → blocks re-render.

---

## 13. Required Action Sheets / Control Surfaces

Each is a reusable Action Sheet primitive instance, bound to one or more intents:

- **Invite Sheet** — `INVITE_TO_VERSE`, `INVITE_TO_ROOM`.
- **Create Chatroom Sheet** — `CREATE_CHATROOM`.
- **Edit Chatroom Sheet** — `EDIT_CHATROOM`, `ARCHIVE_CHATROOM`, `DELETE_CHATROOM`.
- **Create Channel Sheet** — `CREATE_CHANNEL`.
- **Edit Channel Sheet** — `EDIT_CHANNEL`, `EDIT_CHANNEL_RESTRICTIONS`, `ARCHIVE_CHANNEL`, `DELETE_CHANNEL`.
- **Channel Restrictions Sheet** — read/write policies, posting mode, slow-mode interval, content shape.
- **Pin / Rules Sheet** — manage pinned messages and per-channel rules.
- **Access Management Sheet** — approve/deny join requests; remove members; assign steward / mod / owner.
- **Member Moderation Sheet** — per-member actions (mute / kick / ban / make mod / message).
- **Message Moderation Sheet** — per-message actions (pin / delete / report).
- **Accept-Suggestion Sheet** — confirms creation of a suggested room/channel.
- **Design Customization Sheet** — Design Primitive control surface, gated by `recipe.designPrimitive.controlsExposed`.
- **Setup Task Sheet** — per-task entry surface that routes to the right action.
- **Owner Activity Sheet** — quick overview surface for active rooms/channels + access-request queue.

Sheet patterns (visual + behavioral) are owned by the Action Sheet primitive. Channel Hub binds intents to sheets; it does not redefine sheet chrome.

---

## 14. Permission / Visibility Model

(See §11.7 and §11.8.) Map every action to a backend policy check and a UI state. Three rules:

1. **No fake-enabled controls.** If a user can't perform an action, the control is hidden — not ghosted-disabled — unless visibility itself is informative (e.g. "owner-only" pill on a sheet entry).
2. **Backend is source of truth.** UI never grants permissions; it reflects them.
3. **Visibility is enforced at every level.** A hidden channel does not appear in the rail. A hidden room does not appear in the room list. A hidden Verse does not surface in discovery.

---

## 15. Mobile / Tablet / Desktop Behavior

### 15.1 Desktop (default skin, Large mode)

Five-region shell: identity strip · room rail · channel column · stage · member rail. All scrollable independently. Composer sticky in stage. Sticky channel header. Default skin specifics live in the viewing artifact `Channel Hub Blueprint.html` (v3A).

### 15.2 Tablet

Room rail kept at 64px. Channel column + member rail merge into a 240px right column with `channels` / `members` tabs. Identity strip collapses search to icon at 1024–1279px but keeps Invite and Owner ▾. No silent region removal; if a region is hidden, its data is reachable through the tab system.

### 15.3 Mobile

First screen: active channel. Top row: drawer trigger · channel name · ⋯ · members count badge. Tab strip: `chat · pinned · members · about`. Side drawer (75% width) with horizontal room glyph strip + vertical channel list. Drawer is **wired to live runtime**, not manifest-only data. Composer always docked above the keyboard. Owner controls accessed via owner sheet from top-bar ⋯.

### 15.4 Variant-driven navigation

Mode / variant chooses navigation skin (rails / top-tabs / bottom-tabs / single-room-tabs / lobby). Each skin satisfies the same contract: rooms and channels reachable at every viewport; composer reachable on writable channels; restricted state honest.

---

## 16. Acceptance Criteria

A Channel Hub Verse on v3A is acceptable when:

### 16.1 Live runtime contract (P0)

- Fresh mint of any variant produces live channels in the database AND live channels visible in the frontend rail with live IDs.
- First user message sent on first load has `channel_id IS NOT NULL`.
- Channel switch refetches by `channel_id`.
- Sibling channels do not leak messages.
- Mobile drawer renders ≥1 live room and ≥1 live channel for the variant's starter.

### 16.2 Action sheets (P0)

- Invite, create-room, create-channel, edit-channel, edit-restrictions, accept-suggestion sheets all exist and connect to real endpoints.
- Owner ▾ exists and routes to relevant sheets.

### 16.3 Composer / restricted policy (P0)

- For every restriction (announcement, slow-mode, members-only, read-only, archived), the composer state matches policy from the backend.
- Restricted state shows reason + ≥1 secondary action.
- No fake-enabled composer for users who cannot write.

### 16.4 Design Primitive v1 (P0)

- Owner can change palette, accent, banner, typography bucket, density, surface style.
- Choices flow through `builder_config.designProfile` → compiler → manifest → tokens → blocks.
- Compiler rejects controls outside `recipe.designPrimitive.controlsExposed`.
- Two visually distinct Verses can be minted on the same recipe by changing the design profile only.

### 16.5 Mode / variant separation (P0)

- The compiler accepts a `(mode, variant)` pair and emits a different starter structure, default visibility set, default permission set, default setup checklist, and default suggested-objects set per pair.
- A Small/Friend-Group Verse does not silently morph into a Large/Public-Community Verse via settings.

### 16.6 Setup checklist (P0)

- Tasks persist server-side via `setup_checklist_tasks` (or equivalent).
- Tasks complete on real underlying actions, not local UI dismissals.
- Checklist auto-dismisses at 100%.

### 16.7 Suggested objects (P0)

- Suggestions carry a `chatroomSlug`.
- Accept creates a live record via the CRUD endpoint.
- Dismiss persists per Verse.

### 16.8 Permissions / visibility (P0)

- Backend enforces every action.
- UI hides (or, where informative, badges) actions the user cannot perform.
- Visibility states `public / members-only / invite-only / request-to-join / hidden / archived` map to coherent UI states.

### 16.9 Tests (P0)

- Tests cover the live API path, not only visual mocks.
- A test mints a Channel Hub Verse, asserts `rooms[].channels[].id` is non-null, sends a message via the frontend, and asserts the persisted row has `channel_id` populated.
- A test mints two Verses with different `(mode, variant, designProfile)` and asserts they differ visually and structurally.
- Aesthetic predefined Verse regression screenshot remains intact and meaningful (not a near-blank PNG).

### 16.10 Whole-Verse chat boundary (P1)

- Channel Hub Verse landing is the active channel, not a generic Verse landing page.
- Generic settings remain reachable but secondary.

---

## 17. Claude Code Implementation Handoff

**Implement, do not redesign.** This handoff defines product contract and acceptance criteria. Claude Code decides exact integration points in the existing Rora codebase.

### 17.1 Order of work

1. **Restore live runtime contract first** (§11.1, §11.2). Live rooms must deliver live channels with live IDs to the frontend. Channel-scoped messaging must work end-to-end. **No visual polish is meaningful until this is done.**
2. **Wire dead action intents** (§11.3, §13). Owner ▾, Invite, +new-channel, +new-room, channel ⋯, member ⋯ all open real sheets that hit real endpoints.
3. **Implement Action Sheet primitive** (§11.3, §13). Channel Hub is the first heavy consumer; the sheets must be reusable.
4. **Align composer / policy** (§11.9). Composer state matches backend policy; restricted state shows reason + action.
5. **Make suggestions, setup, read/unread, pins real** (§11.10–§11.14). No primitive can stay cosmetic.
6. **Implement Design Primitive v1** (§6). Define recipe-safe controls, builder_config schema, compiler validation, manifest tokens, block consumption. Channel Hub is the first consumer.
7. **Implement mode/variant separation** (§9, §10). Compiler accepts `(mode, variant)`; emits per-pair defaults.
8. **Mobile/tablet live navigation** (§11.15). Drawer subscribes to live runtime. Tablet tab right-column actually exists.
9. **Whole-Verse chat boundary** (§11.16). Landing on the active channel, not the generic Verse page.
10. **Tests covering real API path** (§16.9).

### 17.2 Integration latitude

Claude Code chooses:

- whether the live channel inclusion in the room-list endpoint is a join, a separate fetch, or a denormalized payload field
- whether `channel_reads` is the read-marker table name or whether to reuse an existing structure
- whether the Action Sheet primitive lives in `rora-frontend/src/shared/sheets/` or a similar shared module
- whether design tokens are exposed as CSS variables, a tokens object on `verseRuntimeContext`, or both
- whether mode and variant are separate columns or a composite field on `verses`
- whether setup-task completion is event-driven or polled

Claude Code does NOT choose:

- whether live channels reach the frontend (mandatory)
- whether messages are channel-scoped (mandatory)
- whether the Design Primitive is recipe-aware (mandatory)
- whether the recipe owns its own auth/storage/profile schema (it must not)

### 17.3 What to preserve

- The existing five-region shell visual structure.
- Compiler recipe metadata + starter rooms/channels (they exist; the bug is downstream).
- The `verse_chat_channels` table and CRUD endpoints (already in place; they must be reached by the frontend properly).
- Region policy `four_region_chat` (or whatever it currently is) gating on `recipe.key === 'channel_hub'`.
- Aesthetic predefined Verse must not regress.

### 17.4 What to throw away

- The manifest-baked channel-row fallback the frontend currently relies on. After P0, the frontend reads only live channels.
- Any test that asserts only mocked routes; replace with tests that hit the live API path on a freshly minted Verse.
- The current "one fixed layout per recipe" assumption; replace with `(mode, variant, designProfile)` → distinct rendered result.

### 17.5 What to coordinate with other systems

- **Shared Verse Core.** Permission model, visibility model, memberships, support attachment all live here. Channel Hub binds to them.
- **Notification primitive.** Access-request notifications, invite-received notifications.
- **Storage / media.** Banner/background uploads go through the platform media primitive, not a Channel Hub-only path.
- **Predefined Verses.** Aesthetic uses the legacy room-level path; Channel Hub Verses must not break that path.

---

## 18. Open Implementation Questions

Items Claude Code must answer during implementation. Do not pretend these are settled.

1. **Live channel delivery shape.** Should the room-list endpoint embed `channels[]` directly, or should the frontend issue a follow-up `GET /verses/:id/rooms/:roomId/channels` call? Recommendation: embed for Channel Hub Verses (small N); revisit if N grows.
2. **Channel ID stability across mint.** Are starter channels created at mint time with stable IDs, or does the frontend create them on first interaction? Recommendation: at mint, in the compiler/service path, so they exist before first paint.
3. **Mode migration.** Should mode migration ever be supported? If yes, what is the migration contract? Recommendation: defer until v4. Document that mode is immutable for v3A.
4. **Steward role data model.** Is steward a per-room role row (`room_stewards`) or a flag on `room_memberships`? Recommendation: per-room role row for clean audit.
5. **Setup-task completion event source.** Are tasks completed via explicit `POST /setupTasks/:id/done` calls from the UI, or are they derived from underlying action events (e.g. "invite sent" auto-completes "invite first members")? Recommendation: derived where possible (better UX); explicit fallback for ambiguous tasks.
6. **Design token transport.** Are design tokens delivered as CSS variables, a JSON token object on `verseRuntimeContext`, or both? Recommendation: both — CSS variables for performance; JSON for blocks that need to reason about tokens (e.g. picking a glyph style).
7. **Variant fork vs. variant configuration.** Is a variant a fork of the recipe code, or a configuration record? Recommendation: configuration record (`variant_id`) with per-variant defaults stored alongside the recipe — never a code fork.
8. **Read-marker dwell threshold.** What is the dwell time before a channel is marked "read"? Recommendation: 1.5s focused + scrolled-to-bottom OR explicit send.
9. **Slow-mode countdown source.** Server-issued `retry_after` or client-side calculation from `slow_mode_seconds`? Recommendation: client-side display, server-enforced on send.
10. **Whole-Verse landing URL.** Is the landing route `/v/{slug}` (redirecting to last-room) or `/v/{slug}/r/{roomSlug}/c/{channelSlug}`? Recommendation: the latter for shareability, with a `/v/{slug}` redirect.
11. **Per-room invite scope.** Are room-scoped invites a separate token, or do they reuse Verse-scoped invites with a `targetRoomId`? Recommendation: same token, with `targetRoomId` field.
12. **Action Sheet primitive scope.** Should the primitive be ported into Aesthetic Verse retroactively? Recommendation: yes in a later pass; not part of v3A.
13. **Design Primitive opt-in for predefined Verses.** Does Aesthetic Verse opt into the Design Primitive, or does it keep its hand-built design? Recommendation: keep hand-built for v3A; Design Primitive is self-Verse-only.

---

## 19. Closing

The previous design pass under-specified the system contract and over-specified one visual. v3A inverts that:

- Channel Hub is reframed as a recipe inside the corrected Rora hierarchy.
- The recipe has a structural contract and a surface-freedom contract — different Verses on it must look and behave very differently.
- The live runtime contract is named as the **single P0 root failure** and must be repaired before anything else.
- Global primitives (Action Sheets, Setup Checklist, Suggested Objects, Design Primitive) are elevated out of the recipe and into reusable platform systems.
- The Design Primitive v1 is specified as Channel Hub's first reusable customization output.
- Modes (Large / Medium / Small) and variants (Public Community / Private Club / Creator Fan Hub / Friend Group / Study or Project Group) are made first-class.
- Action sheets, permissions, visibility, composer policy, suggestions, setup, pins, reads, presence, and navigation are each defined as system contracts with acceptance criteria.
- Claude Code is handed a clear order of operations and explicit latitude on integration choices.

The viewing artifact (`Channel Hub Blueprint.html`, v3A) renders this material visually for review. This `.md` file is the authoritative spec for downstream ingestion.

— end of v3A spec —
