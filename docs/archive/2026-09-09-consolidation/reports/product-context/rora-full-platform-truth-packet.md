# Rora — Full Platform Truth Packet

**Executor:** Claude Opus
**Date:** 2026-09-05
**Mode:** Deep read-only product/system reconnaissance
**Brief:** `docs/parking.md`
**Consumers:** the Fable/Claude design agent redesigning the landing page; the design-pattern research packet; the operator/captain for final synthesis.
**Companion:** [`rora-design-context-digest.md`](./rora-design-context-digest.md)

**Verdict:** `RORA_PRODUCT_TRUTH_PACKET_COMPLETE`

> **What this document is.** A reconstruction of Rora from active source, live
> runtime and live production data — not from prior descriptions of Rora. Where
> documentation and runtime disagree, runtime wins and the contradiction is
> recorded in §28. Every number in §29 was measured against the production
> database on 2026-09-05 unless labelled otherwise.

---

## 1. Executive Summary

Rora is a platform whose unit is not a post, a profile or a server. Its unit is
a **Verse**: a complete, self-contained social space with its own structure,
visual identity, feature set, membership, rules and address — created from one
paragraph of plain language and live in about thirty seconds.

Sixty-eight Verses exist in production. Sixty-four of them were made by users.
Four are Rora-authored. Every one of them — user-made and platform-made alike —
renders through the same engine: a compiled manifest that names routes, regions
and blocks, drawn from a shared registry of about sixty-five block types. That
is the load-bearing architectural fact of the product, and it is what makes
"every Verse is genuinely a different kind of place" true rather than a slogan.

What a person actually does:

- **Creates a Verse** by typing a name, an address, a privacy setting and a
  description. The platform reads the description, decides which of three
  *recipes* was described, picks a layout, a visual preset, a tone and a palette
  from closed menus, writes the space's own framing copy, and provisions the
  real structure — rooms, channels, topics, series, setup tasks, resource
  shelves. It publishes **no content**. The room is furnished; the work is the
  owner's to bring.
- **Owns it** through a Command Panel — a declarative control surface of roughly
  112 commands over a 50-entry control taxonomy, each entry declaring which
  layer it mutates, who owns it, and which of seven mutation-safety classes it
  falls under — and a **Design Studio**, a visual editor bounded by a frozen
  per-recipe Shape Contract of 12–14 coordinates. Thirty-three live Verse
  configs carry real Design Studio overrides.
- **Lives on Rora Main** — four surfaces (Feed, Messages, Verses, Overview) plus
  a profile. Main's feed aggregates content out of the Verses you belong to and
  renders each item *in its own recipe's idiom*: a Reader work looks like a
  work, a Showcase piece like a gallery piece. Chat-shaped Verses are explicitly
  excluded from the feed by contract.
- **Carries a different self into each Verse.** One account, many subaccounts —
  113 across 33 users today. The Overview surface is a cockpit over those
  personas.
- **Is recommended Verses, not posts.** The recommender scores *spaces* on a
  taste-weighted vector (taste 0.40, collaborative 0.18, social 0.12, activity
  0.10, direct 0.08, quality 0.06, freshness 0.04, explore 0.02), and every
  signal in it is a user-facing, server-enforced toggle.

Underneath sits an unusual amount of platform machinery for a product at this
stage: a provider-neutral Intelligence Core with an append-only per-attempt cost
ledger; a resident Observer that is read-only by three independent
constructions; an SSE realtime gateway with eight semantic topics and
re-swept authorization; a media gateway that never hands a browser a Storage
URL; a control plane with execution intents and automation breakers; and a
self-hosted data plane reachable only over a private tailnet.

**The single most important thing for the landing page:** Rora's story is
*Verses*, and AI is the thing that makes a Verse cheap to start — not the thing
being sold. The generation step is bounded so tightly that a model cannot name
your Verse, claim your address, change who can see it, or write a single word
that appears publicly under your name. That restraint is a product claim, and it
is architecturally enforced.

**The single most important caution:** the platform is deep but small. Forty
accounts. Three creatable recipe types, not six. The current landing page states
member counts that do not exist and tells visitors that Verse creation is behind
a waitlist that no longer gates anything.

---

## 2. Stable Checkpoint / Recon Method

### 2.1 Checkpoint

| Item | Value | Status |
|---|---|---|
| Local `HEAD` | `4fc7df4341654c78a2b336ce7a2770b28d92acd3` | CONFIRMED |
| Working tree | clean except `docs/parking.md` (the brief itself) | CONFIRMED |
| Repository depth | 482 commits | CONFIRMED |
| **Production `deployedSha`** | **`4fc7df4341654c78a2b336ce7a2770b28d92acd3`** | **CONFIRMED — exact match to local HEAD** |
| Production health | `status: ok`; supabase / sessionStore / redis all `healthy` | CONFIRMED |
| Background workers | config poller 2,181/2,182 successes; drift job 72/72, 0 alerts | CONFIRMED |

Evidence: `git log -1`; `GET https://api.rorasocial.com/health` (2026-09-05),
served by `backend-logic/server.js:316` via
`shared/deploymentVersion.js::getDeployedVersion`.

This is a stronger checkpoint than the brief required. The Intelligence Core
closure report was written at `330ce3b79aeb`; four commits have landed since
(three intelligence fixes, one mobile-UI pass) and **all four are deployed**.
Local source and production are the same build.

### 2.2 Intelligence Core stability gate (brief §1)

`docs/reports/intelligence-core/production-rollout-closure.md` states:

> **Verdict:** `INTELLIGENCE_CORE_PRODUCTION_GREEN` · `STABLE_CHECKPOINT_READY_FOR_PLATFORM_RECON`

Active routing revision **seq 2** (source `policy`), pricing revision **seq 1**.
Measured live in `intelligence_routing_revisions` (2 rows) and
`intelligence_pricing_revisions` (1 row).

**Effective production routing (CONFIRMED, live rows + report §2):**

| Route | Provider | Model | Tier |
|---|---|---|---|
| `translation.recipe` | openai | `gpt-5.5-2026-04-23` | deep |
| `translation.structure` | openai | `gpt-5.5-2026-04-23` | deep |
| `translation.overrides` | openai | `gpt-5.5-2026-04-23` | deep |
| `translation.framing` | openai | `gpt-5.5-2026-04-23` | deep |
| `aesthetic_naming.name` | openai | `gpt-5.4-nano-2026-03-17` | fast |
| `observability.fast` | anthropic | `claude-haiku-4-5-20251001` | fast |
| `observability.reasoning` | anthropic | `claude-sonnet-5` | balanced |
| `observability.critical` | anthropic | `claude-opus-5` | deep |

Declared carve-out, carried forward: the **root-gated mutation ladder has never
been executed end to end**. The controls are built, deployed and proven to
*refuse*; they have not been proven to *succeed*. This is an operator-facing
risk, not a product-facing one, and does not block this recon.

### 2.3 Method

Source precedence followed exactly as the brief specifies: active runtime source
→ active frontend source → live DB schema → tests/live proofs → implementation
reports → architecture docs → history.

Live evidence gathered read-only:

- **Production HTTP:** `GET /health`, `GET /` on `api.rorasocial.com` and
  `rorasocial.com`; the deployed frontend bundle `assets/index-ByuBtq7o.js`.
- **Production database:** direct `pg` reads over `DATABASE_URL` against the
  self-hosted Supabase (`rora-data-vps.tail3e8e6b.ts.net:8000`). SELECT only.
- **In-process authority evaluation:** the live builder catalog
  (`templateCompiler/index.cjs::listBuilderCatalog`) and the live translation
  choice spaces (`translation/core/registry.mjs`) were *executed*, not read, so
  the counts in §29 are what the platform actually offers rather than what a
  file appears to declare.

No write, no migration, no deploy, no routing change, no provider change. Two
files created; `docs/parking.md` was already modified on arrival.

---

## 3. One-Sentence Rora

> **Rora is a platform where you describe the kind of social space you want in a
> sentence and get a complete, working, visually distinct world of your own —
> with its own address, structure, members and rules — that lives alongside
> everyone else's in one shared network.**

Technically honest longer form, for internal use:

> Rora is a manifest-driven multi-tenant social runtime. Each tenant (a "Verse")
> is compiled from a recipe + configuration into a route/region/block manifest
> rendered by one shared client engine; a bounded language-model layer converts a
> natural-language description into a validated selection over that
> configuration space; and a Main surface aggregates, recommends and connects the
> resulting Verses under a single identity with per-Verse personas.

---

## 4. 30-Second Product Model

*What a visitor should hold after the hero and one scroll.*

Everywhere else, your community has to fit the shape the platform already
built. A subreddit. A server. A profile. A page.

Rora's unit is a **Verse** — a whole space, not a room inside someone else's
building. A Verse has its own address, its own layout, its own features, its own
look, its own members and its own rules.

You do not assemble it. You describe it: *"A quiet archive for essays about
coastal erosion — field notes, survey data, and letters from the people who live
there."* Rora works out that you described an archive rather than a gallery or a
community, picks the shape and the finish, writes the space's own framing, and
builds it. Empty of content, full of structure — because the writing is yours to
put there.

Then it is yours: you rearrange it, restyle it, set who gets in, and run it.

---

## 5. 2-Minute Product Model

**The loop.**

```
describe a space  →  Rora builds it  →  you shape it  →  you fill it  →
people find it  →  they join and carry a persona into it  →
their activity flows back to Main  →  Main recommends more spaces like it
```

**The three kinds of Verse you can make today.** Rora does not offer a blank
canvas, and it does not offer fifty templates. It offers three *recipes*, each a
different product with a different posture:

- **Room Network** *(Channel Hub)* — rooms, channels, announcements, a member
  presence rail. A community that talks.
- **Reader** — a text-first publishing archive with topics, featured works and a
  reference shelf for PDFs, links and notes. A place that publishes.
- **Showcase Wall** — a gallery wall: framed image works with statements,
  credits, medium, year and series, plus a materials shelf. A place that shows.

Each recipe carries three real layouts and six to ten named visual presets, and
each is bound to a frozen **Shape Contract** of 12–14 design coordinates that
the owner can adjust in a visual **Design Studio**.

**What the model does and does not do.** Creation runs two to four model calls.
It classifies the description into a recipe; it picks a layout, preset, tone and
palette *from closed menus*; it writes the space's own tagline, description,
identity framing and the **names** of its empty containers; and it may add at
most six bounded visual accents. The plan schema physically has no field for the
Verse's name, address or privacy — those are threaded past the model — and the
validator **rejects by name** any attempt to author a post, a work, a message or
a body. A generated Verse arrives configured and framed, never written.

**What Main is.** Main is the shared surface where the Verses meet. Four places:
**Feed** (content from the Verses you're in, rendered in each recipe's own
idiom), **Messages** (DMs plus a "Look Into" rail that reaches into your Verses'
conversations), **Verses** (your Verses, a browsable public library, and
recommendations), **Overview** (a cockpit over your personas). Plus a public
Rora profile with its own posts, comments, friends and a library of the Verses
you've chosen to publish.

**How you are represented.** One account. A **subaccount** per Verse — your face
in that place. 113 exist across 33 people today.

**How things are found.** Rora recommends *Verses*, not posts. Taste is the
heaviest signal (0.40), and every input is a switch the user owns and the server
honours, with explanations on by default.

---

## 6. Full Platform Mental Model

```
                                  ┌──────────────────────────┐
                                  │        RORA MAIN         │
                                  │  the shared home surface │
                                  │                          │
                                  │  Feed · Messages ·       │
                                  │  Verses · Overview ·     │
                                  │  Profile                 │
                                  └────────────┬─────────────┘
                                               │
        one identity ─────────────────────────┼───────────────── recommendations
        many personas                          │                  (of SPACES)
                                               │
   ┌───────────────────────────────────────────┼───────────────────────────────┐
   │                                           │                               │
┌──▼────────────────┐  ┌─────────────────────┐ │ ┌──────────────────────────┐  │
│  YOUR VERSES      │  │  OTHER PEOPLE'S     │ │ │  RORA'S OWN VERSES       │  │
│  (self-verses)    │  │  VERSES             │ │ │  (predefined)            │  │
│                   │  │                     │ │ │                          │  │
│  Room Network     │  │  browse · preview · │ │ │  Aesthetic Verse (beta)  │  │
│  Reader           │  │  request · join     │ │ │  Anime / Car / Tech      │  │
│  Showcase Wall    │  │                     │ │ │      (coming soon)       │  │
└───────────────────┘  └─────────────────────┘ │ └──────────────────────────┘  │
   64 live                                     │    4 live                     │
   └─────────────────────────┬─────────────────┴───────────────────────────────┘
                             │
                  ┌──────────▼───────────┐
                  │   ONE VERSE RUNTIME  │
                  │                      │
                  │  compiled manifest → │
                  │  routes → regions →  │
                  │  blocks (≈65 types)  │
                  │  → 7 layout engines  │
                  └──────────┬───────────┘
                             │
   ┌─────────────────────────┴───────────────────────────────────────────────┐
   │                    PLATFORM (mostly invisible)                          │
   │                                                                         │
   │  Translation (describe → validated plan)   Config Core (canonical       │
   │  Template Compiler (plan → manifest)        config + revisions + drift)  │
   │  Design Studio (Shape Contract editor)     Command Panel (owner control) │
   │  Resource Core (link/text/file/image/pdf)  Service Outlet (attachable    │
   │  Moderation (3 gates, 8 subject types)      platform services)           │
   │  Realtime (SSE, 8 semantic topics)         Media Gateway (no Storage     │
   │  Intelligence Core (provider-neutral)       URL ever reaches a browser)  │
   │  Observer (read-only by construction)      Control Plane (intents,       │
   │  Admin Portal (32 screens, hidden path)     risk, automation breakers)   │
   └─────────────────────────────────────────────────────────────────────────┘
                             │
                  ┌──────────▼───────────┐
                  │  PRIVATE DATA PLANE  │
                  │  self-hosted OVH     │
                  │  Supabase, reachable │
                  │  only over tailnet   │
                  └──────────────────────┘
```

Five statements this diagram is making:

1. **Main is not a feed app with communities bolted on.** It is a hub whose
   primary object is a Verse.
2. **There is exactly one Verse runtime.** Rora's own Aesthetic Verse and a
   Verse a user made yesterday render through the same block engine
   (`rora-frontend/src/Verse.jsx`, `blocks/blockPayload.js`).
3. **Configuration is the product.** What differs between two Verses is a
   compiled manifest and a config row, not a codebase.
4. **The model sits in one place** — between "a person typed a paragraph" and "a
   validated plan" — and nowhere else in the creation path.
5. **The heavy platform layer is invisible by design.** Almost none of the
   bottom two boxes should appear on a landing page.

---

## 7. Product Hierarchy

```
Rora
├── Public entry
│   ├── rora-landing            marketing site (stale — see §28)
│   ├── rora-waitlist           standalone waitlist app (stale — see §28)
│   └── auth                    email+code register · login · Google · Discord
│
├── Rora Main                   the signed-in home
│   ├── Feed                    Main posts/tweets + joined-Verse content,
│   │                           rendered per recipe
│   ├── Messages                DMs · groups · Look Into (Verse conversations)
│   ├── Verses                  My Verses · Verse Library (browse) ·
│   │                           recommendations · Create
│   ├── Overview                subaccount cockpit · orbit · state panels
│   ├── Profile                 public Rora profile · posts · friends ·
│   │                           saved content · published Verse library
│   ├── Inbox                   25 event types, 5 buckets
│   └── Settings                48 keyed settings incl. personalization controls
│
├── Verses
│   ├── Identity                name · address (slug) · tagline · description ·
│   │                           tone · privacy · visuals
│   ├── Recipe                  archetype + recipe + variant + mode + starter
│   ├── Presentation            layout · named preset · Shape Contract
│   │                           coordinates · design profile
│   ├── Structure               rooms/channels · topics/works · series/wall ·
│   │                           setup tasks
│   ├── Resources               link · text · file · image · pdf (3 visibilities)
│   ├── People                  owner · member (mod/guest defined, unused live)
│   ├── Controls                Command Panel (≈112 commands) · Design Studio
│   └── Lifecycle               active · archived · restored · discarded
│
├── Rora's own Verses           Aesthetic (beta) · Anime/Car/Tech (coming soon)
│   └── Aesthetic system        3,260 embedded images · 124 aesthetic seeds ·
│                               Explore · Tracker · Boards · Post Focus
│
├── Social graph                account → subaccounts · friends · follows-by-
│                               membership · presence · blocks/restricts
│
└── Platform (invisible)        Intelligence Core · Observer · Control Plane ·
                                Moderation · Realtime · Media Gateway ·
                                Admin Portal · private data plane
```

**Landing-page prominence implied by this hierarchy:** the second block
(Verses) is the product. The first and third are the frame. Everything in the
last block is context for trust, not content for a section.

---

## 8. The Verse System

### 8.1 What a Verse is

A Verse is a **whole social place with a single owner, its own address, its own
compiled structure, its own visual identity, its own membership and its own
rules.**

Concretely, in the database (CONFIRMED — `verses` table, 13 columns):

| Column | What it carries |
|---|---|
| `verse_id` | the canonical numeric identity — every self-verse authority keys on this |
| `slug` | the global, unique, permanent-ish address |
| `owner_user_id` | exactly one owner |
| `template_key` | the compiler template (`aesthetic_club` for every self-verse) |
| `visibility` | `invite_only` · `unlisted` · `public` |
| `status` | `active` · `archived` · `discarded` |
| `is_predefined` | Rora-authored vs. user-authored |
| `builder_config` | the owner-facing configuration surface |
| `compiled_payload` | **the manifest** — the runtime truth |
| `governance` | platform/owner governance state |
| `payload_version` | compile lineage |

The `compiled_payload` is where the Verse actually *is*. Measured live, it
carries `{ id, name, tone, chatRooms, previewMode, manifest, routes }`, and the
manifest carries `{ kind, family, recipe, identity, privacy, surfaces,
capabilities, behaviors, runtime, verseType, manifestVersion }`.

### 8.2 What a Verse is not

- **Not a profile.** A profile is a description of a person. A Verse has
  members, roles, a moderation surface, its own content types and its own
  address. A user *also* has a Rora profile, and it is a separate object.
- **Not a page.** Pages don't have members, chat, or a permission model.
- **Not a server.** A Discord server is a bag of channels with one shape. A
  Verse's *shape itself* differs — a Reader has no channels at all, a Showcase
  Wall has no feed. Only one of the three creatable recipes has channels.
- **Not a subreddit.** No global ranking pool, no karma, no cross-community
  timeline. A Verse's content surfaces to its members and, if it chooses, to
  Main.
- **Not a website.** No page builder, no free-form canvas, no HTML. Presentation
  moves within a frozen contract of 12–14 named coordinates.
- **Not a group chat.** It persists, it has an identity, it is discoverable if
  its owner allows, and two-thirds of the recipes have no chat.
- **Not a template.** A recipe is not one skin over one product; the three
  recipes have *disjoint* block sets, route sets and content models.

### 8.3 What is immutable, what changes

Measured against the control taxonomy
(`verseArch/controlPlane/controlTaxonomy.js`, 50 entries, 7 safety classes):

| Class | Meaning | Examples |
|---|---|---|
| `HOT` | change immediately, no staging | tagline, description, feed sort |
| `GUARDED` | change with a guard | Verse name, privacy (elevated) |
| `STAGED` | staged; side effects declared | **slug** — "renaming rotates invite links" |
| `MIGRATION_BOUND` | needs a migration path | structural runtime shifts |
| `LOCKED` | not owner-mutable | `identity.kind`, `identity.family` |
| `LOCKED_DISPLAY` | shown honestly as "wiring pending" | controls whose handler isn't built |
| `RORA_RESERVED` | platform-owned | `system.compiledPayload`, `system.payloadVersion` |

The genuinely immutable set is small and honest: **what kind of thing the Verse
is** (`identity.kind`, `identity.family` — "Lineage of the verse template.
Locked after creation.") and the platform's own compile state. The recipe key
itself is not re-selectable after creation; a different kind of space is a
different Verse.

The `LOCKED_DISPLAY` class deserves its own note as a piece of product
character: rather than render a toggle that silently does nothing, the platform
labels it *"display-only / wiring pending"* so the owner sees the truth. That is
a deliberate anti-pattern-avoidance decision written into the taxonomy.

### 8.4 Who can enter

Three visibilities, enforced server-side, with distinct discovery semantics:

- **`public`** — listed in the Verse Library, previewable, joinable.
- **`unlisted`** — reachable by address, not listed. *(Note: an unlisted Verse
  is currently **labelled "Public"** in Browse — a known display defect recorded
  in prior work and carried into §28.)*
- **`invite_only`** — invitation, or a request-to-join whose approval mints an
  invitation.

Live distribution (CONFIRMED): of 51 active Verses, **43 invite_only, 6
unlisted, 2 public**. This is overwhelmingly a private-spaces platform in
practice today.

### 8.5 Roles and capability

`verseArch/authority/verseAuthority.js` is one shared authority existing in two
**byte-identical copies** (server and client), with a parity test that fails on
a one-line divergence. It defines **20 capability tokens** and four role keys.

| Role | Capabilities | Live rows |
|---|---|---|
| `owner` | all 20 | 60 |
| `mod` | 14 (moderation, resources, analytics, diagnostics, chat, access) | **0** |
| `member` | 4 (`members.view`, `moderation.report`, `resources.view`, `chat.write`) | 48 |
| `guest` | 0 | n/a |

Two facts a design agent should not overstate: **`mod` has never been assigned
in production**, and `verse_memberships.role` is a DB-closed vocabulary — custom
roles ride on `metadata.custom_role` rather than in the role column, because
writing a custom id there silently removes chat read access.

The authority also distinguishes **standing** from **grade**: four capabilities
are conferred by having an *active membership at all*, whatever the role string
says, because three backends key on membership rather than on role. That
distinction was found by sweeping a certification matrix, not by reading code —
a good indicator of how this codebase reaches its conclusions.

---

## 9. Verse Lifecycle

```
   a person types a paragraph
              │
              ▼
   ┌──────────────────────┐   two cheap gates run BEFORE any model call:
   │  POST /verses/generate│   slug availability, identity-text moderation
   └──────────┬───────────┘   (both are certain to recur, and a call costs money)
              │
              ▼
   ┌──────────────────────────────────────────────┐
   │  CALL 0 — RECIPE                             │  which of three creatable
   │  closed-menu cross-recipe classification     │  recipes did they describe?
   │  (skipped if the caller already named one)   │  → or: clarify / out_of_scope
   └──────────┬───────────────────────────────────┘
              ▼
   ┌──────────────────────────────────────────────┐
   │  CALL A — STRUCTURE       (low effort)       │  layout · preset · tone ·
   │  selection from a derived closed menu        │  hero palette
   └──────────┬───────────────────────────────────┘
              ▼
   ┌──────────────────────────────────────────────┐
   │  CALL B — FRAMING         (high effort)      │  tagline · description ·
   │  authorship of the SPACE'S OWN copy          │  identity · container NAMES
   └──────────┬───────────────────────────────────┘
              ▼
   ┌──────────────────────────────────────────────┐
   │  PLAN VALIDATOR                              │  unknown key → reject
   │  rejects content keys BY NAME                │  content key → reject
   │  one structured retry, then honest failure   │  never a generic fallback
   └──────────┬───────────────────────────────────┘
              ▼
   ┌──────────────────────────────────────────────┐
   │  DETERMINISTIC RESOLVER                      │  ordered per-recipe steps,
   │  plan → calls on existing authorities        │  each writing through the
   └──────────┬───────────────────────────────────┘  authority that owns it
              ▼
   ┌──────────────────────────────────────────────┐
   │  TEMPLATE COMPILER                           │  → compiled_payload
   │  builder config → manifest → routes → blocks │  → verse_recipe_instances
   └──────────┬───────────────────────────────────┘  → rooms/channels/topics
              ▼
        ┌───────────────┐
        │  LIVE  VERSE  │  configured, framed, structurally complete, EMPTY
        └───────┬───────┘
                │
   ┌────────────┼────────────┬─────────────┬──────────────┐
   ▼            ▼            ▼             ▼              ▼
 setup      Command       Design       Resources      invite /
 tasks       Panel        Studio        added         referral
   │            │            │             │              │
   └────────────┴─────┬──────┴─────────────┴──────────────┘
                      ▼
              ongoing evolution
                      │
      ┌───────────────┼───────────────┐
      ▼               ▼               ▼
  discovery       archive         discarded
  (library,       (restorable)    (reroll / failed
   recs, Main                      generation —
   feed, share)                    platform-internal,
                                   never user-named)
```

**Reroll.** A reroll *discards* the Verse it replaces — the lifecycle authority
exists, so this is a real state transition, not a delete. It cannot reuse the
address: `verses.slug` carries a global unique index and a discarded row keeps
its slug, so a reroll takes the next free address and says so. Twelve discarded
Verses exist live, consistent with real reroll usage.

**Deletion.** There is deliberately **no `DELETE` verb and no user-facing
discard route.** The routes are `POST /verses/:id/archive`, `POST
/verses/:id/restore`, `GET /verses/archived`. The stated reason: `DELETE` would
promise a hard delete the system does not perform.

**Honest non-generation.** Two of the planner's outcomes are refusals to build:
`description_needs_detail` and `description_out_of_scope`, both `422`, both
preserving the description so the person edits rather than retypes. And there is
a documented decision *not* to use a word-count minimum as a sufficiency test,
because a length rule fires before anything reads the description — "A small
poetry press" is four words and fully determinable; a twenty-eight-word ramble
determines nothing.

---

## 10. Recipes / Archetypes

### 10.1 The shape of the system

The compiler declares **7 archetypes**; the live builder catalog exposes **6**;
exactly **3 carry a creatable recipe**. Four recipes were **retired from new
creation on 2026-08-13** (`recipeCreationPolicy.cjs`,
`retired_from_mvp_creation_2026_08_13`) — existing instances keep working
forever, but they are invisible to the creator, undiscoverable in the catalog,
and refused as migration or clone targets.

| Archetype | User-facing | Recipe | Creatable? | Live instances |
|---|---|---|---|---|
| `chat_community` | Chat Community | `channel_hub` — **Room Network** | ✅ | 18 (15 active) |
| `editorial_journal` | Editorial Verse | `reader` — **Reader** | ✅ | 19 (13 active) |
| `gallery_showcase` | Gallery Verse | `showcase_wall` — **Showcase Wall** | ✅ | 12 (7 active) |
| `hybrid_club` | Mixed Club | `hearth`, `open_hours` | ❌ retired | 5 (5 active) |
| `media_social` | Media Community | `discovery_loop` | ❌ retired | 1 (1 active) |
| `boards_collections` | Collection Verse | `collection_atlas` | ❌ retired | 1 (1 active) |
| `minimal` | *(not exposed)* | — | — | 0 |

### 10.2 Room Network (`chat_community.channel_hub`) — LIVE

- **Product purpose.** "Give a community real rooms, real channels, and real
  conversation from day one."
- **Default experience.** A four-region chat surface: identity topbar, room
  rail, channel list, conversation stage, member presence rail.
- **Primary content.** Messages, with attachments. **Primary interactions.**
  Join rooms, follow channels, read owner announcements, see who's around.
- **Social posture.** Conversation-first, `interactionModel: rooms`,
  `conversationPosture: primary/inline`.
- **Owner role.** Creates rooms and channels, sets topics, pins, posts
  announcements, controls channel access, runs moderation, invites.
- **Visitor/member role.** Reads permitted channels, posts where permitted,
  appears in the presence rail.
- **Layouts (3).** Switchboard *(canonical)* · Stage Forward Rail · Community
  Map. All three are in live use (6/3/3).
- **Presets (10).** basalt, emberCourt, foundry, kiosk, meridian, midnight,
  porcelain, signal, terrace, vellum.
- **Shape Contract.** 14 coordinates, frozen (contract V2).
- **Variants (5).** public_community · private_club · creator_fan_hub ·
  friend_group · study_project_group. **Modes (3):** small/medium/large.
  **Starters (3):** cozy_crew · topic_network · staff_and_stage.
- **Structurally constrained.** No feed of works. Excluded from Main's feed by
  contract (`feedEligible: false`, reason `communication_surface`) — a
  deliberate decision that a chat surface is not a scrollable content stream.
- **Unique systems.** Room/channel hierarchy, posting modes (`announcements`
  vs. open), read policies, presence, attachment staging, first-run setup
  checklist with a floating puck, invite links.
- **Live compiled blocks.** `feed`: navbar@topbar, chatLobby@left, feed@center,
  chatroomMembers@right. `messages`: verseStrip@topbar, chatroomRail@rail,
  channelList@left, channelStage@center, verseDrawer@left.
- **Real usage.** 15 active, 148 channels and 102 rooms across the platform.

### 10.3 Reader (`editorial_journal.reader`) — LIVE

- **Product purpose.** "Publish and preserve written work with a calm archive
  and reference shelf."
- **Default experience.** A single-region archive: masthead, works, topics,
  references. The recipe explicitly refuses chat, boards, discovery rails and
  social-feed chrome "so writing stays primary."
- **Primary content.** Works — text-first archive entries with an author
  identity. **References** — PDFs, links, files, notes on a Reference Shelf.
- **Social posture.** Quiet. Publication-first, participation secondary.
- **Owner role.** Curator: publishes works, sets topics, features a work,
  maintains the shelf, owns a curator bio and links.
- **Layouts (3).** Ink Archive · Reading Room · Broadsheet — all three in live
  use (5/4/6).
- **Presets (6).** Ivory Dossier · Scholarly Slate · Independent Press · Field
  Notes · High Legibility · Ember Study.
- **Shape Contract.** 12 coordinates. **Scaffold:** up to 6 named topics.
- **Variants/starters (3).** research_archive · independent_journal ·
  project_archive.
- **Structurally constrained.** `notFor`: "Chat rooms, boards, discovery feeds,
  peer review, citation graphs, or PDF annotation workflows." The catalog says
  what the recipe *refuses* as clearly as what it does.
- **Live compiled blocks.** `feed`: readerArchive@center. One block. That is the
  whole recipe, and it is the point.
- **Real usage.** 19 instances, 13 active — the single most-created recipe.

### 10.4 Showcase Wall (`gallery_showcase.showcase_wall`) — LIVE

- **Product purpose.** "Show visual work as a wall, not a feed."
- **Default experience.** A framed wall. Works carry title, statement, medium,
  year, credits and a **series** label; one work can be featured; a materials
  shelf holds press notes, lookbooks and files.
- **Owner role.** Publishes works (owner-only publication), features one,
  groups by series, maintains materials.
- **Layouts (3).** Home Rail · Exhibition Promenade · Catalogue Cabinet — all
  three live (5/3/2).
- **Presets (8).** cobaltRoom · inkMonochrome · lilacExhibition · mossAtelier ·
  nocturneGallery · paperArchive · vermilionSalon · whiteCube.
- **Shape Contract.** 13 coordinates. **Scaffold: 0** — Showcase deliberately
  has no generated containers; series is a *facet on a work*, not an entity.
- **Variants/starters (3).** artist_portfolio · studio_lookbook · exhibition_wall.
- **Unique systems.** A **public wall route** — `/showcase/:verseSlug` renders
  outside authentication so a portfolio is readable without an account, a
  membership, or a manufactured subaccount; the backend projection returns
  public content only.
- **Structurally constrained.** `notFor`: "Sales funnels, commissions,
  drag-and-drop exhibition design, chat rooms, discovery feeds, or social image
  posting." A catalog comment records that a `boards` capability was *removed*
  from this recipe because "advertising a collection-style board capability
  promised a product that has never existed in this recipe."

### 10.5 The retired four (existing instances still run)

- **Hearth** (`hybrid_club`) — a soft-presence room: a felt mood, one always-on
  prompt, presence traces, one-tap participation. "One room, one mood, one
  prompt: no channels, no threads, no scheduler." 1 live.
- **Open Hours** (`hybrid_club`) — ritual cadences, scheduled open hours,
  featured responses, streaks. 4 live.
- **Discovery Loop** (`media_social`) — a signal-led media feed with prompt
  lanes and visible activity readouts. 1 live; its adaptive ranker is complete,
  contract-tested and **deliberately dormant** (§27).
- **Collection Atlas** (`boards_collections`) — a source-aware atlas of
  references, notes, links and files in named sections. 1 live.

### 10.6 Why recipes exist at all

This is the question the landing page has to answer, and the repo answers it
three ways.

**1. A blank canvas produces nothing to enter.** Every recipe ships a
*starterStructure* — real rooms, real channels, real topics, written live at
creation, not render-time fixtures. A Verse is inhabitable at second zero. A
blank canvas is a to-do list.

**2. Recognizable behavior is a feature, not a limitation.** A member walking
into any Room Network already knows what a channel does. The recipe is a
promise about behavior, which is exactly what a page builder cannot make.

**3. Bounded choice is what makes generation trustworthy.** The model selects
from a *closed menu derived from live authorities* — layouts from the recipe's
own layout-selection authority, presets from its frozen Shape Contract,
coordinates from that contract's own value schema with its own bounds. Because
the space is closed, every generated Verse is a known-good combination. A free
canvas would make the same model unsafe.

The balance, stated plainly:

| | Fixed by the recipe | Chosen at creation | Editable forever |
|---|---|---|---|
| Kind of place | ✅ locked | recipe (from your description) | ❌ |
| Structure type | ✅ locked | variant · mode · starter | rooms/topics/series: ✅ |
| Layout | 3 offered | model picks 1 | ✅ owner can switch |
| Visual finish | contract-bounded | preset + ≤6 accents | ✅ full Design Studio |
| Copy | — | model writes framing | ✅ owner rewrites |
| Content | — | **none generated** | ✅ entirely the owner's |
| Access | — | owner picks privacy | ✅ |

---

## 11. Variant Layer / Config Core / Design Studio

### 11.1 The three layers, distinguished

The brief asks whether Rora is selling templating, structural variation,
personal aesthetics, or behavior variation. **It is selling all four, in three
architecturally distinct layers**, and the design agent must not blur them.

| Layer | What it is | Where it lives | Product-visible? |
|---|---|---|---|
| **Recipe** | *what kind of place* | `verse_recipe_instances` | ✅ the headline |
| **Design profile** | *the builder-level finish* — palette, surface, density, typography, rail style, navigation skin, account style | `verse_recipe_instances.design_profile` | ✅ visible as "the look" |
| **Shape Contract** | *the fine visual grain* — 12–14 typed coordinates over named surfaces, with per-coordinate value schemas | `verse_configs.config.presentationOverrides` | ✅ **Design Studio** |
| **Config Core** | canonical config, revisions, hashes, drift, invalidation | `verse_configs`, `verse_config_revisions` | ❌ pure infrastructure |

### 11.2 Config Core — infrastructure, not product

`verseArch/configCore/` (31 modules) is the canonical write path: one canonical
JSON per Verse, hashed, revisioned, compiled into `compiled_payload`, with a
drift job, an event poller, a realtime invalidation broadcast and a shadow-parity
checker. Live: **54 configs, 126 revisions**, drift job at 72/72 runs and 0
alerts.

Its rollout flags are all on in production (`GET /health`): `routesEnabled`,
`idFirstEnabled`, `authorityAwareWriters`, `canonicalProviderEnabled`,
`realtimeInvalidationEnabled`, `eventPollerEnabled`, `driftJobEnabled`,
`canonicalBuilderConfigFrozenByDb`.

**Nothing in this paragraph belongs on a landing page.** It is the reason the
product's customization can be trusted, not a thing to show.

### 11.3 Design Studio — the visible customization product

`DesignStudioOverlay.jsx` opens with a comment that is the cleanest single
statement of the architecture:

> *"The whole Studio, materialized from a validated Shape Contract and two
> static registries. It is recipe-agnostic by construction: this file names no
> recipe, no surface, no property and no preset, and it branches on capability
> rather than identity. Feed it a twenty-nine-property chat contract or a
> four-property note contract and the same component tree renders both."*

What the owner sees: a **Design Map** (rail + sheet + surface menu bar), a
**Preview Stage** rendering the real recipe, an **Inspector** of typed controls,
a **Preset Browser**, and a draft action bar with undo/redo, per-section reset,
deviation count and an apply-review dialog.

**15 control kinds** are registered: boolean toggle, color palette, color solid,
enum segmented, enum select, inherit/reset, length range, number range, paint
surface, radius range, resource image, shadow preset, spacing range, typography
family, typography weight.

**12 preview kinds** render the live surface being edited (canvas, channel node,
palette surface, profile card, and seven Switchboard-specific previews).

**It is genuinely in use.** 33 of 54 live Verse configs carry non-empty
`presentationOverrides` with a real binding, contract hash and chunked
operations. This is not a built-and-unused feature.

**Its boundaries are real.** Every value is validated against the contract's own
`valueSchema`; a contract is `frozen` and hash-identified; the production
registry refuses to construct if any contract is not frozen,
canonical-eligible and new-instance-eligible. There is a two-tier contrast
architecture — declared blocks and derived repairs — so an owner cannot
accidentally produce an unreadable surface.

### 11.4 What an owner can actually change, in user terms

**At creation:** name, address, privacy, up to three visual assets, and the
description. That is the entire form. Everything else is derived.

**Immediately after, and forever:** the layout (switch between the recipe's
three), the preset (6–10 named looks), every contract coordinate the recipe
exposes, all identity copy, the structure (rooms/channels/topics/series),
resources, membership and access, moderation posture, feed and behavior
settings, and lifecycle.

**Never:** what kind of place it is. And the platform's own compile state.

---

## 12. Self-Verse

> **⚠ Terminology correction — the most important one in this report.**
>
> The brief's §9 asks about "the Self-Verse system" as if it were a
> personalized algorithmic space that consumes signals about *you*. **That is
> not what the term means in this codebase.**
>
> In Rora's runtime, **"self-verse" means a Verse created by a user** —
> self-authored — as opposed to a **"predefined verse"** that Rora ships. The
> two are separate ownership domains with enforced import boundaries
> (`verseArch/selfVerse/OWNERSHIP.md`, `verseArch/predefined/OWNERSHIP.md`).
> Self-verses key on numeric `verse_id` and `verse_memberships`; predefined
> verses key on `verse_key`/`template_key` strings. Directories carry policy
> banners forbidding the crossing.
>
> **There is no per-user "your own Verse that learns about you" product.** The
> personalization that exists lives in two other places: the **Aesthetic
> Tracker** inside the Aesthetic Verse (§14), and the **Verse recommender** on
> Main (§13). Neither is called a Self-Verse.
>
> A landing page that promises a personal AI-curated Verse would be describing
> something that does not exist.

### 12.1 What "self" actually buys you, and why it matters

The self-verse boundary is the reason Rora can host user-made spaces at all:

- **Instance-native identity.** `selfVerse/selfVerseIdentity.js` resolves a
  subaccount on `(user_id, verse_id)`, bypassing the legacy template-keyed RPC.
  Two Verses of the same recipe are genuinely different places with genuinely
  different personas — not two views of one shared account.
- **Instance-native everything else.** Feed, Look Into, events, analytics and
  the Main hub each carry an "instance-native contract" test
  (`scripts/audits/*InstanceNativeContract.mjs`) asserting they resolve by
  `verse_id` rather than by template key.
- **The predefined family stays sealed.** Rora's own Verses cannot be mutated by
  the self-verse creation/admin path, and the self-verse code cannot import the
  predefined metadata registry.

### 12.2 Self-verse signals — a foundation, not a feature

`selfVerseSignals/` and `selfVerseMediaFeatures/` exist and are wired
(13 rows in `self_verse_signal_events`). They feed
`discoveryLoop/discoveryLoopRankingService.js`, which is complete and
contract-tested and has **no caller anywhere in the repository**. Its own
`DORMANT.md` records why: its inputs are empty
(`self_verse_target_features` 2 rows, `self_verse_media_clusters` **0**,
`self_verse_target_feature_jobs` 2 both pending since 2026-07-09).

**Classification: FOUNDATION PRESENT. Do not advertise.**

---

## 13. Intelligence in the Product

### 13.1 Where the model actually is

Three places, and only three (`intelligenceArch/` workload vocabulary):

| Workload | What it does | User-visible? |
|---|---|---|
| `translation` | description → validated Verse plan | ✅ the creation moment |
| `aesthetic_naming` | names an emergent aesthetic cluster from a representative image | ⚠️ indirectly — the name appears in Explore |
| `observability` | Observer's infrastructure analysis | ❌ operator-only |

Live ledger (CONFIRMED, 2026-09-05): **342 provider calls**, 335 runs, 424
valuations, **$2.24 total priced spend**, **0 accounting gaps**.
Outcomes: translation 281 accepted; observability 38 accepted / 3 rejected;
aesthetic_naming 4 accepted / 8 rejected.

### 13.2 What the user provides, and what the model decides

**The user provides:** a name, an address, a privacy setting, up to three
optional images with positions, and ≤1000 characters of description.

**The model decides:** which recipe · which layout (of 3) · which preset (of
6–10) · which tone (of 4) · which hero palette (of the registered set) · up to 6
bounded coordinate accents · and the space's own tagline, description, display
name, remit-describing bio, and the *names* of its empty containers.

**The model cannot touch, structurally:** the Verse's name, its address, or its
privacy. `planSchema.mjs` says it plainly:

> *"IDENTITY IS NOT IN THE PLAN. `name`, `slug` and `privacy` come from the
> human and are threaded past the model entirely. A model can never rename a
> Verse, claim an address, or widen who can see it — those fields have no place
> to live in this schema, which is a stronger guarantee than validating them."*

And privacy specifically:

> *"Privacy stays a control, and always will. It is a genuine consequential
> decision about who can see a person's writing, and it is never inferred from
> prose. It is also the one field with no representation in the generation plan
> at all, so a description that says 'make this public' cannot make it public."*

### 13.3 The no-authored-content doctrine

The V2 doctrine is: **generation furnishes the room; the user brings the work.**

The validator does not merely ignore attempts to author content — it **rejects
them by name**, at any depth, before anything else is judged. The forbidden key
list is explicit: `works, work, posts, post, messages, message, entries,
articles, essays, items, body, featured, excerpt`. The stated reason: *"A model
emitting content is a prompt regression, and a prompt regression that fails
silently is a prompt regression that ships."*

The product consequence is exact and worth stating on a landing page in the
owner's language: **nothing appears publicly under your name that you did not
write.**

### 13.4 What is deterministic after the model

Everything. The plan is "a small closed vocabulary of *choices* that a
deterministic resolver later turns into calls on existing authorities." The
resolver's ordered steps write through each authority that already owns the
thing being written — the Reader curator writer, the Showcase publication
authority, the resource service — never directly.

The two model calls are also deliberately **split**, and the reason is a good
one: *"Splitting them is what keeps a bad sentence from costing a bad layout. A
single call would let creative-writing pressure bleed into an identifier choice,
and identifier choices are the ones that fail closed and loudly."*

### 13.5 Failure behavior

On validation failure the planner retries **once** with structured errors
appended, then fails cleanly. *"It never falls back to a hand-built default plan
— a silently generic Verse is worse than an honest error, because the person who
asked for something specific would not know they had been given something
generic."*

### 13.6 Observer intelligence

The Observer runs a sweep every 5 minutes and escalates through three tiers
(fast → reasoning → critical) only when an anomaly is *newly confirmed* at
`moderate` severity or worse. Measured in a 24-hour window: **62 sweeps, 15 paid
calls** — most sweeps cost nothing. `low` severity (27% of anomalies) never
reaches a model, and six named deterministic questions are refused outright.

### 13.7 How much AI belongs on the landing page

**Answer: one moment, shown, not a theme.**

The evidence for underweighting it:

- Two of three workloads are invisible to users.
- The creation flow's own stage labels are about the *Verse*, not the model:
  "Understanding what your Verse is for" → "Selecting the right Verse recipe" →
  "Fitting the right blocks together" → "Applying the layout and finish" →
  "Assembling your Verse."
- Every constraint above exists to make the model *smaller*, not larger.
- The product still works, and is still distinctive, if a person never thinks
  about a model at all.

The evidence for showing it at all: it is the only reason a complete social
world costs one paragraph instead of an afternoon of configuration. Show the
input and the result. Do not sell the mechanism.

---

## 14. Main / Discovery / Feed

### 14.1 The surfaces

Frontend routing (`rora-frontend/src/main.jsx`) — Main is four routes under one
shell, plus a profile:

| Surface | Route | What it is |
|---|---|---|
| **Feed** | `/main/feed` | Main-native posts and tweets + joined-Verse content |
| **Messages** | `/main/messages` | DMs, groups, and the Look Into rail |
| **Verses** | `/main/verses` | My Verses · Verse Library · recommendations · Create |
| **Overview** | `/main/overview` | subaccount cockpit, orbit, state panels |
| **Profile** | `/profile/:username` | public Rora profile |

Public routes outside the shell: `/`, `/login`, `/register`,
`/register/complete`, `/forgot-password`, `/terms`, `/privacy`, `/appeal`,
`/join/:token`, `/s/:type/:id/:slug?`, `/main/:verseName/preview`,
`/showcase/:verseSlug`.

### 14.2 What makes Main's feed different from an infinite social feed

Three structural differences, all confirmed in code:

**1. It is scoped to belonging, not to a global pool.** Main aggregates from the
Verses you are in. There is no platform-wide ranking pool a stranger's post can
enter.

**2. It is recipe-native, not homogenized.** `contracts/joinedVerseFeed.js`
declares a per-recipe presentation profile — a Reader work renders as
`ReaderWorkCard` in a column, a Showcase work as `ShowcaseWorkCard` in a gallery,
an Atlas entry as `CollectionAtlasEntryCard` in an atlas layout. The feed
refuses to flatten different kinds of work into one card.

**3. It knows what is not a feed.** Channel Hub is `feedEligible: false` with
`exclusionReason: "communication_surface"`. The contract's own comment: *"Main
may aggregate post-backed content from any joined Verse, but it must not pretend
that every recipe is a scrolling content feed."*

There is also a user setting, `social.prioritizeFriendsInFeed`, honored by
`feedService.prioritizeFriendsFirst`.

### 14.3 Discovery of Verses

The **Verse Library** (Browse mode inside `/main/verses`) lists public Verses
with filters, previews, likes, favourites, join, and a "not interested"
dismissal. It exposes recommendation reasoning labels visible in the UI:
*Taste · Similarity · Social · Momentum · Template*.

**The recommender scores spaces.** `recommendationV2Scoring.js`:

| Signal | Weight | | Penalty | Weight |
|---|---:|---|---|---:|
| taste | 0.40 | | dismiss | 0.35 |
| collaborative | 0.18 | | duplicate recipe | 0.035 |
| social | 0.12 | | feature similarity | 0.04 |
| activity | 0.10 | | duplicate archetype | 0.02 |
| direct | 0.08 | | | |
| quality | 0.06 | | | |
| freshness | 0.04 | | | |
| explore | 0.02 | | | |

Taste is learned from typed events with declared strengths (`create` 2.6,
`join` 1.8, `like` 0.9, `enter` 0.35, `return` 0.3, `click` 0.25; negative for
`dismiss` −1, `leave` −0.65, `unlike` −0.4), over persisted feature prefixes
(`recipe:`, `archetype:`, `variant:`, `mode:`, `starter:`, `capability:`,
`tag:`, `predefined:`, `tone:`). Results are diversity-selected, and dismissals
hold for 30 days.

**And it is the user's to configure.** These are real settings, enforced
server-side (`settingsService.js`, `recommendationV2Service.js:499–503`):

- `verseSystem.data.allowPersonalization`
- `verseSystem.data.allowTasteLearning`
- `verseSystem.data.allowCooccurrenceLearning`
- `verseSystem.recommendations.enabled` / `.explain` / `.useTaste` /
  `.useSimilarity` / `.useFriendSignals` / `.useMomentum`
- `intelligence.recommendVerses` / `intelligence.explainRecommendations`
  *(explanations default **on**)*

This is a genuinely supportable trust claim and one of the strongest
differentiators in the product: **an explainable, switch-by-switch recommender
that recommends places rather than content.**

### 14.4 Global vs. Verse-scoped

| Global (Main) | Verse-scoped |
|---|---|
| account, username, Rora profile | subaccount identity per Verse |
| friends, blocks/restricts | membership, role, capability |
| Main posts / tweets / comments | works, wall pieces, messages, atlas entries |
| DMs and groups | Verse chat, Verse DMs, Look Into |
| inbox (25 event types) | per-Verse notification preferences |
| Verse recommendations | in-Verse discovery (rails, suggested channels) |
| settings (48 keys) | Verse settings + Command Panel |

---

## 15. The Aesthetic System

The Aesthetic Verse is Rora's own flagship Verse and the only predefined one
that is live (`verse_metadata.status = beta`; Anime, Car and Tech are
`coming_soon`).

### 15.1 What an "aesthetic" is here — structurally, not decoratively

An aesthetic is **a named region of CLIP embedding space**, not a CSS theme.
Measured live:

- **124 aesthetic seeds** in `verse_aesthetics_seed` — **101 canonical**
  (100 active) and **23 emergent** (1 active) — and **all 124 carry a
  `seed_emb`**.
- **3,260 seed assets** (all Pexels-sourced, with licence, attribution and
  creator fields), of which **3,083** are `processed / approved /
  feed_eligible`, 98 held in `review`, 6 `blocked`.
- **3,199 asset feature rows** — image and text embeddings from an
  **open_clip ViT-B-32** worker (`embed-worker/rora_embed_worker.py`).
- **3,143 posts** live in the Aesthetic Verse.

### 15.2 The two halves that make it a system

**Canonical seeds** are the curated vocabulary — Dark Academia, Cottagecore,
Coquette, Balletcore, Brick Gothic, Cabinet of Curiosities, Concrete Reverie,
and ninety-odd more.

**Emergent seeds** are discovered. `aestheticBuilder/discoverEmergentSeeds.js`
clusters posts whose nearest canonical match failed the novelty threshold —
i.e. images that *do not fit any name Rora already has* — computes a centroid,
picks the member closest to it as a thumbnail, and then asks a model to **name
the cluster from that image**, with the nearest canonicals supplied as
*negative* context ("it sits near these and is not any of them"). Stable, strong
emergents are promoted to canonical on later runs.

That is a real, structurally meaningful claim: **Rora's aesthetic vocabulary
grows from what people actually post, and new aesthetics get named.**

The naming service's own comment is worth quoting for what it says about the
codebase's standards:

> *"Twenty-one of twenty-three emergents were called 'New vibe near alt' — not
> because those clusters resembled `alt`, but because `alt` is the most common
> label in the corpus."*

And its failure posture: *"Every failure path returns null and the builder keeps
its existing fallback. A naming outage must never cost a run its discovery."*

### 15.3 What a user does in the Aesthetic Verse

- **Feed** — the aesthetic image feed with CLIP-ranked candidates.
- **Explore** — Styles grid, filters (canonical seeds, hard-filtered by CLIP
  similarity with a relevance floor), Discover (canonical novelty suggestions
  and emergent seeds), and a Trending section that **honestly refuses** to claim
  a trend when supply is insufficient (`insufficient_signal`) rather than
  showing a recency proxy.
- **Post Focus** — a focused post view with related content by embedding
  similarity.
- **Boards** — user-curated collections.
- **Tracker** — the personal aesthetic identity readout (below).
- **Chats / profiles** — tracker-routed global channels and an aesthetic profile
  canvas.

There is a full **phone runtime** for it — `verses/aestheticPhone/` — with 16
components including its own shell, tab bar, composer, explore, post focus and
tracker.

### 15.4 The Aesthetic Tracker

A dual-layer model of a person's visual identity:

- **core** — long-term identity, from the user's persisted `taste_emb`
  classified against canonical seed embeddings.
- **lately** — a short-term pulse, a recency-weighted embedding aggregate of
  recent feed events against the same seeds.

It reports the two layers, their relationship, timelines for each, matches to
like-minded people, and suggestions — with an explicit `forming` state when a
layer does not yet have enough signal to claim an identity. It is also the input
to tracker-routed global chat channels.

**Status: LIVE BUT LIMITED.** A 2026-09-01 read-only recon
(`docs/reports/aesthetic-explore-tracker-truth-recon.md`) confirmed the
embedding classification as "substantially healthier than Explore," and a
2026-09-02 reconstruction (`2026-09-02-pipeline-state-and-cutover-readiness.md`)
fixed a defect that had been serving **an empty feed to every user**. Both are
deployed. Known-remaining rough edges are catalogued in §28.

### 15.5 Aesthetic influence beyond the Aesthetic Verse

The aesthetic vocabulary is not sealed inside one Verse. `verse_user_tag_weights`
(165 rows), `verse_user_taste_profiles` and `verse_feed_post_features` feed the
Verse recommender's `tag:` features. Aesthetic taste learned in one place informs
which *spaces* get recommended elsewhere.

---

## 16. Social Graph and Identity

### 16.1 The identity model in human language

**One account. Many faces.**

You sign up once and get a Rora account with a username, a public profile,
friends and a Main presence. When you enter or create a Verse, you get a
**subaccount** there — a display name, an avatar, a banner, a bio and settings
that belong to *that place*. Your Anime self and your research-archive self are
different, on purpose, and neither leaks into the other.

Live: **40 accounts, 33 with subaccounts, 113 subaccounts** — a mean of about
3.4 personas per active user.

The **Overview** surface is the cockpit over that constellation: up to 5 visible
slots with an overflow drawer, each card carrying default / pinned /
deactivated state, activity and message badges, a `display_slot` layout
authority, and per-subaccount actions.

**Deactivation is not deletion.** `verse_sub_accounts` carries `deactivated_at`,
`purge_after`, `purged_at` and `leave_reason` — a persona can be stood down and
recovered.

### 16.2 The graph

| Edge | Table | Live |
|---|---|---|
| friends (symmetric, request/accept) | `friends` | 14 |
| membership (user → Verse, with role) | `verse_memberships` | 108 |
| ownership (Verse → one user) | `verses.owner_user_id` | 68 |
| persona (user → Verse) | `verse_sub_accounts` | 113 |
| blocks / restricts | `user_blocks` (kind: block \| restrict) | 0 |
| presence | `user_presence`, `verse_chat_presence` | 39 / 96 |
| Verse likes / favourites | `verse_likes`, settings | 2 |
| linked OAuth identities | `oauth_identities` (google, discord) | 8 |
| connectors | Spotify activity poller | 0 active |

There is **no follow primitive** between users. Connection is by friendship on
Main and by membership in a Verse.

### 16.3 Role vocabulary in human terms

- **Owner** — one per Verse. Everything.
- **Mod** — moderation, resources, analytics, diagnostics, chat, and the ability
  to widen membership. Deliberately cannot ban or assign roles: *"a mod can
  widen the membership and cannot change who runs the place."* **Zero live rows.**
- **Member** — see members, report, view resources, write in chat.
- **Guest** — no capabilities; the shape a non-member takes.
- **Observer** (platform, not social) — a non-human actor kind that can never
  hold a tier (§20).

### 16.4 Privacy of identity

`settingsRegistry.js` exposes 48 keys, of which **13 are per-field profile
visibility controls**: profile visibility, friend-request policy, DM policy,
online status, Verse-activity visibility (with an allow-list), friends-activity
visibility (with an allow-list), saved content, friend list, linked accounts,
connector activity, joined-Verse count, subaccount count, content count, banner
and background.

That is unusually granular and it is a genuine, evidence-backed trust claim.

---

## 17. Resources

**A resource is a piece of reference material that lives in a Verse and can be
attached where it is needed.**

- **Five types** (`resourceTypeRegistry.js`, a code config, deliberately not a
  DB table): `link`, `text`, `file`, `image`, `pdf`.
- **Three visibilities:** `owner_only`, `members`, `public`.
- **Three statuses:** `active`, `archived`, `deleted`; plus a moderation state
  (`clean`, `removed`).
- **12 MB** ceiling — its own limit, not inherited from the 8 MB post cap or the
  3-file chat cap.
- **Constrained MIME sets.** No executables, no HTML, and **no SVG** ("svg can
  carry script").
- **Attachment narrows, never widens.** A link's `access_restriction` may only
  narrow: *"A `members` resource linked into a `public` channel stays
  members-only."*

**How they appear in Verses.** Each recipe names its own shelf: Reader's
**Reference Shelf**, Showcase's **Materials**, Channel Hub's channel resource
shelf, the retired recipes' Verse Library. The underlying object is the same;
the framing is the recipe's.

**Cross-Verse movement.** `resourcePacks/` implements packs with a registry,
schemas, a placement resolver and an asset service. Live:
`verse_resource_import_runs` = 2. **Classification: FOUNDATION PRESENT / LIVE
BUT LIMITED.** Do not promise a resource marketplace or a shared library
between Verses.

**Live scale:** 11 resources, 10 resource links. This is a real system with
almost no usage yet.

---

## 18. Communication / Community

What Rora actually supports today, and nothing inferred:

| Space | Live? | Rows | Where |
|---|---|---|---|
| Verse rooms | ✅ | 102 | Channel Hub (+ retired recipes) |
| Verse channels (text) | ✅ | 148 | Channel Hub |
| Verse chat messages | ✅ | 48 | Channel Hub |
| Channel attachments | ✅ | 7 (+8 staged) | private byte route, no token |
| Main DMs (1:1) | ✅ | 44 msgs / 5 threads | Main Messages |
| Main groups | ✅ | 6 threads / 13 members | roles + succession |
| Verse DMs ("Look Into") | ✅ | via `dm_members` | Main Messages rail |
| Comments | ✅ | 63 | Main posts + Verse content, one shared authority |
| Presence | ✅ | 39 user / 96 chat | realtime |
| Calls | ⚠️ scaffold | 4 sessions, 8 events | `callService.js` |
| Voice/video rooms | ❌ | — | not implemented |
| Threads within channels | ❌ | — | not implemented |
| Reactions | ⚠️ | `verse_prompt_response_reactions` = 0 | Hearth-era only |

**Realtime is live in production.** The Rora Realtime Gateway is **SSE, not
WebSocket** — a deliberate decision, because a WS `upgrade` bypasses helmet,
CORS, CSRF, session timeout and emergency containment. Eight semantic topics:
`inbox`, `messages.unread`, `messages.thread`, `lookinto.thread`,
`profile.activity`, `verse.config`, `verse.chat`, `verse.presence`.

Two properties the topic module exists to guarantee:

> *"THERE IS NO `subscribe(table, filter)`. A client names a semantic topic
> whose parameters are identities it already holds. It cannot express a column,
> a predicate or a schema."*
>
> *"AUTHORIZATION IS NOT A ONE-TIME GATE. `authorizeTopic` is called when a
> subscription is created AND again on a recurring sweep for the life of the
> connection, so a revoked membership, a closed thread or a withdrawn capability
> ends delivery within one sweep instead of when the tab closes."*

Every refusal is `forbidden`, so a topic cannot enumerate threads, Verses or
rooms.

**Verified live this session:** the production bundle
(`rorasocial.com/assets/index-ByuBtq7o.js`) compiles the gate to
`function dC(){const e="1".trim();return e==="1"||e==="true"}` — i.e.
`VITE_RORA_REALTIME=1` at build time — and carries `/rora/realtime/v1/stream`.
**Realtime is on for real users.** *(This corrects a standing internal note that
the frontend flag was unset.)*

**Do not infer Discord.** One of three creatable recipes has channels at all.
There is no voice, no video, no per-message threading, and no server-wide role
hierarchy in live use.

---

## 19. Owner / Creator Controls — what it feels like to own a Verse

This section matters most for the "interactive creator space" angle.

### 19.1 The Command Panel

One global launcher, one panel, every Verse. Roughly **112 commands** across
**15 providers**, filed into **13 groups**: Navigation, Communication,
Resources, Recipe controls, Owner controls, Moderation, Support, Stats, Design,
Setup, Verse, Diagnostics, Other.

Provider breakdown (measured): openHours 19 · channelHub 18 · hearth 16 ·
reader 11 · discoveryLoop 11 · resources 9 · collectionAtlas 8 · showcase 7 ·
archetype 4 · members 3 · global 2 · invites 2 · runtime 2.

What it feels like: a **cockpit, not a settings page**. Commands carry
confirmation classes for destructive actions, typed results reported back into
the panel, an operational-telemetry surface, a services section, a members
section, an insights section, a design section, and a diagnostics section. The
panel body renders 20 declarative control rows directly — a deliberate
"sheet elimination" pass replaced 8 of 21 modal sheets with in-panel controls.

### 19.2 Setup, the honest way

Every recipe ships **first-run tasks** compiled into the manifest, each with a
label, a hint that says *why*, an intent, and a `commandId` that jumps straight
to the control. Measured from a live Channel Hub manifest:

- *"Add a channel of your own"* — "The starter rooms are a shape, not a plan —
  add the first channel that is yours."
- *"Post the first message"* — "An empty room reads as abandoned. Say the first
  thing."
- *"Give a channel a topic"* — "One line under the channel name tells members
  what belongs there."
- *"Pin a welcome"* — "Pin the message you want every new member to land on."
- *"Create an invite link"* — "Nobody arrives on their own. Make the link and
  send it."

Progress is **server-derived** and merged as `derived > recorded` — absent does
not mean not done. The checklist rides on a floating puck in Channel Hub.

### 19.3 The other owner surfaces

- **Design Studio** (§11.3) — the visual editor.
- **Moderation** — report queue, target types, decisions; `verse.moderation.*`
  capabilities; `roraAssist` toggle.
- **Members & access** — invite links (token-free, id-keyed revoke), referrals
  with first-referral-wins attribution, request-to-join whose approval mints an
  invitation, role assignment (owner-exclusive), ban (owner-exclusive).
- **Resources** — the shelf, with visibility and attachment.
- **Analytics** — `verse_operational_events` (48,936 rows),
  `verse_operational_rollups` (4,166), an operational-health claim surface with
  **no score by decision**, three anomaly rules, and an **Insights** service
  that reads closed rollup buckets and writes prose chosen by token.
- **Audit** — `verse_owner_audit_events` (831 rows) and `verse_audit_events`
  (90), surfaced as owner-visible audit history.
- **Lifecycle** — archive and restore, from the panel.

### 19.4 The support-service control room

An owner can see which **platform services** are attached to their Verse, in
what mode, and — unusually — with what honesty. `roraSupportCatalog.js` declares
16 services, each with an `implementationStatus` the owner sees:

| Status | Count | Services |
|---|---|---|
| `active` | 3 | content_delivery, moderation_pipeline, admin_intervention |
| `partial` | 9 | platform_safety_floor, policy_enforcement, abuse_review, search_index, recommendation_engine, telemetry_health, spec_upgrades, federation_feed, identity_verification |
| `future` | 3 | media_embedding_pipeline, scale_health_support, analytics_insights |
| `unavailable` | 1 | monetization_ads |

Each entry also carries `currentLimitations` (an honest list of known gaps) and
`failureModes` ("declared failure outcomes (not invented)").

**A platform that shows its own users which of its subsystems are only
partially built is a strong, unusual character signal.** It is also, in one
case, out of date — see §28.

---

## 20. Observer / Admin / Platform Reliability

### 20.1 The Resident Observer

A non-human actor that **observes, diagnoses, reports and recommends**, and is
structurally incapable of executing, mutating, restarting, deleting or
isolating.

The contract file is explicit that a comment is not a guarantee:

> *"A contract that only SAYS this is a comment. What follows is the same
> statement in a form that refuses."*

Read-only is enforced **three independent ways**:

1. **Capability** — every mutating capability lists only `privileged_account` in
   `allowedActorKinds`; an observer is denied with `actor_kind_not_permitted`
   before tier or scope is even considered.
2. **Intent** — the engine requires an execution intent for any risk above
   routine, and intents bind to a privileged *account* id and *session* id. An
   observer has neither.
3. **The contract itself** — `assertObserverMayInvoke` refuses any operation
   whose risk is not a read, whatever the other two say.

Plus `observerReadOnlyProof` crosses the observer against every registered
operation and a contract test asserts the violation list is empty. And the
observer authenticates by shared secret rather than by a privileged account row,
deliberately: *"A privileged account has a tier column; an observer with a row in
that table would be one UPDATE away from being an operator."*

**Live scale:** 935 observer runs, 384 reports, 168 anomalies, 53 analyses, 31
recommendations, 23 incidents, 38,242 platform observations, 14,201 probe
observations, 3,554 heartbeats.

**Product trust implication, stated exactly:** Rora runs an automated system
that watches its own health continuously and can only ever *tell a human*. That
is a defensible sentence. "AI runs the platform" is not.

### 20.2 Admin

A **32-screen** privilege portal (`rora-admin-portal`), served from a **hidden
path** loaded from environment (`/p/:token`) with a generic 404 for any other
`/p/*` request — the portal's existence is not discoverable.

Screens include: Dashboard, Users, UserDetail, Accounts, Verses, Content,
Reports, Queue, Appeals, Policy, Audit, Incidents, Observability, Intelligence,
ControlPlane, Automation, Emergency, Readiness, System, Settings,
SupportServices, Transparency, BugReports, Feedback, BackerCodes, Reservations.

Three privilege tiers (`root` 3 > `admin` 2 > `mod` 1) with step-up
authentication, execution intents, an ops-run ledger (`privileged_ops_runs`, 16
rows), a privilege audit log (222 rows) and 25 privileged sessions.

### 20.3 Emergency containment

Two platform states enforced as middleware before any product request:

- `writes_disabled` — blocks product writes; authenticated portal actions
  continue through their normal gates.
- `full_lockdown` — blocks product traffic and *all* portal operations except an
  exact eight-endpoint Root recovery chain.

Fails safe: an unreadable policy store means **no action**, and the database
default is `paused`, so the rule is expressed twice independently.

### 20.4 Automation

`automationArch/` — policies, conditions, decisions, cycles, evidence, a
scheduler and circuit breakers. Live: **all four automation tables are empty**
and the runtime state row says paused. The design principle is worth recording:

> *"no policy → no action; unknown policy state → no action; unavailable policy
> store → NO ACTION. Every read here THROWS on error rather than returning an
> empty result, because an empty result and an unreadable store are the same
> shape and only one of them is safe to treat as 'nothing to do'."*

**Classification: FOUNDATION PRESENT, deliberately inert.**

### 20.5 The private data plane

Production Supabase is **self-hosted on an OVH VPS reachable only over a
Tailscale tailnet** (`rora-data-vps.tail3e8e6b.ts.net:8000`). The tailnet steady
state is a single grant line. Production p50 was measured at 299 ms / p95 393 ms
at cutover.

Two browser-facing consequences that are genuine product claims:

- **A browser never receives a Storage URL, a bucket name, a project identity or
  a signed object key.** Public media is a signed *stateless reference* on the
  Rora origin; private media is served by the domain that owns the authority,
  re-running that authority on every byte request. There is deliberately **no
  private media token**, because *"a URL that is a bearer capability is exactly
  the thing the signed Storage URL already was."*
- **The browser issues no direct database read.** Every read passes an
  application authority.

---

## 21. Moderation / Safety / Permissions

### 21.1 The model

**Eight subject types**, mapping 1:1 to source tables: `post`, `comment`,
`seed_asset`, `main_dm_message`, `verse_dm_message`, `verse_chat_message`,
`user_profile`, `verse_profile`.

**Four visibility states:** `visible`, `soft_hidden`, `quarantined`, `removed`.

**Four decision states:** `clean`, `flagged`, `pending_review`, `actioned`.

**Thirteen platform reason codes**, of which three are **hard-policy** and act
synchronously: `csam`, `credible_threat`, `illegal_content`. The other ten:
doxxing, targeted_harassment, spam, coordinated_abuse, self_harm,
misinformation, adult_policy_violation, impersonation, copyright, other.

**Fifteen moderation event types** including `appealed`, `restored`,
`account_restricted`, `account_banned`, `account_erased`.

**Five report statuses:** open, under_review, resolved_action,
resolved_no_action, escalated.

**Eight in-Verse report reasons** in the panel: spam, harassment, hate, sexual
content, violence, scam/fraud, off-topic, other.

Live: 7,043 `moderation_subject_state` rows, 169 moderation events, 1 policy
version, 4 bug reports, 2 feedback submissions.

### 21.2 Where moderation runs

- **Before creation** — identity-text moderation gates the Verse generate route
  *before* any model call.
- **On write** — `moderationHooks.moderateMainPost`, `filterPosts` on read.
- **Asynchronously for media** — jobs land in `moderation_media_jobs`, which the
  Python embed worker polls (`POST /moderation/scan-media`); Vision runs there
  and **fails open**.
- **As a registered service** — moderation is the first entry in the Service
  Outlet registry, with a review scheduler driven by emission.
- **On seed assets** — 98 of 3,260 held in `review`, 6 `blocked`, before they
  can be feed-eligible.

### 21.3 Trust statements that are genuinely supported

Each of these is architecturally demonstrated, not asserted:

1. **A generated Verse publishes nothing under your name.** Content keys are
   rejected by name in the plan validator.
2. **A model cannot change who can see your Verse.** Privacy has no field in the
   plan schema at all.
3. **The browser never holds a database credential, a Storage URL or a bucket
   name.** Private bytes re-authorize per request.
4. **A realtime subscription cannot name a table, a column or a predicate**, and
   its authorization is re-checked on a sweep, not once.
5. **The automated Observer cannot change anything**, refused three independent
   ways with a proof function and a contract test.
6. **Personalization is switch-by-switch and server-enforced**, with
   explanations on by default.
7. **Thirteen separate profile-field visibility controls**, including allow-list
   scoping for activity.
8. **Account deletion is real**, with a 30-day hold and a 64-column purge
   manifest — and an active Verse with members *blocks* deletion rather than
   silently orphaning a community.
9. **A resource's access can only narrow when it is attached, never widen.**
10. **Failure is visible rather than papered over** — `insufficient_signal`
    instead of a fake trend; `LOCKED_DISPLAY` instead of a dead toggle;
    `implementationStatus: partial` shown to owners.

### 21.4 What is NOT supportable

- ❌ "End-to-end encrypted." Nothing is E2E encrypted.
- ❌ "We don't track you." Impressions, feed events, taste vectors and
  operational events are all recorded — configurably, but recorded.
- ❌ "No algorithm." There is a weighted recommender and CLIP-similarity
  ranking. What is true is *no global public engagement timeline*.
- ❌ "Privacy-first." The architecture supports **"private by default"**
  (43 of 51 active Verses are invite-only) and **"you can see and switch off the
  personalization"** — both narrower and both true.
- ❌ "Fully moderated." Vision moderation fails open; four automation tables are
  empty; `mod` has never been assigned live.

---

## 22. Media / Visual Customization

**What a user can upload:**

| Where | Types | Limits |
|---|---|---|
| Main posts / tweets | jpeg, png, webp; mp4, webm, quicktime | 10 files, 10 MB image, 75 MB video, 100 MB total |
| Verse resources | jpeg, png, webp, gif; pdf, txt, md, csv, json | 12 MB, no svg, no html, no executables |
| Channel attachments | staged, then private byte route | 3 per message |
| Verse creation | up to 3 visual assets with x/y positioning | user-authored presentation |
| Profile | avatar, banner, background | per-field visibility controls |
| Verse identity | hero, background, icon | via `verse_metadata` / resource image authority |

**What is dynamic and customizable, visually:**

- **Presets** — 24 named looks across three recipes, each a coordinated set of
  contract values.
- **Coordinates** — 12–14 per recipe, each typed (color, paint surface,
  typography family/weight, length, spacing, radius, shadow, enum, boolean,
  resource image) with its own schema bounds.
- **Design profile** — 7 palettes, 6 surfaces, 4 densities, 4 typography
  families, 3 rail styles, 3 channel-row styles, 3 member-rail styles, 7
  navigation skins, 5 account styles, 8 design presets.
- **Layouts** — 3 per recipe, structurally different (not skins).
- **Tone** — 4 (intimate, expressive, archival, electric); live distribution
  expressive 25, intimate 20, archival 14, electric 5.
- **Design tokens** — compiled into the manifest per Verse (measured live: 21
  token keys on a Channel Hub instance, including accent, four background
  planes, two font stacks, density row heights, rail borders and radii).

**The delivery path.** Cloudflare CDN in front of a Rora-origin media route;
signed stateless public references; private bytes served by the owning domain
with per-request authorization; an `octet-stream` normalization trap already
found and closed for channel-hub objects.

**For the design agent:** the screenshots you have of two Verses looking
genuinely different are *not* two CSS themes. They are different block sets,
different route maps, different layout engines and different contract values.
That difference is real and is the strongest visual asset the product has.

---

## 23. Landing / Login / Waitlist — current state

### 23.1 What exists

| App | Purpose | Title |
|---|---|---|
| `rora-landing` | marketing site | "Rora — Create a social world for your people." |
| `rora-waitlist` | standalone waitlist | "Rora Waitlist \| Rora" |
| `rora-frontend` | the product | "Rora" |
| `rora-admin-portal` | privilege portal | hidden path |

### 23.2 What the landing currently communicates

Nine sections: Hero → What is Rora → What's a Verse → Why Rora → Verse types →
How it works → Get started → FAQ → CTA.

Its central framing — *"Create social worlds, not just communities"*, *"Rora is
built around Verses — ready-to-use social worlds shaped around your niche"* — is
**correct and matches the runtime**. So does *"You don't design a Verse from the
ground up. You tell Rora what kind of space you want... and Rora assembles it."*

The "Why Rora" comparison table (Who controls it / What shape is it / Who can
join / What's the goal) is the strongest section and is substantially defensible.

### 23.3 What it omits

- **The three recipes as products.** The landing names six *archetypes* in a
  technical aside and never says "Reader," "Showcase Wall" or "Room Network."
  Those are the actual, named, shipped products and they have excellent copy
  already written in `builderPresentationCatalog.cjs` that the landing does not
  use.
- **The Design Studio.** The deepest customization surface is invisible.
- **The Command Panel.** Owning a Verse is barely characterized.
- **Subaccounts.** The "different self in each place" idea is a genuine
  differentiator and is entirely absent.
- **Main.** The landing describes Verses and never describes the surface a
  logged-in user actually lives on.
- **The Aesthetic system.** Named as "Rora's first live community"; its
  structural nature (a growing, model-named aesthetic vocabulary over an
  embedded corpus) is not mentioned at all.
- **The bounded-AI story.** The strongest trust claim in the product does not
  appear.

### 23.4 What is stale or inaccurate

Detailed in §28. In summary: fabricated member counts, a waitlist gate that no
longer gates, six offered archetypes where three exist, and features named for
retired recipes.

### 23.5 Why it feels like homework

Word-count is the symptom, not the cause. The cause is that the page **explains
a category it has to invent first**. "Verse" is introduced by definition, then
by four abstract properties, then by a comparison table, then by six examples,
then by a technical paragraph about manifests — five consecutive attempts to
explain the same noun before a visitor has seen one. A reader has to hold an
abstraction across five sections before anything concrete arrives.

Meanwhile the two most concrete assets — *"here is a sentence, here is the
world it made"* and *"here are three real Verses that look nothing alike"* — are
not on the page.

### 23.6 Login / register

Email + verification code (`email_verification_codes`, 107 rows;
`pending_signups`, 73), plus **Google and Discord** OAuth. Optional display name
and an optional **backer key** at registration. Forgot-password exists.
Sessions live in Postgres (72 rows) so they are revocable; 2FA is available.

---

## 24. User Journeys

### 24.1 New visitor

```
landing → "Enter Rora" → /login → register (email+code, or Google/Discord)
  → /main/feed (empty-ish) → /main/verses → Verse Library → preview a public
  Verse → join or request → enter → a subaccount is minted → look around
```

- **Emotional objective:** *"is there anything here for me?"*
- **Key concept introduced:** a Verse is a place you enter, not a page you read.
- **Likely confusion point:** with 2 public Verses live, the Library is thin.
  The visitor's first real Verse is likely to be the **Aesthetic Verse**, which
  is the one predefined Verse that is live and full (3,143 posts) — and it looks
  and behaves nothing like a user-made Verse. **This is the single biggest
  first-run mismatch in the product today.**

### 24.2 New creator — the flagship journey

```
/main/verses → "Create" → VerseGenerateFlow
  → name · address (auto-slugged, availability-checked) · privacy
  → up to 3 images with drag-positioning
  → a description, up to 1000 chars
  → generate
      "Understanding what your Verse is for"      (0.0s)
      "Selecting the right Verse recipe"          (0.9s)
      "Fitting the right blocks together"         (2.6s)
      "Applying the layout and finish"            (5.2s)
      "Assembling your Verse"                     (9.0s)
  → a live Verse: structure, rooms/topics/series, framing copy, setup tasks
  → first-run checklist → Command Panel → Design Studio → invite
```

- **Emotional objective:** *"I described a thing and it exists."*
- **Key concept:** you get a working world, not a project.
- **Likely confusion point:** the Verse is deliberately **empty of content**.
  A creator who expected posts will read "framed and empty" as "broken." The
  setup tasks exist precisely to close that gap and the landing should set the
  expectation before the moment arrives.
- **Second confusion point:** rerolling takes a new address. This is explained
  in-flow but is surprising.
- **Real, measured:** four Verses created through the production HTTP path in
  the last verification pass; four `201`s; all persisted and active; Reader,
  Showcase and Channel Hub all built correctly from plain descriptions.

### 24.3 Returning Verse owner

```
/main/verses → My Verses → enter → the Verse runtime
  → Command Panel (the ONLY exit — self-verses seal browser Back)
      → Owner controls · Design · Members · Resources · Moderation ·
        Stats · Setup · Diagnostics
  → publish a work / post an announcement / add a reference
  → Design Studio → preset or coordinate edit → review → apply
  → invite link or referral → EXIT_VERSE → /main/verses
```

- **Emotional objective:** *"this is mine and it responds to me."*
- **Key concept:** the Command Panel is the cockpit.
- **Likely confusion point:** self-verses **seal browser Back**, so the Command
  Panel is the only way out. Deliberate — it makes a Verse feel like a place —
  but it is unusual and must be discoverable.

### 24.4 Discovery-driven user (inside the Aesthetic Verse)

```
/verse/aesthetics → Feed (CLIP-ranked)
  → Explore → Styles grid / filter by a canonical aesthetic
  → Post Focus → related by embedding similarity
  → save to a Board / follow the creator
  → Tracker → "your core is Dark Academia, lately is Coquette"
  → back to Main → recommendations now weight those tags
```

- **Emotional objective:** *"this knows what I like, and it can tell me what
  that is called."*
- **Key concept:** taste has a name, and the name can be new.
- **Likely confusion point:** "Discover" is used for two different contracts
  (canonical novelty suggestions and emergent seeds), and "Trending" honestly
  returns nothing when signal is thin — correct, but it reads as broken.

### 24.5 Cross-Verse member

```
/main/feed → a Reader work from a Verse you joined, rendered as a work
  → open it in-place or enter the Verse
/main/messages → Look Into rail → a Verse conversation → reply → enter
/main/overview → your five persona slots → switch → enter
```

- **Emotional objective:** *"my places are one place."*
- **Key concept:** Main is the hub, not a competing feed.
- **Likely confusion point:** the persona model (Overview) is the least
  self-explanatory surface in the product.

### 24.6 The path that does not exist

There is **no** "your personal Self-Verse that builds itself around you"
journey. See §12.

---

## 25. Product Primitive Glossary

| Term | Canonical meaning | Exposed to users? | Explain on landing? | Familiar analogy | Where the analogy breaks |
|---|---|---|---|---|---|
| **Verse** | A complete social space with its own address, structure, look, members and rules | ✅ everywhere | **Yes — this is the one** | a Discord server / a subreddit | its *shape* differs, not just its content; two Verses can share no features at all |
| **Main** | The signed-in hub over all your Verses | ✅ in the URL and nav | Lightly | a home timeline | its primary object is a space, not a post |
| **Recipe** | Which kind of place a Verse is (Room Network / Reader / Showcase Wall) | ✅ in the creator + panel | **Yes — by name, not by the word "recipe"** | a template | a template is a skin; a recipe changes the content model, routes and blocks |
| **Room Network** | The community/chat recipe | ✅ | Yes | a Discord server | no voice, no threads; one of three shapes, not the only one |
| **Reader** | The publishing-archive recipe | ✅ | Yes | Substack / a journal | it is a *space with members*, not a mailing list |
| **Showcase Wall** | The gallery recipe | ✅ | Yes | Behance / a portfolio site | it has membership, resources and a Command Panel |
| **Subaccount** | Your persona inside one Verse | ⚠️ shown as "subaccount" in Overview | Yes, but rename it | a game character / an alt | it is not hidden or anonymous — it is a *context-appropriate self* |
| **Overview** | The cockpit over your personas | ✅ a nav item | No | a profile switcher | it carries live activity per persona |
| **Command Panel** | The owner's control cockpit inside a Verse | ✅ | Show it, don't name it | admin settings | it is in-world, keyboard-driven, and the Verse's only exit |
| **Design Studio** | The visual editor bounded by a Shape Contract | ✅ | **Yes — show it** | Figma / a theme editor | you cannot go outside the contract; that is the feature |
| **Preset** | A named coordinated look (24 across 3 recipes) | ✅ | Show them | a theme | it is contract-validated, not a stylesheet |
| **Layout** | One of 3 structural arrangements per recipe | ✅ | Show them | a page template | it changes regions and blocks, not just spacing |
| **Resource** | A link, note, file, image or PDF kept in a Verse | ✅ as "References" / "Materials" | Only in context | an attachment | it is a first-class object with its own visibility and lifecycle |
| **Aesthetic** | A named region of CLIP embedding space | ✅ inside the Aesthetic Verse | Only if you feature it | a tag / a vibe | it is learned and can be newly discovered and named |
| **Aesthetic Tracker** | Your two-layer visual identity readout | ✅ | Optional showpiece | Spotify Wrapped | it is continuous and says when it doesn't know yet |
| **Verse Library** | The browsable directory of public Verses | ✅ | Yes | an app store / server discovery | the objects are heterogeneous — a gallery next to a community |
| **Look Into** | A rail in Main Messages reaching into Verse conversations | ✅ | No | a unified inbox | it is recipe-aware and per-persona |
| **Self-Verse** | *Internal:* a user-created Verse | ❌ | **Never** | — | reads as "a Verse about yourself"; it is not |
| **Predefined Verse** | *Internal:* a Rora-authored Verse | ❌ | No | first-party content | — |
| **Archetype** | *Internal:* the recipe's parent family | ⚠️ leaks into the catalog | **No** | a category | three of six have no creatable recipe |
| **Manifest** | *Internal:* the compiled route/region/block payload | ❌ | Never | a page schema | — |
| **Shape Contract** | *Internal:* the frozen per-recipe design coordinate set | ❌ | Never | a design system | — |
| **Config Core** | *Internal:* canonical config + revisions + drift | ❌ | Never | — | — |
| **Observer** | *Internal:* the read-only platform watcher | ❌ | Only as a trust line | site monitoring | it is model-assisted and still cannot act |

---

## 26. Genuine Differentiators

Each claim below is stated with its evidence, its contrast category, why a user
would care, and its honest maturity. Claims that failed the evidence test are in
§26.9.

### 26.1 The unit is a whole place, not a room inside one

- **Evidence:** `verses` (68 rows) each carry their own `compiled_payload` with
  their own route map and block set; measured live, a Reader compiles to
  `readerArchive@center` while a Channel Hub compiles to a five-block,
  four-region chat surface with a separate `messages` route.
- **Contrasts with:** Discord servers, subreddits, Slack workspaces — all one
  shape with different content.
- **Why care:** your community stops being a tenant in someone else's shape.
- **Maturity:** **LIVE.**

### 26.2 Structured generation instead of a blank canvas

- **Evidence:** `translation/core/planner.mjs` + `choiceSpace.mjs` — the model
  selects from menus *derived at runtime* from the recipe's own authorities;
  `planValidator.mjs` enforces the same object the planner saw.
- **Contrasts with:** AI website generators, page builders, Notion.
- **Why care:** a generated space is a *known-good* space; you get structure you
  could not have specified and would not have to debug.
- **Maturity:** **LIVE** — 281 accepted translation runs; Reader, Showcase and
  Channel Hub all proven end-to-end through production HTTP.

### 26.3 The generator cannot speak for you

- **Evidence:** `planSchema.mjs` — no `name`/`slug`/`privacy` fields exist in
  the plan at all; `FORBIDDEN_CONTENT_KEYS` rejects 14 content keys by name at
  any depth with its own error code.
- **Contrasts with:** every "AI writes your site/posts/bio" product.
- **Why care:** the space is furnished; the voice stays yours.
- **Maturity:** **LIVE**, and this is the most defensible AI claim Rora owns.

### 26.4 Recommendation of spaces, explainable and switchable

- **Evidence:** `recommendationV2Scoring.js` weights; `settingsService.js` and
  `recommendationV2Service.js:499–503` enforcing nine user toggles;
  `explainRecommendations` default `true`; UI labels *Taste · Similarity ·
  Social · Momentum · Template*.
- **Contrasts with:** opaque content feeds.
- **Why care:** you can see why, and you can turn each reason off.
- **Maturity:** **LIVE** (thin data — 40 users — so quality is unproven).

### 26.5 A different self in each place

- **Evidence:** `verse_sub_accounts` (113 rows / 33 users);
  `selfVerse/selfVerseIdentity.js` resolving on `(user_id, verse_id)`; the
  Overview cockpit with 5 slots + overflow; 13 per-field profile visibility
  controls.
- **Contrasts with:** one global profile everywhere (Instagram, Reddit,
  LinkedIn); anonymous alts (Discord nicknames are cosmetic).
- **Why care:** context collapse is the defining discomfort of modern social
  platforms, and this is a structural answer to it.
- **Maturity:** **LIVE.**

### 26.6 Bounded, real design control

- **Evidence:** 3 layouts × 24 presets × 12–14 typed coordinates per recipe; a
  recipe-agnostic Studio with 15 control kinds and 12 live previews;
  **33 of 54 live configs carry real overrides**; two-tier contrast repair.
- **Contrasts with:** theme pickers (too shallow) and page builders (too deep to
  finish, easy to break).
- **Why care:** it looks like yours and it cannot look broken.
- **Maturity:** **LIVE.**

### 26.7 A structurally meaningful aesthetic system

- **Evidence:** 124 embedded aesthetic seeds (101 canonical + 23 emergent),
  3,260 CLIP-embedded assets, an emergent-cluster discovery job that promotes
  stable clusters to canonical, and a model that names a new aesthetic from a
  representative image with the nearest canonicals as *negative* context.
- **Contrasts with:** hashtags and hand-curated tag lists.
- **Why care:** the vocabulary of taste grows from what people post, and new
  things get names.
- **Maturity:** **LIVE BUT LIMITED** — corpus is seeded rather than
  user-generated (3,260 Pexels images), and only 1 emergent seed is currently
  active.

### 26.8 A platform honest about its own state

- **Evidence:** `LOCKED_DISPLAY` ("display-only / wiring pending") shown to
  owners; `implementationStatus` with `currentLimitations` and declared
  `failureModes` in the owner-visible service catalog; `insufficient_signal`
  rather than a fake trending rail; a documented refusal to fall back to a
  generic Verse on generation failure.
- **Contrasts with:** the near-universal practice of shipping dead toggles and
  fake-full empty states.
- **Why care:** it is the cheapest possible proxy for whether the rest is real.
- **Maturity:** **LIVE**, and it is the product's most distinctive *character*
  trait — though see §28 for one place the honesty is itself out of date.

### 26.9 Differentiators tested and rejected

| Claimed | Verdict | Why |
|---|---|---|
| "AI-powered social platform" | ❌ misleading | 2 of 3 model workloads are invisible; the whole design is to make the model *smaller* |
| "Personalized Self-Verse" | ❌ does not exist | "self-verse" means user-created (§12) |
| "No algorithm" | ❌ false as stated | there is a weighted recommender and CLIP ranking; the true claim is *no global public engagement timeline* |
| "Inter-Verse resource exchange" | ❌ premature | packs exist; 2 import runs; not a product |
| "Marketplace / creator economy" | ❌ not present | no payments; `monetization_ads` = `unavailable` |
| "Rich member roles" | ❌ overstated | `mod` has 0 live rows; custom roles ride on metadata |
| "Events" | ❌ not present in creatable recipes | Open Hours cadences are in a retired recipe |
| "Boards / collections" | ⚠️ retired | Collection Atlas is creation-retired; 1 instance survives |
| "Voice / video" | ❌ not present | call scaffolding only |

---

## 27. Current Product Maturity

### LIVE / PRODUCT-READY

Verse creation from description (3 recipes) · the Verse runtime and block engine
· the template compiler and Config Core · Command Panel · Design Studio ·
Resource Core (5 types) · Channel Hub rooms/channels/messages/attachments ·
Reader works + Reference Shelf · Showcase Wall + public wall route + Materials ·
Main Feed / Messages / Verses / Overview / Profile · Verse Library and browse ·
Verse recommendations V2 with user controls · subaccounts and the Overview
cockpit · friends, DMs, groups · inbox (25 event types) · settings (48 keys)
incl. 2FA, sessions, account deletion · invites, referrals, request-to-join ·
verse lifecycle (archive/restore/discard) · **SSE realtime (8 topics)** · media
gateway · moderation core · Intelligence Core with ledger and DB-driven routing
· Observer · Admin portal (32 screens) · emergency containment · share
architecture (5 types) · OAuth (Google, Discord) · the private data plane.

### LIVE BUT LIMITED

- **Aesthetic Verse** — live, `status: beta`; corpus is seeded (3,260 Pexels
  images), only 1 emergent seed active; Explore had substantial semantic defects
  found and largely repaired 2026-09-01/02.
- **Aesthetic Tracker** — classification is healthy; UI staleness and
  refresh-storm issues were documented and partially repaired.
- **Analytics / Insights** — real (`analytics_insights` attached to 1 Verse, 48
  results served) but on one Verse.
- **Operational telemetry** — 48,936 events, 4,166 rollups; coverage-aware
  health with *no score by decision*.
- **Resource packs** — implemented; 2 import runs.
- **Verse referrals** — implemented; 0 conversions.
- **Calls** — 4 sessions, 8 events; scaffolding.
- **Groups** — roles and succession implemented; 6 threads.
- **Custom roles** — end-to-end, but ride on `metadata.custom_role`, and `mod`
  itself has never been used.

### FOUNDATION PRESENT (do not promise)

- **Discovery Loop adaptive ranking** — complete, tested, **deliberately
  dormant**, inputs empty (`DORMANT.md`).
- **Self-verse media features / clusters** — `self_verse_media_clusters` = 0.
- **Automation policies** — all four tables empty; breaker design complete.
- **Verse support requests/grants** — all five tables empty.
- **Join requests / ownership transfer** — implemented; 0 rows.
- **Content reports (platform)** — table empty (Verse-level reports work).
- **Federation feed, search index, identity verification** — declared `partial`.
- **Media embedding as a service, scale-health support** — declared `future`.

### EXPERIMENTAL / INTERNAL

Observer intelligence tiering · control-plane operation registry and execution
intents · platform probes and heartbeats · privileged ops ledger · connector
bridge · Spotify connector · the intelligence admin read model.

### LEGACY

`/shell` (non-production only) · the manual Verse Creator
(`VerseCreatorFlow.jsx`, present but deliberately not mounted) · the four
creation-retired recipes · `docs/EVOLVED_ARCHITECTURE_ARCHIVE.md`,
`RECIPE_ERA_ARCHIVE.md`, `parking3.md`, `Rora Vault/`, `archives/`.

### PLANNED / NOT PRESENT

Payments, subscriptions or a marketplace · ads actually served
(`monetization_ads` = `unavailable`) · native mobile apps · voice/video ·
message threading · cross-Verse resource marketplace · a personalized
"Self-Verse" · Anime / Car / Tech Verses (`coming_soon`, runtimes exist).

---

## 28. Stale Terminology / Contradictions

| # | Term or claim | Where seen | Current runtime truth | Recommended canonical interpretation |
|---|---|---|---|---|
| 1 | "Self-Verse" as a personalized space | brief §9; internal usage | **A user-created Verse**, opposed to a Rora-authored "predefined verse" | Never use publicly. Say "your Verse" / "Verses you made". |
| 2 | "847 members", "2.4k members", "112 members" | `landingContent.js` hero | `verse_metadata.member_count` = 0 for all four predefined Verses; **40 accounts platform-wide** | Remove. Use no numbers, or real ones. |
| 3 | "Verse creation is entering controlled testing — join the waitlist inside Rora" | landing hero note, CTA note, FAQ | `POST /verses/generate` is `requireAuth` only, rate-limited 10/hour. **No waitlist gate exists.** | Creation is open to anyone with an account. |
| 4 | Six archetypes offered | landing "Under the hood" | **Three** creatable recipes; three archetypes have no creatable recipe | Lead with Room Network, Reader, Showcase Wall by name. |
| 5 | "Boards and collections", "Events and announcements" as Verse features | landing Archetypes cards | Collection Atlas and Open Hours are **creation-retired**; no events system in any creatable recipe | Remove. Use Reference Shelf / Materials / channels. |
| 6 | "Does Rora have an algorithm? Not in the traditional sense." | landing FAQ | A weighted Verse recommender (taste 0.40) and CLIP-similarity ranking both run | "No global feed deciding what goes viral — and you control every signal in what we do recommend." |
| 7 | "You set the member roles" | landing verse features | Live roles are `owner` and `member` only; **`mod` has 0 rows**; custom roles ride on `metadata.custom_role` | "You control who's in." Drop role granularity. |
| 8 | "released on the App Store and Google Play" | `rora-waitlist` copy | Web app only; no native client in the repo | Remove or retire the waitlist app. |
| 9 | `analytics_insights` = `FUTURE` / `ownerInteraction: LOCKED` | `roraSupportCatalog.js:618` | **Registered, attached to verse 215 since 2026-08-21, 48 results, last served 2026-09-04** | The catalog entry is stale. Should be `partial`/`active`. **Semantic debt, owner-visible.** |
| 10 | "Trending" | Aesthetic Explore | Now returns `insufficient_signal` honestly; the historical implementation blended viewer taste into a surface named "Trending" | Rename to something that admits personalization, or keep the honest refusal. |
| 11 | "Discover" | Aesthetic phone Explore | Used for two different contracts: canonical novelty suggestions *and* emergent Style seeds | Split the labels. |
| 12 | An **unlisted** Verse is labelled "Public" in Browse | Verse Library | `unlisted` ≠ `public` | Display defect; unlisted should read "Unlisted". |
| 13 | Aesthetic Verse "is live now" | landing | True, but `verse_metadata.status = beta` | Say beta if the page is otherwise precise. |
| 14 | Anime / Car / Tech Verses | block registry, compiled routes, `verse_metadata` | Fully compiled runtimes with real blocks — and `status: coming_soon` | Do not show. |
| 15 | "Archetype" | builder catalog, control taxonomy, landing | An internal grouping; three of six are empty | Internal only. |
| 16 | `feed`/`posts` on a Reader Verse | manifest route names | The route is named `feed` but renders `readerArchive` | Route naming is legacy; the surface is an archive. |
| 17 | Six `chat_community` recipe capability names incl. `analytics` | presentation catalog `capabilities[]` | Owner analytics is `partial` | Do not turn catalog capability tokens into landing promises. |
| 18 | "Rora is free" | landing FAQ | True today — no payment system exists at all | Accurate. Keep. |

**Two internal-consistency notes worth carrying forward** (not landing issues):

- The compiler declares a seventh archetype, `minimal`, which the catalog does
  not expose and which has no recipes.
- `verses.template_key` is `aesthetic_club` for **every** self-verse regardless
  of recipe. The recipe identity lives in `verse_recipe_instances`. Any query or
  claim keyed on `template_key` will misread the platform.

---

## 29. Scale / Quantitative Inventory

**All figures measured live 2026-09-05 against production unless noted.
Exact counts unless marked ≈.**

### 29.1 Product configuration space

| Item | Count | Detail |
|---|---:|---|
| Archetypes in the compiler | 7 | 6 exposed, 1 (`minimal`) not |
| Archetypes with a creatable recipe | **3** | chat_community, editorial_journal, gallery_showcase |
| **Creatable recipes** | **3** | Room Network · Reader · Showcase Wall |
| Creation-retired recipes | 4 | hearth, open_hours, discovery_loop, collection_atlas |
| Layouts | **9** | 3 per creatable recipe; **all 9 in live use** |
| Named visual presets | **24** | Channel Hub 10 · Showcase 8 · Reader 6 |
| Shape Contract coordinates | 14 / 13 / 12 | Channel Hub / Showcase / Reader |
| Variants | 11 | CH 5 · Reader 3 · Showcase 3 |
| Starters | 9 | 3 each |
| Modes | 5 | CH small/medium/large; Reader archive; Showcase wall |
| Builder design presets | 8 | |
| Design-option dimensions | 9 | 7 palettes · 6 surfaces · 4 densities · 4 typography · 3 rail · 3 channel-row · 3 member-rail · 7 nav skins · 5 account styles |
| Tones | 4 | intimate · expressive · archival · electric |
| Privacies | 3 | invite_only · unlisted · public |
| Style profiles | 6 | |
| Studio control kinds | 15 | |
| Studio preview kinds | 12 | |

### 29.2 Live platform state

| Item | Count |
|---|---:|
| User accounts | **40** |
| Users with ≥1 subaccount | 33 |
| Subaccounts (personas) | **113** |
| **Verses (total)** | **68** |
| — Rora-authored (predefined) | 4 (aesthetics `beta`; anime/car/tech `coming_soon`) |
| — user-created | 64 |
| — active / archived / discarded | 51 / 1 / 12 |
| — active by visibility | invite_only 43 · unlisted 6 · **public 2** |
| Recipe instances | **56** |
| — reader / channel_hub / showcase_wall | 19 / 18 / 12 |
| — open_hours / collection_atlas / hearth / discovery_loop | 4 / 1 / 1 / 1 |
| Memberships | 108 (**owner 60 · member 48 · mod 0**) |
| Verse configs / revisions | 54 / 126 |
| Configs with Design Studio overrides | **33** |
| Chat rooms / channels / messages | 102 / 148 / 48 |
| Main posts (`rora_posts`) | 3,213 (aesthetics 3,143 · self-verse 35 · other 35) |
| Comments / likes / views | 63 / 102 / 102 |
| DMs / DM threads | 44 / 5 |
| Main messages / threads | 22 / 6 |
| Friends | 14 |
| Resources / resource links | 11 / 10 |
| Inbox events | 74 |
| Waitlist signups | 24 (2026-03-17 → 2026-05-25) |

### 29.3 The aesthetic corpus

| Item | Count |
|---|---:|
| Seed assets | **3,260** (100% Pexels, licensed + attributed) |
| — processed / approved / feed-eligible | 3,083 |
| — held in review / blocked / queued / error | 98 / 6 / 71 / 2 |
| Asset CLIP feature rows | 3,199 |
| Post feature rows | 3,157 |
| Aesthetic seeds | **124** — 101 canonical (100 active) + 23 emergent (1 active) |
| Seeds with embeddings | **124 / 124** |
| Embedding model | open_clip **ViT-B-32** (512-dim) |
| Feed impressions / feed events | 17,782 / 8,627 |
| User tag weights | 165 |

### 29.4 Platform machinery

| Item | Count |
|---|---:|
| Intelligence: calls / runs / valuations | 342 / 335 / 424 |
| Intelligence: total priced spend | **$2.2393** |
| Intelligence: accounting gaps | **0** |
| Models actually used | 6 (gpt-5.5 79 · gpt-5.4-nano 76 · haiku-4.5 73 · gpt-5.4-mini 58 · sonnet-5 31 · opus-5 25) |
| Observer: runs / reports / anomalies / analyses / recommendations | 935 / 384 / 168 / 53 / 31 |
| Platform observations / probes / heartbeats | 38,242 / 14,201 / 3,554 |
| Incidents / incident events | 23 / 80 |
| Verse operational events / rollups | 48,936 / 4,166 |
| Owner audit events / verse audit events | 831 / 90 |
| Privilege audit log / privileged sessions / ops runs | 222 / 25 / 16 |
| Moderation subject states / events / policy versions | 7,043 / 169 / 1 |
| Rora support services declared | 16 (3 active · 9 partial · 3 future · 1 unavailable) |
| Registered attachable services | 2 (moderation, analytics_insights) |
| Live service bindings / results | 1 / 48 |

### 29.5 Codebase and surfaces

| Item | Count |
|---|---:|
| Public database tables | **190** |
| Backend source files (ex. node_modules) | 868 |
| Backend lines | ≈349,000 |
| Frontend source files (`rora-frontend/src`) | 714 |
| Frontend lines (incl. CSS) | ≈284,000 |
| Backend HTTP route registrations | ≈1,118 |
| Backend architecture domains | 15 |
| Renderable block types | ≈65 |
| Layout engines | 7 (grid, chat, chat_hub, panel, freeform, stack, masonry) |
| Command Panel commands / providers / groups | ≈112 / 15 / 13 |
| Control taxonomy entries / safety classes | 50 / 7 |
| Verse capability tokens / role keys | 20 / 4 |
| Inbox event types / buckets | 25 / 5 |
| Notification categories | 8 |
| Main settings keys | 48 |
| Resource types / visibilities | 5 / 3 |
| Moderation subject types / reason codes / event types | 8 / 13 / 15 |
| Realtime semantic topics | 8 |
| Admin portal screens | 32 |
| Main user-facing frontend routes | 21 |
| Main product surfaces | 5 (Feed, Messages, Verses, Overview, Profile) |
| Public entry apps | 4 (frontend, landing, waitlist, admin portal) |
| Share types | 5 (post, board, profile, tracker, rora) |
| OAuth providers | 2 (Google, Discord) |

### 29.6 What the numbers say about what Rora *feels* like

Not an early prototype: 190 tables, 15 backend domains, a 32-screen admin
portal, a provider-neutral intelligence layer with a cost ledger, a read-only
observer with 935 runs, and a private tailnet data plane.

Not yet a broad platform either: 40 accounts, 2 public Verses, 48 chat messages.

**It is a mature multi-system product with a pre-launch user base.** The
engineering depth and the usage depth are roughly two orders of magnitude apart.
The landing page's job is to convert that engineering depth into felt
credibility without inventing usage that does not exist.

---

## 30. Brand / Product Character

Inferred from the UI, the interaction patterns, the terminology and the code's
own voice.

### Infrastructural, and quietly proud of it — but expressive on the surface

The backend reads like systems engineering with strong opinions ("A contract
that only SAYS this is a comment. What follows is the same statement in a form
that refuses."). The frontend reads like a design product — Ember Study, Ink
Archive, Exhibition Promenade, Vellum, Nocturne Gallery. **Both are true, and
the tension is the brand.** Rora is a *carefully built place for expressive
people*. Not a toy, not an enterprise tool.

### Creator-first, with a real audience story underneath

Every Verse has exactly one owner. Ownership is a cockpit. But membership is not
an afterthought: personas, capabilities, presence, moderation and the Look Into
rail all exist for the people who *arrive* rather than the person who built it.

### Personal and communal simultaneously

43 of 51 active Verses are invite-only. This is not a public broadcast platform
in practice. It is closer to **a network of small private places with a shared
front door**. That is unusual and worth leaning into rather than apologizing
for.

### Structured, not freeform — and honest about why

Every customization surface is bounded, and the codebase argues for the bound
each time. The character trait is *"we would rather give you fewer choices that
all work than more choices that can break."*

### Restrained, not futuristic

There is no chrome-and-glow AI aesthetic anywhere. The generation flow's own
stage labels talk about the Verse, not the model. The palettes are archival,
editorial, gallery. **Rora is warm-modern, not sci-fi.**

### Honest to a fault

`LOCKED_DISPLAY`. `insufficient_signal`. `implementationStatus: partial` shown
to the owner. A `notFor` field on every recipe. This is the strongest and most
distinctive character trait in the whole product, and it should shape the
landing page's tone: **specific, unhyped, willing to say what it does not do.**

### Dense, but ambient at the edges

The Command Panel is dense. Hearth's "felt mood" and "presence traces" are
ambient. The Reader is calm. The system supports different emotional registers
per recipe — which is itself the point.

---

## 31. Landing Communication Implications

*Not a design brief. Product-grounded implications only.*

### 31.1 The first 10 seconds — three ideas, maximum

1. **A Verse is a whole social space of your own** — its own address, look,
   structure, members and rules.
2. **You describe it in a sentence and it exists** — furnished, not blank.
3. **No two are alike** — because the shape itself differs, not just the theme.

Everything else is progressive disclosure.

### 31.2 What must be discovered visually, never explained

- **Three real Verses side by side.** A Reader, a Showcase Wall and a Room
  Network are visually unmistakable from each other. One screenshot triptych
  does more than the entire current "What's a Verse" section.
- **The same Verse under three layouts / three presets.** This is the
  customization story with zero words.
- **The Command Panel open over a live Verse.** Ownership, felt.
- **The Design Studio's preview stage with the inspector alongside.** Bounded
  design control, felt.
- **The empty-but-structured first minute.** Show the setup checklist. It
  pre-empts the biggest first-run confusion.

### 31.3 What needs progressive disclosure

Subaccounts/personas · the recommendation controls · resources and shelves ·
the aesthetic system · moderation and safety · the private-data-plane story.
All real, none first-screen.

### 31.4 Too technical or internal for the landing

Manifests · Shape Contracts · Config Core · archetypes · the Observer's
internals · the Intelligence Core · the control plane · the admin portal ·
"self-verse" / "predefined verse" · block registries · the compiler.

The Observer and the data plane may each earn **one sentence** in a trust
footer. Nothing more.

### 31.5 Strongest visual demonstrations (all real surfaces)

1. Three Verse types, one row.
2. The generate flow: description field → five named stages → the finished
   Verse.
3. The Design Studio inspector + preview stage.
4. The Aesthetic Verse Explore grid (the only genuinely full surface in the
   product — 3,083 images).
5. The Overview persona cockpit.
6. The Command Panel over a running Verse.

### 31.6 Strongest interactive demonstrations (all backed by real mechanics)

1. **Type a description, watch the recipe get chosen.** Even a canned
   client-side version of the real classification is honest, because the real
   thing does exactly this. This is the single best interaction the product
   affords.
2. **A layout/preset switcher on a live-looking Verse.** 3 layouts × 6–10
   presets is a real, bounded, safe space to let a visitor play in.
3. **A "what does this recipe refuse to do" toggle.** Every recipe has a real
   `notFor` field. Showing what a product declines is unusual and on-brand.
4. **A coordinate slider on a mock Shape Contract.** Shows bounded control
   without a page builder's promise.

### 31.7 Which story comes first

```
1. THE VERSE                 a whole place, not a room in someone else's
2. THE THREE KINDS           Room Network · Reader · Showcase Wall — by name
3. HOW ONE STARTS            one paragraph → a furnished, empty world
4. WHAT YOU CONTROL          layouts, presets, the Command Panel, the Studio
5. HOW PEOPLE FIND IT        the Library, recommendations you can switch off
6. WHO YOU ARE IN IT         a persona per Verse
7. TRUST                     it never writes for you; you own the settings
```

**AI enters at step 3, as the mechanism of step 3, and never as a subject
heading.** Rationale: two of three model workloads are user-invisible, every
architectural decision in the creation path exists to *bound* the model, and the
product's own in-flow copy talks about the Verse rather than the model. Leading
with AI would also place Rora in the most crowded, least differentiated category
available to it, when its actual differentiator — the Verse as a unit — is one
almost nobody else is claiming.

### 31.8 What would make it feel like homework again — concrete failure modes

1. **Defining "Verse" more than once.** The current page defines it five times.
   Define it once, then show four.
2. **A glossary before a picture.** If a visitor meets "archetype", "recipe" and
   "variant" before seeing a Verse, the page has failed.
3. **Comparison tables above the fold.** The "Why Rora" table is good and it is
   a *second-scroll* asset.
4. **Explaining the manifest.** The current "How it works" section contains the
   sentence *"each Verse carries a manifest: a blueprint defining its surfaces,
   regions, blocks, behavior policies, support posture, and owner control
   surface."* That is true and it is homework.
5. **Six archetype cards.** Three products, named, beat six abstract families.
6. **Fabricated social proof.** "847 members" is falsifiable in one click and
   costs the page every other claim.
7. **A waitlist CTA for a thing that is open.** Nothing erodes trust faster than
   a gate that isn't there.
8. **Leading with AI.** See §31.7.
9. **Generic empty-product screenshots.** The only genuinely populated surface is
   the Aesthetic Verse; use it, and mock the rest honestly rather than showing
   real thin data.

---

## 32. Unknowns / Live Verification Needed

| # | Item | Status | What would close it |
|---|---|---|---|
| 1 | Root-gated intelligence mutation ladder never executed end to end | Declared carve-out | One operator run through the real control |
| 2 | Aesthetic Explore's remaining defects post-2026-09-02 | PARTIAL | A live browser pass on Explore desktop + phone |
| 3 | Tracker widget/full staleness after the repair pass | PARTIAL | Live browser check of the compact card vs. full Tracker |
| 4 | Whether the `verse_metadata` hero/icon assets render for all four predefined Verses | UNKNOWN | Visual check |
| 5 | Real end-to-end latency of `/verses/generate` from a browser | UNKNOWN — server-side p50/p95 measured, browser wall not | Timed browser run |
| 6 | Whether any non-owner has ever posted in a Channel Hub | PARTIAL — a prior audit found none had | Query `verse_chat_messages` by author role |
| 7 | Whether the deployed landing at the marketing domain matches `rora-landing/src` | LIVE VERIFY REQUIRED | Fetch the marketing domain and diff |
| 8 | `analytics_insights` catalog status vs. live binding (§28 #9) | CONFIRMED contradiction | One-line catalog fix — outside this brief's scope |
| 9 | Mobile/native presence implied by the waitlist app | NOT ACTIVE | Retire the copy |
| 10 | Whether Verse creation has ever been used by a non-operator account | UNKNOWN | Cross `verses.owner_user_id` against the operator's ids |

---

## 33. Evidence Index

Primary evidence, by claim area. All paths relative to the repository root.

**Checkpoint & runtime**
`git log -1` · `GET https://api.rorasocial.com/health` ·
`backend-logic/server.js:313–330` · `backend-logic/shared/deploymentVersion.js` ·
`docs/reports/intelligence-core/production-rollout-closure.md` ·
`docs/reports/intelligence-core/model-rightsizing-and-e2e-verification.md`

**The Verse & its lifecycle**
`verses` table (live) · `backend-logic/verseArch/verseModel.js` ·
`backend-logic/verseArch/lifecycle/verseLifecycleRoutes.js:1–46` ·
`backend-logic/verseArch/controlPlane/controlTaxonomy.js` (50 entries, 7 safety classes) ·
`backend-logic/verseArch/authority/verseAuthority.js:39–60, 331–415`

**Recipes**
`backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` (7 archetypes; recipes at 317/521/747/1023/1318/2226/2493) ·
`backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs` (product copy) ·
`backend-logic/verseArch/templateCompiler/recipeCreationPolicy.cjs:16–47` (the retired four) ·
live `listBuilderCatalog()` execution

**Creation intelligence**
`backend-logic/verseArch/translation/core/planner.mjs:1–100` ·
`.../planSchema.mjs:1–144` (identity-not-in-plan; forbidden content keys) ·
`.../planValidator.mjs` · `.../choiceSpace.mjs:1–70` ·
`.../resolver.mjs` · `backend-logic/verseArch/translation/translationRoutes.js:1–70` ·
`rora-frontend/src/pages/VerseGenerateFlow.jsx:1–110` ·
`backend-logic/intelligenceArch/` · live `intelligence_*` tables

**Design Studio & Variant Layer**
`rora-frontend/src/designStudio/DesignStudioOverlay.jsx:1–70` ·
`rora-frontend/src/designStudio/controls/` (15 kinds) · `.../previews/` (12 kinds) ·
`backend-logic/verseArch/designStudio/core/recipes/*/`(contracts + preset catalogs) ·
`backend-logic/verseArch/designStudio/productionContractRegistry.js:40–52` ·
live `verse_configs.config.presentationOverrides` (33 non-empty)

**Main, feed & recommendation**
`rora-frontend/src/main.jsx:39–74` (routes) ·
`rora-frontend/src/main/sections/{Feed,Verses,Overview,Profile}Section.jsx` ·
`backend-logic/roraArch/contracts/joinedVerseFeed.js:1–60` ·
`backend-logic/roraArch/services/recommendationV2Scoring.js:38–74, 572–593` ·
`backend-logic/roraArch/services/recommendationV2Service.js:499–503` ·
`backend-logic/roraArch/services/settingsService.js:57–87`

**Aesthetic system**
`backend-logic/verseArch/AESTHETIC_TRACKER_IMPLEMENTATION_NOTES.md` ·
`backend-logic/verseArch/aestheticTrackerEngine.js` ·
`backend-logic/verseArch/aestheticNaming/aestheticNamingService.js:1–45` ·
`aestheticBuilder/discoverEmergentSeeds.js:1–25` ·
`embed-worker/rora_embed_worker.py:68, 242–252` (ViT-B-32) ·
`docs/reports/aesthetic-explore-tracker-truth-recon.md` ·
`docs/reports/2026-09-02-pipeline-state-and-cutover-readiness.md` ·
live `verse_aesthetics_seed`, `verse_seed_assets`, `verse_seed_asset_features`

**Identity & social**
`backend-logic/verseArch/selfVerse/OWNERSHIP.md` ·
`backend-logic/verseArch/predefined/OWNERSHIP.md` ·
`backend-logic/verseArch/selfVerse/selfVerseIdentity.js:1–70` ·
`backend-logic/roraArch/contracts/subaccountCockpit.js:1–35` ·
`backend-logic/roraArch/contracts/inboxEventVocabulary.js` (25 types) ·
`rora-frontend/src/main/settings/settingsRegistry.js` (48 keys)

**Resources**
`backend-logic/verseArch/resources/resourceTypeRegistry.js:1–70` ·
`backend-logic/verseArch/resources/verseResourcePermissions.js:1–50` ·
`backend-logic/verseArch/resourcePacks/`

**Communication & realtime**
`backend-logic/realtimeArch/realtimeTopics.js:1–30` ·
`backend-logic/realtimeArch/realtimeContract.js:88–108` ·
`rora-frontend/src/main/lib/roraRealtimeClient.js:25–46` ·
production bundle `rorasocial.com/assets/index-ByuBtq7o.js` (flag compiled to `"1"`)

**Moderation, Observer, Admin**
`backend-logic/moderationArch/shared/contracts.js:13–145` ·
`backend-logic/moderationArch/emergencyMiddleware.js:1–40` ·
`backend-logic/controlPlaneArch/observerContract.js:1–50` ·
`backend-logic/observerArch/config.js` · `backend-logic/automationArch/policyModel.js:1–45` ·
`backend-logic/routes.js:80–108` (hidden portal) ·
`rora-admin-portal/src/screens/` (32)

**Media & infrastructure**
`backend-logic/mediaArch/mediaContract.js:1–60` ·
`docs/reports/infrastructure/post-cutover-closeout-and-certification.md` ·
`docs/reports/infrastructure/private-data-plane-service-topology-report.md`

**Landing / waitlist**
`rora-landing/src/lib/landingContent.js` (363 lines, all copy) ·
`rora-landing/src/App.jsx` · `rora-waitlist/src/`

**Dormancy & maturity**
`backend-logic/verseArch/discoveryLoop/DORMANT.md` ·
`backend-logic/verseArch/controlPlane/roraSupportCatalog.js:61–78, 613–623` ·
`backend-logic/verseArch/serviceOutlet/serviceRegistry.js:1–31`

---

## 34. Final Quality Gate

**Could a designer who knew nothing about Rora read only this packet and its
digest and explain the product to another person without opening the repo?**
Yes. §3–§5 give three depths of explanation; §8 and §10 make "Verse" and
"recipe" concrete with named, real products; §24 gives the journeys.

**Could they distinguish what is visually central from what is internal
infrastructure?** Yes. §7 ranks the hierarchy, §25 marks every primitive as
exposed or internal, §27 separates live from foundation, and §31.4 names what
must stay off the page.

**Could they design a landing page that makes Rora feel discoverable instead of
making the visitor study documentation?** Yes. §31 gives the three first-screen
ideas, six real visual demonstrations, four real interactive demonstrations, the
story order with its rationale, and nine concrete failure modes — and §28 lists
every claim the current page makes that would not survive contact with the
running product.

---

# RORA_PRODUCT_TRUTH_PACKET_COMPLETE
