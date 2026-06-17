# Hybrid Club — Hearth & Open Hours Recipe Blueprint

**Branch (suggested):** `phase12ux/hybrid-club`
**Recipe paths:**
`Rora › Verse System › Self-Verse System › Recipe Library › Hybrid Club Archetype › Hearth Recipe`
`Rora › Verse System › Self-Verse System › Recipe Library › Hybrid Club Archetype › Open Hours Recipe`
**Author:** Claude Design
**Date:** 2026-06-15
**Status:** v1 — new archetype (`hybrid_club`) + two co-built recipes; shared Prompt engine introduced
**Companion design artifact:** `Hybrid Club Design Spec.html` (the authoritative UI source; this `.md` is the authoritative system spec for downstream ingestion)
**Builds on:** `CHANNEL_HUB_V3A_RECIPE_BLUEPRINT_UPDATE.md` (recipe model, global-primitives model, Design Primitive), `living-room/Living Room Exploration.html` (the 5-way exploration this selects from)

---

## 1. Executive Summary

This document specifies **two recipes built together** under a **new archetype, `hybrid_club`**: a *social home base* — a place you **enter**, not a feed you scroll. Where `chat_community` (Channel Hub) is structured communication, `hybrid_club` is **soft social presence**: you feel the room's mood, see who's around, leave a small trace in seconds, and come back because the room changed — without ever writing a heavy post.

The two recipes are the two strongest interpretations from the Living Room exploration:

- **Hearth** — the room runs on **mood & presence**. A host sets the room's atmosphere; members feel it on entry, answer one small always-on prompt, and leave lightweight traces.
- **Open Hours** — the room runs on **time & ritual**. Recurring prompts ("three words for today", "show us your desk") open and close on a cadence; responses gather as a live stream; closed rituals become the room's archive.

**The reason they are built together — the central architectural decision of this blueprint:**

> **A Ritual is just a Prompt with a Cadence.**
>
> Both recipes are powered by one new global primitive — the **Prompt Engine** (Prompt + Response). Hearth uses a single always-on Prompt with no schedule. Open Hours uses Prompts spawned by a **Cadence** (scheduler) that open and close on time. Build the Prompt Engine once and Hearth's core mechanic is live; add the Cadence primitive and Archive on top of the same data model and Open Hours is live. The two recipes share ~70% of their new system surface.

This document specifies:

1. Where `hybrid_club` sits in the Rora hierarchy, and why it is a genuinely new archetype (not a Channel Hub reskin).
2. The archetype → mode → recipe → variant model for these two recipes.
3. The **global primitives** the recipes reuse (certified substrate), the **four new primitives** they unlock, and — critically — the **14 extensions to existing systems** (§5.3) each with a concrete how-to, so the phasing agent knows exactly what existing code must change.
4. The shared **Prompt Engine** data + runtime contract — the spine of both recipes.
5. The three supporting new primitives: **Ambient Room State**, **Presence Trace**, **Cadence / Scheduler**.
6. The **Hearth** recipe contract — surfaces, regions, blocks, owner controls, support hooks.
7. The **Open Hours** recipe contract — surfaces, regions, blocks, scheduler lifecycle, archive, streaks.
8. The manifest / compiler contract for both recipes.
9. The recommended **phase map** (this is what the implementing agent will break down).
10. Acceptance criteria, test plan, migration/seed plan, and Claude Code handoff with deliberate latitude.

**Cost honesty (the brief's explicit constraint).** `hybrid_club` must **not** be as expensive as Channel Hub. It is not: there are no rooms × channels × messages contract, no five-region console, no live-channel round-trip to repair. The expensive part is **one** new engine (Prompt/Response) plus a scheduler. Everything else — identity, presence, design tokens, invite, moderation, analytics, setup checklist, suggested objects, action sheets — is **reused** certified substrate.

---

## 2. Where Hybrid Club Sits — Corrected Hierarchy

```
Rora Platform
└── Verse System
    └── Self-Verse System
        └── Recipe Library
            ├── Chat Community Archetype
            │   └── Channel Hub Recipe            (shipped / repairing)
            └── Hybrid Club Archetype             ◀── NEW (this document)
                ├── Hearth Recipe                 ◀── NEW
                └── Open Hours Recipe             ◀── NEW
```

**Hybrid Club owns nothing concrete.** Exactly like Chat Community, the archetype defines a *family* — soft-presence social home bases — and picks no layout, chrome, navigation pattern, or feature set. The recipes own their structural contracts; everything reusable is a global primitive.

**Hybrid Club does NOT own:** auth, accounts, profiles, subaccounts, moderation, storage, media, embeddings, admin tooling, the Design Primitive, Action Sheets, Setup Checklist, Suggested Objects, Permission/Visibility, Invite, Presence, the feed instance plan, analytics, or support — all consumed via Shared Verse Core.

**Hybrid Club DOES own (via its recipes):** the soft-presence product contract, its mode definitions, its variant presets, its allowed Design-Primitive slice, its starter structures, and its setup task templates. The **Prompt Engine, Ambient Room State, Presence Trace, and Cadence** primitives are *unlocked* by these recipes but become **global primitives** (see §5) — they are not owned by hybrid_club.

### 2.1 Why this is a new archetype, not a Channel Hub variant

| | Chat Community (Channel Hub) | Hybrid Club (Hearth / Open Hours) |
|---|---|---|
| Core unit | A **message** in a channel | A **prompt + presence trace** in a room |
| Structure | rooms × channels × messages | one room + ambient state + (prompts \| rituals) |
| Primary verb | "say something" (write) | "be here / answer / leave a trace" (presence) |
| Empty-room feel | dead (no messages) | **alive** (mood is set / a prompt or ritual is always live) |
| Navigation | five-region console | single inhabited room |
| Participation cost | a written message | one tap |
| Scales by | more channels, more people | more presence, more rhythm |

A member can **fully participate in a hybrid_club Verse without ever opening a conversation thread.** That is the line that makes it a new family. Any implementation that recreates a channel list, an unread-count sidebar, or a message-list-first layout has drifted back into `chat_community` and must be corrected.

---

## 3. Self-Verse Pipeline (unchanged, recipes plug in)

```
User intent in builder
        │
        ▼
builder_config (archetype=hybrid_club, recipe∈{hearth, open_hours}, mode, variant, designProfile, owner inputs)
        │
        ▼
Compiler  ──── validates against:
        │     • recipe.structuralContract
        │     • recipe.allowedDesignControls
        │     • recipe.primitiveBindings   (Prompt / Ambient / Trace / Cadence configs)
        │     • global primitive contracts
        ▼
Manifest / Compiled Payload
        │     (routes · regions · blocks · runtime tokens · starter structures ·
        │      prompt/ritual seeds · ambient defaults · setup tasks · suggested objects)
        ▼
Verse Engine Runtime
        │
        ▼
Live Verse  ──── reads live state from:
              • verse_prompts / verse_prompt_responses        (Prompt Engine)
              • verse_ambient_state                            (Ambient Room State)
              • verse_presence_traces                          (Presence Trace)
              • verse_cadences  (+ prompts spawned by them)    (Cadence / Scheduler)
              • memberships · subaccounts · presence · support state · setup task state
              • design tokens applied to blocks
```

**The compiler emits an executable product contract, not random UI.** As in Channel Hub v3A: live-data bindings, not static fixtures; design tokens, not CSS literals; instance-native scoping by `verseId` / `recipeInstanceId`, never by templateKey.

**Do not repeat Channel Hub's central failure.** Channel Hub broke because the compiler emitted manifest-baked starter rows that the frontend fell back to instead of live IDs. For hybrid_club, **seed data is written to the live tables at instance-creation time** (a real Prompt row, a real ambient row, the owner as the first present member) — the frontend always reads live rows by `verseId`. The manifest carries *config and seeds-to-write*, never *rows-to-render*.

---

## 4. Archetype / Mode / Recipe / Variant Model

Use the hierarchy strictly (per V3A §4):

```
Archetype  hybrid_club  — soft-presence social home base
   │
   └── Mode  — operating scale / social complexity
         │
         └── Recipe  hearth | open_hours  — full product package
                │
                └── Variant / Preset  — recipe-safe visual + starter + defaults layer
                       │
                       └── Design Profile + Owner Settings  — mutable runtime customization
```

### 4.1 Modes (kept deliberately light — this is not Channel Hub)

Both recipes are **small-to-mid, intimate by default.** Modes here adjust presence emphasis and owner surface, not a rooms/channels explosion.

**Hearth modes**
- **Intimate** (default) — ≤ ~30 members; presence-forward; solo host; minimal moderation surface.
- **Open House** — larger; presence row becomes a presence *summary*; prompt answers paginate; optional co-hosts.

**Open Hours modes**
- **Club** (default) — ≤ ~50 members; everyone responds; responses shown in full.
- **Broadcast** — host-led; many members; responses sampled/aggregated; reminders emphasized.

A mode change is an explicit migration with structural consent (per V3A) — not a toggle. Most Verses never leave the default mode.

### 4.2 Variants (the main variation layer; tie directly to the exploration palettes)

**Hearth variants**
| Variant | Palette (Design Primitive) | Starter mood | Feel |
|---|---|---|---|
| **Cozy** (default) | warm ember (`--acc #e8a24a` on near-black) | "slow & golden" | studio apartment at golden hour |
| **Studio** | cool graphite + accent | "heads-down" | creative workspace |
| **Salon** | refined charcoal + jewel | "considered" | intimate members' room |

**Open Hours variants**
| Variant | Palette | Starter rituals | Feel |
|---|---|---|---|
| **Daily Ritual** (default) | twilight indigo (`--acc #9aa6f5`) | "three words for today" (daily) | a club with standing hours |
| **Weekly Club** | deep plum | Mon question · Wed show-&-tell · Fri wind-down | a salon that meets on a schedule |
| **Standup** | slate utility | daily check-in + blocker | a team's gentle daily |

A variant **must not violate the recipe's structural contract.** A Hearth variant cannot add a scheduler (that is Open Hours); an Open Hours variant cannot drop the cadence (that is Hearth).

### 4.3 Hearth and Open Hours are siblings, not modes of each other

They differ **structurally** (Open Hours has a scheduler + ritual lifecycle + archive that Hearth has no concept of), not by **scale**. Therefore they are **two recipes**, not two modes of one recipe — consistent with the V3A rule that mode = capacity, not structure. They share primitives; they do not share a structural contract.

---

## 5. Global Primitives Model

Per V3A §5: a global primitive is a reusable capability shared across recipes. A recipe **declares it uses** a primitive and **configures within allowed limits**; it does not own it.

### 5.1 Primitives reused as-is (certified substrate — found in repo)

| Primitive | Source (repo) | Hybrid Club's use |
|---|---|---|
| Instance identity | `verseArch/shared/verseInstanceRef.js` | route by `slug`; scope all state by `verseId` / `recipeInstanceId`. |
| Membership / subaccount | `identityService` · `verse_sub_accounts` | `(verse_id, subaccount_id)` is the only member linkage; member cards. |
| Design Primitive | compiler → runtime tokens | palette / accent / typography / density / surface — **and ambient state tints these tokens** (see §6.2). |
| Action Sheet | `verseArch · actionSheet` | intent sheets: set mood · write prompt · pick rituals · leave trace · moderate · design. |
| Setup Checklist | `setup_checklist_tasks` | owner activation tasks; server-backed; mode/variant-aware. |
| Suggested Objects | `compiled_payload suggestions` | suggested prompts / rituals / moods; accept→create; dismiss persists. |
| Permission + Visibility | `controlTaxonomy.js` · `mutationSafety.js` | role×action matrix; public / members-only / invite-only / request / hidden / archived. |
| Invite / Join | `verseHubService` · `verseBridgeService` | copy / QR / DM-to-Rora-user; expiry + max-uses; respects visibility. |
| Member / Presence surface | `verseActivityService` · `realtimeTokenService` | live membership + presence; **Presence Trace (§5.2.3) extends this**. |
| Owner control plane | `controlPlane/controlOverviewService.js` | owner overview, audit, mutation safety, assistance. |
| Support catalog + state | `controlPlane/roraSupportCatalog.js` | `supportState.presence` / `.chat` → dot / banner / tint. |
| Moderation hooks | `moderationRoutes.js` · report schemas | text/link/media + verse moderation targets, reused per object (prompt answers, traces, notes). |
| Event / Activity context | `eventInstanceContext.js` · `verseEventService.js` | **Cadence (§5.2.4) is built on this**; activity aggregation; inbox. |
| Feed instance plan | `feedInstancePlan.js` | instance-native scoping pattern reused for prompts/responses/traces. |
| Analytics instance context | `analyticsInstanceContext.js` | participation, retention, support counts. |
| Saved + reactions | `savedContentService` · `verseLikeService` · `feedInteractionService` | reactions on prompts/responses/traces; saved rituals. |

### 5.2 New global primitives these recipes unlock

These are unlocked by hybrid_club but generalize to future recipes — therefore they are **global primitives**, not recipe-private.

#### 5.2.1 Prompt Engine — **the spine of both recipes** (P0)

**Concept.** A *Prompt* is a small social question with a defined response shape; a *Response* is a member's lightweight answer. This is the lowest-cost social mechanic on the platform: participation is one tap, not a written post.

**Why it's a primitive.** Hearth, Open Hours, and at least three future hybrid_club / creator-hub recipes all want "ask the room one small thing." Per the >2–3 rule, it is a primitive.

**Data model.**
```
verse_prompts {
  id                uuid pk
  verse_id          uuid   (instance-native scope; NOT template key)
  recipe_instance_id uuid
  text              text
  response_shape    enum( one_tap | word | short_text | choice | media )
  response_options  jsonb  -- for one_tap / choice
  status            enum( draft | live | closed | archived )
  opens_at          timestamptz null   -- null = always-on (Hearth)
  closes_at         timestamptz null
  cadence_id        uuid null  fk verse_cadences  -- null = manual (Hearth); set = ritual (Open Hours)
  created_by        uuid  (subaccount_id)
  created_at        timestamptz
}
verse_prompt_responses {
  id          uuid pk
  prompt_id   uuid fk
  verse_id    uuid   (denormalized for instance-native queries)
  subaccount_id uuid
  value       jsonb  -- shape-dependent
  created_at  timestamptz
  edited_at   timestamptz null
  unique(prompt_id, subaccount_id)  -- one response per member per prompt (editable)
}
```

**Runtime behavior.**
- Exactly one prompt per verse is `live` at a time in Hearth (always-on, manually rotated by host). Open Hours may have one `live` ritual instance at a time + a queue.
- Responding upserts into `verse_prompt_responses` (one per member, editable until close).
- Closing a prompt sets `status=closed`; archiving sets `archived`. Responses persist with the prompt.
- Reactions on responses reuse `feedInteractionService`.

**Control surface.** Host: create/edit/rotate/close prompt (Action Sheet). Member: respond / edit own / react. Reuses Permission Model (`prompt.create` = owner+cohost; `prompt.respond` = member).

**Compiler/manifest contract.** Recipe declares `primitiveBindings.prompt = { shapesAllowed, alwaysOn: bool, maxOptions, seed: [...starter prompts to WRITE LIVE] }`.

**Acceptance.** A freshly created Verse has ≥1 live prompt row in `verse_prompts` (written at creation, not manifest-baked) and the lounge renders it from the live row by `verse_id`.

#### 5.2.2 Ambient Room State (P1)

**Concept.** A latest-wins room atmosphere — Hearth's **Mood** ("slow & golden") and Open Hours' weekly **Theme**. It is *felt*: it tints the Design-Primitive tokens (see §6.2) and is shown on entry.

**Data model.**
```
verse_ambient_state {
  verse_id    uuid
  kind        enum( mood | theme )
  label       text          -- "slow & golden" / "things we're proud of"
  warmth      smallint null -- 0..100, drives token tint for mood
  accent      text null     -- optional accent override token
  set_by      uuid (subaccount_id)
  set_at      timestamptz
  primary key (verse_id, kind)   -- latest-wins; optional *_history table for memory
}
```
**Runtime.** Set via Action Sheet (host). On read, the runtime resolves ambient → token overrides layered on the variant's base palette (bounded by `allowedDesignControls`). **Felt, not decorative**: it changes the entry experience and persists between sessions.

**Why a primitive.** Mood/theme generalizes to any presence-forward recipe.

#### 5.2.3 Presence Trace (P1) — extends the Member/Presence surface

**Concept.** A lightweight mark of presence left in the room — a check-in, a wave, a soft note, a "lit the fire". Distinct from a Response (which answers a prompt) and from a message (there are none). Traces **fade by recency**.

**Data model.**
```
verse_presence_traces {
  id           uuid pk
  verse_id     uuid
  subaccount_id uuid
  kind         enum( check_in | wave | note | reaction )
  note         text null
  surface_ref  jsonb null   -- optional: which surface/corner it was left in
  created_at   timestamptz
  expires_at   timestamptz  -- recency window (e.g. 48h); pruned on a job
}
```
**Runtime.** Extends the existing Presence surface with a trace stream; presence "who's around now" is reused as-is, traces add the "what they left" layer. Moderated as text.

**Why a primitive.** Any soft-presence surface (incl. future Corners/Parlour) reuses traces.

#### 5.2.4 Cadence / Scheduler (P2) — Open Hours only, built on Event context

**Concept.** A recurrence engine that **spawns Prompt instances on a schedule** and opens/closes them. This is what turns a Prompt into a Ritual.

**Data model.**
```
verse_cadences {
  id              uuid pk
  verse_id        uuid
  prompt_template jsonb   -- text + response_shape + options for spawned prompts
  recurrence      enum( daily | weekly | custom )
  recurrence_spec jsonb   -- e.g. { days:[1,3,5], openTime:"18:00", durationHours:4 }
  timezone        text
  status          enum( active | paused )
  next_run_at     timestamptz
  last_run_at     timestamptz null
}
```
**Runtime.** A scheduled job (built on `eventInstanceContext` / `verseEventService`) reads due cadences, **writes a new `verse_prompts` row** (`cadence_id` set, `opens_at`/`closes_at` populated, `status=live`), closes the prior instance, and emits reminders via the Notification/inbox primitive. **The ritual instance IS a Prompt row** — no separate table. Archive = `verse_prompts WHERE cadence_id IS NOT NULL AND status=archived`.

**Why a primitive.** Recurrence generalizes to events, recurring spotlights, scheduled drops — reused widely.

### 5.3 Extensions required to EXISTING systems (and exactly how)

Several systems listed in §5.1 are *not* pure reuse — they need a **defined extension** to support hybrid_club. None of these is a rewrite; each is an additive change to a system that already exists. **The implementing agent must treat each row below as a required work item with the stated how-to.** Anything not listed here is reused exactly as-is.

| # | System (repo) | What it does today | Extension required | How (concrete) | Phase |
|---|---|---|---|---|---|
| E1 | **Compiler** (`builder_config`→manifest) | Validates Channel Hub recipe; emits manifest-baked starter rows | Validate the new `primitiveBindings` (prompt/ambient/trace/cadence); **write seeds to live tables at creation** instead of baking render rows; reject channel-rail nav | Add `validatePrimitiveBindings()`; add a `seedLiveRows(verseId, manifest)` step in the instance-creation service that inserts the seed prompt/ambient/cadence/owner-presence rows; add `navigationSkin ∈ {single-room,lobby}` guard | P0 |
| E2 | **Design Primitive** (runtime tokens) | Resolves owner design choices → tokens | Add `single-room` + `lobby` navigation skins; accept **ambient-state token overrides** bounded by `allowedDesignControls` | Add the two skins to the skin registry; implement `mergeBounded(variant, ownerOverrides, ambient.resolveTokens())` (§6.2) with a `maxTokenDelta` clamp so a mood can never break contrast | P0 (skins) / P2 (ambient) |
| E3 | **Permission Model** (`controlTaxonomy.js`) | role×action matrix for chat actions | Register new actions | Add `prompt.create`, `prompt.edit`, `prompt.respond`, `mood.set`, `trace.leave`, `trace.feature`, `cadence.edit`, `response.feature` to the matrix with role defaults (owner/cohost vs member) | P1→P4 (per feature) |
| E4 | **Member / Presence surface** (`verseActivityService`) | Live membership + presence list | Add a **trace association** + a "passed through / soft status" read model so presence shows *what people left*, not just who's online | Join `verse_presence_traces` into the presence read; add a `recentTraces(verseId, window)` query; presence row renders status from latest trace per member | P2 |
| E5 | **Pins / Rules primitive** | Pins messages/channels | Generalize **pin target** from message/channel to **any verse object ref** (a prompt, a trace, an external drop) | Change pin target from `{channelId,messageId}` to a polymorphic `{verseId, objectType, objectId}`; Hearth's Pinned Drop pins an arbitrary object | P3 |
| E6 | **Feed instance plan** (`feedInstancePlan.js`) | Instance-native posts scoped by `verse_id` | Support a **lightweight `thought` post kind** with no title and **no required `channel_id`** (Channel Hub assumed one) | Add `kind='thought'` to the post schema; make `channel_id` nullable on the verse-scoped path; soft composer writes a `thought` scoped by `verse_id` only | P3 |
| E7 | **Event / Activity context** (`eventInstanceContext.js`) | Instance-native events + activity aggregation | Add a **recurrence driver** that spawns generic instances on a schedule, and an **archive read model** | Extend the event scheduler with a `cadence` source that calls `seedLiveRows` to spawn a `verse_prompts` instance; add `archivedInstances(verseId)` aggregation reused by the Archive surface | P4 |
| E8 | **Notification / inbox primitive** | Verse notifications | Add a **scheduled reminder** type tied to `cadence.next_run_at` | Register a `ritual_opening` notification scheduled at `next_run_at − leadTime`, opt-in per member; delivered through existing inbox | P4 |
| E9 | **Setup Checklist** (`setup_checklist_tasks`) | Server-backed owner tasks, complete on real actions | Register **new task templates** + completion triggers for hybrid_club | Add task templates (set-mood, write-first-prompt, invite, set-cadence) keyed by recipe; wire completion to the `mood.set` / `prompt.create` / `cadence.edit` mutations | P3 (Hearth) / P5 (Open Hours) |
| E10 | **Suggested Objects** | Suggests rooms/channels | Add **suggestion providers** for prompts / rituals / moods | Register providers returning verse-aware suggested prompts/rituals; accept→create via Prompt/Cadence CRUD; dismiss persists (reuse existing dismiss store) | P3 / P5 |
| E11 | **Action Sheet system** | Intent-bound sheets (invite/create/edit/moderate) | Register **new intents + sheet schemas** | Add `set-mood`, `write-prompt`, `leave-trace`, `pick-rituals`, `edit-cadence`, `feature-response` intents with their field schemas; reuse sheet chrome | P1→P4 (per feature) |
| E12 | **Moderation hooks** (`moderationRoutes.js`) | text/link/media + verse moderation targets | Register **new moderation targets**: prompt response, presence trace, shared note | Add target patterns for the three object types reusing existing text/media classifiers + report schemas; no new classifier needed | P1 (responses) / P2 (traces) |
| E13 | **Analytics instance context** (`analyticsInstanceContext.js`) | Instance-native activity/health counts | Add **new metric definitions** | Define `promptResponseRate`, `checkInCount`, `ritualParticipation`, `streakRetention`, `moodChangeFreq`, `reminderCTR`; emit from the respective mutations | P1→P5 (per feature) |
| E14 | **Realtime token service** (`realtimeTokenService`) | Realtime presence channels | Add **topics** for the live response stream + trace fan-out (polling fallback always available) | Add `prompt:{id}:responses` and `verse:{id}:traces` topics; clients subscribe on the lounge; degrade to polling if realtime unavailable | P2 (traces) / P4 (responses) |

**Reading this table.** Columns E-numbers are stable references for the phasing agent. The *How* column is intentionally concrete but leaves integration latitude (naming, file placement) to the implementer per §14. If a system is in §5.1 but **not** in this table, it is reused with **zero** changes — calling that out explicitly prevents scope creep.

### 5.4 Streaks (recipe state, Open Hours — NOT a primitive yet)

Soft participation cadence (`verse_id, subaccount_id, count, last_at`), materialized from responses. Kept as **Open Hours recipe state**, not a global primitive, until a second consumer appears. Decays on missed cadence. Display only — never punitive.

---

## 6. Design Primitive — Hybrid Club's allowed slice

Per V3A §6, each recipe exposes a validated subset of the design vocabulary.

### 6.1 Allowed controls (both recipes)

- palette preset (variant-seeded)
- accent color (single token)
- background / banner image
- typography family/style bucket (display = Cormorant italic by default; body = Inter; mono = JetBrains)
- density (compact / comfortable / **cozy** default)
- surface style (graphite / paper / refined / glass)
- empty-state style (quote / minimal — **never** illustration-heavy)
- **navigation skin** ∈ `{ single-room, lobby }` only — **NOT rails, NOT channel-tabs** (the guardrail against Channel-Hub drift)

Open Hours additionally exposes:
- schedule-strip style (week-row / list)
- response-stream style (cards / minimal lines)

Hearth additionally exposes:
- mood-band style (gradient / flat / hidden)
- presence-row style (avatars / summary)

### 6.2 Ambient state binds INTO the Design Primitive

This is the one novel design contract. **Ambient Room State (§5.2.2) resolves to token overrides** layered on the variant palette:

```
runtimeTokens = mergeBounded(
   variant.paletteTokens,                 // base
   designProfile.ownerOverrides,           // owner choices (validated)
   ambientState.resolveTokens()            // mood/theme tint — bounded by allowedDesignControls
)
```

Mood `warmth` shifts accent temperature + background warmth within a safe range; theme `accent` swaps the accent token. **Blocks consume only tokens** — never literals — so a mood change re-tints the whole room with no per-block code. The bound is enforced by the compiler's `allowedDesignControls` so a mood can never break contrast/legibility.

### 6.3 Recipe contract block

```
recipe.designPrimitive = {
  controlsExposed:  [ palette, accent, background, typography, density, surface,
                      emptyState, navigationSkin, ...recipeExtras ],
  perControlLimits: { navigationSkin: ["single-room","lobby"],
                      density: ["compact","comfortable","cozy"],
                      emptyState: ["quote","minimal"] },
  ambientBinding:   { kind: "mood"|"theme", maxTokenDelta: <safe range> },
  variantDefaults:  { Cozy:{palette:"warm-ember", mood:"slow & golden"}, ... }
}
```

---

## 7. The Hearth Recipe

**One-liner.** A warm room with a felt atmosphere: the host sets a mood, members feel it on entry, answer one small always-on prompt, see who's around, and leave a trace.

**Structural contract (permanent).** One room. One always-on Prompt at a time. Ambient Mood. Presence + Traces. **No scheduler. No channels. No threads.** The unit is *mood + prompt + presence*, never a message stream.

### 7.1 Surfaces & regions

| Surface | `surfaceKey` | Region contents | Member actions | Owner-only |
|---|---|---|---|---|
| **The Hearth** (lounge / default) | `defaultSurface` | Mood band · presence row · live prompt + answers · pinned drop · soft composer | answer prompt · react · leave a thought · check in | set mood · rotate prompt · pin |
| **Around Now** | `presence` | Who's here / passed through · trace stream | wave · view member card | feature a trace |
| **Traces** | `history` | Gentle, recency-faded log of what's been left | react · revisit | — |
| **Members** | `roster` | Verse-local member cards (private_club_card) | open card · invite | role change · remove |
| **Host Steward** | `owner` | Set mood · rotate prompt · pin · review check-ins · setup checklist | — | all curation |

**Lounge region map (lounge = the product).**
```
┌─ Topbar: versemark · name · "N here" · Invite ───────────────┐
├─ Mood Band (Ambient): "Tonight the room feels — slow & golden"│  ← felt on entry, tints tokens
├─ Presence Row: avatars of who's around (+ soft status traces) │
├─ Prompt Block: "What's the smallest good thing today?" + one- │  ← Prompt Engine, always-on
│   tap/short answers streaming below                            │
├─ Pinned Drop (optional): host-pinned single item              │  ← Pins primitive (reused)
└─ Soft Composer: "leave a thought…"  (no title, no heavy post)  │  ← feed instance plan, verse-scoped
```

### 7.2 Blocks → systems

| Block | System | Status |
|---|---|---|
| Mood Band | Ambient Room State | **NEW (P1)** |
| Presence Row | Member/Presence surface | reuse |
| Prompt Block | Prompt Engine | **NEW (P0)** |
| Trace stream / check-in | Presence Trace | **NEW (P1)** |
| Pinned Drop | Pins/Rules primitive | reuse (retarget) |
| Soft Composer | Feed instance plan (verse_id scope) | extend |
| Member cards | Subaccount card styles | reuse |
| Invite / Setup / Suggestions | Invite · Setup Checklist · Suggested Objects | reuse |

### 7.3 Owner controls (Host Steward)

- **Set the mood** — Action Sheet: pick a word + warmth; writes `verse_ambient_state`.
- **Rotate the prompt** — Action Sheet: write/replace the always-on prompt; closes prior, opens new.
- **Pin a drop** — Pins primitive over any item.
- **Review check-ins / feature a trace** — light moderation + spotlight.
- **Setup checklist** (seeded): set tonight's mood · write first prompt · invite three people. Auto-dismiss at 100%.

### 7.4 First-run / empty state

A fresh Hearth is **never dead**: the variant's starter mood is felt immediately, a seeded starter prompt is live (written to `verse_prompts` at creation), and the owner is the first present member. Empty-state style = `quote` or `minimal` (never illustration). This is the cheapest empty-state win on the platform.

### 7.5 Support / safety / analytics

- `supportState.presence` → honesty of "who's around" (degrades gracefully to polling).
- Moderation: prompt answers + traces moderated as text (reused).
- Analytics: check-in count, prompt response rate, return rate, mood-change frequency.

---

## 8. The Open Hours Recipe

**One-liner.** The room runs on recurring rituals: a daily/weekly ritual is always live with a countdown; responses gather as a stream; closed rituals become the room's memory.

**Structural contract (permanent).** One room. A **Cadence** drives recurring Prompt instances (rituals). One ritual `live` at a time + a visible **week schedule**. Closed rituals **archive**. Soft participation **streaks**. **No channels. No free-chat stream.** Conversation is bounded by ritual instances, not endless channels — the opposite of a server.

### 8.1 Surfaces & regions

| Surface | `surfaceKey` | Region contents | Member actions | Owner-only |
|---|---|---|---|---|
| **Today** (lounge / default) | `defaultSurface` | Live ritual + countdown · response stream · streak/cadence chip | respond · react · view all | start/skip · feature response |
| **This Week** | `schedule` | The week's ritual cadence (Mon/Wed/Fri…) | set reminder · preview | edit cadence |
| **Responses** | `responses` | All responses to the active ritual, gridded | react · reply | feature |
| **Archive** | `archive` | Past rituals + best responses — the room's memory | browse · revisit | curate |
| **Members** | `roster` | Member cards + soft participation streaks | open card · invite | role change |
| **Host** | `owner` | Choose rituals · set cadence · start/skip · feature · setup | — | all scheduling + curation |

**Today region map.**
```
┌─ Topbar: versemark · name · "day N · kept" streak · Invite ──┐
├─ Live Ritual (Prompt instance): "Three words for today."     │  ← Prompt + Cadence
│   • countdown chip "closes in 4h"  • "17 in so far"          │
│   • response composer (shape-aware)                           │
├─ Response Stream: incoming responses as cards/lines          │  ← Prompt responses, live
├─ This Week strip (compact): Mon ● Wed ○ Fri ○                │  ← Cadence schedule
└─ Archive teaser: "142 rituals · the room's memory"           │
```

### 8.2 Blocks → systems

| Block | System | Status |
|---|---|---|
| Live Ritual | Prompt Engine + Cadence | **NEW (P0 + P2)** |
| Response stream | Prompt responses | reuse Prompt Engine |
| Cadence / scheduler | Cadence primitive (on Event context) | **NEW (P2)** |
| This Week schedule | Cadence read model | **NEW (P2)** |
| Archive | Activity aggregation (retarget) + closed prompts | extend |
| Streak | Open Hours recipe state | **NEW (recipe state)** |
| Reminder | Notification / inbox primitive | reuse |
| Weekly Theme (optional) | Ambient Room State | reuse (shared w/ Hearth) |

### 8.3 Ritual lifecycle (the core state machine)

```
Cadence due  ──► spawn Prompt instance (status=live, opens_at=now, closes_at=now+duration)
                     │            └─ emit reminders (opt-in)
                     ▼
            members respond (upsert responses, editable)
                     │
            closes_at reached  ──► status=closed  (stream freezes, becomes read-only)
                     │
            host may feature best responses
                     ▼
            after grace window  ──► status=archived  (appears in Archive surface)
                     │
            next cadence due  ──► new live instance (loop)
```

At **population 1**, a ritual is still live with a countdown — the room is never silent. This is Open Hours' headline advantage and must be preserved: the scheduler runs regardless of attendance.

### 8.4 Owner controls (Host)

- **Pick rituals + cadence** — Action Sheet: choose ritual prompts, recurrence (daily/weekly/custom), open time, duration, timezone; writes `verse_cadences`.
- **Start / skip / pause** — manual control over the next instance.
- **Feature a response** — spotlight within the stream / archive.
- **Setup checklist** (seeded): pick your rituals · set cadence · invite for the first ritual.

### 8.5 First-run / empty + support / analytics

- Seeded with 3 starter rituals + a week cadence (written live); first instance opens immediately so the room has a heartbeat on day one.
- `supportState` for reminder-delivery health.
- Moderation on responses (text/media).
- Analytics: ritual participation rate, streak retention, archive revisits, reminder opt-in/CTR.

---

## 9. Manifest / Compiler Contract

The compiler emits, per Verse, an executable contract. For both recipes:

```jsonc
{
  "archetype": "hybrid_club",
  "recipe": "hearth | open_hours",
  "mode": "intimate | open_house | club | broadcast",
  "variant": "cozy | studio | salon | daily_ritual | weekly_club | standup",
  "recipeInstanceId": "<uuid>",
  "verseId": "<uuid>",
  "slug": "<slug>",                       // ALL routing uses slug, never templateKey

  "routes": {                             // surfaceKey → route; lounge is default
    "defaultSurface": "/v/:slug",
    "presence|schedule": "/v/:slug/around | /v/:slug/week",
    "history|responses": "...", "roster": "...", "owner": "..."
  },

  "regions": { /* per-surface region → block list, see §7.1 / §8.1 */ },

  "designPrimitive": { /* §6.3 — controlsExposed, limits, ambientBinding, variantDefaults */ },

  "primitiveBindings": {
    "prompt":   { "shapesAllowed": ["one_tap","word","short_text"],
                  "alwaysOn": true,                 // hearth: true; open_hours: false
                  "seed": [ /* starter prompts WRITTEN LIVE at creation */ ] },
    "ambient":  { "kind": "mood",                   // hearth: mood; open_hours: theme(optional)
                  "seed": { "label": "slow & golden", "warmth": 70 } },
    "trace":    { "kinds": ["check_in","wave","note"], "windowHours": 48 },   // hearth
    "cadence":  { /* OPEN HOURS ONLY */
                  "seed": [ { "recurrence":"daily", "openTime":"18:00", "durationHours":4,
                             "promptTemplate": { "text":"Three words for today.", "shape":"word" } } ] }
  },

  "starterStructure": { /* what to WRITE to live tables at creation — not render-time fixtures */ },
  "setupChecklist":   [ /* §7.3 / §8.4 seeded tasks */ ],
  "suggestedObjects": [ /* suggested prompts / rituals / moods */ ]
}
```

**Hard rule (the Channel Hub lesson).** `starterStructure` and `primitiveBindings.*.seed` describe rows to **write to live tables at instance-creation time**. The frontend renders **only** live rows fetched by `verseId`. The manifest never ships rows-to-render. There is no manifest-baked fallback path to fall into.

**Compiler validations.**
- `designProfile` ⊆ `recipe.designPrimitive.controlsExposed`, within `perControlLimits`.
- `navigationSkin ∈ {single-room, lobby}` — reject `rails` / `channel-tabs` (anti-drift guard).
- `prompt.shapesAllowed` ⊆ engine-supported shapes.
- Open Hours: at least one `cadence.seed` present; Hearth: `cadence` binding absent.
- All scoping keys present: `verseId`, `recipeInstanceId`, `slug`.

---

## 10. Recommended Phase Map

This is the suggested decomposition for the implementing agent. Each phase is independently shippable and leaves the system in a working state. **Hearth ships at end of Phase 3; Open Hours at end of Phase 5.**

### Phase 0 — Archetype & recipe scaffolding *(no new social mechanics)*
- Register `hybrid_club` archetype + `hearth` / `open_hours` recipe metadata in the Recipe Library.
- Two recipe manifests; compiler validates them; instance creation by `slug`.
- Single-room shell renders by `verseId` with topbar + empty lounge + member/presence (reused) + invite + setup checklist scaffold.
- Design Primitive slice wired (palette/accent/typography/density/surface) — static, no ambient yet.
- **Exit:** a created Verse routes by slug, renders its variant palette, shows the owner present. No prompts yet.

### Phase 1 — Prompt Engine *(the spine; P0)*
- `verse_prompts` + `verse_prompt_responses` tables; CRUD; one-response-per-member upsert; reactions via existing interaction service.
- Prompt Block renders the live `live` prompt by `verseId`; response shapes: one_tap, word, short_text.
- Seed a starter prompt at instance creation (live row).
- Moderation on responses; analytics counters.
- **Exit:** in a Hearth Verse, the always-on prompt renders from a live row and members can answer/edit/react end-to-end.

### Phase 2 — Ambient Room State + Presence Trace *(P1)*
- `verse_ambient_state`; Mood Band; ambient→token resolution bounded by `allowedDesignControls` (§6.2).
- `verse_presence_traces`; Trace stream; check-in/wave; recency prune job; trace moderation.
- Host Action Sheets: set mood, leave trace.
- **Exit:** Hearth lounge is fully alive — mood felt on entry + tints tokens, prompt live, presence + traces flowing.

### Phase 3 — **Hearth ships** *(hardening)*
- Pinned Drop (Pins primitive retarget), soft composer (feed instance plan, verse-scoped), Host Steward surface, seeded setup checklist + suggested objects, empty-state polish, support-state wiring.
- Full QA gate (§12). **Hearth recipe GA.**

### Phase 4 — Cadence / Scheduler *(P2)*
- `verse_cadences`; scheduled job on `eventInstanceContext` spawns/closes Prompt instances; reminders via Notification/inbox.
- Ritual lifecycle state machine (§8.3); "This Week" read model + schedule strip.
- **Exit:** in an Open Hours Verse, rituals open/close on cadence automatically; a ritual is always live with a countdown even at population 1.

### Phase 5 — **Open Hours ships** *(archive, streaks, hardening)*
- Archive surface (closed/archived prompts) + curation; Streak recipe state + soft display; feature-a-response; Host scheduling surface; setup checklist + suggestions; broadcast-mode response sampling.
- Full QA gate. **Open Hours recipe GA.**

### Dependency graph
```
P0 scaffolding
   └─► P1 Prompt Engine ──┬─► P2 Ambient + Trace ─► P3 HEARTH GA
                          └─► P4 Cadence/Scheduler ─► P5 OPEN HOURS GA
```
Prompt Engine (P1) is the shared bottleneck; both recipes depend on it. Ambient/Trace (P2) and Cadence (P4) are parallelizable after P1.

---

## 11. P0 / P1 Priority Map

| Priority | Item | Why |
|---|---|---|
| **P0** | Prompt Engine (Prompt + Response, live rows) | Spine of both recipes; nothing works without it. |
| **P0** | Instance-native scoping + slug routing | The Channel Hub failure mode; non-negotiable. |
| **P0** | Live-seed-at-creation (no manifest-baked render fallback) | Prevents Channel Hub's severed-contract bug. |
| **P1** | Ambient Room State + token binding | Hearth's identity; the "felt on entry" promise. |
| **P1** | Presence Trace | Hearth's soft participation; reuses presence. |
| **P2** | Cadence / Scheduler | Open Hours' heartbeat; built on event context. |
| **P2** | Archive + Streak | Open Hours' memory + retention. |
| **P3** | Pinned drop, broadcast sampling, suggestion depth | Polish; deferrable. |

---

## 12. Acceptance Criteria & QA Gates

**Shared (both recipes)**
- [ ] Verse routes by `slug`; all state queries scope by `verseId` / `recipeInstanceId`; **zero** reads keyed on templateKey.
- [ ] Every rendered object comes from a live table row, fetched by `verseId`. No manifest-baked render fallback exists in the code path.
- [ ] Blocks consume runtime tokens only — no CSS literals; ambient/variant changes re-skin with no per-block edits.
- [ ] `navigationSkin` cannot be set to `rails`/`channel-tabs` (compiler rejects).
- [ ] Permission matrix enforced server-side for every mutation (set mood, prompt CRUD, respond, trace, cadence edit).
- [ ] Moderation applied to all member text (responses, traces, notes).
- [ ] Reduced-motion + empty-state + offline/polling-fallback all render content (never a dead room).

**Hearth**
- [ ] Fresh Verse has a live mood + a live always-on prompt + owner present, at t=0.
- [ ] Mood change re-tints tokens within the safe range and persists across sessions.
- [ ] One response per member per prompt, editable until rotation; reactions work.
- [ ] Traces appear in the stream and fade per the recency window.

**Open Hours**
- [ ] A ritual is `live` with a correct countdown even with one member.
- [ ] Cadence spawns the next instance on schedule, closes the prior, emits opt-in reminders.
- [ ] Closed rituals become read-only and land in Archive after the grace window.
- [ ] Streaks compute from responses and decay on a missed cadence; never punitive.

**Test plan**
- Unit: prompt upsert (one-per-member), ambient token-merge bounds, cadence next-run math + timezone, trace prune, streak decay.
- Integration: **hit the live data path** (do not mock the API — the Channel Hub tests passed because they mocked it). Create Verse → assert live seed rows → respond → close → archive.
- E2E: create Hearth, set mood, answer prompt, leave trace, refresh → state persists. Create Open Hours, wait for cadence tick (or force), assert new live instance + closed prior + reminder.
- Load: response stream at broadcast-mode population; presence/trace fan-out.

---

## 13. Migration / Seed Plan

- **No destructive migration** — these are new recipes; new tables only (`verse_prompts`, `verse_prompt_responses`, `verse_ambient_state`, `verse_presence_traces`, `verse_cadences`, `verse_streaks`).
- **Seed-at-creation service**: on instance creation, write the variant's seed prompt(s), ambient row, owner presence, setup tasks, and (Open Hours) cadence + first ritual instance — all to live tables.
- **Backfill**: none required (greenfield).
- **Rollback**: recipes are additive; disabling the archetype hides the recipes from the builder without affecting `chat_community`.

---

## 14. Claude Code Implementation Handoff

**Deliberate latitude.** This blueprint specifies the *contract* (data model, lifecycle, surfaces, validations, acceptance), not the integration details. The implementing agent chooses: table/column naming conventions to match repo style, service decomposition, job scheduler mechanism (reuse the existing event-context scheduler), realtime vs. polling thresholds, and React component structure.

**Non-negotiables (do not deviate):**
1. Instance-native scoping by `verseId` / `recipeInstanceId`; routing by `slug`. Never templateKey.
2. Live-seed-at-creation; no manifest-baked render fallback. Render only live rows.
3. **A Ritual is a Prompt with a Cadence** — one `verse_prompts` table serves both recipes; do not fork it.
4. `navigationSkin ∈ {single-room, lobby}` — never reintroduce a channel rail.
5. Blocks consume tokens only; ambient binds through the Design Primitive within bounds.
6. Tests hit the live data path.

**Build order:** follow the Phase Map (§10). Ship Hearth at P3 before starting Open Hours' archive/streak work (P5); the Cadence work (P4) can begin in parallel once the Prompt Engine (P1) is merged.

**Existing-system extensions:** §5.3 (E1–E14) lists every existing system that must be *changed* (not just consumed), with the how and the phase. Treat each E-item as a tracked work item. Any §5.1 system absent from §5.3 is used with zero changes — do not modify it.

**Definition of done per recipe:** all shared + recipe-specific acceptance criteria (§12) pass against the live data path, the design matches `Hybrid Club Design Spec.html`, and the QA gate is green.

---

## 15. Companion Design Artifact

`Hybrid Club Design Spec.html` is the **authoritative UI source**: the Rora design language (pure-black canvas, pink `#ec3c8a`, gold `#f1b842`, Pacifico wordmark, Cormorant italic names), the shared component library (Prompt Card, Response Row, Mood Band, Presence Row, Trace Item, Ritual Stage, Schedule Strip, Archive Item), and every surface for both recipes rendered desktop + mobile with empty / active / owner states. This `.md` is the system contract; the `.html` is the visual contract. Implement to both.

---

*End of blueprint. This document is for downstream ingestion: an implementing agent will decompose §10 into executable phases and build one phase at a time into Rora.*
