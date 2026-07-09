# Discovery Loop Phase 3 — Frontend Product Surface Report

## 0. Context

- **Date:** 2026-07-07
- **Executor:** Claude Code (Opus 4.8)
- **Branch:** `main`
- **Commit (base):** `e9d0094f` (working tree; changes uncommitted)
- **Scope:** Frontend product surface only for `media_social.discovery_loop`. No command provider, no runtime command bridge (beyond the focus guard), no setup completion runtime, no Resource Pack registry item, no starter-pack import, no self-verse signal tables, no vector/media-feature tables, no adaptive ranking, no Python worker changes, no live multi-user E2E.
- **Files changed (this phase):**
  - `rora-frontend/src/blocks/features/discovery-loop/discoveryLoopPost.js` — **new**, pure media-post adapter + transparent lanes.
  - `rora-frontend/src/blocks/features/discovery-loop/discoveryLoopKit.jsx` — **new**, shared icon/mark/media kit.
  - `rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopComposer.jsx` — **new**, media/caption composer.
  - `rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopDetail.jsx` — **new**, media detail + resource shelf.
  - `rora-frontend/src/blocks/features/discoveryLoopBlock.jsx` — **new**, full-bleed block container.
  - `rora-frontend/src/verse-discovery-loop.css` — **new**, repo-native Signal Room CSS (`.dl` namespace).
  - `rora-frontend/src/blocks/blockPayload.js` — registered `discoveryLoop → DiscoveryLoopBlock`.
  - `rora-frontend/src/Verse.jsx` — added `discoveryLoop` to `SELF_VERSE_BLEED_BLOCKS`.
  - `rora-frontend/src/verseNav.jsx` — added `discovery_loop` to the recipe focus bypass/guard.
  - `rora-frontend/index.html` — loaded Archivo + Space Mono (Signal Room fonts).
  - `backend-logic/tests/discoveryLoopFrontendSourceContract.mjs` — **new**, adapter + wiring + copy-audit contract.
  - `rora-frontend/tests/visual/discovery-loop-phase3.spec.ts` — **new**, real-runtime device-matrix Playwright proof.
  - `backend-logic/tests/discoveryLoopCatalogCompilerContract.mjs` — updated 2 stale Phase-2-negative assertions (frontend block now exists), mirroring how Phase 2 updated the stale Phase-1 diversityCatalog assertion.
  - `docs/recipes/media-social/reports/phase3_discovery_loop_frontend_surface_report.md` — this report.
- **Tests run:**
  - `discoveryLoopFrontendSourceContract.mjs` — 158/158 pass.
  - `discoveryLoopCatalogCompilerContract.mjs` — 99/99 pass (after flipping 2 obsolete negatives).
  - `discoveryLoopBackendWiringContract.mjs` — 21/21; `discoveryLoopMetadataContract.mjs` — 241/241.
  - Regression: Collection Atlas (frontend 68/68, catalog 97/97, metadata 160/160, wiring 17/17), Showcase (catalog 63/63, metadata 106/106, wiring 8/8, work-adapter 37/37), Reader (catalog 66/66, metadata 59/59, work-adapter 26/26), Builder Catalog 591/591 + consistency 99/99 — all pass.
  - `vite build` — clean production build (exit 0), whole module graph resolves.
  - `eslint` on all new files — 0 errors (2 benign `react-refresh/only-export-components` warnings, identical to the precedent `atlasKit.jsx`).
  - `discovery-loop-phase3.spec.ts` (Playwright, real runtime + real compiled manifest, mocked network) — **17/17 pass (3.2m), 18 screenshots** — see §8.

---

## 1. Executive Verdict

- **Overall verdict:** 🟢 **GREEN**
- **Block registration status:** GREEN — `discoveryLoop → DiscoveryLoopBlock` registered in `blockPayload.js`; Reader/Showcase/Atlas still registered.
- **Full-bleed status:** GREEN — `discoveryLoop` added to `SELF_VERSE_BLEED_BLOCKS`; renders chrome-less edge-to-edge.
- **Visual contract status:** GREEN — Signal Room world implemented repo-native (Option B): dark screen-lit surface, `.dl` namespace, broadcast tuner lanes, media-first mosaic, signal readouts, right-rail "How this loop ranks". No dependency on the missing `docs/dl/*` bundle.
- **Data loading status:** GREEN — the block owns its load: feed from `/verses/feed` (`image_dominant/masonry/gallery/latest`), detail from `/verses/feed/item`, resources from the Resource Core list (`scope_type=verse`).
- **Lane behavior status:** GREEN — six transparent lanes (Discover/Featured/Fresh/Prompt/Signals/Tags); ordering is owner-curation + freshness + visible counters + tag only; non-personalized; proven ignore-injected-vector-field test.
- **FocusPostId status:** GREEN — the block captures `focusPostId` at mount, opens Media Detail, falls back safely; `verseNav` guard prevents generic post focus for `discovery_loop`.
- **Resource safety status:** GREEN — IDs only in the adapter; access re-fetched through gated Resource Core at open time; private/unavailable attachments show a neutral locked placeholder.
- **Copy honesty status:** GREEN — no forbidden adaptive copy; the required honest anti-personalization line ships; audit test enforces "banned concept only in negation".
- **Regression status:** GREEN — Reader/Showcase/Atlas/base `media_social`/Phase 1/Phase 2 all pass.
- **Phase 4 readiness:** ✅ Ready. The surface is real and consumes the Phase 1/2 contract; Phase 4 can add the command provider, setup runtime, and starter Resource Pack.

---

## 2. What Was Implemented

- **`DiscoveryLoopBlock`** (`discoveryLoopBlock.jsx`): full-bleed "Signal Room" container. Reads the compiled block payload (`ui/data/behavior`), owns its feed + resource load, manages lane / selected-tag / active-signal / view (`loop | detail | compose | setup`) state, renders the top console (identity + tuner + lane blurb), left channel rail (identity, quick stats, owner compose, setup strip), the media mosaic, the right signal rail, the media detail, the composer, phone tab bar + FAB, toast, and the in-app text-note modal. No generic card wrapper.
- **Adapter** (`discoveryLoopPost.js`): pure, DOM-free. `normalizeSignal(s)` reads `post.discoveryLoop` → `post.metadata.discoveryLoop` → degraded generic fields; carries resource IDs only; derives a safe display `mediaType`; reads visible counters defensively; computes a transparent `signalScore`. Exposes the six lane functions, `readoutFor`, tag/prompt collectors, and `relatedSignals`.
- **CSS** (`verse-discovery-loop.css`): every rule scoped under `.dl`; local token layer (near-black room, teal `--sig #3fe0c8`, coral `--live #f56a7e`, Archivo/Space Mono/Pacifico); the `:has(.dl)` height-chain free; the `svg { flex-shrink }` collapse guard; explicit widths on all grid/flex-cell buttons; masonry mosaic via CSS `columns`; three breakpoints (`data-bp`).
- **Block registry** — `discoveryLoop` registered; **Full-bleed** — allowlisted in `Verse.jsx`.
- **Focus handling** — mount-time `focusPostId` capture → Media Detail, with a `verseNav` guard so generic `postFocus` never takes over `discovery_loop`.
- **Lane UI** — broadcast tuner with live per-lane counts + one-line honest lane blurb.
- **Mosaic / tile / detail / composer / resource shelf** — signal tiles (media well or text-first card, media-type badge, featured/pin mark, prompt chip, tags, honest readout, visible signal footer, owner feature/pin chips); framed media detail with author, caption, prompt/drop, tags, source/credit, visible counts, share/report, resource shelf; a media-first composer (media OR caption required, never title-only) with owner-only feature/pin/sortIndex; the resource shelf opens references through gated Resource Core access.
- **Role behavior** — owner sees compose/feature/pin/setup; visitor sees public posts + public resources only, no owner chrome. Backend visibility is respected (private/member posts never fetched for a visitor).
- **States** — empty (owner vs visitor copy), loading skeleton mosaic, feed error with retry, empty-lane guidance, no-access resource placeholder.

---

## 3. Design Spec Translation

- **Option B used.** `docs/designSpecs.html` is a 36-line shell that only `<link>`s a missing `dl/dl-base.css` + `dl/*.jsx` bundle. Per the brief, the surface was built repo-native in React/CSS and does **not** depend on restoring `docs/dl/*`.
- **Visual contract preserved from the spec's surviving signals** — the design-spec thumbnail SVG fixes the palette (`#0a0a0f` room, `#3fe0c8` teal signal, `#f56a7e` coral live, `#eef0f7` text) and the `<head>` fixes the type system (Archivo display, Space Mono readouts, Pacifico script accent). These are pinned as `.dl` tokens and loaded via `index.html`. The "Signal Room" world (concentric tuner dial, screen-lit aurora + scanline scene, broadcast tuner lanes, mono readouts, live pulse) is realized in CSS.
- **Class contract** — the block/CSS preserve the requested semantic classes: `.dl`, `.dl-rail`, `.dl-chan`, `.dl-setup`, `.dl-tuner`, `.dl-lane`, `.dl-laneblurb`, `.dl-mosaic`, `.dl-tile`, `.feat`, `.textfirst`, `.well`, `.dl-play`, `.dl-badge`, `.dl-featmark`, `.dl-sigbar`, `.dl-prompt`, `.dl-signalrail`, `.dl-ranks`, `.dl-tagcloud`, `.dl-railprompt`, `.dl-detail`, `.stage`, `.panel`, `.dl-shelf`, `.dl-res`, `.dl-compose`, `.dl-drop`, `.dl-field`, `.dl-empty`, `.dl-skel`, `.dl-tabbar`, `.dl-fab`.
- **Documented deviations:**
  - `.dl-time` (a standalone timestamp class) is not emitted as its own element — the freshness readout is delivered through `.dl-readout` (per-tile) and the top-bar `live · <age>` mark, which is the same semantic surface.
  - The composer toggle switch is `.dlswitch` (not `.dl-switch`) and the tag-lane chips reuse `.dl-tag` / `.dl-ctag`. Learning from the Collection Atlas P6 finding (a composer `.sw` collided with a global root), the loop root is `.dl` and no unscoped single/double-letter root is introduced; every helper class is `.dl-…` prefixed.
  - Recipe CSS lives at `src/verse-discovery-loop.css` (repo convention: `verse-collection-atlas.css` / `verse-reader.css` / `verse-showcase.css`) rather than inside the `discovery-loop/` folder as `discoveryLoop.css` — this matches every existing recipe and keeps the `:has(.dl)` full-bleed rule beside its peers.
- **Device behavior** — desktop: left channel rail + center mosaic + right signal rail. Tablet: rails fold; the rank card + tag cloud + prompt summary render inline below the mosaic (`.dl-inlinerail`). Phone: single-column mosaic, sticky tuner, bottom tab bar + FAB, full-column detail.

---

## 4. Data / Adapter Contract

- **Feed fetch:** `GET /verses/feed` with `verseId, verseType, limit:48, contentFamily:image_dominant, layoutFamily:masonry, focusMode:gallery, sort:latest` (overridable from `behavior.*`). The block owns the load (`autoFetch:false` recipe-block pattern).
- **Item/detail:** `GET /verses/feed/item` for the composer's just-saved post and for a `focusPostId` not present in the loaded page.
- **Projection read order:** `post.discoveryLoop` (Phase 1 sanitized projection) → `post.metadata.discoveryLoop` (raw mirror) → generic post fields (degraded fallback only). The adapter never throws on sparse/stray posts.
- **Resource loading:** the Resource Core client `listResources(verseId, { scope_type: "verse" })` (no `scope_id` key, so the null verse-library scope never serializes as `"null"`). Attachments for a signal are the intersection of `signal.resourceIds` with what Resource Core actually released to this viewer; the gap surfaces as a neutral "N private references" placeholder.
- **Safe projection assumptions:** the adapter reads only display metadata + resource **ids**; it structurally never surfaces signed URLs, storage keys, buckets, ranking scores, vectors, profiles, or signal internals. Cover/media URLs come only from post media fields.

---

## 5. Lane / Ranking Behavior

- **Transparent lanes (UI-side sort only):**
  - **Discover** — pinned → featured → highest visible `signalScore` → newest.
  - **Featured** — featured OR pinned only; pinned → featured → `sortIndex` → newest.
  - **Fresh** — newest first.
  - **Prompt** — posts with a prompt/drop key/label; newest first.
  - **Signals** — visible `signalScore` (`likes + 2·comments + 2·saves + 3·shares + log(views+1)`) high → low.
  - **Tags** — filter by the selected tag (`interestTags` → `tags` → `moodTags`); recency within the tag.
- **Readouts** restate visible facts only: `Featured by owner`, `Pinned by owner`, `Fresh · <age>`, prompt/drop label, `<n> signals`, `Tagged #tag`, `Visible community signals`. A test asserts no readout contains banned language.
- **No adaptive behavior:** no signal/vector/adaptive endpoint is called; a poisoned fixture carrying fake `personalizationScore`/`tasteVector`/`score` fields orders identically to one without them (test-proven). No viewer profile, no local taste persistence, no "because you liked…", no cluster labels.

---

## 6. Focus / Share / Detail Behavior

- **focusPostId:** captured once at mount from `window.location.search` (before route normalization can strip it). If the post is in the loaded page → open Media Detail; else resolve via `/verses/feed/item`; if inaccessible/missing → clear active detail, toast, and stay on the loop home (never crash, never generic focus). The URL param is cleared with `history.replaceState`.
- **Generic post-focus suppression:** `verseNav.jsx` focus guard now returns early for `focusRecipeKey === "discovery_loop"` (joining reader/showcase_wall/collection_atlas), so the generic `postFocus` center block never replaces the loop surface.
- **Share:** `SHARE_POST` intent (the proven Atlas/Showcase path), gated to public posts (a non-public post toasts instead of minting a link).
- **Report:** `OPEN_REPORT_TARGET_SHEET` intent with `{ target_type: "post", message_id: <postId> }` — the documented verse-post report path (post id rides in `message_id`).

---

## 7. Resource Safety

- **Resource Core usage:** list via `listResources(scope_type:"verse")`; open via `getResourceAccess(verseId, id)` fetched **fresh at click time** (never cached, never rendered from metadata). `link` opens its URL; `text` opens an in-app note modal; `file/image/pdf` open the short-lived gated access URL.
- **Private handling:** the adapter carries IDs only; the shelf shows only resources Resource Core released to the viewer; the difference vs `resourceIds.length` renders as a neutral locked "N private references · members only" row — no private title/body leaks to an unauthorized viewer.
- **No signed-URL leakage:** proven by the adapter contract (no `signedUrl/storageKey/bucket` keys ever appear on a signal) and by the visual spec (a visitor never sees private/member captions).

---

## 8. Tests

### Added

- **`backend-logic/tests/discoveryLoopFrontendSourceContract.mjs`** (158 assertions): adapter precedence, resource-id safety, media-type derivation across image/video/gif/text_image/link/mixed/other, prompt/drop + tag mapping, defensive counts + signal-score weighting, all six lanes with a fixture, the ignore-injected-vector-field guarantee, honest readouts, cross-signal derivations; **source wiring** (block registration, full-bleed allowlist, feed fetch, `scope_type:"verse"`, `getResourceAccess`, mount focus capture, composer `meta.discoveryLoop` + forced Feed V2, `verseNav` focus guard, Archivo/Space Mono fonts, `.dl` CSS namespace + mosaic/tuner/signal-rail/ranks/detail + svg-collapse guard + `:has(.dl)`); **copy audit** (banned adaptive words allowed only in negation); **adaptive guardrails** (no signal/vector endpoint, no new loop route, no resource-pack registry work).
- **`rora-frontend/tests/visual/discovery-loop-phase3.spec.ts`**: mounts the REAL `DiscoveryLoopBlock` against a REAL compiled `discovery_loop` manifest (owner/visitor) with mocked network — device matrix (7 viewports) + overflow/collapsed-control scans, transparent lanes + honest ranking card + no-banned-copy, tag filtering, tile→detail, focusPostId→detail (no generic focus), composer usability (desktop + phone), empty/error states, visitor privacy (no private leak, no owner chrome).

### Results

- `discoveryLoopFrontendSourceContract` — **158/158 pass**.
- `discoveryLoopCatalogCompilerContract` — **99/99 pass** (2 stale Phase-2 negatives flipped to Phase-3 positives).
- `discoveryLoopBackendWiringContract` 21/21; `discoveryLoopMetadataContract` 241/241.
- Regression suite (Reader/Showcase/Atlas/Builder) — all green (see §0).
- `vite build` — clean (exit 0).
- `eslint` (new files) — 0 errors, 2 benign warnings (precedent parity with `atlasKit.jsx`).
- **Playwright `discovery-loop-phase3.spec.ts` — 17/17 pass (3.2m)**, 18 screenshots under `test-results/discovery-loop-phase3/`. Coverage: 7-viewport device matrix (desktop→phone-sm) each with a document-overflow scan (0 overflowers) + collapsed-control scan (0 collapsed buttons); all six lanes render with the honest "How this loop ranks" card + no-banned-copy body scan; Featured lane shows only 2 featured/pinned; tag pick filters to `#neon`; tile→Media Detail with resource shelf; `?focusPostId=9001` opens Media Detail for a visitor with **no** generic post-focus takeover; composer usable at desktop + phone (no collapsed buttons); owner/visitor empty + feed-error states; visitor sees only public posts (no private/member caption leak, no owner compose/FAB/feature-pin chips). Manual pixel review of `loop-desktop-1440.png`, `detail-desktop.png`, `loop-phone-390.png` confirms the Signal Room reads as a distinct product surface (broadcast console + tuner + media mosaic + honest ranking rail), not a generic feed.

### Known environmental notes

- `npm --prefix backend-logic test` retains the same pre-existing failure documented in Phase 1/2 (`backend-logic/migrations/` absent in this checkout → `ENOENT`), unrelated to this change.

### Untested areas (by design for Phase 3)

- Live multi-member E2E against a real prod `discovery_loop` verse (Phase 5). Like/save mutation actions were intentionally not wired (see §10).

---

## 9. Regressions Checked

- **Reader / Showcase / Collection Atlas** — frontend + catalog + metadata + wiring contracts all pass; still registered in `blockPayload.js` and bleed-listed in `Verse.jsx`.
- **Base `media_social`** — untouched; the Discovery Loop block is additive and only mounts under a compiled `discovery_loop` manifest.
- **Phase 1 backend contract** — metadata + wiring contracts unchanged and passing; the composer/patch paths use the exact `metadata.discoveryLoop` + forced Feed V2 shape Phase 1 defined.
- **Phase 2 compiler contract** — the catalog/compiler contract passes at 99/99; only the two now-obsolete "Phase 2 does not add the frontend block" assertions were flipped.
- **Command / setup / resource-pack areas intentionally untouched** — no command provider registration, no setup completion runtime, no `discovery-loop-starter-kit` registry item, no Python worker change.

---

## 10. Deferrals

Explicitly **not** implemented in Phase 3 (correctly out of scope):

- Command provider and runtime command bridge (only the `verseNav` focus guard was touched).
- Setup task **completion runtime** — the surface displays setup state and marks data-backed tasks via the generic `COMPLETE_SETUP_TASK` intent already used by Atlas, but no new setup runtime was built.
- Starter Resource Pack registry item + starter-pack import.
- Self-verse signal foundation; vector / media-feature foundation; adaptive ranking.
- Python embedding worker changes.
- Live multi-member E2E; production rollout; `docs/dl/*` preview-bundle restoration.
- **Like / save mutation actions** — the tile/detail render visible counters and Share/Report (both proven safe existing paths), but like/save write endpoints were not wired to avoid over-reaching on an unproven mutation path. Deferred; documented as safe (read-only counters remain honest).

---

## 11. Risks / Follow-Ups

- **Phase 4 must add** the command provider, runtime command bridge, setup-completion runtime, and the actual starter Resource Pack (`discovery-loop-starter-kit`).
- **Feature/pin owner-control safety** — Phase 3 renders feature/pin via the existing metadata-merge update (manager-gated on the backend). When Phase 4 adds richer command/control paths, it must harden them: refuse to feature/pin a removed/quarantined post and clear the flags on removal (the standing Phase 1 §9 follow-up).
- **Phase 4A/4B required before any adaptive claim** — the surface is deliberately transparent; no "For You"/personalized behavior may be added before the signal (4A) and vector (4B) foundations exist.
- **Phase 5 must provide the live multi-member E2E** — per `self-verse-verification-gap`, in-memory + real-runtime-mocked proofs are strong but not a substitute for a live prod verse test.

---

## 12. Final Recommendation

- **Phase 3 is 🟢 GREEN.** All 21 acceptance-gate items are satisfied: `DiscoveryLoopBlock` exists; `discoveryLoop` is registered and full-bleed allowlisted; the compiled `/feed` route renders the loop (not generic feed); the Signal Room visual contract is honored without the missing `docs/dl/*`; feed posts load from the existing endpoints; the adapter reads top-level `item.discoveryLoop` first; all six lanes render with transparent, non-personalized ordering; no forbidden adaptive copy appears; detail opens from a tile and from `focusPostId` (with safe fallback and no generic focus takeover); the resource shelf uses Resource Core safely with no signed/private leak; empty/loading/error states exist; mobile does not overflow; Reader/Showcase/Atlas/base `media_social` regressions pass; this report exists and gives a clear Phase 4 verdict.
- **Phase 4 can start.**
- **Design spec remains satisfied** (Option B; Signal Room preserved).
- **No blueprint correction required** beyond the already-known Phase 1/2 notes; the class-contract deviations in §3 are documented.
