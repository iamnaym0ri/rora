# Rora — Design Context Digest

**For:** the design agent building the Rora landing page
**From:** [`rora-full-platform-truth-packet.md`](./rora-full-platform-truth-packet.md) — the exhaustive version, with evidence
**Date:** 2026-09-05
**Checkpoint:** local `HEAD` and production `deployedSha` are the same commit, `4fc7df4341` — everything below is what is actually running.

> Read this end to end before designing anything. It contains the product truth,
> the vocabulary, the traps, and the things that are not true. Section numbers in
> `[brackets]` point at the full packet.

---

## 1. What Rora is

**Rora is a platform whose unit is a whole social space, not a post or a profile.**

That unit is called a **Verse**. A Verse has its own address, its own layout, its
own features, its own visual identity, its own members and its own rules. It is
not a room inside somebody else's building — it is the building.

You do not assemble one. You describe it in a sentence:

> *"A quiet archive for essays about coastal erosion — field notes, survey data,
> and letters from the people who live there."*

Rora reads that, works out what kind of place you described, picks the shape and
the finish, writes the space's own framing copy, and builds it — structurally
complete and deliberately empty of content, because the writing is yours to put
there. Roughly thirty seconds.

Then it is yours to run: rearrange it, restyle it, set who gets in, invite
people, moderate it, and watch what happens in it.

**One honest sentence, for internal calibration:**

> Rora is a platform where you describe the kind of social space you want and get
> a complete, working, visually distinct world of your own — with its own address,
> structure, members and rules — that lives alongside everyone else's in one
> shared network.

---

## 2. Why it exists

Every existing platform hands a community a shape and asks it to fit.

- Reddit gives you a **subreddit**. One shape.
- Discord gives you a **server**. Channels, always channels.
- Instagram gives you a **profile**. A grid, always a grid.
- Notion or a site builder gives you a **blank page** — and a blank page is a
  to-do list, not a place.

A film-photography circle, a research archive, a friend group and a painter's
portfolio are four completely different social objects, and all four currently
get the same furniture.

Rora's answer: **make the shape itself the variable.** A Reader Verse has no
channels. A Showcase Wall has no feed. A Room Network has no works. These are not
themes over one product — they are different products sharing one engine.

---

## 3. The core mental model

```
        ONE ACCOUNT
             │
             ├── a public Rora profile (posts, friends, saved things)
             │
             └── a different PERSONA in every Verse you're in
                              │
   ┌──────────────────────────┼──────────────────────────┐
   │                          │                          │
VERSES YOU MADE      VERSES YOU JOINED         RORA'S OWN VERSES
   │                          │                          │
   └──────────────────────────┼──────────────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │    RORA MAIN      │
                    │  the shared hub   │
                    │                   │
                    │  Feed · Messages  │
                    │  Verses · Overview│
                    └───────────────────┘
```

**Four things this diagram is claiming, all true:**

1. **Main is a hub over spaces**, not a feed with communities bolted on. Its
   primary object is a Verse.
2. **The same engine renders every Verse** — Rora's own and one made yesterday.
   That is why they can genuinely differ.
3. **You are a different person in each place, on purpose.** One account, many
   personas.
4. **Discovery recommends places, not posts.**

---

## 4. The Verse, explained properly

### What it is

A Verse is a complete, self-contained social space with **exactly one owner**, its
own permanent address (`slug`), its own compiled structure, its own visual
identity, its own membership, and its own rules.

### What it is not — and where each analogy breaks

| Feels like | Breaks because |
|---|---|
| a Discord server | only **one of three** Verse types has channels at all; no voice, no threads |
| a subreddit | no global ranking pool, no karma, no cross-community timeline |
| a profile | a Verse has members, roles, moderation and its own content types — and you *also* have a separate Rora profile |
| a website | there is no page builder and no free-form canvas; design moves within a frozen set of named coordinates |
| a group chat | it persists, it has an identity, it's discoverable if you allow it, and two of three types have no chat |
| a template | the three types share no blocks, no routes and no content model |

### What is permanent, what changes

- **Permanent:** what *kind* of place it is. (A different kind of place is a
  different Verse.)
- **Consequential but changeable:** the address (renaming rotates invite links —
  the system tells you), the privacy setting, the owner.
- **Freely changeable, forever:** layout, visual preset, every design coordinate,
  all copy, the structure (rooms/topics/series), resources, membership, access,
  moderation posture, and the lifecycle (archive → restore).

### Who gets in

Three settings, and the live split tells you what Rora actually is today:

**Of 51 active Verses: 43 invite-only, 6 unlisted, 2 public.**

Rora is a network of **small private places with a shared front door**. Lean into
that. Do not design as if it were a public discovery platform.

---

## 5. The three kinds of Verse — name them

**This is the biggest single upgrade available to the landing page.** The current
page never names these. The product ships them with excellent copy already
written.

### 🗣 Room Network *(Channel Hub)*
> *"Give a community real rooms, real channels, and real conversation from day one."*

Rooms and channels, owner announcements, suggested channels so it never feels
empty, a member presence rail, owner setup tasks.
**Best for:** communities, fan groups, friend crews, private clubs, study groups.
**Not for:** reader-first Verses, single-image portfolios, quiet archives.
**3 layouts:** Switchboard · Stage Forward Rail · Community Map.
**10 presets:** Basalt, Ember Court, Foundry, Kiosk, Meridian, Midnight, Porcelain, Signal, Terrace, Vellum.
**Live:** 15 active — the most-used type.

### 📖 Reader
> *"Publish and preserve written work with a calm archive and reference shelf."*

Works are text-first archive entries. Topics group them. A Reference Shelf holds
PDFs, links, files and notes. It deliberately refuses chat, boards, discovery
rails and social-feed chrome so that writing stays primary.
**Best for:** personal writing archives, research paper shelves, independent journals, project documentation.
**Not for:** chat rooms, boards, discovery feeds, peer review, citation graphs.
**3 layouts:** Ink Archive · Reading Room · Broadsheet.
**6 presets:** Ivory Dossier, Scholarly Slate, Independent Press, Field Notes, High Legibility, Ember Study.
**Live:** 13 active — the most-*created* type.

### 🖼 Showcase Wall
> *"Show visual work as a wall, not a feed."*

Framed image works with statements, medium, year, credits and series labels. One
featured piece leads. A Materials shelf holds press notes, lookbooks and files.
**Best for:** artist portfolios, photography walls, studio lookbooks, exhibition pages.
**Not for:** sales funnels, commissions, drag-and-drop exhibition design, social image posting.
**3 layouts:** Home Rail · Exhibition Promenade · Catalogue Cabinet.
**8 presets:** Cobalt Room, Ink Monochrome, Lilac Exhibition, Moss Atelier, Nocturne Gallery, Paper Archive, Vermilion Salon, White Cube.
**Special:** a Showcase Wall has a **public route** — a portfolio is readable
without an account at all.
**Live:** 7 active.

> **All nine layouts are in live use.** Reader splits 6 Broadsheet / 5 Ink Archive
> / 4 Reading Room; Channel Hub splits 6 / 3 / 3; Showcase 5 / 3 / 2. This is real
> variation, not a feature that nobody touches.

**Every recipe declares what it refuses to do** (`notFor`). That is unusual and
very on-brand — showing it is a design opportunity, not a weakness.

---

## 6. Why there are recipes and not a blank canvas

Three reasons, all real, all usable as copy:

1. **A blank canvas has nothing to enter.** Every Verse ships real starter
   structure written at creation — actual rooms, actual channels, actual topics.
   It is inhabitable at second zero.
2. **Recognizable behavior is a feature.** A member walking into any Room Network
   already knows what a channel does. A page builder cannot make that promise.
3. **Bounded choice is what makes generation trustworthy.** Because the model
   picks from a closed, validated menu, every generated Verse is a *known-good*
   combination. A free canvas would make the same generation unsafe.

The trade, in one line: **fewer choices that all work, instead of more choices
that can break.**

---

## 7. The main user loops

### Loop A — a new creator *(the flagship story)*

```
Create → a form with FIVE fields:
           name · address · who can see it · up to 3 images · a description
       → generate:
           "Understanding what your Verse is for"
           "Selecting the right Verse recipe"
           "Fitting the right blocks together"
           "Applying the layout and finish"
           "Assembling your Verse"
       → a live Verse: structure, framing copy, setup tasks — and no content
       → the first-run checklist walks you through the first five moves
       → Command Panel · Design Studio · invite
```

**Design the "and no content" moment.** It is deliberate — the model never writes
anything that appears publicly under your name — but a creator who wasn't warned
reads "framed and empty" as "broken." The setup checklist exists to close that
gap. Showing it on the landing page pre-empts the single biggest first-run
confusion in the product.

### Loop B — a member

```
Main Feed → content from the Verses you're in, each rendered in its own idiom
          (a Reader work looks like a work, a Showcase piece like a gallery piece)
        → open it, or enter the Verse
        → your persona there is already waiting
```

### Loop C — discovery

```
Main → Verses → Verse Library (browse public Verses)
     → preview → join or request
   or → recommendations, each labelled with WHY:
        Taste · Similarity · Social · Momentum · Template
```

### Loop D — an owner returning

```
enter your Verse → Command Panel (the cockpit, and the only way out —
                   self-Verses seal browser Back on purpose)
                 → publish · design · members · resources · moderation ·
                   stats · setup
                 → Exit → back to Main
```

---

## 8. Customization — what's actually there

Three distinct layers. **Do not blur them.**

| Layer | What the user experiences | Depth |
|---|---|---|
| **Recipe** | *what kind of place this is* | chosen once, permanent |
| **Layout** | *how the place is arranged* | 3 per recipe, switchable, structurally different |
| **Preset + coordinates** | *how it looks* | 24 named presets; 12–14 typed design coordinates in a visual editor |

**The Design Studio** is a real, shipped, in-use visual editor: a design map, a
live preview stage of the actual recipe, an inspector of typed controls (15 kinds
— colors, paint surfaces, typography families and weights, spacing, radius,
shadow, ranges, enums, images), a preset browser, undo/redo, per-section reset, a
deviation count and an apply-review step.

**It is genuinely used: 33 of 54 live Verse configs carry real Studio overrides.**

Plus a builder-level design profile: 7 palettes, 6 surfaces, 4 densities, 4
typography families, 7 navigation skins, and more.

**And you cannot break it.** Every value is validated against the recipe's frozen
contract, with automatic contrast repair. That bound is the product, not a
limitation to apologize for.

**So: is Rora selling templating, structural variation, personal aesthetics, or
behavior variation? All four — and the landing page should show the *structural*
one first**, because it is the one no competitor has.

---

## 9. Discovery and social

- **Main's feed is scoped to belonging.** It aggregates from the Verses you're
  in. There is no global pool a stranger's post can enter.
- **It refuses to flatten.** Each recipe's content renders in its own idiom.
  Chat-shaped Verses are excluded from the feed entirely, by contract, because
  "Main must not pretend that every recipe is a scrolling content feed."
- **Recommendations are of spaces.** Weighted: taste 0.40, collaborative 0.18,
  social 0.12, activity 0.10, direct 0.08, quality 0.06, freshness 0.04, explore
  0.02. Dismissals hold 30 days.
- **And every signal is a switch the user owns**, enforced server-side:
  allow personalization · allow taste learning · allow co-occurrence learning ·
  recommendations on/off · explanations on/off · use taste · use similarity ·
  use friend signals · use momentum. **Explanations default to on.**
- **Social graph:** friends (not follows), memberships, personas, presence,
  blocks and restricts, DMs and groups, and a "Look Into" rail that reaches into
  your Verses' conversations from Main.
- **13 separate profile-field visibility controls**, including allow-lists.

---

## 10. Identity — the quiet differentiator

**One account. A different self in every place.**

Live: **113 personas across 33 people** — about 3.4 each.

Your Verse persona has its own display name, avatar, banner, bio and settings.
Your research-archive self and your friend-group self are genuinely different,
and neither leaks into the other. The **Overview** surface is a cockpit over them
— five visible slots plus an overflow drawer, each card carrying live activity and
message badges. A persona can be stood down and recovered.

This is a structural answer to context collapse — the defining discomfort of every
current social platform — and the landing page currently says nothing about it.

---

## 11. AI's role — read this carefully

**AI is how a Verse becomes cheap to start. It is not what Rora is.**

### What it does
Two to four calls at creation: classify which recipe you described; pick a
layout, preset, tone and palette **from closed menus**; write the *space's own*
tagline, description, identity framing and the **names** of its empty containers;
optionally add up to six bounded visual accents.

### What it structurally cannot do
- **It cannot name your Verse.** The field does not exist in the plan.
- **It cannot claim your address.** Same.
- **It cannot change who can see it.** Privacy has no representation in the plan
  at all — *"a description that says 'make this public' cannot make it public."*
- **It cannot write a single word of content.** The validator rejects works,
  posts, messages, entries, articles, essays, items, bodies, excerpts —
  **by name**, at any depth.

### And when it fails, it says so
No fallback to a generic Verse: *"a silently generic Verse is worse than an honest
error, because the person who asked for something specific would not know they
had been given something generic."* If the description is too thin or out of
scope, it says which, and keeps your text so you edit rather than retype.

### How much AI belongs on the landing page

**One moment, shown. Not a theme. Not a section heading.**

Reasons:
- Two of the three places Rora uses a model are completely invisible to users.
- The creation flow's own copy talks about the *Verse*, never the model.
- Every architectural decision in that path exists to make the model **smaller**.
- The product is still distinctive if a visitor never thinks about a model.
- Leading with AI drops Rora into the most crowded category available to it,
  while its real differentiator — the Verse as a unit — is one almost nobody
  else is claiming.

**Show:** a description going in, a world coming out.
**Don't show:** the mechanism, the provider, the word "AI" in a headline.

**The one AI claim worth making explicitly**, because it is architecturally true
and almost no one else can make it:

> *It furnishes the room. You bring the work. Nothing appears under your name
> that you didn't write.*

---

## 12. The Aesthetic Verse — Rora's own flagship space

The one Rora-made Verse that is live (three others are `coming_soon`). It is also
**the only genuinely full surface in the entire product** — use it for
screenshots.

- **3,260 images**, all licensed and attributed, 3,083 approved and feed-eligible
- **124 named aesthetics** — 101 curated + 23 discovered
- Every image and every aesthetic carries a **CLIP embedding**
- Surfaces: Feed · **Explore** (styles grid, similarity-filtered) · Post Focus
  (related by visual similarity) · Boards · **Tracker** · chats

**What makes it structurally interesting rather than decorative:** an aesthetic
here is a *named region of embedding space*. A background job clusters posts that
match **no existing name**, and asks a model to name the cluster from a
representative image — with the nearest existing aesthetics passed as *negative*
context ("it sits near these and is not any of them"). Stable clusters get
promoted into the permanent vocabulary.

**The vocabulary of taste grows from what people post, and new aesthetics get
named.** That is a genuine claim.

**The Tracker** reads your visual identity in two layers — a long-term **core**
and a short-term **lately** — with timelines, matches to like-minded people, and
an explicit *"still forming"* state when it doesn't yet know. It is the most
demo-able single feature in the product.

**Caveats for honesty:** it is `status: beta`, the corpus is seeded (Pexels) not
user-generated, and only one emergent aesthetic is currently active.

---

## 13. The strongest differentiators, ranked for a landing page

| # | Claim | Maturity | Why it lands |
|---|---|---|---|
| 1 | **The unit is a whole place, not a room in someone else's** | LIVE | Nobody else is claiming this. It is the whole product. |
| 2 | **Describe it, don't build it — and it arrives furnished** | LIVE | Removes the blank-canvas problem that kills every builder. |
| 3 | **The generator can't speak for you** | LIVE | The most defensible AI claim available in 2026. |
| 4 | **Real design control that can't break** | LIVE | 3 layouts × 24 presets × typed coordinates, in use on 33 live Verses. |
| 5 | **A different self in every place** | LIVE | A structural answer to context collapse. Currently unsaid. |
| 6 | **Recommendations of places, explainable, switch by switch** | LIVE | Rare, honest, and provable. |
| 7 | **An aesthetic vocabulary that grows and gets named** | LIVE (limited) | The single most demo-able idea. |
| 8 | **A platform honest about its own state** | LIVE | Its most distinctive *character* trait — see §15. |

---

## 14. What NOT to overclaim

Every line below is a claim the running product would fail.

| Do not say | Because |
|---|---|
| "847 members" / any member count | The four Rora Verses show **0**. There are **40 accounts** platform-wide. |
| "Join the waitlist for Verse creation" | **Creation is open** to anyone with an account. There is no gate. |
| Six Verse types / six archetypes | **Three** are creatable. Four were retired in August. |
| "Boards and collections", "Events" | Both belong to **retired** recipes. |
| "No algorithm" | There *is* a weighted recommender and visual-similarity ranking. Say *"no global feed deciding what goes viral — and you control every signal in what we do recommend."* |
| "You set the member roles" | Live roles are **owner and member**. `mod` has never been assigned. |
| "Privacy-first" | Say **"private by default"** (43 of 51 active Verses are invite-only) and **"you can see and switch off the personalization."** Both true, both narrower. |
| "End-to-end encrypted" | Nothing is. |
| "Available on the App Store" | Web only. (The waitlist app currently says this.) |
| "AI-powered platform" | Two of three model uses are invisible; the design exists to bound the model. |
| "A personalized Verse that learns about you" | **Does not exist.** "Self-Verse" is an internal term meaning *user-created Verse*. |
| Marketplace, payments, monetization | No payment system exists. Ads are marked `unavailable`. |
| Voice, video, message threads | Not implemented. |
| Anime / Car / Tech Verses | `coming_soon`. Don't show them. |

---

## 15. The character to design toward

**Warm-modern, not sci-fi.** There is no chrome-and-glow AI aesthetic anywhere in
the product. The preset names are Ivory Dossier, Ink Archive, Exhibition
Promenade, Vellum, Field Notes, Nocturne Gallery. Archival, editorial, gallery.

**Expressive on the surface, infrastructural underneath.** The frontend reads like
a design product; the backend reads like systems engineering with strong
opinions. Both are true and the tension *is* the brand: **a carefully built place
for expressive people.**

**Creator-first, but not creator-only.** One owner per Verse, and a real story for
the people who arrive.

**Personal and communal at once.** Mostly small, mostly private, connected by one
front door.

**Structured, and open about why.** Every customization surface is bounded, and
the product argues for the bound rather than hiding it.

**Honest to a fault — and this is the tonal key.** The product ships controls
labelled *"display-only / wiring pending"* rather than dead toggles. It returns
*"not enough signal"* rather than a fake trending list. It shows owners which of
its own subsystems are only partially built. Every recipe declares what it
refuses to do.

**So the landing page's voice should be specific, unhyped, and willing to say
what Rora doesn't do.** Confidence through precision, not through superlatives.
A page full of hedged marketing language would be off-brand for this product in a
way that is hard to recover from.

---

## 16. What must be understood first — the 10-second budget

Three ideas. No more.

1. **A Verse is a whole social space of your own** — its own address, look,
   structure, members and rules.
2. **You describe it in a sentence and it exists** — furnished, not blank.
3. **No two are alike** — because the *shape* differs, not just the theme.

---

## 17. What should be progressively revealed

```
FIRST SCREEN     the Verse, and three real ones side by side
                 ↓
FIRST SCROLL     the three kinds, by name — Room Network · Reader · Showcase Wall
                 ↓
SECOND SCROLL    how one starts: a description → a furnished world
                 ↓
THIRD            what you control: layouts, presets, the Studio, the Command Panel
                 ↓
FOURTH           how people find it: the Library, recommendations you can switch off
                 ↓
FIFTH            who you are in it: a persona per Verse
                 ↓
FOOTER / TRUST   it never writes for you · you own the settings · private by default
```

**AI enters at "how one starts", as the mechanism, and never as a heading.**

---

## 18. Show, don't explain

### The six strongest visuals — all real surfaces

1. **Three Verses in one row.** A Reader, a Showcase Wall and a Room Network are
   visually unmistakable from each other. This single triptych replaces the
   entire current "What's a Verse" section.
2. **The generate flow.** Description field → the five named stages → the
   finished Verse.
3. **The Design Studio.** Inspector on one side, live preview stage on the other.
4. **The Aesthetic Explore grid.** 3,083 real images — the only genuinely full
   surface in the product.
5. **The Overview persona cockpit.** Five slots, live badges.
6. **The Command Panel open over a running Verse.**

### The four strongest interactions — all backed by real mechanics

1. **Type a description, watch the recipe get chosen.** This is exactly what the
   product does. Even a canned client-side version is honest. It is the single
   best interaction Rora affords.
2. **A layout / preset switcher on a live-looking Verse.** 3 layouts × 6–10
   presets is a real, bounded, safe space to let a visitor play in.
3. **A "what this Verse type refuses to do" toggle.** Every recipe declares it.
   Showing what a product declines is unusual and reinforces the whole tone.
4. **A single design coordinate slider** on a mock contract — bounded control,
   demonstrated, without a page builder's promise.

---

## 19. Nine ways this page becomes homework again

1. **Defining "Verse" more than once.** The current page defines it five times
   before showing one. Define it once; then show four.
2. **A glossary before a picture.** If a visitor meets "archetype," "recipe" and
   "variant" before seeing a Verse, the page has failed.
3. **A comparison table above the fold.** The "Why Rora" table is good — it's a
   *second-scroll* asset.
4. **Explaining the manifest.** The current page contains: *"each Verse carries a
   manifest: a blueprint defining its surfaces, regions, blocks, behavior
   policies, support posture, and owner control surface."* True. Homework.
5. **Six abstract archetype cards.** Three named products beat six abstract
   families.
6. **Fabricated social proof.** "847 members" is falsifiable in one click and
   costs the page every other claim on it.
7. **A waitlist CTA for something that's open.** Nothing erodes trust faster.
8. **Leading with AI.** See §11.
9. **Thin real screenshots.** Only the Aesthetic Verse is genuinely populated.
   Use it, and mock the rest honestly rather than showing sparse live data.

---

## 20. Vocabulary — use, rename, or never say

| Term | Verdict | Notes |
|---|---|---|
| **Verse** | ✅ **use everywhere** | The one word worth teaching. |
| **Room Network / Reader / Showcase Wall** | ✅ **use by name** | These are the products. |
| **Main** | ✅ use lightly | It's in the URL and the nav. |
| **Design Studio** | ✅ show it | Real, shipped, in use. |
| **Verse Library** | ✅ fine | The browsable directory. |
| **Aesthetic / Aesthetic Verse** | ✅ if you feature it | Structurally real, not a theme. |
| **Command Panel** | ⚠️ show, don't name | Let the screenshot carry it. |
| **Subaccount** | ⚠️ rename | Say "your face there" / "a persona." "Subaccount" sounds diminished. |
| **Recipe** | ⚠️ concept yes, word no | Say "kind of Verse." |
| **Preset / layout** | ⚠️ fine in context | Not headline words. |
| **Archetype** | ❌ never | Internal; three of six are empty. |
| **Self-Verse** | ❌ **never** | Internal for *user-created Verse*. Reads as "a Verse about yourself." It isn't. |
| **Manifest, Shape Contract, Config Core, block, region** | ❌ never | Pure infrastructure. |
| **Observer, Intelligence Core, control plane** | ❌ never (one trust line at most) | |

---

## 21. Scale — how big this actually is

Give the design agent an accurate feel so the page doesn't oversell or undersell.

**Engineering depth — substantial:**
190 database tables · ~633,000 lines across backend and frontend · 15 backend
architecture domains · ~1,118 HTTP routes · ~65 renderable block types · 7 layout
engines · ~112 owner commands · a 32-screen admin portal · a provider-neutral
intelligence layer with a per-attempt cost ledger and **zero accounting gaps** · a
read-only platform observer with 935 runs · 8-topic SSE realtime · a media
gateway that never hands a browser a storage URL · a self-hosted database
reachable only over a private network.

**Usage depth — early:**
40 accounts · 68 Verses (64 user-made) · 56 recipe instances · 108 memberships ·
2 public Verses · 148 channels · 48 chat messages · 3,213 posts (3,143 of them
the seeded Aesthetic corpus).

**The gap is roughly two orders of magnitude, and that is the design problem.**
The page's job is to convert engineering depth into *felt credibility* — through
specificity, precision and real screenshots — without inventing usage.

**A useful reframe:** this is not a startup asking to be believed. It is a
finished machine waiting for people. Design it like something already built.

---

## 22. Fifteen facts worth keeping in front of you

1. Local `HEAD` and production are the **same commit**. Everything here is live.
2. **Three** creatable Verse types, not six.
3. **All nine layouts** are in real use.
4. **33 of 54** live Verses carry real Design Studio customization.
5. **43 of 51** active Verses are invite-only.
6. The model **cannot** name, address, unhide, or write in your Verse — by schema,
   not by policy.
7. A generated Verse arrives with **zero content**, on purpose.
8. Recommendations are of **spaces**, and every signal is a user switch.
9. **113 personas** across **33 people**.
10. The Aesthetic Verse holds **3,260 licensed images** and **124 named
    aesthetics**, all embedded.
11. New aesthetics are **discovered and named** from clusters that match nothing
    existing.
12. Realtime is **live in production** (verified in the deployed bundle).
13. The platform's automated observer is **read-only, three ways**, with a proof
    function and a test.
14. There is **no payment system**, and ads are marked unavailable.
15. Total spend on all model calls to date: **$2.24**.

---

**Full detail, evidence and file-level citations:**
[`rora-full-platform-truth-packet.md`](./rora-full-platform-truth-packet.md)
