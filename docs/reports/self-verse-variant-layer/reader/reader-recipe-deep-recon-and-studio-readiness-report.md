# Reader Recipe — Deep Recon, Logic Audit, UI/UX Tightening Map, and Design Studio Readiness

**Execution key:** `reader_recipe_full_system_recon_and_studio_readiness`
**Brief:** `docs/parking3.md`
**Executor:** Claude Code (Opus 5)
**Mode:** read-only investigation with evidence. **No production code was modified.**
**Date:** 2026-08-04

---

## 1. Executive verdict and readiness grade

**Grade: AMBER — structurally sound, visually strong, logically incomplete.**

Reader is the most visually coherent recipe in the fleet and its data contract is
genuinely good: one DB-free metadata module, a server-side manifest guard that
cannot be spoofed by a client, no new tables, no new scopes, and 151/151 backend
contract assertions green. The "Ink Archive" identity holds at every viewport
from 320 to 200% zoom with **zero horizontal overflow** on 30 of 30 real
measurements. **A redesign is not justified.**

What is *not* true is that Reader can do what its interface claims. The audit
found **one confirmed privacy defect, one confirmed destructive-write defect,
four advertised-but-unreachable capabilities, and a setup checklist that is
cosmetic rather than derived**. Three of the seven first-run tasks lead to
surfaces where the task cannot actually be completed at all, because Reader
(and the whole Verse runtime) ships no way to edit the archive description or an
author bio after creation.

Design Studio readiness is **0%** — Reader has no Shape Contract, no registry
entry, no previews, no controls, no token projection, and no bound instance. It
also has a live-but-fake design surface: of the eight `allowedDesignControls`
the manifest advertises, **seven are no-ops**, because `verse-reader.css`
deliberately pins the canvas and typography and reads only `--rora-accent`.

Production exposure is small and containable: **3 active Reader verses (183,
189, 190), all `invite_only`, 3 works total, all `public`, all created before
the destructive path could fire.** No live data has been damaged and no private
work is currently exposed.

**Answer to the owner's four questions**

| Question | Answer |
|---|---|
| What can Reader do today, end to end? | Publish a text-first work, file it under a free-text topic, attach verse-library references, read it in two reading modes, browse by topic, and share a public work. §7 |
| What is complete / partial / broken / absent? | 11 complete, 6 partial, 5 broken, 4 absent-by-design. §7 |
| How much tightening does it need? | **Two passes.** One bounded canonical-closure pass (logic + polish, no redesign), one contract+Studio pass. Fleet binding folds into pass 2 — only 3 instances exist. §26 |
| What Studio work is required? | 6 surfaces, 13 coordinates, 0 new control kinds, 6 preview modules, 6 presets, 1 contract, 1 token projection. §21–24 |

---

## 2. Baseline, worktree ownership, and live-data statement

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD at start | `3c426b5b` "binded verses" |
| Dirty at start | `docs/parking3.md` (the brief itself — **owner's**, untouched by me) |
| Files I created | `docs/reports/self-verse-variant-layer/reader/**` (this report + evidence), `rora-frontend/tests/visual/reader-deep-recon.spec.ts`, `rora-frontend/tests/visual/reader-deep-recon-b.spec.ts` |
| Files I created and removed | `backend-logic/scripts/__tmp_readerReconProbe.mjs` (temporary read-only DB probe — **deleted**, per §6 of the brief) |
| Production writes | **None.** Every DB statement was a `SELECT` or `pg_get_functiondef`. No INSERT/UPDATE/DELETE/DDL. |
| Live content touched | **None.** No work created, edited, published, featured, archived or deleted. No author data, topic, reference, Resource or setup row modified. |
| Commits / pushes / deploys | **None.** |

**Note on the two recon spec files.** The brief allows only "the recon report and
clearly fixture-only evidence" as durable changes. The two specs are the
*generators* of that evidence; deleting them would make every measurement in this
report unreproducible. They are additive, test-only, fixture-only, touch no
production module, and are not wired into any suite entry point. **Owner decision:
keep them as the Reader evidence harness, or delete them — either is safe.** They
are not required by anything.

I also ran the pre-existing `phase10b-evidence.spec.ts` (see §25); it wrote
screenshots into `docs/self-verse-rebuild/phase-1{0,1}/screenshots/`. Those were
incidental side-effects of running someone else's suite and **have been removed**
with `git clean`.

---

## 3. Sources read and evidence methodology

### 3.1 Program authority
`AGENTS.md`; `docs/blueprint.md`; `docs/variant-layer-docs/variantContext.md`;
`docs/variant-layer/DECISIONS.md`; the Phase 0–3 Variant Layer reports and
Phase 3 closure/correction chain establishing Config Core resolver truth.

### 3.2 Reader history (found by repository search, not by assumed filename)
- `docs/recipes/reader/reports/phase0_preflight_audit.md`
- `docs/recipes/reader/reports/phase1_backend_data_contract_report.md`
- `docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md`
- `docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md`
- `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md`
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md`
- `docs/reports/self-verse-recipe-construction/editorial-reader-system-map-report-2026-06-26.md`

**Superseded claims corrected by this audit:**

| Prior claim | Source | Current truth |
|---|---|---|
| "Featured toggle: owner-only low-risk update, live-proven" | phase4 §Featured toggle | The toggle is **not low-risk**. It sends no caption/visibility/media, and `update_verse_post` replaces `text_content` and coalesces `visibility` to `"public"`. See F-01/F-02. The Phase-1 live proof sent `p_caption:""` and `p_visibility:"public"` explicitly, so it never exercised the omission. |
| "11. Featured behavior works/honestly deferred — passed" | phase4 §Acceptance | Passes only for the post's own author. `update_verse_post` gates on `user_id = p_user_id`; a co-host/mod who sees the ☆ gets a 400. |
| Reader "reuses existing Feed/content and verse.library foundations rather than owning speculative works/topic tables" | phase1 §15 | **Confirmed correct.** No Reader table exists. Verified against live `information_schema`. |

### 3.3 Modern reference infrastructure (read as reference only, nothing copied)
Shape Contract schema/loader/canonicalize/hash/registry; presentation capability
+ value + paint + colorRepair authority; control and preview registries;
Design Studio eligibility/bootstrap/target authority/dry-run/Apply;
Config Core persistence and runtime projection; binding lifecycle + default
binding policy; `productionContractRegistry.js`; the DS-R5 freeze report and the
2026-08-03 creative-freedom report.

### 3.4 Complete Reader source
Every file below was read in full:

| Layer | File |
|---|---|
| Backend contract | `backend-logic/verseArch/recipes/readerMetadata.js` |
| Backend service | `backend-logic/verseArch/verseService.js` (Reader guard, feed enrichment, create/update paths, feed + feed-item handlers, private-access filter) |
| Backend substrate | `backend-logic/verseArch/shared/verseContentSubstrate.js`, `backend-logic/shared/sharedModels.js` |
| Share | `backend-logic/shareArch/shareService.js`, `shareModel.js` |
| Compiler / catalog | `templateCompiler/compiler.cjs`, `diversityCatalog.cjs`, `builderCatalog.cjs` |
| Resource pack | `resourcePacks/resourcePackRegistry.js` |
| Frontend runtime | `readerArchiveBlock.jsx`, `reader/ReaderView.jsx`, `reader/ReaderComposer.jsx`, `reader/ReaderReferenceShelf.jsx`, `reader/readerWork.js`, `verseReaderBlock.jsx` |
| Frontend styles | `verse-reader.css` |
| Command bridge | `commands/providers/readerCommands.js`, `commands/commandRegistry.js`, `commands/commandGroups.js`, `verseNav.jsx` (READER_RUNTIME_ACTION, COMPLETE_SETUP_TASK, design intents) |
| Shell | `Verse.jsx`, `blocks/blockPayload.js` |
| Tests | `readerMetadataContract.mjs`, `readerCatalogCompilerContract.mjs`, `readerWorkAdapterContract.mjs`, `tests/visual/reader-phase5.spec.ts` |

### 3.5 Live production inspection (read-only)
A temporary `pg` probe read: `verse_recipe_instances`, `verses.compiled_payload`,
`rora_posts` (shape columns only — never body text), `verse_resources` counts,
`verse_setup_tasks`, and `pg_get_functiondef` for `update_verse_post` and
`all_verse_posts_with_users_and_likes_v2`. The probe was deleted before
completion.

### 3.6 Browser evidence
51 fixture-only frames + 2 machine-readable measurement files under
`reader-deep-recon-evidence/`. See that folder's `INDEX.md`.

---

## 4. Recipe identity and lifecycle truth

| Field | Value | Source |
|---|---|---|
| Archetype | `editorial_journal` | `diversityCatalog.cjs:1175` |
| Recipe key | `reader` | `readerMetadata.js:23` |
| Recipe version | `1` | all live instances |
| Renderer block | `readerArchive` → `ReaderArchiveBlock` | `blockPayload.js:152` |
| Default surface | `feed` (route `/verse/:slug` → `/verse/:slug/feed`) | `defaultSurfaceKey: 'feed'` |
| Surface label | `Archive` | `defaultSurfaceLabel` |
| Region policy | `one_region`, single `center` region, role `reader` | `diversityCatalog.cjs` |
| Full-bleed | Yes — `SELF_VERSE_BLEED_BLOCKS` includes `readerArchive` | `Verse.jsx:66` |
| Modes | `archive` only | 1 mode |
| Variants | `research_archive` (default), `independent_journal`, `project_archive` | 3 |
| Starters | same three keys | 3 |
| First-run tasks | 7, identical across all three starters | `setupChecklist` + `starters[*].firstRunTasks` |
| Resource pack | `reader-reference-starter-kit@1.0.0`, 4 owner-only text items into `verse.library` | `resourcePackRegistry.js:313` |
| Command capabilities | rooms/channels/chat/gathering/discovery **off**; navigation/resources/recipe/owner/moderation/support/stats/design/setup/verse/diagnostics **on** | `commandPanelCapabilities` |

### 4.1 Live fleet

| verse | slug | visibility | status | manifest recipe | works | reader works | resources |
|---|---|---|---|---|---|---|---|
| 183 | `myarchive` | invite_only | active | `reader` | 3 | 3 | 2 |
| 189 | `ggg` | invite_only | active | `reader` | 0 | 0 | 0 |
| 190 | `arch` | invite_only | active | `reader` | 0 | 0 | 0 |
| 208 | `gatepcert33020743` | invite_only | **archived** | **`showcase_wall`** | 0 | 0 | 0 |

**Recipe-instance drift found.** Instance `571907c4…` on verse 208 carries
`recipe_key='reader'` while the compiled manifest declares `showcase_wall`. The
verse is archived, so the drift is inert and the server guard
(`isReaderVerseContext` reads the *manifest*, never the instance row) means it
can never behave as a Reader. It must nonetheless be excluded from any future
Reader fleet-binding classification, because binding reads
`verse_recipe_instances`, not the manifest. **(OBS-01)**

### 4.2 Existing design/config fields — and which are no-ops

`allowedDesignControls` advertises eight controls. `verse-reader.css` pins the
canvas and typography by design ("Ink Archive is the Reader recipe's FIXED
signature surface", `verse-reader.css:42–51`) and consumes exactly one manifest
token: `--rora-accent`.

| Control | Advertised | Reaches the Reader surface? |
|---|---|---|
| `accent` (hex) | yes | **YES** — `--rd-brass: var(--rora-accent, #c2a35e)` |
| `palette` (`none_black`/`mono`/`ember`) | yes | **NO-OP** |
| `surface` (`dark`/`midnight`/`slate`) | yes | **NO-OP** — `--rd-bg` is the literal `#0a0908` |
| `density` | yes | **NO-OP** |
| `typography` (`inter`/`serif`/`system`) | yes | **NO-OP** — `--rd-serif/--rd-italic/--rd-mono` are literals |
| `navigationSkin` (`lobby` only) | yes | **NO-OP** (and single-valued) |
| `emptyState` (`minimal` only) | yes | **NO-OP** (and single-valued) |
| `banner` (url) | yes | **NO-OP** — `--rora-banner-url` is never read by `.rd` |

Verified against live compiled payloads: verse 183 resolves
`bgBase: "#080911"` and `fontBody: "Inter…"`, verse 189 resolves
`bgBase: "#0c0d11"` and `fontBody: "Source Serif Pro…"` — **and the Reader
renders identically warm-black/Cormorant in both.** Seven of eight owner design
controls are decorative. **(F-08)**

### 4.3 Shape Contract / registry / binding status

`PRODUCTION_SHAPE_CONTRACT_REGISTRY` registers exactly two contracts, both
Channel Hub (`channelHubContractInput()`, `channelHubContractV2Input()`).
No Reader contract, no Reader preview loader, no Reader control, no Reader
preset, no Reader token projection. All three active Reader instances have
`runtime_flags = {}` — **no `designStudio` descriptor, so no Reader Verse can
open the Studio.** This is correct and safe; it is simply not started.

### 4.4 Dead compiler branch

`compiler.cjs:682` builds an `ownerSetupFeature` for Reader that is **never
inserted into any route** (the Reader `feedRoute` at line 968 emits only
`readerArchiveFeature`). Harmless — the archive owns its own setup strip — but it
is dead code that will mislead the next reader of the compiler. **(OBS-02)**

---

## 5. Complete surface / component topology

```
/verse/:slug/feed
└── Verse.jsx  (blockMode=self_verse, data-region-policy="one_region")
    └── [SELF_VERSE_BLEED_BLOCKS: chrome=none, pad=none]
        └── ReaderArchiveBlock  <section class="rd" data-recipe="reader">
            ├── .rd-chrome                      ← sticky top chrome (owns its own nav)
            │   ├── mark + archive name
            │   ├── nav[aria-label="Reader sections"]  Archive | References | About
            │   ├── "New work" (canManage)
            │   └── share icon button
            └── .rd-scroll > .rd-page   (max-width 1240px)
                ├── view="archive" ─┬ section="home"
                │                   │   ├── .rd-mast          masthead + counts
                │                   │   ├── .rd-setup         owner setup strip (7 tasks)
                │                   │   └── .rd-grid (1fr / 300px)
                │                   │       ├── .rd-main
                │                   │       │   ├── .rd-topics   topic chips (role=tablist)
                │                   │       │   ├── .rd-latest   latest work card
                │                   │       │   ├── .rd-feat     featured cards (≤6)
                │                   │       │   └── works index  .rd-work rows
                │                   │       └── .rd-rail
                │                   │           ├── .rd-author     curator strip
                │                   │           ├── ReferenceRailPreview (≤4)
                │                   │           └── .rd-stats      4 counters
                │                   │   └── (empty variant) .rd-empty-hero + .rd-guide
                │                   ├ section="references"
                │                   │   └── ReaderReferenceShelf (4 filter tabs + rows)
                │                   └ section="about"
                │                       ├── .rd-mast + .rd-setup
                │                       ├── .rd-author (same strip)
                │                       ├── .rd-stats
                │                       └── .rd-warn  owner notice
                ├── view="reader"   → ReaderView (.rd-readerview[.paper])
                └── view="compose"  → ReaderComposer (.rd-compose)
            ├── .rd-toast          transient confirmations
            └── .rd-note-scrim     text-note overlay

Secondary entry (NOT the archive):
  OPEN_VERSE_READER intent → VerseReaderBlock
    ├── Reader work  → ReaderView inside .rd[data-reader-modal] (no Ink/Paper toggle)
    └── other post   → legacy .v-reader generic article
```

**Cross-block consumers of Reader code found outside the Reader directory:**
`Verse.jsx` (bleed set), `verseNav.jsx` (READER_RUNTIME_ACTION bridge, focus
suppression at line 5158), `blockPayload.js`, `readerCommands.js`,
`verseBuilderCatalog.js`, `verseService.js`, `shareService.js`,
`resourcePackRegistry.js`, `controlTaxonomy.js`, `verseInstanceRef.js`.

---

## 6. Data / storage / serializer ownership map

**No Reader table exists.** Confirmed against live `information_schema`: the only
setup/recipe/presentation tables in `public` are `verse_recipe_instances` and
`verse_setup_tasks`.

| Reader concept | Canonical storage | Writer | Reader | Lifecycle |
|---|---|---|---|---|
| Archive identity (name) | `verses.compiled_payload.manifest…name` ← `builder_config.name` (≤40 ch) | **VerseCreatorFlow only** | `ui.title` | **Immutable after creation** — no editor exists |
| Archive description | `builder_config.tagline`/`description` (≤100 ch) | **VerseCreatorFlow only** | `ui.subtitle` | **Immutable after creation** |
| Work (publication) | `rora_posts` row, `scope='verse'`, `verse_id=<id>` | `createAestheticPost` | feed pool RPC + enrichment | create only; no delete/archive UI |
| Work title/excerpt/topic/featured/publishedAt/sourceLabel | `rora_posts.metadata.reader.*` | `normalizeReaderMetadata` | `projectReaderMetadata` | merge-on-update |
| Work body ("body-lite", ≤2000) | `rora_posts.text_content` | `p_caption` | `readerWork.bodyText()` | **destructively replaced on every update** |
| Publication state | *none* | — | — | **Absent** — a Reader work is published the instant it is created |
| Drafts | *none* | — | — | **Absent** |
| Topics | free text inside `metadata.reader.topic` + derived `topicKey`; presets from `starterStructure.readerTopics` | composer text field | `buildTopicFacets` | no topic entity, no rename, no delete |
| Featured / order | `metadata.reader.featured` boolean; order = `publishedAt` desc | ☆ toggle, composer | `featuredWorks()` | no explicit ordering |
| Author / curator | derived from the latest work's `post.author` (subaccount profile) | Verse profile authority | `curator` memo | Reader owns nothing |
| Author bio | **does not exist** — `.rd-author .bio` renders `archiveDesc` | — | — | **Absent** |
| References | `verse_resources`, `scope_type='verse'`, `scope_id=null` (Resource Core) | Command Panel Resources section | `createVerseResourcesClient.listResources` | Resource Core owns lifecycle |
| Per-work attachments | `metadata.reader.resourceIds[]` (≤50) + `coverResourceId` | composer checkboxes | `attachedResources` filter | same-verse validated, fail-closed |
| Reading progress / saved | *none* | — | — | **Absent by design** |
| Setup completion | `verse_setup_tasks(verse_id, user_id, task_key, completed_at)` | `POST /verses/:id/setupTasks/:key/done` | `recipeState.setup_tasks` | **click-derived, never state-derived** |
| Share metadata | derived at share time from `metadata.reader.title/excerpt` | — | `buildReaderShareFields` | public-only |
| Moderation state | moderation subject tables | write-time + read-time hooks | `getNonVisibleSubjectIds` | platform-owned |
| Design config | `builder_config.designProfile` → `manifest.runtime.designTokens` | `designCustomize` sheet / Config Core | `--rora-*` on `.verse-surface` | 7/8 controls are no-ops (§4.2) |

**Live `verse_setup_tasks` rows for Reader verses** — the whole fleet:

| verse | task_key | completed_at |
|---|---|---|
| 183 | `complete-author-bio` | 2026-06-29 |
| 190 | `customize-design` | 2026-06-29 |

Verse 183 has **3 published works** and `publish-first-work` is not recorded.
Verse 190 recorded `customize-design`, **a task key Reader's checklist does not
contain** (leaked from the generic setup vocabulary). Direct live confirmation of
F-05.

---

## 7. Capability inventory

### Working (11)
1. Create a text-first work (title required, body optional) — server-revalidated.
2. Forced Feed V2 semantics (`text_only`/`column`/`reader`) on create **and** update.
3. Same-verse resource attachment with fail-closed batch validation.
4. Reference Shelf over `verse.library`, four type filters, Resource-Core-gated open.
5. Fresh signed/public access link fetched at open time — **no signed URL ever rendered**.
6. Text-note inline viewer for `text` resources.
7. Topic facets from starter presets ∪ discovered topics, with counts.
8. Latest + Featured + full works index, newest-first.
9. Two reading modes (Ink / Paper) inside the archive.
10. `?focusPostId=` share landing opens the work then cleans the URL.
11. Owner/member/visitor control projection — verified: members and visitors see **0** owner controls (`measurements.json` → `projection`).

### Partial (6)
12. **Feature a work** — works only for the post's own author, and is destructive (F-01/F-02).
13. **Share a work** — correct and privacy-safe, but silently unavailable for non-public works (an honest toast, but no path forward).
14. **Setup checklist** — renders and persists clicks, but completion is not derived from state (F-05) and 3 of 7 tasks are unfulfillable (F-06).
15. **Command provider** — 10 commands; 2 are effectively no-ops (`manage-topics`, `feature-work` just switch section / toast).
16. **Paper reading mode** — half-styled; several elements keep dark-mode colors on the ivory bed (F-09).
17. **Archive loading** — hard-capped at 48 works with `nextCursor` discarded (F-04).

### Broken / misleading (5)
18. **Post visibility is not enforced** — the composer offers Public/Members/Private and the archive badges them, but no server path filters by `rora_posts.visibility` (F-03).
19. **Featuring a work wipes its body and forces it public** (F-01, F-02).
20. **Edit a work** — `ReaderComposer` implements edit mode; nothing can reach it (F-07).
21. **Add archive description / Complete author bio** — no editor exists anywhere in the product (F-06).
22. **Reference rail labels escape the rail by up to 465px** (F-10).

### Absent by design (4) — *not* deficiencies
23. Mode A longform / rich text. The recipe is explicitly Mode B (body-lite ≤2000 + Resource Core for the real paper).
24. Reading progress / saved state / offline. Never promised by the recipe contract.
25. Comments, likes, reposts, trending. Deliberately excluded — "a reading room, not a social feed."
26. Chat / rooms / channels / gathering / discovery. Disabled by `commandPanelCapabilities`.

---

## 8. Complete writer graph

| # | Path | Endpoint / RPC | Actor authority actually enforced | Target scoping | Validation | Idempotency | Audit | UI honest? |
|---|---|---|---|---|---|---|---|---|
| W1 | Create work | `POST /verses/aesthetic/posts/create` | `verseCtx` + `ensureSubaccount`; Reader branch behind `isReaderVerseContext` (manifest-derived) | `verse_id` from ctx | `normalizeReaderMetadata` (title required, all fields clamped, unknown keys dropped) | none — double-submit creates two works | write-time moderation hook | ✅ |
| W2 | Update work (composer edit) | `POST /verses/aesthetic/posts/update` | `update_verse_post` → `user_id = p_user_id AND scope='verse'` — **post author only** | postId | same, merge mode | none | moderation hook | ⚠️ **unreachable** (F-07) |
| W3 | ☆ Feature toggle | same endpoint, `meta = {verseId, verseType, postId, reader:{featured}}` | same author-only gate; UI gates on `canManage` (owner/admin/cohost/mod/steward **∪** Resource-Core `viewerCanManage`) | postId | reader merge OK; **caption/visibility/media/hashtags not sent** | none; optimistic with rollback | moderation hook | ❌ **F-01/F-02/F-11** |
| W4 | Setup task completion | `POST /verses/:id/setupTasks/:key/done` | server-side (401/403 surfaced) | verse + user | none — any task_key accepted | idempotent by key | — | ❌ **F-05** |
| W5 | Create reference | Command Panel Resources section (outside Reader) | Resource Core | verse scope | Resource Core | Resource Core | Resource Core events | ✅ |
| W6 | Attach/detach reference | via W1/W2 `reader.resourceIds` | as W1/W2 | same-verse validated | `resolveReaderResourceIds` fail-closed | none | — | ⚠️ attach only on create (F-07 blocks re-attach) |
| W7 | Design profile | `submitOwnerConfigMutation` / `PATCH /verses/:id/admin/config` | owner-only, server-derived | verse | `allowedDesignControls` | ref-stable idempotency UUID | Config Core revisions | ❌ **F-08** (7/8 no-ops) |
| W8 | Archive name / description | **none** | — | — | — | — | — | ❌ **F-06** |
| W9 | Author bio | **none** | — | — | — | — | — | ❌ **F-06** |
| W10 | Topic create/rename/delete | **none** (free text on W1 only) | — | — | 80-char clamp + slugify | — | — | ⚠️ `manage-topics` command implies otherwise |
| W11 | Delete / archive / unpublish a work | **none** | — | — | — | — | — | absent |
| W12 | Feed impressions | `batchInsertImpressions` (fire-and-forget) | — | viewer | — | — | — | **hidden write on every archive read** (OBS-03) |
| W13 | Feed feature backfill | `upsertFeedPostFeatures` | — | post | — | — | — | **hidden write on every archive read** (OBS-03) |

**Dual writers:** none for Reader metadata — `readerMetadata.js` is the single
normalizer for create, update, feed projection and share. This is genuinely good
architecture and should be preserved.

**Stale-overwrite risk:** W2/W3 read the existing post, merge, and resend the
whole metadata column with no version check. Two concurrent edits silently
last-write-wins. Low severity today (single-author archives) but it is the shape
that makes F-01 destructive rather than merely lossy.

---

## 9. Query / cache / performance graph

| Query | Trigger | Endpoint | Bound | Cache owner | Notes |
|---|---|---|---|---|---|
| Archive bootstrap | mount, `fetchWorks` | `GET /verses/feed?verseId&verseType&limit=48&contentFamily=text_only&sort=latest` | **48, hard** | component `useState` | `nextCursor` returned and **discarded** (F-04) |
| Reference list | mount + `rora:resource-changed` | `GET /verses/:id/resources?scope_type=verse` | Resource Core default | component `useState` | also supplies `viewer.viewerCanManage` |
| Single work | `focusPostId` landing, post-save | `GET /verses/feed/item` | 1 | none | **re-fetches and re-ranks the whole verse pool** to serve one post |
| Topic filter | chip click | none — client-side over the 48 | — | — | correct given the cap |
| References/About/Setup/Owner controls | section switch | none | — | — | all client-side |
| Share preview | share time | share service | — | — | public-only |

**Findings**
- **No N+1 on resources.** The archive fetches the verse library once and
  filters `resourceIds` in memory. The modal path (`verseReaderBlock`) does the
  same. Correct.
- **`getFeedItem` is disproportionate.** Opening one work re-runs the whole
  self-verse feed pool, the private-access filter, moderation, CLIP embedding
  lookups and a "related posts" ranker — for a text archive with no related-item
  surface. It is also on the post-save path. **(OBS-04)**
- **Two hidden writes per archive read** (W12/W13). For a *reading archive* this
  is architecturally wrong-shaped, though harmless.
- **Duplicate mount fetches observed** (2× feed, 2× resources) — this is React
  **StrictMode** double-invoking effects in dev (`main.jsx:27`); it does not
  occur in the production build. **Recorded as an observation, not a defect.**
- **No cache, no polling, no refetch cascade.** Section switching never refetches.
- **Private data reaching the client before filtering:** yes — see F-03.

---

## 10. Viewer / role / authority matrix

Enforcement is *server-side* unless noted. UI column = what the interface offers.

| Actor | Read archive | Read **non-public** works | Create work | Edit/feature own work | Feature *others'* work | Add reference | Open private reference | Setup tasks | Design |
|---|---|---|---|---|---|---|---|---|---|
| Unauthenticated | ❌ 401 | — | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Public visitor (auth, non-member) | ✅ if verse readable | **⚠️ YES (F-03)** | ❌ | ❌ | ❌ | ❌ | Resource Core gated ✅ | ❌ | ❌ |
| Active member | ✅ | **⚠️ YES (F-03)** | ❌ | ❌ | ❌ | ❌ | Resource Core gated ✅ | ❌ | ❌ |
| Moderator / co-host | ✅ | **⚠️ YES (F-03)** | ❌ | ❌ | **UI offers ☆, server 400s (F-11)** | ✅ if `viewerCanManage` | ✅ | ❌ (`requiredRole: owner`) | ❌ |
| Owner | ✅ | ✅ (intended) | ✅ | ✅ (via W3 only) | **UI offers ☆, server 400s unless author (F-11)** | ✅ | ✅ | ✅ | ✅ (7/8 no-ops) |
| Removed / restricted member | verse-level gate | — | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Foreign-Verse actor | ❌ verse gate | — | ❌ | ❌ | ❌ | ❌ | **cross-verse attach blocked by `resolveReaderResourceIds`** | ❌ | ❌ |
| Predefined / pinned lane | `ensureManifest` returns null → never Reader | — | — | — | — | — | — | — | — |

**Client-side authority inference (real, and it matters).**
`readerArchiveBlock.jsx:95` computes
`canManage = isManagerRole(currentUserRole) || viewerCanManage`, where
`viewerCanManage` comes from the **Resource Core** listing response. Resource
management authority is therefore silently promoted to *work* management
authority: a user who may manage resources is shown "New work", the ☆ feature
toggle, and the owner setup strip. The server does not honour any of it — post
writes gate on `user_id` — so this is an **honesty defect, not a privilege
escalation**. **(F-11)**

---

## 11. Work lifecycle audit

| Requirement (§8.2) | Result |
|---|---|
| Create entry discoverable for authorized users only | ✅ — 0 owner controls for member/visitor (measured) |
| Editor supports every advertised content type | ✅ — title / abstract / body-lite / topic / visibility / source label / attachments / feature. Matches the Mode-B contract exactly. No content type is claimed that is not supported. |
| Draft persistence | ❌ **absent** — navigating away from the composer discards everything; no autosave, no "unsaved changes" guard, no draft state in the model |
| Validation errors preserve content | ✅ — errors render in `.rd-cmsg` and all fields are retained (verified) |
| Publication state server-enforced | ⚠️ there *is* no publication state — creation publishes |
| Edit coherent | ❌ **unreachable (F-07)** — `openCompose()` is called 5 times, always with `null` |
| Publish coherent | ✅ |
| Feature coherent | ❌ **destructive + author-gated (F-01/F-02/F-11)** |
| Archive / restore / delete | ❌ **absent** — a published work can never be removed from the archive |
| Stale/concurrent modification handled honestly | ❌ last-write-wins, silent |
| Navigation after each action correct | ✅ — save → archive → auto-open the saved work |
| Direct-link re-entry to a work | ⚠️ only via `?focusPostId=` from a share; **there is no work URL** |
| Long text / headings / links / code render safely | ✅ text-only; paragraphs split on blank lines; no `dangerouslySetInnerHTML` anywhere in Reader — **verified, no XSS surface** |
| Removed/restricted content does not leak | ✅ for moderation; ❌ for post visibility (F-03) |

---

## 12. Archive / topic / featured audit

| Requirement (§8.1, §8.4) | Result |
|---|---|
| Opens from correct route + re-entry | ✅ |
| Metadata / counts match source truth | ⚠️ counts are computed from the **48-capped** page. An archive with 60 works reports "48 works". |
| Topic filters return correct works | ✅ (client-side over the loaded page) |
| Empty + zero-result filters truthful | ✅ — distinct copy for "no works in this topic" vs "no references at all" vs "nothing in this filter" |
| Latest/featured ordering documented and followed | ✅ newest-first by `publishedAt`, featured capped at 6 |
| Pagination / bounded loading | ❌ **F-04** — `nextCursor` discarded, no "load more", no virtualization |
| Long archives usable | ⚠️ 40 rows render fine (measured, no overflow at 1440 or 390); beyond 48 the archive silently lies |
| public/private/unlisted behaviour matches policy | ❌ **F-03** |
| Share targets/previews correct and privacy-safe | ✅ — `isVersePostShareable` gates on `visibility='public'` before Reader enrichment; the frontend gates too |
| Topic create/select/rename/remove | select ✅; create = implicit via composer free text; **rename ❌, remove ❌** |
| Duplicate / malformed topics | ✅ `slugifyTopicKey` normalizes; duplicates collapse by key |
| Work in multiple topics | ❌ **one topic per work by design** (`topic` is a scalar) |
| Empty topics | ✅ presets show at count 0 |
| Topic authorization | n/a — topics are a property of a work |
| URL / re-entry for a topic filter | ❌ `activeTopic` is React state only |
| Bounded vocabulary / length / text safety | ✅ 80-char clamp, ASCII slug, NFKD normalize |

---

## 13. Reading experience audit

| Requirement (§8.3) | Result | Evidence |
|---|---|---|
| Readable measure | ⚠️ **78 chars/line** at 1440 (720px @ 18.5px). Above the 45–75 comfortable band. | `measurements.json` → `reading-measure` |
| Typography / vertical rhythm | ✅ Spectral 18.5px / 1.78 — genuinely good | `reading-1440.png` |
| Keyboard navigation and focus | ⚠️ order is correct (22-step journey logged); **no authored focus style anywhere in `verse-reader.css`** — every control falls back to the UA `outline: auto`, and `.rd-work` gets only a 1px ring vs 4px elsewhere | `measurements.json` → `focus`, `keyboard-journey` |
| Headings / landmarks / skip | ⚠️ h1→h2→h3 is clean; **`.rd-main` is a plain `<div>`, not `<main>`** — the archive has `nav`, `header`, `aside` but no main landmark, and no skip link | `semantics` |
| Safe external/internal links | ✅ `window.open(url, "_blank", "noopener,noreferrer")` everywhere |
| Resource / reference access | ✅ fresh link at open time; denial produces an honest toast ("You don't have access to this reference.") | `resource-denied-1440.png` |
| Selected work / topic state | ❌ not in the URL; lost on refresh |
| Loading / offline / error / restricted / tombstone | loading ⚠️ (see F-12), error ✅ but total (F-13), restricted ✅, offline/tombstone absent by design | `loading-1440.png`, `error-feed-1440.png` |
| Mobile reading position / fixed controls | ✅ nothing is obscured; the reading bar scrolls with content |
| 200% zoom | ✅ **clean reflow, no horizontal scroll** | `reading-zoom_200.png` |
| Reduced motion | ✅ both keyframe animations are disabled under `prefers-reduced-motion`; the remaining `.14s` colour/border transitions are non-vestibular and acceptable | `reduced-motion-1440.png` |
| Content obscured by global controls | ⚠️ **at 390 the global `SelfVerseCommandLauncher` disc overlays the "About" nav tab** in the wrapped two-row chrome | `archive-owner-390.png` |
| Semantic state across route/layout changes | ❌ every piece of Reader state is component-local |

---

## 14. Author / About / profile boundary audit

| Requirement (§8.5) | Result |
|---|---|
| Author identity source | The **latest work's** `post.author` (a Verse subaccount projection). With no works it degrades to `{ name: archiveTitle }` — an empty archive literally reads **"CURATOR / The Ink Archive"**. |
| Viewer-safe projection | ✅ only `displayName`/`username`/`pfp` — no account identity leaks |
| Self-vs-owner editing authority | n/a — Reader edits nothing |
| Bio ownership | ❌ **there is no author bio.** `.rd-author .bio` renders `archiveDesc`. The "Complete author bio" setup task has no target. |
| Archive description ownership | ❌ **no editor exists** (W8) |
| Missing / withheld / removed author | degrades to `"Curator"` / archive title — no crash, but semantically wrong |
| Image / profile / resource behaviour | ✅ avatar or initial fallback |
| Account / private identity leakage | ✅ none found |
| Responsive presentation | ✅ rail collapses under the works column ≤880px |
| **Does the UI conflate global profile / subaccount / Reader author?** | **YES.** Three identities are collapsed into one strip: the archive (name+description), the subaccount (avatar+display name), and a non-existent Reader author. The About surface's own notice admits the confusion and points the owner at a panel that cannot fix it. |

Verified: `empty-owner-1440.png` shows Curator = "The Ink Archive" with the
archive description as the bio.

---

## 15. References and Resource Core audit

This is the strongest part of Reader.

| Requirement (§8.6) | Result |
|---|---|
| Add / attach / import / reference flow | ✅ creation routed to the canonical Command Panel Resources section; attachment via composer checkboxes |
| Resource Core identity / stable descriptors | ✅ ids only in `metadata.reader.resourceIds` |
| Visibility and signed-access checks | ✅ Resource Core gates every open; a fresh link is fetched each time |
| Same-verse enforcement | ✅ `resolveReaderResourceIds` — and it **fails closed** on a malformed batch (a bad UUID drops the whole batch rather than risking a cross-verse attach) |
| Report / moderation lifecycle | ✅ Resource Core owns it |
| Removed / archived / moderated resources | ✅ `includeRemoved: false` |
| Work-specific vs archive-wide | ✅ both — `resourceIds` per work, `verse.library` for the shelf |
| Detach without destroying the Resource | ⚠️ correct *in principle* (ids only) but **unreachable**, because detach requires the edit path (F-07) |
| No persistent signed/public URL in canonical data | ✅ **verified across all four Reader components** |
| No per-row N+1 | ✅ one list call, in-memory filter |
| Accessibility and mobile presentation | ❌ **F-14** — title and description render on the same line with no separator, and `text-overflow: ellipsis` is a no-op on the inline spans |

**F-14 measured** (`measurements-b.json`):
- `.rd-ref .info .t` → `display: inline`, `.d` → `display: inline`, `titleAndDescSameLine: true`
- rail: `.rd-railref .t` renders **724px wide inside a 300px rail**, right edge 1757px vs rail edge 1292px → **`escapesRail: true`**

This is the same trap recorded for Showcase Wall: `overflow`/`text-overflow` do
nothing on a non-replaced **inline** box. The fix is one CSS declaration per
label (`display: block; min-width: 0`), not a redesign.

---

## 16. Setup / readiness audit

Seven tasks. Every one audited against §8.7's five proofs.

| Task | Completion derived from real state? | Click reaches the correct action? | Can go stale/cosmetic? | Verdict |
|---|---|---|---|---|
| `add-archive-description` | ❌ | ❌ → switches to About, which says "edit it in the command panel". **No such editor exists.** | yes | **DEAD** |
| `complete-author-bio` | ❌ | ❌ → About. **No bio field exists.** | yes | **DEAD** |
| `choose-topics` | ❌ | ⚠️ → switches to archive home. There is no topic manager. | yes | **MISLEADING** |
| `publish-first-work` | ❌ | ✅ opens the composer | **yes — marked done on click, even if you cancel** | **COSMETIC** |
| `add-first-reference` | ❌ | ✅ opens the Command Panel resources section | yes | **COSMETIC** |
| `feature-work` | ❌ | ⚠️ → home + a toast "Tap ☆ on a work to feature it" | yes | **MISLEADING** |
| `share-reader` | ❌ | ✅ copies the archive link | yes | **COSMETIC** |

Additional proofs:
- **Dismiss/collapse:** ✅ understandable (× button), but `setupDismissed` is component state — it returns on every reload.
- **Blocks normal use:** ⚠️ at 390 the strip is ~430px of the first screen, pushing every work below the fold (`archive-owner-390.png`).
- **Members/public receive owner setup authority:** ✅ no — 0 setup strips for both.
- **Obsolete modal / dead control:** the 7 `intent` fields in the catalog
  (`OPEN_READER_ARCHIVE_SETTINGS`, `OPEN_READER_TOPICS`,
  `OPEN_READER_WORK_COMPOSER`, `OPEN_READER_FEATURE_PICKER`, `OPEN_PROFILE_EDITOR`,
  `OPEN_RESOURCE_CREATE`, `OPEN_SHARE_SHEET`) are **carried in the manifest and
  never dispatched** — the block switches on `task.key` instead. Five of those
  seven intents have no handler anywhere in `verseNav.jsx`. **(OBS-05)**

**Measured proof of F-05:** with 6 works, 2 featured and 4 references rendered on
screen, the strip reads **"0 / 7"** (`setup-stale-1440.png`,
`measurements.json` → `setup-truthfulness`). Compare `showcaseWallBlock.jsx:311`,
which derives `publish-first-work` from `works.length >= 1`. Reader simply never
got that treatment.

---

## 17. Command / action / Runtime-Model audit

### 17.1 Command inventory

| id | group | role | executes as | classification |
|---|---|---|---|---|
| `reader:new-work` | recipe | owner | inline view switch → composer | **inline** ✅ |
| `reader:open-references` | recipe | any | inline section switch | **inline** ✅ |
| `reader:add-reference` | resources | mod | opens Command Panel Resources | **appropriate external** ✅ |
| `reader:manage-topics` | recipe | owner | switches to archive home | **no-op** ❌ |
| `reader:feature-work` | recipe | mod | switches to home + toast | **near-no-op** ⚠️ |
| `reader:edit-profile` | recipe | owner | switches to About (read-only) | **near-no-op** ⚠️ |
| `reader:view-setup` | setup | owner | un-dismisses the strip | **inline** ✅ |
| `reader:share-archive` | navigation | any | clipboard copy + toast | **inline** ✅ |
| `reader:design` | design | owner | `OPEN_DESIGN_CUSTOMIZE_SHEET` → legacy modal | **outdated modal** ⚠️ (and 7/8 controls no-op) |
| `reader:stats` | stats | mod | `OPEN_VERSE_STATS_SHEET` | **appropriate external** ✅ |
| `reader:report-archive` | moderation | any | `OPEN_REPORT_TARGET_SHEET` | **appropriate external** ✅ |

**Missing but backed by a real action:** edit work, delete/archive work,
edit archive identity, edit author bio, load more works.

### 17.2 Runtime Model readiness (§7.6)

| Question | Answer |
|---|---|
| One Runtime Model owning queries, semantic state and actions? | **No.** `ReaderArchiveBlock` is an 835-line component holding 14 `useState` hooks, two fetchers, two `window` event listeners and every action inline. |
| Server data vs semantic vs presentation separated? | **No.** `works`/`resources` (server), `view`/`archiveSection`/`activeTopic`/`activeWork` (semantic) and `paperMode`/`setupDismissed`/`toast`/`textNote` (presentation) all live in the same flat state bag. |
| Reading location / topic / filter reflected in URLs? | **No.** Only `?focusPostId=` is read, and it is deleted immediately after use. |
| Drafts survive navigation/recomposition? | **No.** Composer state dies with the component. |
| Components duplicate queries? | **No** — this part is clean. Sub-components are presentational and receive props. |
| Global window events / keydown bridges remain? | **Yes, two:** `rora:reader-action` (the command bridge, `verseNav.jsx:3345`) and `rora:resource-changed`. No keydown bridge. |
| Can Command actions double-fire or disappear under preview/double mount? | **Yes — both.** The listener is registered per mount, so a double mount runs each action twice; and the bridge is fire-and-forget with no ack, so if the block is unmounted the command silently vanishes. |
| Exact Phase-5 modernization work | Extract a `useReaderRuntime()` model: one query layer, a semantic-state reducer keyed to the URL (`?section=`, `?topic=`, `?work=`), an action registry replacing the window-event bridge, and a presentation slice for `paperMode`. Roughly a 1-file extraction plus a 3-key URL contract — **it is not a rewrite**. |

---

## 18. UI/UX visual system inventory

### 18.1 The baseline is real and worth protecting

Every quality §3 asked me to preserve is present and coherent at every viewport:
warm near-black `#0a0908` canvas (never blue, never flat black); one restrained
brass accent; Cormorant Garamond italic display + Spectral serif reading body +
JetBrains Mono kickers; a broad editorial measure rather than dashboard density;
low-noise `rgba(241,236,224,0.09)` hairlines; identity → description → counts →
divider masthead rhythm; a genuinely furnished empty state.

**Gold discipline is excellent.** Brass appears only on: the mark, the kicker
rule, section kickers, the active topic chip, primary buttons, the drop cap, the
`::first-letter`, the setup strip border, and empty-state icons. It is never
decorative. **This is a `FIXED_RECIPE_IDENTITY` decision, not an accident.**

### 18.2 What the measurements found

| Category | Result |
|---|---|
| Hierarchy | ✅ consistent across all six surfaces |
| Content measure | ⚠️ reading body 78 ch/line (target 65–72); `.rd-work .excerpt` capped at 64ch ✅; `.rd-mast .desc` at 54ch ✅ |
| Alignment / grid | ✅ 1fr/300px → 1fr/260px @1024 → 1fr @880 |
| Whitespace / density | ⚠️ at 1440 the masthead band leaves the right ~45% empty above the fold; the rail only begins at the topic row |
| Type roles / fallbacks | ✅ every family has a Georgia/system fallback |
| Colour / token consistency | ✅ one `--rd-*` layer, fully scoped under `.rd` — **zero leakage risk** |
| Border / radius / elevation | ✅ 999px pills, 16px cards, 13px small cards, 11px rows, 8–10px controls — consistent |
| Icon meaning / sizing | ✅ lucide, 11–22px, semantically correct per resource type |
| States | hover ✅ · selected ✅ · disabled ✅ · **focus ❌ unauthored** · **pressed ❌ none** · **pending ❌ none** |
| Error / help wording | ✅ plain, non-technical, actionable |
| Scroll ownership | ✅ single scroll container; phone topic chips scroll horizontally |
| Touch targets | ❌ 10 of 14 interactive classes are under 44px at 390 (see 18.3) |
| Motion / easing | ✅ uniform `.14s`/`.16s`; two keyframes, both reduced-motion guarded |
| Overlay containment / focus return | ❌ the text-note overlay has none |
| Empty-state usefulness | ✅ **exemplary** — hero + "What lives in a Reader" guide |
| Visual honesty owner vs reader | ⚠️ owner sees three controls the server will refuse (☆ for non-authors, and two dead setup tasks) |

### 18.3 Touch targets at 390 (measured)

| class | size | verdict |
|---|---|---|
| `.rd-nav button` | 117×40 | under 44 |
| `.rd-btn.primary.sm` "New work" | 117×34 | under 44 |
| `.rd-iconbtn` (share) | 40×32 | under 44 |
| `.rd-setup .x` (dismiss) | 40×24 | **under 44 in both axes** |
| `.rd-task` | 320×41 | under 44 |
| `.rd-chip` | 58–86×34 | under 44 |
| `.rd-alink` ("Featured"/"Share") | 91×24 | **under 44 in both axes** |
| `.rd-sec .more` ("View all") | 96×30 | under 44 |
| `.rd-latest` / `.rd-featc` / `.rd-work` / `.rd-railref` | ≥50px tall | ✅ |

WCAG 2.2 AA (2.5.8) requires 24×24 minimum — everything clears that. The 44px
figure is the AAA / platform-HIG target and the right goal for a
touch-first reading surface.

---

## 19. Responsive and accessibility comparison ledger

### 19.1 Responsive — one recipe generation at every breakpoint

| Viewport | Grid | Chrome | Featured | Rail | Overflow | Verdict |
|---|---|---|---|---|---|---|
| 1440 | 1fr / 300px | 1 row | 3-col | sticky @78px | none | ✅ |
| 1280 | 1fr / 300px | 1 row | 3-col | sticky | none | ✅ |
| 1024 | 1fr / 260px | 1 row | 2-col | sticky | none | ✅ |
| 768 | 1fr (stacked) | 1 row | 2-col | static | none | ⚠️ archive name clipped (measured `chromeNameClipped: true`) |
| 390 | 1fr | **2 rows** | 1-col | static | none | ⚠️ launcher overlays "About"; setup strip dominates |
| 320 | 1fr | 2 rows | 1-col | static | none | ✅ |
| 200% zoom | 1fr | 1 row | 1-col | static | none | ✅ |

**No breakpoint falls back to an older recipe generation.** Every viewport is
recognisably the same Ink Archive. This is a genuinely good result and directly
answers §3.1's tablet/phone question.

### 19.2 Accessibility

**axe-core (serious + critical), scoped to `.rd`:**

| Surface | serious/critical | detail |
|---|---|---|
| archive @1440 | **2** | `aria-required-children` (critical) on `.rd-topics`; `nested-interactive` (serious) ×6 on `.rd-work[role=button]` |
| archive @390 | **2** | identical |
| reading @1440 | 0 | clean |
| reading paper @1440 | 0 | clean |
| references @1440 | 0 | clean |
| composer @1440 | 0 | clean |
| error @1440 | 0 | clean |

**Manual checks beyond axe:**

| Check | Result |
|---|---|
| Landmark structure | ⚠️ `nav`/`header`/`aside` present; **no `<main>`**, no skip link |
| Heading structure | ✅ h1→h2→h3/h4, no skips |
| Keyboard-only journey | ✅ logical 22-step order, no traps, no unreachable control |
| Focus containment + restoration (overlay) | ❌ **F-15** — `.rd-note` has no `role="dialog"`, no `aria-modal`, no label; focus stays on the trigger (`focusInsideOnOpen: false`); **Escape does not close it** (`stillOpen: true`) |
| Visible focus at every viewport | ⚠️ UA `outline: auto` only — visible but unauthored, and `.rd-work` gets 1px vs 4px elsewhere |
| Text contrast (normal) | ❌ **9 selectors fail AA on the dark bed at 2.93–2.98:1**, all `--rd-faint` = `rgba(241,236,224,0.36)` |
| Text contrast (Paper mode) | ❌ **2 selectors at ~1.0:1 — effectively invisible** |
| Zoom and reflow | ✅ |
| Reduced motion | ✅ |
| Touch targets | ⚠️ 24×24 AA met; 44×44 not |
| SR names/states | ⚠️ topic chips carry no `aria-selected`; `.rd-work` flattens its heading and metadata into one button label |
| Error/status announcements | ✅ `.rd-toast` has `role="status"` |
| Colour-only meaning | ✅ visibility badges pair colour with an icon **and** a text label |

**Contrast failures in full** (`measurements.json` → `contrast`):

| selector | size | ratio | needs |
|---|---|---|---|
| `.rd-mast .line` | 13px | 2.93 | 4.5 |
| `.rd-sec h2` | 11px | 2.93 | 4.5 |
| `.rd-work .topline` | 10px | 2.93 | 4.5 |
| `.rd-work .foot` | 12px | 2.93 | 4.5 |
| `.rd-latest .foot` | 12px | 2.93 | 4.5 |
| `.rd-featc .foot` | 11px | 2.98 | 4.5 |
| `.rd-author .who .role` | 9.5px | 2.98 | 4.5 |
| `.rd-stat .k` | 9px | 2.98 | 4.5 |
| `.rd-railref .ty` | 9px | 2.93 | 4.5 |
| `.rd-ref .info .d` | 12px | 2.98 | 4.5 |
| `.rd-rv-meta` | 13px | 2.93 | 4.5 |
| `.rd-cfield .cl .opt` | 9.5px | 2.93 | 4.5 |
| **Paper:** `.rd-sec h2` | 11px | **1.01** | 4.5 |
| **Paper:** `.rd-ghostbtn` | 12.5px | **1.02** | 4.5 |
| **Paper:** `.rd-rv-meta` | 13px | 3.14 | 4.5 |

Every dark-bed failure has a single cause: `--rd-faint` at alpha 0.36. Raising it
to ≈0.55 clears 4.5:1 on `#0a0908` while keeping the quiet register. **One token.**

---

## 20. Findings by severity and disposition

### P0 — none.
No finding meets P0. F-03 is P1 rather than P0 because all three live Reader
verses are `invite_only` and every live work is `public` — there is no current
exposure.

### P1

**F-01 — Featuring a work destroys its body.** `MUST_FIX_BEFORE_CONTRACT`
`readerArchiveBlock.jsx:270–287` sends `meta = {verseId, verseType, postId, reader:{featured}}`.
`verseService.js:12753` computes `caption = String(meta.caption || "").trim()` → `""`.
`update_verse_post` sets `text_content = NULLIF(p_caption, '')` **unconditionally**
→ `NULL`. The work's body-lite is permanently lost. `media` (`[]`) and
`hashtags` (`[]`) are wiped the same way.
*Failure scenario:* owner publishes a 2000-character essay, taps ☆, and the essay
body is gone with no warning, no undo and no audit trail.
*Live status:* not yet triggered — all 3 live works have `updated_at == created_at`.

**F-02 — Featuring a work forces it public.** `MUST_FIX_BEFORE_CONTRACT`
Same call. `visibility: meta.visibility || "public"` → `"public"`;
`update_verse_post` does `visibility = COALESCE(NULLIF(p_visibility,''), visibility)`,
so `"public"` wins.
*Failure scenario:* owner marks a work **Private**, later taps ☆ to feature it in
the archive, and the private work silently becomes publicly shareable.

**F-03 — Post visibility is never enforced on the archive feed.** `MUST_FIX_BEFORE_CONTRACT`
`all_verse_posts_with_users_and_likes_v2` has **no visibility predicate** (read
from `pg_get_functiondef`). `getFeed` and `getFeedItem` apply only
`filterPostsByPrivateAccess` (which filters on the *author account's* privacy
setting) and the moderation filter. `rora_posts.visibility` is consulted nowhere.
`enrichReaderFeedItemsMetadata` then *adds* `visibility` to the payload, so the
private work reaches the client fully formed.
*Failure scenario:* a member of a Reader verse opens the archive and receives
every `private` and `followers` work — title, abstract, body and attachment ids —
with no badge (badges render only for `canManage`).
*Ownership boundary:* this is **not Reader's to fix alone.** The gap is in the
shared self-verse content substrate and affects every self-verse recipe. Reader
is the recipe that *advertises* the control, which is why it surfaces here.
**OWNER_DECISION_REQUIRED on where the fix lands** (substrate vs per-recipe).

### P2

**F-04 — Archive silently truncates at 48 works.** `FIX_DURING_CANONICAL_POLISH`
`limit: 48`, `nextCursor` returned and discarded, no "load more". Counts,
topic facets, featured and stats are all computed from the truncated page, so a
60-work archive reports "48 works" and hides 12 permanently.

**F-05 — Setup completion is click-derived, not state-derived.** `FIX_DURING_CANONICAL_POLISH`
Measured: 6 works, 2 featured, 4 references on screen → strip reads **"0 / 7"**.
Conversely, clicking "Publish first work" and cancelling marks it complete
forever. Live confirmation: verse 183 has 3 works and no `publish-first-work` row;
verse 190 recorded `customize-design`, a key not in Reader's checklist.

**F-06 — Three setup tasks are unfulfillable.** `MUST_FIX_BEFORE_CONTRACT`
`add-archive-description` and `complete-author-bio` have **no editor anywhere in
the product** — archive name/description are writable only by `VerseCreatorFlow`,
and no author-bio field exists in the Reader model. `choose-topics` has no topic
manager. The About surface's own notice ("edited from the Verse command panel")
is false. Either build the editors or remove the tasks — but the interface must
stop claiming a capability that does not exist.

**F-07 — Editing a work is implemented but unreachable.** `FIX_DURING_CANONICAL_POLISH`
`ReaderComposer` fully supports `mode="edit"` with `seedWork`. `openCompose()` is
invoked 5 times in `readerArchiveBlock.jsx` (lines 311, 402, 567, 699 and the
command bridge) — **always with `null`**. Consequence: a published work can never
be corrected, re-topiced, re-attached or re-scoped. Combined with the absence of
delete/archive, **a Reader work is immutable once published.**

**F-08 — Seven of eight advertised design controls are no-ops.** `FIX_DURING_STUDIO_INTEGRATION`
See §4.2. Verified against two live compiled payloads that resolve different
`bgBase`/`fontBody` values and render identically.

**F-09 — Paper reading mode is half-styled.** `FIX_DURING_CANONICAL_POLISH`
Measured on the ivory `#efe9dc` bed:
`.rd-sec h2` keeps `rgba(241,236,224,0.36)` → **1.01:1**;
`.rd-ref` keeps `background: rgb(16,14,12)` with inherited `rgb(34,31,24)` text →
dark card, invisible title; `.rd-ref .ic` keeps the dark elevated bed;
`.rd-ghostbtn` (Share) keeps `rgba(241,236,224,0.62)` → **1.02:1**;
`.rd-seg` keeps the dark pill bed. Nine `.paper` overrides exist; roughly six more
are needed. Visible in `reading-paper-1440.png`.

**F-10 — Rail reference labels escape the rail.** `FIX_DURING_CANONICAL_POLISH`
`.rd-railref .t` computes `display: inline`, so `overflow:hidden` and
`text-overflow: ellipsis` are inert. Measured: label 724px wide inside a 300px
rail, right edge **1757px vs rail edge 1292px**. A members-only resource title
bleeds 465px across the archive.

**F-11 — `canManage` promotes Resource authority to work authority.** `FIX_DURING_CANONICAL_POLISH`
`canManage = isManagerRole(currentUserRole) || viewerCanManage`, where
`viewerCanManage` is Resource Core's flag. Anyone it covers is shown "New work",
☆ and the owner setup strip. The server refuses all of it (`update_verse_post`
gates on `user_id`). Not an escalation — a lie. Also means a legitimate co-host
who taps ☆ receives an opaque "Could not update featured state."

**F-12 — False empty state during load.** `FIX_DURING_CANONICAL_POLISH`
`ReferenceRailPreview` takes no `loading` prop, so while resources are in flight
the rail asserts **"No references yet."** Measured in `loading-1440.png`.

**F-13 — A feed error blanks the whole archive.** `FIX_DURING_CANONICAL_POLISH`
`worksError` short-circuits the entire `.rd-page`, removing the masthead,
References, About and the (successfully loaded) reference rail. See
`error-feed-1440.png`. The error belongs inside the works index.

**F-14 — Reference rows render title and description on one line.** `FIX_DURING_CANONICAL_POLISH`
`.rd-ref .info .t` and `.d` are both `display: inline` →
"Primary Source Paper (1974 reprint)The full paper, scanned." Affects the shelf,
the reading view's attached references, and the composer's attach picker.

**F-15 — The text-note overlay is not a dialog.** `FIX_DURING_CANONICAL_POLISH`
No `role="dialog"`, no `aria-modal`, no accessible name; focus is not moved in
(`focusInsideOnOpen: false`) or restored; **Escape does not close it**
(`stillOpen: true`); no focus trap. Only the scrim and the × close it.

**F-16 — Two axe serious/critical violations on the archive.** `FIX_DURING_CANONICAL_POLISH`
(a) `.rd-topics` declares `role="tablist"` but its children carry neither
`role="tab"` nor `aria-selected` — **critical**. (Contrast: `ReaderReferenceShelf`
does this correctly, 4/4.) (b) `.rd-work` is a `div[role=button]` containing two
real `<button>`s (Feature, Share) — **serious**, ×6.

**F-17 — Twelve text selectors fail WCAG AA on the dark bed.** `FIX_DURING_CANONICAL_POLISH`
All trace to `--rd-faint: rgba(241,236,224,0.36)` → 2.93–2.98:1. One token change.

**F-18 — No authored focus style.** `FIX_DURING_CANONICAL_POLISH`
`verse-reader.css` contains exactly one `:focus` rule (`.rd-cinput:focus`). Every
other control relies on the UA `outline: auto`; `.rd-work` renders it at 1px.
A recipe that will soon let owners repaint the canvas **must own its focus ring**
— which is also why `focusRing.recipeOwned` must be an immutable invariant in the
Shape Contract.

### P3

**F-19 — Setup strip dominates the phone first screen.** `FIX_DURING_CANONICAL_POLISH`
~430px of a 844px viewport; every work falls below the fold.

**F-20 — Global command launcher overlays the "About" tab at 390.** `FIX_DURING_CANONICAL_POLISH`
The wrapped two-row chrome puts the nav row exactly under the fixed launcher disc.

**F-21 — Reading measure is 78 ch/line at 1440.** `FIX_DURING_CANONICAL_POLISH`
`max-width: 720px` at 18.5px. 660–680px lands in the 65–72 band.

**F-22 — Archive name clips at 768.** `FIX_DURING_CANONICAL_POLISH`
Measured `chromeNameClipped: true` at 768 only (the one-row chrome still competes
with nav + two buttons).

**F-23 — Curator degrades to the archive name.** `FIX_DURING_CANONICAL_POLISH`
An empty archive renders "CURATOR / The Ink Archive".

**F-24 — No `<main>` landmark and no skip link.** `FIX_DURING_CANONICAL_POLISH`

**F-25 — Composer has no draft protection.** `DEFER_WITH_REASON`
Navigating away silently discards a 2000-character body. Deferred because the
correct fix belongs with the Phase-5 Runtime Model extraction (§17.2), not before.

**F-26 — Two mid-page 44px touch-target misses.** `FIX_DURING_CANONICAL_POLISH`
`.rd-alink` (91×24) and `.rd-setup .x` (40×24). AA is met; AAA/HIG is not.

**F-27 — No pressed or pending state.** `FIX_DURING_CANONICAL_POLISH`
The ☆ toggle flips optimistically with no busy affordance; on failure the user
sees a flicker and a toast.

**F-28 — Last-write-wins on concurrent work edits.** `DEFER_WITH_REASON`
No version/etag on the merge path. Low impact for single-author archives; revisit
if Reader ever gains co-authors.

### OBSERVATION

- **OBS-01** — Recipe-instance drift on archived verse 208 (`reader` instance,
  `showcase_wall` manifest). Inert; must be excluded from fleet binding. `NO_CHANGE`
- **OBS-02** — `ownerSetupFeature` is built and never used in `compiler.cjs`. `NO_CHANGE`
- **OBS-03** — Every archive read fires two hidden writes (`batchInsertImpressions`,
  `upsertFeedPostFeatures`). Architecturally odd for a reading archive; harmless. `DEFER_WITH_REASON`
- **OBS-04** — `getFeedItem` re-ranks the whole verse pool with CLIP embeddings to
  serve one text work, and sits on the post-save path. `DEFER_WITH_REASON`
- **OBS-05** — Five of the seven `intent` strings in the setup checklist have no
  handler anywhere. The block dispatches on `task.key` instead. `NO_CHANGE` (or delete the field)
- **OBS-06** — Duplicate mount fetches are React StrictMode in dev only. `NO_CHANGE`
- **OBS-07** — Archive name ≤40 chars and tagline ≤100 chars are enforced by the
  compiler validator, so "long identity text" is bounded upstream. Only the 768
  chrome clips. `NO_CHANGE`
- **OBS-08** — No `dangerouslySetInnerHTML` anywhere in Reader; no XSS surface. `NO_CHANGE`
- **OBS-09** — `readerMetadata.js` is a genuinely exemplary single-normalizer
  module (create/update/project/share/guard all agree). **Preserve it as-is.** `NO_CHANGE`

---

## 21. Design Studio current-value / mutability readiness ledger

Six surfaces. Reader's visual vocabulary is smaller and more opinionated than
Channel Hub's, and that is a feature — the ledger should stay small.

### 21.1 Proposed surfaces

| surfaceKey | placementKey | covers |
|---|---|---|
| `reader_shell` | `recipeOwned.shell` | `.rd` canvas, chrome, focus ring |
| `masthead` | `recipeOwned.masthead` | `.rd-mast` identity + kicker |
| `archive_canvas` | `recipeOwned.canvas` | `.rd-latest`, `.rd-featc`, `.rd-work`, `.rd-block` beds |
| `topic_filters` | `recipeOwned.topics` | `.rd-chip` resting + selected |
| `reading_canvas` | `recipeOwned.reading` | `.rd-readerview` Ink bed, deck, body |
| `reference_shelf` | `recipeOwned.shelf` | `.rd-ref`, `.rd-railref`, `.rd-author` rail |

**Not independently mutable** (grouped into the above by visual ownership):
composer, setup strip, stats, empty states, toast, note overlay. They inherit and
are preview-only.

### 21.2 Coordinate ledger

| # | surface · property | current canonical value | owner | type | responsive | contrast dep. | classification |
|---|---|---|---|---|---|---|---|
| R-01 | `reader_shell.canvasBackground` | `#0a0908` + two radial washes | `--rd-bg`, `.rd::before` | paint | none | bed for R-02, R-06, R-08 | **OWNER_CANDIDATE_MUTABLE** |
| R-02 | `reader_shell.interfaceFontFamily` | `"Inter", system-ui` | `--rd-ui` | fontFamily (UI vocab) | none | — | **OWNER_CANDIDATE_MUTABLE** |
| R-03 | `reader_shell.accent` | `var(--rora-accent, #c2a35e)` | `--rd-brass` | color6 | none | non-text 3:1 vs R-01 | **OWNER_CANDIDATE_MUTABLE** *(already live — the only working control today)* |
| R-04 | `masthead.titleFontFamily` | `"Cormorant Garamond", Georgia, serif` italic 600 | `--rd-italic` | fontFamily (display vocab) | `clamp(34px,5vw,56px)` | — | **OWNER_CANDIDATE_MUTABLE** |
| R-05 | `masthead.titleColor` | `#f1ece0` | `--rd-tx` | color6 | — | **large text**, 3:1 on R-01 (≥34px at every band — qualifies exactly as Channel Hub's `verseTitleColor` does in v2) | **OWNER_CANDIDATE_MUTABLE** |
| R-06 | `archive_canvas.cardBackground` | `linear-gradient(180deg,#16130f,#100e0c)` | `--rd-elev`/`--rd-panel` | paint | none | bed for R-07 | **OWNER_CANDIDATE_MUTABLE** |
| R-07 | `archive_canvas.workTitleColor` | `#f1ece0` | inherited | color6 | 19–38px | 4.5:1 on R-06 (`.rd-work h3` is 23px/600 → normal text at the small end) | **OWNER_CANDIDATE_MUTABLE** |
| R-08 | `archive_canvas.metaColor` | `rgba(241,236,224,0.36)` | `--rd-faint` | color6 | — | **4.5:1 on R-01 and R-06 — currently 2.93:1** | **OWNER_CANDIDATE_MUTABLE** *(fix F-17 first; the contract floor must not ship a value that fails its own rule)* |
| R-09 | `topic_filters.selectedBackground` | `var(--rd-brass)` | `.rd-chip.on` | color6 | — | 4.5:1 vs R-10 | **OWNER_CANDIDATE_MUTABLE** |
| R-10 | `topic_filters.selectedLabelColor` | `#19140a` | `--rd-brass-ink` | color6 | — | 4.5:1 on R-09 | **OWNER_CANDIDATE_MUTABLE** |
| R-11 | `reading_canvas.inkBackground` | `#0a0908` (inherits shell) | — | paint | none | bed for R-12/R-13 | **OWNER_CANDIDATE_MUTABLE** |
| R-12 | `reading_canvas.bodyColor` | `#f1ece0` | `--rd-tx` | color6 | 17–18.5px | **4.5:1, non-negotiable** | **OWNER_CANDIDATE_MUTABLE (narrow)** |
| R-13 | `reference_shelf.rowBackground` | `#100e0c` | `--rd-panel` | paint | none | bed for shelf text | **OWNER_CANDIDATE_MUTABLE** |
| — | reading **body** font family | `"Spectral", Georgia, serif` | `--rd-serif` | — | — | — | **FIXED_READABILITY** |
| — | reading body size / line-height | 18.5px / 1.78 | — | — | — | — | **FIXED_READABILITY** |
| — | reading measure | `max-width: 720px` | — | — | — | — | **FIXED_READABILITY** |
| — | kicker font (`--rd-mono`) | JetBrains Mono | — | — | — | — | **FIXED_RECIPE_IDENTITY** |
| — | drop cap `::first-letter` | 3.1em italic brass | — | — | — | — | **FIXED_RECIPE_IDENTITY** |
| — | Paper mode palette | `#efe9dc` / `#221f18` / `#8a6d2e` | — | — | — | — | **FIXED_RECIPE_IDENTITY** *(a second reading mode owners choose, not a colour they set)* |
| — | grid topology (1fr/300px→1fr) | — | — | — | — | — | **FIXED_STRUCTURE_OR_LAYOUT** |
| — | spacing / density scale | — | — | — | — | — | **FIXED_STRUCTURE_OR_LAYOUT** |
| — | radius language | 999/16/13/11/8px | — | — | — | — | **FIXED_STRUCTURE_OR_LAYOUT** |
| — | motion durations | .14s/.16s | — | — | — | — | **FIXED_STRUCTURE_OR_LAYOUT** |
| — | focus ring | *(unauthored — must become recipe-owned)* | — | — | — | — | **FIXED_STRUCTURE_OR_LAYOUT** |
| — | visibility badge colours | warn / slate | — | — | — | — | **BEHAVIOR_OR_AUTHORITY_NOT_DESIGN** |
| — | archive name / description / author | — | — | — | — | — | **PROFILE_OR_CONTENT_NOT_DESIGN** |
| — | banner | never rendered by `.rd` | — | — | — | — | **NOT_YET_DECIDED** — owner call: give Reader a masthead banner slot, or drop `banner` from `allowedDesignControls` |

**13 mutable coordinates** (Channel Hub v1 has 14 — comparable, deliberately not larger).

### 21.3 Readability philosophy applied to Reader

Reader is the one recipe where long-form legibility *is* the product, so the
global creative-freedom posture needs one recipe-specific narrowing:

- **Broad exact-hex freedom** on R-01, R-03, R-05, R-06, R-07, R-09, R-10, R-13.
- **Structured paint (solid / linear / radial)** on R-01, R-06, R-11, R-13 only —
  the four true beds. Never on text.
- **`reading_canvas.bodyColor` (R-12) keeps a hard 4.5:1 floor** and gets no paint
  kind. An owner may tint the reading ink; they may not make an essay hard to read.
- **Reading body family, size, line-height and measure stay FIXED_READABILITY.**
  This is the explicit answer to §10.3's question: *the display title (R-04) may be
  as expressive as the owner likes; the body may not.*
- **`masthead.titleColor` uses the large-text 3:1 relationship**, exactly as
  Channel Hub v2 corrected for `domain_mast.verseTitleColor`. `.rd-mast h1` is
  `clamp(34px, 5vw, 56px)` at weight 600 — its floor is 34px, comfortably past the
  24px large-text threshold at every band. Guard it the same way: read the real
  stylesheet in the contract suite and fail if the floor ever drops below 24px.
- **`archive_canvas.metaColor` (R-08) keeps 4.5:1** — and F-17 must be fixed
  *before* the contract freezes, or the recipe ships a canonical default that
  violates its own declared floor.
- Focus, selection, active, featured and link states must stay distinguishable on
  every approved paint — which requires F-18 (an authored focus ring) first.
- Errors name the conflicting foreground and background in ordinary language, per
  the existing global `colorRepair` authority. No new error vocabulary needed.

---

## 22. Proposed preview catalog

**6 surface previews + 1 composition preview.**

| loader key | renders | states |
|---|---|---|
| `loader.reader.preview.shell.v1` | `.rd` canvas + chrome + nav | default · owner · narrow |
| `loader.reader.preview.masthead.v1` | `.rd-mast` | short name · 40-char name · zero-count |
| `loader.reader.preview.archiveCanvas.v1` | latest + 2 featured + 3 work rows | normal · dense · single · empty |
| `loader.reader.preview.topicFilters.v1` | 6 chips | default · selected · overflow-scroll |
| `loader.reader.preview.readingCanvas.v1` | `.rd-readerview` head + deck + 2 body paras + source | Ink · Paper · long title |
| `loader.reader.preview.referenceShelf.v1` | 4 rows, one per resource type, + rail variant | normal · long label · empty · members-badged |
| `loader.reader.compositionPreview.v1` | whole archive at 1440 / 768 / 390 / 200% | owner · reader · empty · error |

**Adapter requirement.** `ReaderView` and `ReaderReferenceShelf` are already pure
presentational components and can render directly from a props fixture — **no
adapter needed**. `ReaderArchiveBlock` **cannot**: it calls `useVerse()`,
`useVerseManifest()`, `useVerseRuntime()`, `axios` and `createVerseResourcesClient`
at the top level. The composition preview therefore needs a thin
`readerCompositionAdapter` that reproduces the block's *markup* from a static
scene — the same pattern Channel Hub used for `switchboard.compositionPreview.v1`.
`ReaderComposer` is preview-only (never interactive in the Studio).

All fixtures use deterministic synthetic content ("The Ink Archive", "E. Marchetti",
Papers/Sources/Notes) — no production or member data — and the composition frames
carry the standard fixture watermark.

---

## 23. Proposed control catalog

**Zero new control kinds.** All 15 global control modules already exist and cover
Reader completely.

| coordinate | control key | scope / target | dependencies | reset | validation | compact bands |
|---|---|---|---|---|---|---|
| R-01 canvasBackground | `paint.surface.v1` | verse | — | inherit → recipe default | paint schema; bed for R-02/R-05/R-08 | inherit |
| R-02 interfaceFontFamily | `typography.family.v1` (UI vocab) | verse | — | inherit | closed enum | inherit |
| R-03 accent | `color.solid.v1` | verse | — | inherit | 3:1 non-text vs R-01 | inherit |
| R-04 titleFontFamily | `typography.family.v1` (**display vocab**) | verse | — | inherit | closed enum | inherit |
| R-05 titleColor | `color.solid.v1` | verse | reads R-01 | inherit | **3:1 large-text** | inherit |
| R-06 cardBackground | `paint.surface.v1` | verse | — | inherit | paint schema | inherit |
| R-07 workTitleColor | `color.solid.v1` | verse | reads R-06 | inherit | 4.5:1 | inherit |
| R-08 metaColor | `color.solid.v1` | verse | reads R-01 **and** R-06 | inherit | 4.5:1 on both beds | inherit |
| R-09 chipSelectedBackground | `color.solid.v1` | verse | — | inherit | 4.5:1 vs R-10 | inherit |
| R-10 chipSelectedLabelColor | `color.solid.v1` | verse | reads R-09 | inherit | 4.5:1 | inherit |
| R-11 inkBackground | `paint.surface.v1` | verse | — | inherit | paint schema | inherit |
| R-12 bodyColor | `color.solid.v1` | verse | reads R-11 | inherit | **4.5:1, hard** | inherit |
| R-13 shelfRowBackground | `paint.surface.v1` | verse | — | inherit | paint schema | inherit |

**Belongs elsewhere, not in the Studio:** archive name/description and author bio
(**profile/content authority — and they need an editor built first, F-06**);
visibility badge colours (behaviour); topic vocabulary (content); reading measure,
body family and body size (**nowhere — FIXED_READABILITY**).

**Retire on integration:** the legacy `designCustomize` sheet for Reader, and the
seven `allowedDesignControls` entries that are no-ops (F-08). Reader should follow
the Channel Hub precedent — once a Verse is bound, the legacy design intent is
retired for it by `isLegacyChannelHubDesignIntentRetired`-equivalent routing.

---

## 24. Reader preset-family direction

**Recommended v1 count: 6.** Channel Hub shipped ten because it has ten distinct
surface families; Reader has six, and a Reader preset must read coherently in
**both** the archive and the reading canvas, which is a stronger constraint.

| # | direction | axis it owns | light/dark |
|---|---|---|---|
| 1 | **Ink Archive** (canonical default) | warm near-black + brass, Cormorant/Spectral | dark |
| 2 | **Ivory Dossier** | paper-light archive to match the existing Paper reading mode | **light** |
| 3 | **Scholarly Slate** | cool graphite + restrained blue, tighter display face | dark |
| 4 | **Independent Press** | high-contrast editorial, expressive display title, near-white body | dark |
| 5 | **Field Notes** | low-chroma olive/ochre, quiet chips, reference-forward | dark |
| 6 | **High-Legibility** | maximum contrast, largest safe meta colour, plainest display face | **light** |

**Requirements every preset must satisfy**
- **Both surfaces, coherently.** A preset must define the archive bed *and* the
  reading bed, and both must be checked. A preset that only recolours the archive
  is not a Reader preset.
- **Distinctiveness.** No two presets may differ only in accent hue. Each must move
  at least two of: canvas paint, display family, card bed, chip treatment.
- **Light/dark balance.** 4 dark / 2 light. Reader's identity is archival-dark; a
  paper-light option is genuinely wanted (the Paper reading mode already proves it),
  but light must not become the majority.
- **Typography safety.** Every preset uses the fixed Spectral reading body. Presets
  differ in the *display* face only. #6 is the accessibility preset and must clear
  4.5:1 on **every** text coordinate including R-08.
- **Contrast proof, not assertion.** Each preset is validated by the existing
  contrast authority at freeze time, exactly as the Channel Hub ten were.

---

## 25. Test / build / browser results

### Backend

| suite | result |
|---|---|
| `tests/readerMetadataContract.mjs` | **59/59 passed** |
| `tests/readerCatalogCompilerContract.mjs` | **66/66 passed** |
| `tests/readerWorkAdapterContract.mjs` | **26/26 passed** |
| `tests/builderCatalogCompilerConsistency.mjs` | **99/99 passed** |
| `tests/recipeInstanceHelpers.mjs` | **35/35 passed** |
| `tests/resourcePacksContract.mjs` | **56/56 passed** |
| `tests/verseResourcesContract.mjs` | **127/127 passed** (exit 0) |
| `tests/verseResourceModerationContract.mjs` | **23/23 passed** (exit 0) |
| `tests/designStudioShapeContractFoundation.mjs` | **27/27 passed** |
| `node --check verseService.js`, `readerMetadata.js` | clean |

> Two suites print an alarming stack trace (`Error: audit down`,
> `VERSE_RESOURCE_TABLES_ABSENT`). Both are **deliberate negative-path fixtures
> inside passing assertions**; both exit 0.

### Frontend

| item | result |
|---|---|
| `npm run build` | ✅ built in 19.28s (pre-existing >500 kB chunk warning, unrelated) |
| `eslint` on all Reader sources | ✅ **clean, 0 problems** |
| `tests/visual/reader-phase5.spec.ts` | **3/3 passed** |
| `tests/visual/reader-deep-recon.spec.ts` (new) | **15/15 passed**, 51 frames + measurements |
| `tests/visual/reader-deep-recon-b.spec.ts` (new) | **4/4 passed** |
| `tests/visual/phase10b-evidence.spec.ts` | **2 failed / 11 passed** |

**Classification of the two failures — UNRELATED PRE-EXISTING.** Both are in the
Verse *preview/creator* surface (`/main/phase10b-preview/preview`), use a
`gallery_showcase` fixture, and assert copy ("Rora support", "Behavior posture",
"Domain structure") that still exists in `VersePreviewPage.jsx:352–384` but is no
longer reachable through the mocked route. Nothing in the Reader path is involved,
and my worktree contains no change that could affect them. **Stale assertions
after an authorized change elsewhere. No test was weakened.**

### Browser accessibility

axe-core (serious+critical, `.rd`-scoped): 2 violations on the archive surface at
both 1440 and 390; **0 on reading, paper reading, references, composer and error**.
Full detail in §19.2.

---

## 26. Migration verdict

**No migration is required.**

- No schema change. Reader owns no table; F-01/F-02/F-03 are all **code** fixes
  (send the full payload; add a visibility predicate).
- No data rewrite. All 3 live works are `public`, `text_only/column/reader`, with
  well-formed `metadata.reader`. The destructive path has never fired
  (`updated_at == created_at` on all three).
- No content rewrite. Topic keys are already slugified; one empty `topicKey` falls
  back correctly client-side.
- The only durable-state cleanup is optional and non-destructive: the archived
  drift instance on verse 208 (OBS-01) should be *excluded* from fleet binding, not
  repaired.
- If F-05 is fixed by deriving completion from state, existing `verse_setup_tasks`
  rows can simply be ignored by the derivation — no backfill, no deletion.

---

## 27. Recommended implementation — two passes

The brief permits up to three. **Pass 3 collapses into Pass 2**: there are three
Reader instances, one of which has content. A separate fleet-binding pass would be
manufactured work.

### Pass 1 — Bounded canonical closure *(logic + tightening, no redesign)*

**Security / correctness (must land first)**
1. **F-01/F-02** — make the ☆ toggle non-destructive. Preferred: a dedicated
   partial-update path that sends only `reader`; minimum viable: send the work's
   current `caption`, `visibility`, `media` and `hashtags` alongside `reader`.
2. **F-03** — enforce `rora_posts.visibility` for self-verse reads. **Owner
   decision required** on placement: a predicate in the feed-pool RPC (fixes every
   recipe at once) vs a JS filter in `getFeed`/`getFeedItem` (smaller blast radius).
   Whichever is chosen, `enrichReaderFeedItemsMetadata` must stop attaching
   metadata for works the viewer may not see.
3. **F-11** — stop deriving work authority from `viewerCanManage`. Split
   `canManageWorks` (role only) from `canManageResources`.
4. **F-06** — resolve the three dead setup tasks. Either build an "Edit archive
   identity" owner sheet (name + description + a real author bio field) **or**
   remove the tasks and the false About notice. *Building the sheet is
   recommended — an archive whose description can never be changed is a genuine
   product hole, and it also unblocks task #1 and #2 honestly.*
5. **F-07** — wire edit. `openCompose(work)` from the work row and the reading view;
   this also unblocks detach-reference and re-topicing.
6. **F-04** — honour `nextCursor`; add a bounded "Load more"; derive counts from the
   real total, not the loaded page.
7. **F-05** — derive setup completion from real state, following
   `showcaseWallBlock.jsx:311`.

**Presentation / responsive / accessibility (bounded, identity preserved)**
8. **F-17** — raise `--rd-faint` to ≈0.55 (clears 4.5:1 on `#0a0908`). One token.
9. **F-18** — author a recipe-owned `:focus-visible` ring on brass, uniform width.
10. **F-16** — give `.rd-topics` children `role="tab"` + `aria-selected`; convert
    `.rd-work` from `div[role=button]` to a real link/button wrapper with the
    Feature/Share controls as siblings, not descendants.
11. **F-14/F-10** — `display: block` on `.rd-ref .info .t/.d` and
    `.rd-railref .t/.ty`. Two rules.
12. **F-09** — complete the `.paper` overrides: `.rd-sec h2`, `.rd-ref` (+ `.ic`,
    `.info .t`, `.info .d`), `.rd-ghostbtn`, `.rd-seg`, `.rd-rv-related` border.
13. **F-15** — make the note overlay a real dialog: `role="dialog"`,
    `aria-modal`, `aria-labelledby`, focus in, Escape to close, focus restored.
14. **F-12/F-13** — pass `loading` to `ReferenceRailPreview`; scope the feed error
    to the works index instead of the page.
15. **F-19/F-20/F-21/F-22/F-23/F-24/F-26/F-27** — the P3 batch: collapse the setup
    strip to a summary row on phone; reserve launcher space in the wrapped chrome;
    `max-width: 680px` on the reading canvas; let the 768 chrome wrap; distinguish
    curator from archive when there are no works; add `<main>` + a skip link;
    raise `.rd-alink` / `.rd-setup .x` to 44px; add a pending state to ☆.

*Explicitly out of scope for Pass 1: any layout change, any new colour language,
any typography change, the Runtime Model extraction (F-25/F-28), OBS-03/OBS-04.*

### Pass 2 — Contract, Studio integration, binding and certification

16. Owner approves the 13-coordinate mutable ledger (§21.2) and the two
    `NOT_YET_DECIDED` calls (masthead banner slot; whether Paper mode becomes a
    preset axis rather than a runtime toggle).
17. Author `readerShapeContract.mjs` — 6 surfaces, 13 coordinates, immutable
    invariants (`readingTypography.immutable`, `readingMeasure.immutable`,
    `focusRing.recipeOwned`, `layoutTopology.immutable`, `spacingAndDensity.immutable`,
    `motion.recipeOwned`, `entities.cannotCreateDeleteReorder`,
    `postingCapability.immutable`, `responsiveComposition.rendererOwned`), the
    `owner_to_audience` participation semantics, the mutation envelope, semantic
    slots (works · reading · topics · author · references), resource slots
    (`verse.library`, `metadata.reader.resourceIds`) and canonical dispositions.
18. Author `readerTokenProjection.mjs` mapping resolved semantic values onto the
    `--rd-*` layer.
19. Ship 6 preview modules + 1 composition preview + the composition adapter (§22),
    and register 13 control bindings against the existing global controls (§23).
20. Author 6 presets (§24) with contrast proofs.
21. Register in `PRODUCTION_SHAPE_CONTRACT_REGISTRY` — **source authority only**,
    stamping nothing, exactly as Channel Hub did.
22. Classify the fleet: bind **183, 189, 190**; **exclude 208** (OBS-01). Set the
    future-instance default-binding policy.
23. Retire the legacy `designCustomize` intent for bound Reader verses and drop the
    seven no-op `allowedDesignControls` entries (F-08).
24. Live browser certification at all seven viewports, Apply + rollback proof,
    packaging/isolation tests, and the Reader handoff report.

---

## 28. Required final answers

**Is Reader's core logic safe and complete?**
Safe in its *shape* — one normalizer, a manifest-derived server guard that never
trusts the client, fail-closed cross-verse resource validation, and no signed URL
in any canonical payload or rendered component. **Not complete, and not safe in
two specific writes:** featuring a work destroys its body and forces it public
(F-01/F-02), and post-level visibility is never enforced on read (F-03).

**Can Reader do everything its current UI claims?**
No. It claims work editing, topic management, archive-description editing, author
bio editing, moderator featuring, private/members works, and a 7-step readiness
checklist. Of those, editing is unreachable, topic management and bio/description
editing do not exist, moderator featuring 400s, private works are not private, and
the checklist is cosmetic.

**Which capabilities are missing vs merely hard to discover?**
*Missing (no implementation):* delete/archive a work, publication state, drafts,
topic CRUD, author bio, archive-description editing, pagination, work URLs.
*Implemented but unreachable:* **work editing** — one line (`openCompose(work)`).
*Hard to discover:* featuring (only via ☆ on hover in a card foot), the Paper
reading mode (unlabelled segmented control), and "Add reference" (a small text
link, not a button).

**How much work is logic, UI polish, contract, and Studio integration?**
Roughly: **logic ≈ 45%** (7 items, 3 of them security/correctness), **UI/UX polish
≈ 20%** (15 bounded items, no layout change), **contract ≈ 15%**, **Studio
integration ≈ 20%** (previews, controls, presets, projection, binding).

**Does Reader require a migration?**
**No.** See §26.

**Is a redesign justified?**
**No — and the evidence is unusually clear.** Zero horizontal overflow on 30 of 30
measurements from 320px to 200% zoom; every breakpoint renders the same recipe
generation; 0 serious/critical axe violations on five of seven surfaces; gold used
only for hierarchy and action; a genuinely exemplary empty state. Every visual
finding is a *token, a display property, or a missing override* — none is a layout
or system failure. The §3.1 concerns resolve as: metadata legibility **is** a real
defect (one token); the wide canvas **does** leave dead space above the fold
(bounded); the setup strip **does** overwhelm on phone (bounded); long identity text
is **capped upstream**; the surfaces **do** belong to one system; gold **is**
disciplined; tablet/phone **do** preserve the identity. Verdict:
**REDESIGN_NOT_JUSTIFIED.**

**What exactly must be mutable, fixed or owner-decided?**
13 mutable coordinates (§21.2). Fixed: reading body family/size/line-height/measure
(FIXED_READABILITY), mono kicker + drop cap + Paper palette (FIXED_RECIPE_IDENTITY),
grid/spacing/radius/motion/focus-ring (FIXED_STRUCTURE_OR_LAYOUT). Owner-decided:
(a) the masthead banner slot; (b) whether Paper mode becomes a preset axis or stays
a runtime toggle; (c) whether F-03 is fixed in the RPC or in the service; (d) whether
F-06 is resolved by building the identity editor or by deleting the dead tasks.

**How many presets/previews/controls are justified?**
**6 presets, 7 previews (6 surface + 1 composition), 13 control bindings, 0 new
control kinds.**

**Can implementation reasonably finish in one continuous execution with three
passes or fewer?**
**Yes — in two.** Pass 1 is ~22 bounded edits across 4 files plus one service
change. Pass 2 is the standard contract/Studio sequence with a 3-instance fleet.
Pass 3 collapses into Pass 2.

**What blocks contract freeze, production binding and live certification?**
Freeze is blocked by **F-01, F-02, F-03, F-06** (an interface must not be frozen
while it lies about authority) and by **F-17 + F-18** (the contract cannot declare
a 4.5:1 floor for `metaColor` while the canonical default measures 2.93:1, and it
cannot declare `focusRing.recipeOwned` while no focus ring exists).
Binding is additionally blocked by the OBS-01 drift classification.
Live certification is blocked by nothing beyond Pass 1 landing and deploying.

---

## 29. Exact stop statement

This recon is complete. It performed **no production implementation**: no Reader
source was modified, no UI or backend fix applied, no migration or database write
executed, no work created/edited/published/featured/archived/deleted, no live
author data, topic, reference, Resource or setup state changed, no Shape Contract
constructed or frozen, no Design Studio registration, no preset or preview/control
module authored, no Verse bound, and nothing committed, pushed or deployed.

The only durable additions are this report, the fixture-only evidence under
`docs/reports/self-verse-variant-layer/reader/reader-deep-recon-evidence/`, and the
two additive recon spec files named in §2 (owner's call whether to keep them). The
temporary read-only database probe was deleted, and the incidental screenshots
written by the pre-existing `phase10b-evidence` suite were cleaned.

**Two decisions are required before Pass 1 can start:** where F-03's visibility
enforcement lands (shared RPC vs Reader-adjacent service filter), and whether F-06
is resolved by building the archive-identity/author editor or by deleting the three
dead setup tasks.

**Stopping for owner review.**
