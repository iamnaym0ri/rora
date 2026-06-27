# Reader (`editorial_journal.reader`) — Implementation Blueprint

**Recipe:** `editorial_journal.reader` · display name **Reader**
**Agent:** Claude Design
**Mode:** Recipe design blueprint (system + implementation contract) + standalone HTML design spec
**Scope:** A Verse-native publishing archive for essays, papers, PDFs, references, and author-backed writing — an overlay on the `editorial_journal` archetype. No new archetype, no new tables.
**Date:** 2026-06-26
**Status:** v1 — full recipe UI (desktop / tablet / mobile) + reused/new component map + data contract + QA.
**Companion design artifact:** `docs/design/reader/Reader Recipe Design Spec.html` (the authoritative UI source; this `.md` is the authoritative system + implementation contract).
**Grounded in:** `iamnaym0ri/rora@main` — `verseReaderBlock.jsx`, `feedBlock.jsx` / `postBlock.jsx`, `channelResourceShelf.jsx`, `ownerSetupBlock.jsx`, `verseIdentityBlock.jsx`, `commandPanelBlock.jsx`, `actionSheetBlock.jsx`, `blockPayload.js`.

> **Read order for implementers.** This `.md` is the contract. The `.html` spec is the visual truth. Build to both. Where they disagree, the `.html` wins on *look*, this `.md` wins on *behaviour, data, and sequencing*.

---

## 1. Executive Summary

Reader makes a Verse feel like a **durable reading room** rather than a social feed. It lets an owner build a polished publishing archive where written works, PDFs, papers, source links, and references live inside a clean, shareable Verse.

The design challenge is one line: **make an archive feel alive without making it noisy.** Reader answers that through *structure, typography, organisation, source-awareness, author identity, strong empty states, and shareability* — not through feature creep.

A visitor must instantly be able to answer six questions: *What is this archive about? Who keeps it? What should I read first? What topics does it cover? Where are the PDFs/files/sources? How do I share it?*

**Three structural moves define the recipe:**

1. **It is an overlay, not a new product.** Reader works are existing `rora_posts` on the Feed V2 substrate, projected through `metadata.reader`. The Reference Shelf is the existing Verse Resource Library (`verse.library`). Author identity is the existing subaccount profile. Setup, share, and command surfaces reuse existing systems. **No new archetype, works table, author table, topic table, or resource scope.**

2. **The archive is text-first and source-aware.** A `ReaderArchiveBlock` shell replaces the generic social feed UI with a masthead → topics → latest → featured → works → reference-shelf → curator → stats composition. Works read as archive entries, not social cards. Reader View reads like a paper.

3. **It feels intentional with one work in it.** Every surface has an owner empty state (with actions) and a calm visitor empty state. The recipe is "pre-furnished."

The success test (and the bar): *"I entered a quiet archive. I understand what this publication is. I know who keeps it. I can see what to read first, browse by topic, open the sources, and share a work. Even with little content, it feels intentional."*

---

## 2. System Map Constraints (hard requirements)

| # | Constraint | Implementation |
|---|---|---|
| 1 | Recipe is an **overlay on `editorial_journal`** | No new archetype. Reader is a presentation + capability layer. |
| 2 | **No new works table** for MVP | Reader works are `rora_posts` / Feed V2 items, filtered to `contentFamily = text_only`. |
| 3 | Reader metadata in **`metadata.reader`** | See §3. Visible fields exist only if create/update preserves them (§9.1). |
| 4 | Reference Shelf uses **`verse.library`** | Resource Core scope only — `scope_type = verse`, `scope_id = null`. |
| 5 | **No new resource scopes / routes** | No `article/<postId>`, `issue/<issueId>`, `reader/main`, `source/<sourceId>`. Reader View opens via existing `focusPostId`. |
| 6 | Reuse identity, share, setup | Subaccount profile = author. Existing share = `verse-post`. Existing setup-task system = owner checklist. |
| 7 | **Featured is metadata-backed** | `metadata.reader.featured = true`. No featured table. |
| 8 | **Don't render as the generic social feed** | A Reader-specific archive block/presentation is required. |
| 9 | No migrations unless absolutely necessary | Prefer projection over schema change. |

---

## 3. Reader Metadata Shape

The recommended per-work projection. The composer writes it; the archive and Reader View read it.

```js
metadata.reader = {
  kind: "work",          // marks the post as a Reader work
  title,                 // work title (also used by share)
  excerpt,               // abstract / summary — index + share + Reader View deck
  topic,                 // human label, e.g. "Essays"
  topicKey,              // slug, e.g. "essays" — used for grouping/filtering
  featured,              // boolean — front-page featured placement
  publishedAt,           // ISO date string
  resourceIds,           // string[] — verse.library resource ids attached to this work
  coverResourceId,       // optional cover resource id
  sourceLabel            // optional, e.g. "Working Paper No. 4", "Preprint"
}
```

**Grouping fallback:** if `topic`/`topicKey` are absent, group by hashtags. **Resource fallback:** if `resourceIds` is empty, Reader View shows a link to the general Reference Shelf instead of a per-work resource block.

---

## 4. Repo Context Audit — verified findings (this pass, `iamnaym0ri/rora@main`)

Confirmed facts. Build to these, not to assumptions.

1. **`verseReaderBlock.jsx` already exists and is the Reader View base.** It fetches `GET /verses/feed/item` with params `{ postId, verseType, verseId }`, reads `res.data.post`, and renders `post.title`, author (`author.displayName || name || username`), `createdAt`, media (`mediaUrls` / `media[].url` / `coverUrl`…), and body (splits `post.text|content|caption` on `/\n{2,}/` into `<p>`s). It emits `CLOSE_OVERLAY`. **It does *not* read `metadata.reader`.** → The `ReaderViewEnhancement` is precisely: read `post.metadata.reader` and render `topic`, deck/`excerpt`, `sourceLabel`, and resources from `resourceIds`. CSS hooks: `v-reader`, `v-reader-head`, `v-reader-article`, `v-reader-meta`, `v-reader-body`.

2. **`ownerSetupBlock.jsx` is the setup checklist substrate.** Tasks come from `rawPayload.verse.firstRunTasks` or `verseManifest.recipe.firstRunTasks`, each shaped `{ key, label, hint, intent, done }`. Done-state authority is `recipeState.setup_tasks` rows (`{ task_key, completed_at }`). On click it emits the task's own `intent` (if any) **and** `COMPLETE_SETUP_TASK` with `{ taskKey }`. It auto-dismisses at all-done, renders only for `currentUserRole === "owner"`. → Reader reuses it verbatim; only the `firstRunTasks` list is Reader-specific (§10).

3. **The block registry (`blockPayload.js`) already maps the reusable blocks:** `verseReader`, `ownerSetup`, `feed`, `posts`, `commandPanel`, `verseIdentity`, `actionSheet`, plus resource-shelf presentation in `channelResourceShelf.jsx` / `RecipeResourceMaterials.jsx`. → New Reader blocks are **additive entries** (`readerArchive`, etc.) behind the recipe; do not modify existing entries.

4. **The feed/resources data layers are live.** Works fetch through the existing verse feed route; resources through the Verse Resource Library route (`/verses/:id/resources?scope_type=verse`). No new endpoints are required for v1.

**Audit output required at Phase A kickoff:** confirm, against the live tree, (a) that post create/update preserves `metadata.reader` round-trip, (b) the exact resources route + response shape, and (c) whether `text_content` supports the longform body length you intend (drives Mode A vs Mode B, §9.2).

---

## 5. Visual Design Direction — "Ink Archive"

Reader has a distinct visual identity that is continuous with Rora but unmistakably editorial.

- **Canvas:** warm near-black (`#0a0908`) — never flat `#000` everywhere. Paper-like graphite panels (`#100e0c` / `#16130f`). Thin dividers, subtle borders, generous spacing, minimal motion.
- **Recipe accent (signature):** a single restrained **brass** `#c2a35e` — recipe label, active topic, featured marker, primary action. Distinct from owner-gold and the social/grunge accents.
- **Functional, all muted:** sage `#7bb089` (public/included), slate `#8aa4c8` (links/platform), warn `#caa14e`, danger `#cc7a72`. **Owner controls** retain Rora gold `#f1b842`.
- **Type roles:**
  - *Cormorant Garamond italic* — archive/work titles, mastheads, decks (display).
  - *Spectral* (new reading serif) — body reading text and abstracts. The one new font role, justified by text-first readability.
  - *Inter* — metadata, navigation, controls.
  - *JetBrains Mono* — labels, kickers, topics, dates-as-labels, status.
  - *Pacifico* — Rora wordmark only (continuity).
- **Reading mode:** Reader View offers **Ink** (default dark) and **Paper** (Ivory Dossier — `#efe9dc` surface, dark ink) — proving the readability commitment across both Rora dark and a near-paper surface.
- **Avoid:** bright neon accents, busy gradients, glassy surfaces, large hero images, social engagement clutter, gamified counters, animation.

Palette names in play: **Ink Archive** (default), **Ivory Dossier** (paper mode). Graphite Journal / Midnight Paper are reserved as future skins.

---

## 6. Recipe Surfaces, IA & Navigation

All surfaces live inside one cohesive `readerArchive` shell — not many disconnected routes.

**Surfaces:** Archive Home · Works Index · Reader View · Topic browsing · Reference Shelf · Author/Curator strip · Owner Setup · Empty states · Work Composer.

**Navigation (minimal):** `Archive · Works · References · About`. Topic browsing lives inside Archive/Works. **Never add** Chat, Rooms, Boards, Discovery, or Gathering. If global nav forces platform items, Reader visually down-ranks anything unrelated to publishing.

**Mobile nav:** the same four destinations as a quiet bottom tab bar; topic chips become a horizontally scrollable row.

---

## 7. Surface-by-Surface Requirements

### 7.1 Archive Home (landing)
Composition (top → bottom; rail on desktop): **Owner setup** (owner only, until complete) · **Masthead** · **Topic chips** · **Latest work** (front-page editorial placement) · **Featured** (1–3, metadata-backed, degrades to owner prompt) · **Works** preview · and a sticky rail of **Curator strip · Stats · Reference Shelf preview**.

- **Masthead:** recipe label ("Reader Archive"), title (Cormorant), one-line description, calm stat line — *Curated by [name] · N works · N topics · Updated [date]*. Official, calm, not corporate, not social-loud.
- **Latest work card:** title, excerpt, topic, author, date, reading time, resource indicator, Read action. Front-page placement, not a social post.
- **Featured:** 1–3 selected works; owner-empty → "Feature an important work"; visitor-empty → hide / show Latest.
- **Topic chips:** filter/group, active state, counts, empty-topic + owner "add first work to topic."
- **Stats:** works · topics · references · updated. Small, textual, calm. No gamification.

### 7.2 Works Index (durable browsing)
Works as archive entries, not social cards. Each row: title · excerpt · topic · author · date · resource indicator · visibility (owner) · open · share. Text-first, clear hierarchy, easy scanning, strong empties, topic filtering, mobile single-column. **Avoid** like/comment/repost emphasis, large media thumbnails, masonry, trend badges, engagement counters.

### 7.3 Reader View (focused work)
Reads like a paper inside the Verse. Elements: title · optional deck/subtitle · topic · author block · date · abstract/excerpt · body · related resources/files/links · source label · share · back. Typography: comfortable line length (≤ ~720px column), strong title hierarchy, readable body (Spectral, ≥ 17px mobile), generous spacing, no cramped mobile margins, no over-decorated chrome. Desktop = centered column (optional slim resource list below, not a competing rail). Mobile = single column, metadata above body, resources below. **Compatible with `focusPostId`** opening from share routes.

### 7.4 Reference Shelf
Verse Resource Library via `scope_type = verse`, `scope_id = null`. Resource types: `link · text · file · image · pdf` (Reader emphasises pdf/file/link/text). Visual filters only: **All · PDFs & Files · Source Links · Notes** — no new backend categories. Each row: title · type icon · visibility · short description · open/download · owner controls. **Resources are supporting materials, not the primary content feed.** Primary works remain posts.

### 7.5 Author / Curator strip
From subaccount/profile data. Masthead/curator card, not a social profile: display name · avatar/mark · short bio · links · work count. Owner: edit profile / complete bio / add links. **Avoid** followers/following emphasis, social badges, DM-first actions.

### 7.6 Owner Setup
Reuses `ownerSetupBlock`. Compact, owner/admin-only, dismissible, not louder than the archive. Tasks in §10.

### 7.7 Work Composer
Hierarchy: **Title → Excerpt/Abstract → Body → Topic → Visibility → Source label → References → Publish**. Not a status box. Forces `contentFamily: text_only`; normalises topic to hashtags + metadata; validates `resourceIds` belong to the same verse. Two body modes (§9.2). Label: "Publish work."

---

## 8. Component Inventory

### 8.1 Reused (already in the repo)
| Component / system | Role in Reader |
|---|---|
| `verseReaderBlock.jsx` | Reader View base — enhance to read `metadata.reader`. |
| `feedBlock.jsx` / `postBlock.jsx` | Works data layer — fetch/cursor; filter `text_only`. |
| `channelResourceShelf.jsx` / `RecipeResourceMaterials.jsx` | Resource Library presentation pattern → Reference Shelf. |
| `ownerSetupBlock.jsx` | Owner checklist — supply Reader `firstRunTasks`. |
| `verseIdentityBlock.jsx` | Verse header / identity primitives. |
| `commandPanelBlock.jsx` | Owner command provider shell — add Reader command set. |
| `actionSheetBlock.jsx` | Share controls + sheets (share archive / share work). |
| subaccount profile data | Author / curator identity — no new author table. |
| Resource add/upload commands | Add PDF / link / file / note via existing Resource provider. |

### 8.2 New or heavily adapted (presentation + projection only)
| Component | Role |
|---|---|
| `ReaderArchiveBlock` | The archive shell — masthead, latest, featured, topics, works, shelf preview, stats, setup. |
| `ReaderWorkCard` | Quiet article/archive card — `latest`, `index-row`, `featured` variants. |
| `ReaderMasthead` | Publication identity header. |
| `ReaderTopicChips` | Topic filter/grouping with counts + active state. |
| `ReaderReferenceShelf` | Reader-specific resource presentation (All / Files / Links / Notes). |
| `ReaderAuthorProfileStrip` | Curator card from subaccount data. |
| `ReaderWorkComposer` | Publishing UI (or adapter over existing composer). |
| `ReaderViewEnhancement` | `verseReaderBlock` reading `metadata.reader`. |
| `ReaderFeaturedWorksSection` | Metadata-backed featured + graceful empty. |
| `ReaderEmptyStates` | Owner + visitor empties for home / works / topic / shelf. |

Register new blocks as **additive** entries in `blockPayload.js` behind the Reader recipe; do not change existing entries.

---

## 9. Data / API Mapping & Backend-Aware Design

Existing contracts only. No new endpoints for v1.

| Endpoint / system | Feeds | Rule |
|---|---|---|
| `GET /verses/feed` | works list | Filter `contentFamily = text_only`; read `metadata.reader`; group by `topic`/`topicKey` or hashtags. |
| `GET /verses/feed/item` | Reader View | Requires metadata included; render `metadata.reader.*` + body; fetch referenced resources by `resourceIds`. |
| `GET /verses/:id/resources?scope_type=verse` | Reference Shelf | `scope_id = null`. Visual filters only. |
| `POST /verses/.../posts/create` · `/update` | Composer | Send `metadata.reader`; force `text_only`; normalise topic → hashtags + metadata; validate `resourceIds` same-verse. |
| `GET /verses/:id/recipeState` | owner setup | `setup_tasks` rows drive done-state. |
| `POST /verses/:id/setupTasks/:taskKey/done` | setup task | Reader task keys (§10). |
| share system (`verse-post`) | share archive / work | Work share uses `metadata.reader.title` + `excerpt`. Destination unchanged. |

### 9.1 Metadata preservation (risk)
Reader depends on `metadata.reader` surviving create/update round-trips. **Surface a visible metadata field only if the backend preserves it.** Confirm at audit. If a field is not yet preserved, hide its UI rather than faking it.

### 9.2 Longform body — two modes (don't block MVP)
- **Mode A:** body stored directly as post `text_content`.
- **Mode B:** excerpt/summary in the post; full paper/PDF stored as a resource via `resourceIds`. Reader View renders the excerpt + the attached PDF.

The composer is designed to work either way. **Do not** design PDF annotation or rich document editing.

### 9.3 Per-work resources
Represented through `metadata.reader.resourceIds`. No new resource scopes. If absent, Reader View falls back to the general Reference Shelf.

### 9.4 Featured works
`metadata.reader.featured = true`. No featured table. Empty featured degrades gracefully (owner prompt / hide).

---

## 10. Owner Setup Tasks

Supplied as `firstRunTasks` to the reused `ownerSetupBlock`. Each `{ key, label, hint, intent }`; done-state via `recipeState.setup_tasks`.

| Task key | Action / intent |
|---|---|
| `add-archive-description` | open archive/profile settings |
| `complete-author-bio` | open profile editor |
| `choose-topics` | open topic preset/config |
| `publish-first-work` | open Reader work composer |
| `add-first-reference` | open Resource add flow |
| `feature-work` | open work picker / feature action |
| `share-reader` | open share flow |

If a task can't be wired yet, render it as a passive checklist item — never fake functionality.

---

## 11. Command Panel & Share

**Reader command provider (no chat-first actions):** New work · Manage topics · Feature work · Edit author profile · Open references · Share archive. Existing resource commands stay under the Resource provider (Add link / Add text / Upload file/PDF / Import resource pack).

**Share:** entire Reader Verse and individual work, both via the existing `verse-post` route. Work share pulls `metadata.reader.title` + `excerpt`. Subtle but accessible: *Share archive · Share work · Copy link*.

---

## 12. Responsive / Mobile

Mobile is first-class. **Desktop:** main column + sticky rail (curator · stats · shelf). **Tablet:** rail collapses under works; two-column featured. **Phone:** single column — masthead → scrollable topic chips → latest → works list → reference shelf → about — with a quiet bottom tab bar. Reader View on phone: comfortable typography, metadata above body, resources below, subtle sticky back/share only. **No horizontal overflow, no compressed cards, no desktop-only side rails. Tap targets ≥ 44px.**

---

## 13. Accessibility / Readability

Text-first → readability is not optional. Strong contrast (AA on the dark canvas; verify brass/slate on panels), readable sizes (body ≥ 17px mobile), clear focus rings, semantic headings, visible link states, large tap targets, no tiny unreadable metadata. Selection and status are **never color-only** (icon + label + ring). Respect `prefers-reduced-motion` (render content, not pre-animation hidden states). Body reading must be pleasant for long sessions.

---

## 14. States To Design (all covered in the HTML spec)

1. New empty Verse · owner · 2. New empty Verse · visitor · 3. One work + one reference · 4. Multiple topics · 5. Featured works · 6. Empty topic · 7. Empty reference shelf · 8. Reader View · no resources · 9. Reader View · attached PDF/link · 10. Member-only resource visibility · 11. Archived/removed resource hidden · 12. Mobile archive home · 13. Mobile Reader View · 14. Share / `focusPostId` landing.

---

## 15. Empty-State Copy (canonical)

**Empty Archive Home — owner:** *"This Reader Verse is ready for its first work. Add an essay, paper, PDF, or reference to begin building the archive."* Actions: Publish first work · Add reference · Edit archive profile.
**— visitor:** *"This archive has not published its first work yet."*

**Empty Works — owner:** *"No works have been published yet. Start with an essay, paper entry, research note, or PDF-backed archive record."* Actions: Publish first work · Add PDF reference.

**Empty Topic — owner:** *"No works filed here yet. Use this topic for related papers, notes, essays, or references."* Action: Add work to this topic. **— visitor:** *"No public works are filed under this topic yet."*

**Empty Reference Shelf — owner:** *"No references yet. Add PDFs, links, source files, or notes that support this archive."* Actions: Add PDF · Add link · Add text note. **— visitor:** *"No public references have been added yet."*

---

## 16. Implementation Order

1. Add the Reader recipe to the catalog/presentation.
2. Emit the `readerArchive` feature from the compiler.
3. Build `ReaderArchiveBlock` using the existing feed + resources.
4. Add the Reader metadata-preserving work adapter (composer write path).
5. Enhance `verseReaderBlock` for `metadata.reader`.
6. Add the Reference Shelf presentation over `verse.library`.
7. Add setup tasks + the Reader command provider.
8. Polish share metadata.
9. Verify desktop / tablet / mobile.

---

## 17. Anti-Bloat Rules

**Do not design or require:** issue lifecycle · peer review · comments-as-primary · chat rooms · boards · discovery rail · citation graph · DOI · advanced search · annotation system · new resource scopes · new works/author/topic tables · ranking/trending. Reader is deep through *structure, typography, organisation, source support, author identity, empty states, shareability, clarity* — not features.

---

## 18. Definition of Done / QA Checklist

**Design is complete only if it defines** (all present here + in the HTML spec): Archive Home · Works Index · Reader View · Reference Shelf · Author/Profile strip · Topic chips · Owner setup · Empty states · Work composer · Mobile versions · Reused components · New components · Required data fields · Interaction flows · Implementation blueprint · QA checklist.

**QA (GREEN):**
- [ ] Archive feels intentional with a single work.
- [ ] Reader View opens from `focusPostId` (share landing).
- [ ] `metadata.reader` survives create/update.
- [ ] No social-feed UI reused unchanged.
- [ ] PDFs / links / files / notes filter correctly in the shelf.
- [ ] Owner empties show actions; visitor empties stay calm.
- [ ] No horizontal overflow on phone; tap targets ≥ 44px; AA contrast.
- [ ] No new tables, scopes, or routes introduced.
- [ ] Share archive **and** share work both work via `verse-post`.
- [ ] Member-only / removed resources hide correctly per viewer.
- [ ] Reader command provider exposes no chat-first actions.
- [ ] `metadata.reader.featured` drives featured; empty featured degrades.

---

## 19. Risks & Deferrals

**Risks:** metadata round-trip not preserved (gate visible fields on it); longform `text_content` length limits (fall back to Mode B); resource visibility leakage across viewers (enforce per-viewer filtering); accidental social-feed reuse (the archive block is mandatory).

**Deferred (out of v1):** longform rich editing, PDF annotation, advanced search, citation graph, peer review, comments, new skins beyond Ink/Paper. Future placeholders must not distract from the core archive.

*End of blueprint. This document is the system + implementation contract; `Reader Recipe Design Spec.html` is the authoritative visual source. Build to both.*
