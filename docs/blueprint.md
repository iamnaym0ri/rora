# Verse Creator Reconstruction — Implementation Blueprint

**Codename:** Verse Studio
**Agent:** Claude Design
**Mode:** Design reconstruction blueprint (system contract) + standalone HTML design spec
**Scope:** Verse Creator / Verse Builder only — birth process for every self-made Verse
**Date:** 2026-06-17
**Status:** v1 — full creator renovation; catalog-driven; behavior-first preview; Command Panel handoff
**Companion design artifact:** `docs/design/verse-creator-reconstruction-spec.html` (the authoritative UI source; this `.md` is the authoritative system + implementation contract)
**Builds on:** `HYBRID_CLUB_HEARTH_OPENHOURS_BLUEPRINT.md` (recipe model, Prompt Engine, primitives), Channel Hub v3A recipe model, certified Command Panel handoff.

> **Read order for implementers.** This `.md` is the contract. The `.html` spec is the visual truth. Build to both. Where the two ever disagree, the `.html` wins on *look*, this `.md` wins on *behavior, data, and sequencing*.

---

## 1. Executive Summary

The Verse Creator is the **birth process for every self-made Verse**. Today it behaves like an internal compiler form: it asks the user to pick an *archetype*, a *recipe*, a *variant*, a *default surface*, a *navigation posture*, and a *support posture* — internal taxonomy — before the user has any sense of what they are actually making. The preview is weak, the language leaks implementation, choices are scrambled across stages, and `template_key: "aesthetic_club"` quietly rides along under the hood.

This blueprint specifies **Verse Studio**: a complete renovation of the creator that is **outcome-first, behavior-previewed, and catalog-driven.**

Three structural moves define the redesign:

1. **Lead with the lived outcome, not the taxonomy.** The user first names the place, then chooses *a kind of place* in human language (a cozy always-on room; a scheduled ritual room; a structured community), then shapes how it works. Internal terms (archetype, variant, default surface, `template_key`) never reach the user.

2. **The preview is the product, not a thumbnail.** A persistent, behavior-first **Live Preview** sits beside every step and shows what the Verse *becomes* — Hearth's mood band and always-on prompt, Open Hours' live ritual and countdown, Channel Hub's rooms — in both **member view** and **owner view**, on **desktop and mobile**. The preview is never a generic gradient card.

3. **The creator is a catalog-driven product studio, not a hardcoded recipe wizard.** Recipe cards, behavior controls, support-system lists, and previews are **rendered from catalog + compile-preview data**. A new recipe added to the backend appears in the creator with a polished generic card, capability-driven controls, and a capability-driven preview — **without a creator rebuild**. Hearth / Open Hours / Channel Hub are canonical examples with rich custom previews, not the permanent universe.

After create, the creator routes to the compiled backend default surface and **hands off into the certified Command Panel Setup flow** — it does not spin up a separate owner-control mental model.

**One pass vs. two.** The work splits cleanly into **Phase A — contract cleanup (Claude Code)** and **Phase B — visual creator rebuild (Codex)**. The contract bugs (default-surface mismatch, post-create routing, `aesthetic_club` leakage, Hearth/Open Hours rooms-channels mislabel, dynamic-fallback contract) should land *before or alongside* the visual rebuild so the new UI never has to compensate for a lying backend. See §18.

---

## 2. Current Problem Statement

The creator is **functional and wired to real backend contracts** — it is not broken; it is *mis-framed*. The problems are problems of meaning, not plumbing:

- **The user cannot answer the five questions that matter:** *What am I making? What will members do? What can I control later? What systems come attached? What happens after I click create?*
- **Internal lingo is primary.** "Archetype menu," "recipe," "variant," "scale mode," "default surface," "navigation posture," "support posture," "region policy," "compiler preview," and `aesthetic_club` are all user-facing or one click away.
- **Taxonomy precedes outcome.** Stage 2 asks the user to choose between "Mixed Club / Media Community / Collection Verse / Chat Community / Editorial Verse / Gallery Verse" before they understand any lived result. Style/palette is chosen before product shape is understood.
- **The preview is weak.** A "My Verse Carousel" panel shows a name, a gradient, and "Add 1–4 showcase metrics" — it never shows the actual product behavior.
- **Support systems are invisible.** The user cannot tell which systems are included at launch, optional, required, owner-configurable, or platform-managed.
- **Choices are scrambled.** Identity, product type, visuals, support, room structure, privacy, and feature toggles are mixed across overloaded stages (Stage 4 alone mixes invite-policy, board-collection, discovery rail, chat-room seeding, and support posture).
- **Rooms/channels language is wrong for soft-presence recipes.** Hearth and Open Hours are single-room recipes; surfacing "Seed chat rooms," "0 rooms / 0 channels," "Messages requires rooms" actively misleads.
- **Post-create handoff is wrong.** Create currently opens an older owner-panel mental model instead of the certified Command Panel Setup.

The redesign's success test: a first-time owner finishes the creator able to say *"I designed a live social place and I understand what it will become"* — not *"I configured a template compiler."*

---

## 3. Screenshot Audit (current builder, all stages)

The user supplied screenshots of the live builder. Findings, stage by stage, with the design response.

| Stage | Observed (current) | Core problem | Design response |
|---|---|---|---|
| **1 — Identity** | Dark modal; name / slug / tagline / description; right "My Verse Carousel" preview; "Stage 1 of 5." | Clearest stage, but only captures identity — teaches nothing about the product outcome; preview is a gradient. | Keep as **Step 1 · Name the place**. Add a live identity card in the preview, URL preview, and name rendered into the real shell chrome. Semantic stepper replaces "Stage n of 5." |
| **2 — Pick the kind of Verse** | "Archetype menu" cards: Mixed Club, Media Community, Collection Verse, Chat Community, Editorial Verse, Gallery Verse; "N planned recipes" / "1 recipe available"; generic right preview. | User picks **internal taxonomy** before understanding the lived result; most cards look alike; "planned recipes" exposes build state. | **Step 2 · Choose the kind of place** becomes an outcome gallery (`DynamicRecipeGallery` of `OutcomeRecipeCard`s) keyed on *what members do / what the owner controls / best for / not for / systems included / change-later & structural labels*, with a real behavior thumbnail. Unbuildable archetypes are hidden or shown as honest "coming soon," never as primary choices. |
| **2 — Style / palette** | "Style profile" cards (Minimal, Editorial, Dense Command, Gallery, Social Dark, Soft Community); hero-visual palette/image; few colors; weak preview. | Visual choices happen **before product shape is understood**; preview doesn't show the result. | Moved to **Step 4 · Look & feel**, *after* the kind and shape are chosen. Every visual choice re-renders the Live Preview in real time. Style names become plain ("Calm / Editorial / Command / Gallery / Social / Soft"). |
| **3 — Structure** | "Recipe menu," "Base layout default" (Multi-panel workspace / Single-stage surface), "Default home surface" (Feed / Messages / Board / Profile / Settings), "Use a drawer for control links?" | Pure layout knobs; "recipe," "default surface," "drawer" unexplained; rooms/surface language misleads for Hearth/Open Hours. | **Step 3 · Shape how it works** becomes a **recipe-specific** configurator framed as *member experience*, driven by recipe capability metadata. Layout primitives are derived from the recipe, not chosen as raw knobs. |
| **3 — Feed posture / content model** | "Text only / Text + image / Long video / Short video," composition (Text first / Image first), feed posture (Trending / Latest), navbar posture (Standard / Control / Quiet). | Useful controls framed as a pile of knobs, not as member experience. | Folded into Step 3 as plain choices ("What do members mostly share?", "What rises first — what's active, or what's newest?"), shown only when the recipe declares the capability. |
| **4 — Access / support / rooms** | Invite only / Unlisted; collect boards / discovery rail / seed chat rooms toggles; "Required support" / "Requestable support" cards; generic preview. | One overloaded step mixing privacy, support, structure, rooms, launch behavior, feature toggles; can't tell what's included/optional/required/platform-managed. | Split: **Step 5 · Access & safety** owns privacy + safety + support visibility via `SupportSystemsPanel` with explicit **included / optional / platform-managed / deferred** status. Room/structure toggles only appear for recipes that have rooms (never Hearth/Open Hours). |
| **5 — Review** | Table summary (Name, Slug, Tagline, Archetype, Style, Tone, Structure…); "Compile OK"; "Resolved: hybrid_club → (none) → (none)"; "1 rooms · 0 channels"; "Create my Verse." | Verifies config; reads like a compiler confirmation, not a launch preview; exposes resolved-token internals and "0 channels" for a single-room recipe. | **Step 6 · Launch preview** becomes a real day-one preview: member view, owner view, Command Panel Setup preview, attached support systems, setup checklist, plain-language runtime surfaces, calm warnings, change-later vs structural. "Compile OK" and resolved tokens move to an optional advanced/debug disclosure. |

A note observed in the screenshots: the resolved line reads `hybrid_club → (none) → (none) · — · —` with `Archetype: Hybrid Club` and `template_key` implied. **`aesthetic_club` / `template_key` and resolved-token strings must never be primary user-facing copy.**

---

## 4. Repo Context Audit — what implementers must verify before building

The reports and screenshots are guidance; **the repo is source truth.** Before Phase B, verify the current state of each file below and reconcile any drift against this blueprint. (Paths from the brief; confirm against the live tree.)

**Creator / builder frontend**
- `rora-frontend/src/pages/VerseCreatorFlow.jsx` — current 5-stage flow; the file being replaced.
- `rora-frontend/src/verseBuilderCatalog.js` — catalog shape consumed by the UI; the dynamic contract lives or dies here.
- `rora-frontend/src/main/sections/VersesSection.jsx` — entry point / "My Verses" surface that launches the creator and receives the created Verse.
- `rora-frontend/src/verseNav.jsx` — post-create navigation; must route by compiled default route, not local state.
- `rora-frontend/src/index.css`, `rora-frontend/src/main/main.css` — design tokens to reuse (do not invent a new palette).

**Catalog / compiler / builder backend**
- `backend-logic/verseArch/verseController.js`, `verseService.js` — `GET /verses/builder/catalog`, `POST /verses/builder/compile-preview`, `POST /verses/create` shapes.
- `backend-logic/verseArch/templateCompiler/*` — compile-preview output, `progressBuild`, `payloadPreview`, resolved manifest + default route.
- builder catalog / preview / diversity-presentation files; recipe / variant / starter definitions; design-control definitions; support-systems metadata.

**Recent recipe / runtime systems** (verify current truth — these moved recently)
- Hearth recipe; Open Hours recipe; Channel Hub recipe; Prompt Engine; Hearth Core / GA; Open Hours Cadence / GA; Command Panel final certification + visual refinement.

**Command Panel handoff target**
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`, `commandPanelMembersSection.jsx`, `selfVerseCommandLauncher.jsx`, `selfVerseCommandLauncher.css`; command provider / context / action-sheet files.

**Audit output required (deliverable of Phase A kickoff):** a short reconciliation note recording, for each of the three endpoints, the *actual* field names returned, the *actual* `template_key` value posted, the *actual* default-surface resolution, and any catalog presentation gaps for Hearth / Open Hours (missing variant/starter copy). The UI contract in §10 must be keyed to the verified field names, not to the names assumed here.

### 4.1 Verified repo findings (this pass — `iamnaym0ri/rora@main`)

The design pass inspected the live repo directly. The following are **confirmed facts**, not assumptions; build to them.

1. **Endpoints are live and authed.** `verseController.js` mounts `GET /verses/builder/catalog` (`verseService.getBuilderCatalog`), `POST /verses/builder/compile-preview` (`previewBuilderCompile`, rate-limited 30/60s), `POST /verses/create` (`createVerseInstance`), plus `PATCH /verses/:id/admin/config` and `GET /verses/:id/admin/overview` (the control-plane snapshot the Command Panel reads). Setup-task completion (`POST /:id/setupTasks/:taskKey/done`), recipe-state hydration (`GET /:id/recipeState`), and recipe migration (`POST /:id/recipe/migrate`) already exist — reuse them for the handoff and change-later story, do not invent new ones.

2. **The runtimes for Hearth & Open Hours already ship.** `verseController` mounts `promptEngineRoutes` (Phase 2), `hearthCoreRoutes` (Phase 3, ambient mood + presence traces), `cadenceRoutes` (Phase 5, Open Hours rituals/scheduler), and `openHoursGARoutes` (Phase 6, archive/streaks/featured). The backend dirs confirm it: `promptEngine/`, `ambientRoomState/`, `presenceTrace/`, `hearthCore/`, `hearthGA/`, `openHoursCadence/`, `openHoursGA/`. **The Prompt Engine, Ambient Mood, Presence Trace, Cadence, Archive, and Streak systems are real and running.**

3. **But the *builder catalog* does not expose them as selectable recipes yet.** `verseBuilderCatalog.js` still ships the **old archetype menu** — `media_social`, `boards_collections`, `chat_community`, `editorial_journal`, `gallery_showcase`, `hybrid_club` — as a hardcoded fallback (`VERSE_ARCHETYPE_OPTIONS`). `VerseCreatorFlow.jsx` fetches `/verses/builder/catalog` and *does* render `catalog.archetypes[].recipes[].variants[].modes[].starters[]` when present, but the in-file comment states the recipe model is **"currently `chat_community → channel_hub`"** only. **Gap → Phase A:** register `hearth` and `open_hours` as recipes in the builder catalog (under `hybrid_club`) with full presentation + capability metadata, so the creator can surface them. Their runtimes are ready; only the *builder* entry is missing.

4. **`template_key: "aesthetic_club"` is hardcoded** in both the compile-preview POST and the create POST inside `VerseCreatorFlow.jsx`. A boundary banner in the file confirms: *"Single template hard-coded today (`aesthetic_club`)… the request contract still targets the single `aesthetic_club` compiler entry while runtime diversity comes from builder-config presets."* It must stay internal; strip from all user-facing copy.

5. **Both contract bugs are confirmed verbatim.** (a) Selecting a recipe runs `setDefaultSurface("messages")` (in the catalog-default effect *and* the recipe-select handler) — the default-surface mismatch. (b) `create()` navigates to `` `/verse/${verseSlug}/${builderConfig.defaultSurface || "feed"}` `` — routing off **local** builder state, not the compiled manifest's default route. Both are in §17.

6. **compile-preview already returns a visual payload.** The flow reads `livePreview.progressBuild.visual.{designTokens, previewCards, layoutSketch, starterRooms}` and `payloadPreview`. The new `LivePreviewPanel` should consume these (§11) rather than maintaining a hand-built React mirror — the in-file comment explicitly wants "the real region/feature map the compiler will emit, not a hand-maintained React mirror."

7. **Support-systems source exists.** `controlPlane/roraSupportCatalog.js` (large) + `supportPolicyStore.js` + `controlTaxonomy.js` are the source of truth for the `SupportSystemsPanel` status model (§14) — drive status from there, do not hand-author it.

---

## 5. Product Vision

> **Verse Studio is where a person designs a live social place and understands what it will become — before it exists.**

The creator should feel like a **product studio**, not a settings form:

- **Outcome-first.** Every choice is framed as *what members will do* and *what the owner will control*.
- **Behavior-previewed.** A persistent live preview renders the actual product loop for the selected recipe, in member and owner views, on desktop and mobile.
- **Honest.** Included / optional / required / platform-managed / deferred is always legible. Nothing is implied live that is deferred.
- **Guided, not interrogating.** A semantic stepper with meaningful names; calm copy; no compiler vocabulary.
- **Catalog-driven.** The studio reflects whatever the catalog/compiler knows. New recipes belong from the start.
- **Continuous with Rora.** Same dark visual language as Rora Main, the certified Command Panel, and the Hybrid Club recipe UI — but purpose-built for creation, and far more visual and explanatory than the current modal.

---

## 6. Dynamic Catalog-Driven Architecture (hard requirement)

**The creator must not need a reconstruction every time a recipe is added.** This is the central architectural requirement and the thing most likely to be violated by an implementer in a hurry.

### 6.1 Design principle

> The creator is a catalog-driven product studio, not a hardcoded recipe wizard. If the database / catalog / compiler knows about a recipe, the frontend reflects it as if it belonged from the start.

The frontend **must not** hardcode Hearth / Open Hours / Channel Hub as the entire universe. They are **canonical examples with rich custom enhancements**, not permanent hard limits.

### 6.2 The layered rendering model

Every recipe-dependent surface (cards, controls, previews, support lists) resolves through three layers, with a fourth safety net:

```
1. Generic recipe renderer        ← always works from catalog data
2. Recipe-specific enhancement    ← rich, bespoke UI for known recipes (opt-in)
3. Capability-driven fallback     ← for new recipes lacking bespoke UI
4. Missing-metadata safety        ← never blank/broken; report gaps for cleanup
```

**Layer 1 — Generic recipe renderer.** Renders any recipe from catalog presentation metadata: `title`, `description`, `bestFor`, `notFor`, `memberBehavior`, `ownerControls`, `supportSystems`, `designTokens`, `capabilities`, `structuralLabel`, `changeLater`. This is the floor; every recipe gets a polished card and configurator from this alone.

**Layer 2 — Recipe-specific enhancement.** A registry maps `recipe.key → { card?, configurator?, preview? }`. Hearth, Open Hours, and Channel Hub register rich previews and bespoke control groupings. The registry is **lookup-by-key with graceful fallthrough** — a missing entry falls to Layer 1/3, never throws.

```js
// pseudo-contract — NOT a hardcoded switch on the recipe set
const ENHANCEMENTS = {
  hearth:      { preview: HearthPreview,     controls: hearthControlGroups },
  open_hours:  { preview: OpenHoursPreview,  controls: openHoursControlGroups },
  channel_hub: { preview: ChannelHubPreview, controls: channelHubControlGroups },
};
function enhancementFor(key) { return ENHANCEMENTS[key] ?? {}; } // never throws
```

**Layer 3 — Capability-driven fallback preview & controls.** For a recipe with no Layer-2 entry, the UI builds a preview and controls **from capability metadata**, mapping each known capability group to a generic block:

| Capability flag | Generic preview block | Generic control |
|---|---|---|
| `promptEngine` | "Live prompt" block w/ sample answers | prompt energy / response shape |
| `cadence` | "Scheduled ritual" block w/ countdown | rhythm (daily/weekly), duration |
| `traces` | presence/trace strip | trace emphasis |
| `dropsPins` | pinned-item block | pin behavior |
| `roomsChannels` | rooms/channels list | structure (rooms, public/private) |
| `archive` | archive teaser | archive visibility |
| `streaks` | participation chip | streak visibility |
| `mediaFeed` | media/feed grid | content model, composition |
| `memberTools` | member roster block | permissions |
| (design controls) | palette/typography applied | from `allowedDesignControls` |

Unknown capability groups render as a neutral, labeled "capability" chip rather than breaking. The fallback preview is **never** blank and **never** shows `0 rooms / 0 channels` as a headline.

**Layer 4 — Missing-metadata safety.** If a recipe lacks presentation copy or preview metadata, the UI still renders a polished generic card and a safe preview, and **reports the missing fields** (dev console + an optional in-UI "incomplete presentation data" affordance visible only in an internal/debug mode) so the gap can be cleaned up. Degrade gracefully; never crash; never show raw nulls.

### 6.3 Implementer instruction (non-negotiable)

- **Do not** build the gallery, configurator, or preview as a `switch (recipe.key)` that enumerates only the current recipes. Build the generic renderer first, then *attach* enhancements.
- **Do not** gate a recipe's existence on a frontend constant. The recipe set comes from `GET /verses/builder/catalog`.
- A future recipe must be able to appear with title, description, member behavior, owner controls, support systems, allowed design controls, compile-preview output, a generic preview, and an optional custom enhancement — **with zero creator rebuild.**
- Test this explicitly (§19): inject a synthetic catalog recipe with only Layer-1 metadata and assert the creator renders it end-to-end (card → configurator → preview → review).

---

## 7. New Information Architecture / Flow

Six semantic steps. Create is the terminal action of Step 6; handoff follows. The stepper shows meaningful names and progress, never "Stage n of 5."

```
1 · Name the place      2 · Choose the kind     3 · Shape how it works
4 · Look & feel         5 · Access & safety      6 · Launch & create  → Command Panel Setup
```

The whole flow is a **two-pane studio**: a working pane (left/top) and a **persistent Live Preview** (right/drawer) that is present at every step.

### Step 1 — Name the place
*Purpose:* identity. *Fields:* Verse name, slug (with availability), short tagline (optional), description (optional). *Preview:* identity card, URL preview, name rendered into the live shell chrome.

### Step 2 — Choose the kind of place
*Purpose:* choose the lived outcome in human language. *UI:* `DynamicRecipeGallery` of `OutcomeRecipeCard`s, catalog-driven. Each card shows: what members do · what the owner controls · best for · not good for · systems included · a behavior thumbnail · change-later & structural labels. Known recipes (Hearth, Open Hours, Channel Hub) get rich thumbnails; future recipes get the generic card. *Preview:* updates to the selected recipe's behavior preview.

### Step 3 — Shape how it works
*Purpose:* recipe-specific configuration, framed as member experience. *UI:* `BehaviorConfigurator`, driven by recipe capability metadata.
- *Hearth:* mood/energy, prompt energy, presence/trace emphasis, drop/pin behavior, quiet ↔ active.
- *Open Hours:* cadence rhythm, ritual duration, response style, archive/streak visibility, host-led ↔ member-led.
- *Channel Hub:* room/channel structure, public/private rooms, conversation density, moderation/access posture.
- *Future:* generic capability-driven controls derived from `capabilities` + `allowedDesignControls`.

### Step 4 — Look & feel
*Purpose:* visual design. *Controls:* palette, accent, typography, density, motion, background/empty-state feel, recipe-specific visual defaults, plus any custom controls from the catalog. Every change re-renders the preview. Each control is labeled **can change later in Command Panel** or **structural / harder to change**.

### Step 5 — Access & safety
*Purpose:* who can enter, and what systems protect/assist the Verse. *Controls:* invite-only / unlisted / public (if supported), member permissions, moderation level, and the `SupportSystemsPanel` showing attached systems with status. Room/structure toggles appear **only** for recipes that have rooms — never for Hearth/Open Hours.

### Step 6 — Launch & create
*Purpose:* show what will be created, then create. *Shows:* member-view preview, owner-view preview, Command Panel Setup preview, attached support systems, day-one setup checklist, generated runtime surfaces in plain language, calm warnings/errors from compile-preview, change-later vs structural. *Action:* **Create my Verse** → success state → route to compiled default surface → open Command Panel Setup (or highlight the launcher with a setup prompt). Optional advanced disclosure holds the technical compile summary.

---

## 8. Step-by-Step Screen Requirements

For every step, the contract:

**Global (all steps)**
- Persistent Live Preview visible (desktop: right pane; mobile: drawer/tab — §16). Preview never disappears.
- Semantic stepper with named steps, current-step emphasis, completed/locked states, and back/next that preserves state.
- Sticky primary action (Next / Review / Create) reachable without scrolling on mobile.
- All copy passes the **no-jargon** check (§13): no archetype/variant/default-surface/posture/`aesthetic_club`/resolved-token strings in primary copy.

**Step 1 — Name**
- Required: name. Optional: tagline, description. Slug auto-derives from name, editable, with live availability (Available / Taken / Checking) — non-color-only indicators (icon + text).
- Preview: identity card + `rora.app/verse/<slug>` + name in shell chrome.
- Validation: name length, slug charset, reserved-slug rejection (calm inline messages).

**Step 2 — Kind**
- `DynamicRecipeGallery` from catalog. Cards filterable/groupable if the catalog provides groups; otherwise a flat responsive grid.
- `OutcomeRecipeCard` content (§15) is required for every card; unknown recipes use Layer-1 generic content.
- Selecting a card sets the recipe and updates the preview. Selection is non-color-only (check + ring + label). Keyboard-navigable.
- "Coming soon" recipes are visibly non-selectable (disabled state), labeled honestly, never shown as primary options.

**Step 3 — Shape**
- Controls grouped by the recipe's capability metadata; each control has a plain title + one-line outcome.
- Never render rooms/channels controls for recipes without `roomsChannels`.
- Each control labeled change-later or structural where relevant.
- Preview reflects each change (e.g. Hearth "quiet ↔ active" changes presence density in the preview).

**Step 4 — Feel**
- Palette swatches (curated, 3–5), accent, typography buckets, density, motion, background/empty-state. Custom controls from catalog appended.
- Live preview re-renders on every change. Provide a member/owner and desktop/mobile toggle on the preview.
- Labels: structural vs change-later.

**Step 5 — Access & safety**
- Privacy options as cards (invite-only / unlisted / public-if-supported) with one-line consequences.
- `SupportSystemsPanel` (§11) grouped: Required Rora systems · Recipe systems · Owner tools · Platform-managed/future — each with status chip.
- Recipe-appropriate structure controls only (rooms seeding for Channel Hub; nothing room-like for Hearth/Open Hours).

**Step 6 — Launch & create**
- Launch preview with member view, owner view, Command Panel Setup preview, support systems, setup checklist, plain-language surfaces, warnings.
- Plain-language runtime line instead of `0 rooms / 0 channels`: e.g. *"Single-room Hearth. No channels. Members enter one shared prompt room."* / *"Launches as one ritual room with cadence, responses, archive, and setup tasks."*
- Create button with loading + success + error states. On success: route by compiled default route; open Command Panel Setup.

---

## 9. Component Map

| Component | Role | Layered? | Notes |
|---|---|---|---|
| `CreatorShell` | Full-screen creation studio (desktop/tablet/mobile) | — | Two-pane on desktop; stacked + preview drawer on mobile. Replaces the cramped modal. |
| `CreatorStepper` | Semantic stepper | — | Named steps, progress, completed/current/locked states; keyboard + screen-reader labels. |
| `WorkingPane` | Hosts the current step's controls | — | Scrollable; sticky action bar. |
| `LivePreviewPanel` | Behavior-first preview | ✅ | member/owner + desktop/mobile toggles; renders via the layered model. |
| `DynamicRecipeGallery` | Catalog-driven recipe selection | ✅ | Grid/grouping from catalog; no hardcoded recipe set. |
| `OutcomeRecipeCard` | One recipe, outcome-framed | ✅ | Generic (Layer 1) + enhanced thumbnail (Layer 2); disabled "coming soon" state. |
| `BehaviorConfigurator` | Recipe-specific controls | ✅ | Bespoke groups for known recipes; capability-driven groups for the rest. |
| `SupportSystemsPanel` | Attached systems + status | ✅ | Required / recipe / owner / platform-managed grouping; status chips. |
| `ChangeLaterPanel` | What can change later in Command Panel | — | Reused across steps as inline labels + a Step-6 summary. |
| `LaunchReview` | Final day-one preview (not a compiler dump) | ✅ | member/owner/Command-Panel previews, checklist, surfaces, warnings. |
| `CommandPanelHandoffCard` | What happens after create | — | Mirrors certified Command Panel Setup; sets expectation for next action. |
| `MobilePreviewDrawer` | Keeps preview reachable on mobile | — | Bottom drawer / tab; sticky action remains visible. |
| `StatusChip` | included / optional / platform / deferred | — | Non-color-only (icon + label). |
| `Field`, `Toggle`, `Choice`, `Swatch` | Form atoms | — | Reuse Rora tokens; accessible labels + focus rings. |

---

## 10. Data / API Mapping

The UI maps to **existing** contracts. Do not add endpoints for the visual rebuild.

### 10.1 Endpoints

| Endpoint | Used by | Notes |
|---|---|---|
| `GET /verses/builder/catalog` | Step 2 gallery, Step 3 controls, Step 5 support lists | Source of the recipe universe; **never** hardcode the set. |
| `POST /verses/builder/compile-preview` | Step 6 launch preview, live warnings | Returns `progressBuild`, `payloadPreview`, resolved manifest + default route, warnings/errors. |
| `POST /verses/create` | Step 6 Create action | Returns created Verse + compiled manifest/default route + setup tasks. |
| `PATCH /verses/:id/admin/config` | (post-create, Command Panel) | Not the creator's job; referenced for handoff continuity. |

### 10.2 Data sources → UI

| Data source | Feeds | Implementer note |
|---|---|---|
| `catalog.archetypes` | grouping / family labels (internal → human map) | Map internal archetype names to human kind-labels; never show raw archetype keys. |
| `catalog.recipes` | `OutcomeRecipeCard`, gallery | Each recipe's presentation block (title/description/bestFor/notFor/member/owner/systems/capabilities/structuralLabel/changeLater). |
| modes / variants / starters | Step 3 defaults, Step 4 visual defaults | Internal labels mapped to plain copy; variant = visual+starter preset, not a user term. |
| design controls / presets | Step 4 controls | Drive palette/accent/typography/density/motion; respect `perControlLimits`. |
| compile-preview `progressBuild` | Step 6 build/progress state | Show as calm "preparing your Verse," not raw stages. |
| `payloadPreview` | Step 6 plain-language surfaces | Translate to human runtime surfaces; never dump JSON. |
| create response → manifest/default route | post-create routing | **Route from this, not from local `defaultSurface`.** |
| setup tasks | Step 6 checklist + Command Panel handoff | Seeded server-side; render in plain language. |
| support systems metadata | `SupportSystemsPanel` | Status comes from metadata, not guessed. |
| Command Panel setup focus | handoff target | Open Command Panel Setup or highlight launcher. |

### 10.3 Required implementation notes (contract rules)

- **Do not expose `template_key`** (`aesthetic_club` is internal lineage only). Strip from all user-facing copy and the review summary.
- **Do not route from local `defaultSurface`** if the create/compile response carries better truth. Use the compiled manifest/default route.
- **Do not force `messages`** as default surface for Hearth/Open Hours. (Current bug: local builder state can force `defaultSurface = "messages"` while Hearth/Open Hours compile to feed/default route behavior — see §17.)
- **Do not show rooms/channels as primary** for single-room recipes. Use plain-language runtime copy.
- **Use compile-preview warnings/errors calmly** — translate to human messages; never a red stack trace.
- **Fill or compensate for missing Hearth/Open Hours variant/starter presentation data** — Layer-4 safety must cover gaps while they are patched in the catalog.
- **Design recipe rendering so future recipes need no creator rebuild** (§6).

---

## 11. Compile-Preview Mapping

`POST /verses/builder/compile-preview` is the source of truth for the launch preview. Map its output to **human** surfaces:

| Compile-preview field | Human surface | Rule |
|---|---|---|
| `progressBuild` (stages) | "Preparing your Verse" calm progress | Never expose stage tokens; show motion + a short label. |
| resolved manifest routes | plain-language runtime surfaces | "Members enter one shared prompt room" — not `defaultSurface: messages`. |
| `payloadPreview` regions/blocks | member-view & owner-view preview blocks | Drives the recipe-specific preview; falls back to capability blocks (§6.2). |
| rooms/channels counts | plain-language structure line | For single-room recipes, say "single-room, no channels"; **never** `0 rooms / 0 channels` headline. |
| warnings | calm inline notices | Yellow tone, human text, with a fix hint. |
| errors | blocking but calm | Explain what to change; keep the user oriented; never a compiler dump. |
| `Compile OK` / resolved tokens (`hybrid_club → (none) → (none)`) | advanced/debug disclosure only | Hidden behind an "advanced details" toggle, off by default. |

---

## 12. Preview System Requirements

The preview is the heart of the system, rebuilt around **product behavior**, not compiler metadata. It supports **member view / owner view** and **desktop / mobile**, and always shows: identity, privacy/invite posture, the member loop, the owner loop, support systems, what appears on day one, what changes later, and the post-create destination.

**Hearth preview** — mood band; always-on prompt with one-tap/short answers; response/trace area; pinned drop; presence row; owner actions (set mood, rotate prompt, pin); first-run setup tasks.

**Open Hours preview** — live ritual prompt; cadence/countdown state; response stream; archive affordance; streak/participation chips; owner actions (set cadence, start/skip, feature response); first-run setup tasks.

**Channel Hub preview** — rooms/channels; member list; moderation/access; setup tasks.

**Generic capability-driven preview** — derived from catalog + compile-preview fields; fallback blocks per capability group (§6.2); never blank or broken when metadata is incomplete.

**Hard rule:** avoid `0 rooms / 0 channels` as primary output for soft-presence recipes. Prefer plain-language behavior copy.

---

## 13. Copy System

**Tone:** clear, calm, confident — not childish, not technical, not vague marketing fluff.

**For every major choice, provide:** plain title · one-sentence outcome · best for · member behavior · owner control · change-later status · structural status (where applicable).

**Word swaps (internal → primary user-facing):**

| Internal (keep in docs/debug only) | User-facing |
|---|---|
| archetype | kind of place |
| recipe | (named directly: "Hearth," "Open Hours," "Channel Hub") or "how it works" |
| variant / preset | (a named look/starter; not a user term) |
| scale mode | size / who it's for |
| starter structure | what's there on day one |
| default surface | where people land |
| layout model / region policy | shape / structure |
| navigation posture | (omit; derived) |
| support posture | attached systems |
| compiler preview | launch preview |
| generated rooms/channels | what's there on day one |
| `aesthetic_club` / `template_key` | (never shown) |

**Canonical recipe copy:**

> **Hearth — A cozy always-on room.** Members answer a small prompt, leave traces, and keep a quiet sense of presence — without a busy chat.
> *Best for:* intimate communities, clubs, small rituals. *Owner controls:* mood, prompt, pins, invites, setup. *Can change later:* design, mood, prompts, invites. *Structural:* single-room recipe.

> **Open Hours — A scheduled ritual room.** Members gather around recurring prompts that open and close on a cadence, building a soft rhythm over time.
> *Best for:* weekly clubs, daily check-ins, structured rituals. *Owner controls:* cadence, ritual prompts, archive, featured responses. *Can change later:* cadence, design, invites. *Structural:* ritual-based single-room recipe.

> **Channel Hub — A structured community.** Rooms and channels for ongoing conversation, with member tools and mature owner controls.
> *Best for:* active communities, multi-topic groups. *Owner controls:* rooms, channels, access, reports, members. *Can change later:* rooms, channels, design, access. *Structural:* room/channel community.

---

## 14. Support Systems Model

Support systems are shown as **attached services** with explicit status, never implied-live when deferred.

**Status vocabulary (non-color-only — icon + label):** `Included at launch` · `Optional / requestable` · `Platform-managed` · `Owner-configurable` · `Deferred / unavailable`.

**Groups:**

- **Required Rora systems** (always on, owner cannot remove): identity & membership, routing, content delivery, safety floor, moderation base.
- **Recipe systems** (from the recipe's capabilities):
  - *Hearth:* Prompt Engine, Ambient Mood, Presence Traces, Drops/Pins.
  - *Open Hours:* Prompt Engine, Cadence, Scheduler status, Archive, Streaks, Featured Responses.
  - *Channel Hub:* Rooms, Channels, Access Requests, Reports, Member Accounts.
  - *Future:* generated from recipe capabilities + support metadata.
- **Owner tools:** Command Panel Setup, Analytics, Members, Design, Diagnostics.
- **Platform-managed / future:** recommendations, federation, monetization, advanced identity verification — shown as future/managed, **never** implied live.

The `SupportSystemsPanel` appears in Step 5 and again (summarized) in the Step 6 launch preview.

---

## 15. `OutcomeRecipeCard` Content Contract

Every recipe card must render (Layer 1 from catalog; Layer 2 enhances visuals):

- **Name** (human) + accent.
- **One-sentence outcome.**
- **What members do** (2–4 verbs).
- **What the owner controls** (2–4 items).
- **Best for** (2–3) and **not good for** (1–2).
- **Systems included** (chips from recipe capabilities).
- **Behavior thumbnail** (Layer-2 rich for known recipes; Layer-3 capability thumbnail otherwise).
- **Change-later** and **structural** labels.
- **States:** default · hover/focus · selected (check + ring + label, non-color-only) · disabled ("coming soon") · warning (incomplete metadata, internal/debug only).

---

## 16. Responsive / Mobile Requirements

**Mobile is first-class.** The current flow hides the preview on small screens; the reconstruction must not lose the preview.

- **Stacked layout:** working pane scrolls; stepper collapses to a compact progress bar with the current step name.
- **`MobilePreviewDrawer`:** a bottom drawer or a "Preview" tab that brings the live preview forward at any step; member/owner + desktop/mobile toggles inside it.
- **Sticky bottom action:** Next / Review / Create always visible; never trapped below long forms.
- **Cards:** single-column, readable; recipe explanation and support systems fully legible (not a cramped side panel).
- **Collapsible summary:** Step-6 review collapses sections; warnings surface first.
- **Tap targets ≥ 44px.** No disappearing right panel; no massive context-free forms.

The HTML spec demonstrates the exact mobile behavior (drawer + tab + sticky action).

---

## 17. Contract Issues to Fix (Phase A — Claude Code)

These are backend/contract corrections the UI must not paper over. Fix before/with Phase B.

1. **Default-surface mismatch.** *Confirmed:* in `VerseCreatorFlow.jsx`, both the catalog-default effect and the recipe-select handler call `setDefaultSurface("messages")` whenever a recipe is chosen — yet Hearth/Open Hours compile to feed/default route behavior. *Fix:* derive default surface from the compiled manifest; never force `messages` for single-room recipes.
2. **Post-create routing.** *Confirmed:* `create()` navigates to `` `/verse/${verseSlug}/${builderConfig.defaultSurface || "feed"}` `` — local builder state, not the compiled manifest's default route. *Fix:* route to the compiled backend/manifest default route from the create response.
3. **Command Panel handoff.** *Fix:* after create, open Command Panel Setup (or highlight the launcher with a setup prompt) — the certified owner-control destination.
4. **`aesthetic_club` / `template_key` leakage.** *Fix:* keep `template_key` internal; remove from all user-facing copy and the review summary.
5. **Catalog presentation gaps.** *Confirmed:* the builder catalog exposes recipes only for `chat_community → channel_hub`; Hearth and Open Hours have live runtimes but no builder-catalog recipe entry. *Fix:* register `hearth` + `open_hours` recipes (under `hybrid_club`) with full presentation + capability metadata; document/patch missing variant/starter copy; until patched, Layer-4 safety compensates.
6. **Recipe/variant/starter labels.** *Fix:* correct mislabels (e.g. "Hybrid Club / Mixed Club" framing; Hearth/Open Hours must not read as rooms/channels products).
7. **Dynamic-fallback contract.** *Fix:* confirm the catalog returns enough presentation + capability metadata for Layer-1/Layer-3 rendering; define the capability vocabulary (§6.2) in the catalog schema.

---

## 18. Implementation Sequencing

**Recommended split: two passes.** One pass is possible but not advised — the contract bugs (§17) would force the new UI to compensate for a lying backend, and the dynamic-fallback contract needs catalog schema confirmation that is cleaner to land first.

### Phase A — Contract cleanup (Claude Code)
- Repo audit reconciliation note (§4).
- Fix default-surface derivation; post-create routes by compiled default route.
- Wire post-create handoff to Command Panel Setup.
- Remove `template_key`/`aesthetic_club` from user-facing surfaces.
- Patch or document catalog presentation gaps; define the capability vocabulary in the catalog schema.
- Correct recipe/variant/starter labels; ensure Hearth/Open Hours never resolve to rooms/channels copy.
- **Exit:** the three endpoints return clean, human-mappable data; routing + handoff are correct; the capability contract is defined.

### Phase B — Visual creator rebuild (Codex)
- Build `CreatorShell` + `CreatorStepper` + six steps per §7–§8.
- Build the layered rendering model (§6): generic renderer → enhancement registry → capability fallback → missing-metadata safety.
- Build `DynamicRecipeGallery` / `OutcomeRecipeCard`, `BehaviorConfigurator`, `SupportSystemsPanel`, `LivePreviewPanel` (Hearth/Open Hours/Channel Hub/generic), `LaunchReview`, `CommandPanelHandoffCard`, `MobilePreviewDrawer`.
- Wire to existing endpoints (§10); map compile-preview (§11).
- Mobile-first preview (§16); accessibility (§20).
- Tests + screenshots (§19).
- **Exit:** the spec's acceptance criteria (§21) are green against the live data path.

Phase B may begin on the gallery/preview shells in parallel with Phase A using catalog fixtures, but must not ship until Phase A's contract is live.

---

## 19. Testing Requirements

- **Dynamic-recipe test (must-have):** inject a synthetic catalog recipe with **only Layer-1 metadata** and assert the creator renders it end-to-end — card → configurator → preview → review — with no crash and no blank preview. This is the guardrail against re-hardcoding.
- **Capability-fallback test:** a recipe with `{ promptEngine, cadence }` but no Layer-2 entry produces a capability-driven preview with prompt + ritual blocks.
- **Missing-metadata test:** a recipe missing presentation copy renders the generic card + safe preview and reports the gap (no nulls shown).
- **Routing test:** create a Hearth and an Open Hours Verse; assert routing uses the compiled default route, **not** `messages`.
- **Handoff test:** after create, Command Panel Setup opens (or the launcher is highlighted with a setup prompt).
- **No-jargon test:** snapshot all user-facing copy; assert absence of `archetype`, `variant`, `default surface`, `posture`, `aesthetic_club`, `template_key`, resolved-token strings, and `0 rooms / 0 channels` for single-room recipes.
- **Preview-parity test:** member-view and owner-view previews render for each known recipe and for the generic fallback.
- **Responsive test:** preview reachable on mobile via drawer/tab at every step; sticky action visible; tap targets ≥ 44px.
- **A11y test:** keyboard traversal of stepper + gallery + controls; visible focus; selection not color-only; screen-reader labels for preview toggles and status chips; contrast AA.
- **Compile-preview tests:** warnings/errors render calmly; advanced disclosure hidden by default.
- **Integration (hit the live path, do not mock the API):** catalog → compile-preview → create → manifest default route → handoff.

---

## 20. Accessibility Requirements

- Full keyboard navigation (stepper, gallery, controls, preview toggles); logical tab order; no keyboard traps.
- Visible focus rings on every interactive element.
- Selection indicators are **not color-only** — pair color with an icon (check) + ring + text label.
- Status chips pair color with icon + label.
- Labeled controls (explicit `<label>`/`aria-label`); error/warning text is descriptive, not just a red border.
- Screen-reader labels for preview member/owner + desktop/mobile toggles and the mobile preview drawer.
- Contrast meets AA on the dark canvas (the Rora tokens already satisfy this; verify accents on panel backgrounds).
- Mobile tap targets ≥ 44px; respect `prefers-reduced-motion` (previews render content, not pre-animation hidden states).

---

## 21. Risks, Non-Goals & Acceptance Criteria

### 21.1 Risks
- **Re-hardcoding the recipe set** under deadline pressure — mitigated by §6.3 and the §19 dynamic-recipe test.
- **Backend not cleaned first** — the UI ends up compensating for `messages` default / `template_key` leakage; mitigated by sequencing Phase A first (§18).
- **Catalog presentation gaps** for Hearth/Open Hours — mitigated by Layer-4 safety until patched.
- **Preview scope creep** — keep previews behavior-first and recipe-scoped; do not rebuild full runtime surfaces.

### 21.2 Non-Goals
Verse Resources creator; monetization creator; advanced federation setup; full admin/Command Panel replacement; compiler rewrite; new DB models; recipe migration flow; public template marketplace; full onboarding tutorial. Future placeholders may exist but must not distract from the core recipes.

### 21.3 Acceptance Criteria (GREEN)
- [ ] Markdown blueprint + standalone HTML design spec delivered.
- [ ] Screenshot audit + repo-context audit requirements present.
- [ ] Dynamic catalog-driven recipe system with the four-layer model + future-recipe fallback.
- [ ] Behavior-first recipe selection; recipe-specific + generic capability-driven previews.
- [ ] Support systems visible with explicit status; change-later vs structural labels.
- [ ] Command Panel handoff specified; mobile-first preview solution.
- [ ] Backend contract mapping; implementation sequencing; testing requirements.
- [ ] No user-facing `aesthetic_club`; no rooms/channels primary copy for Hearth/Open Hours.
- [ ] HTML spec visually demonstrates the new creator (all required screens + component states).

---

## 22. Handoff Summary

- **Phase A (Claude Code):** contract cleanup — default-surface, routing, handoff, `template_key` removal, catalog gaps, labels, capability contract (§17).
- **Phase B (Codex):** visual creator rebuild — layered rendering model + all components + endpoints + mobile + a11y + tests (§18).
- **Definition of done:** §21.3 acceptance criteria green against the live data path; UI matches `verse-creator-reconstruction-spec.html`; the §19 dynamic-recipe test passes (a synthetic catalog recipe renders end-to-end with no rebuild).

*End of blueprint. This document is the system + implementation contract; `verse-creator-reconstruction-spec.html` is the authoritative visual source. Build to both.*
