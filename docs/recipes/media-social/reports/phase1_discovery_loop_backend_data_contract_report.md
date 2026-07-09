# Discovery Loop Phase 1 — Backend / Data Contract Report

## 0. Context

- **Date:** 2026-07-07
- **Executor:** Claude Code (Opus 4.8)
- **Branch:** `main`
- **Commit (base):** `e9d0094f` (working tree; changes uncommitted)
- **Scope:** Backend/data contract only for `media_social.discovery_loop`. No compiler, no frontend, no commands, no setup, no starter pack, no signals, no vectors, no adaptive ranking, no Python worker changes.
- **Files changed (this phase):**
  - `backend-logic/verseArch/recipes/discoveryLoopMetadata.js` — **new**, the metadata helper module.
  - `backend-logic/verseArch/verseService.js` — wired create / update / feed-list / feed-item + guard + enrichment.
  - `backend-logic/shareArch/shareService.js` — wired the recipe share branch.
  - `backend-logic/tests/discoveryLoopMetadataContract.mjs` — **new**, pure-helper contract tests.
  - `backend-logic/tests/discoveryLoopBackendWiringContract.mjs` — **new**, source-level wiring contract tests.
  - `docs/recipes/media-social/reports/phase1_discovery_loop_backend_data_contract_report.md` — this report.
  - _Not authored by this phase:_ `docs/blueprint.md`, `docs/designSpecs.html`, `docs/parking3.md`, and the `docs/recipes/media-social/` recon reports were already modified/untracked in the working tree before this session and were only **read**, never edited, here.
- **Tests run:**
  - `discoveryLoopMetadataContract.mjs` — 241/241 pass.
  - `discoveryLoopBackendWiringContract.mjs` — 21/21 pass.
  - Regression: `readerMetadataContract` 59/59, `showcaseMetadataContract` 106/106, `showcaseBackendWiringContract` 8/8, `collectionAtlasMetadataContract` 160/160, `collectionAtlasBackendWiringContract` 17/17, `readerWorkAdapterContract` 26/26, `showcaseWorkAdapterContract` 37/37 — all pass.
  - `node --check` clean on `verseService.js`, `shareService.js`, `discoveryLoopMetadata.js`.
  - `npm test` (`confidence.mjs`): 7/9 pass. The 2 failures are pre-existing and environmental (`backend-logic/migrations/` directory is absent in this checkout → `ENOENT`); they are unrelated to this change. The console-cleanup guard — the check this change could plausibly trip — **passes**.

---

## 1. Executive Verdict

- **Overall verdict:** 🟢 **GREEN**
- **Backend contract status:** GREEN — `discoveryLoopMetadata.js` implements normalize / merge / derive / resolve / project / share, plus enums, limits, and manifest/instance guards.
- **Feed projection status:** GREEN — feed-list batch enrichment and feed-item patch both attach a safe top-level `discoveryLoop` projection + visibility, only behind the manifest guard.
- **Share enrichment status:** GREEN — the existing `verse-post` share type is enriched via `buildDiscoveryLoopShareFields`; no new share type, no private-resource leak.
- **Resource validation status:** GREEN — same-verse validation with dependency-injected model, fail-closed on lookup error, and a 400 reject (not silent drop) on any invalid/foreign/missing resource.
- **Regression status:** GREEN — Reader, Showcase, Collection Atlas, work-adapter, and base media_social contracts all still pass; no behavior changed outside the guarded branches.
- **Phase 2 readiness:** ✅ Ready. The data contract is real and safe; the compiler can now declare `media_social.discovery_loop` and emit the `discoveryLoop` block against a stable metadata shape.

---

## 2. What Was Implemented

- **New metadata helper** (`discoveryLoopMetadata.js`), pure and DB-free except for the injected resource resolver, mirroring `collectionAtlasMetadata.js`:
  - Constants: `DISCOVERY_LOOP_KIND` (`media_post`), `DISCOVERY_LOOP_RECIPE_KEY` (`discovery_loop`), `DISCOVERY_LOOP_ARCHETYPE_KEY` (`media_social`), `DISCOVERY_LOOP_ALLOWED_SOURCE_TYPES`, `DISCOVERY_LOOP_ALLOWED_MEDIA_TYPES`, `DISCOVERY_LOOP_METADATA_LIMITS`, `DISCOVERY_LOOP_FIELD_KEYS`, `DISCOVERY_LOOP_FEED_V2`.
  - Functions: `normalizeDiscoveryLoopMetadata`, `mergeDiscoveryLoopMetadata`, `deriveDiscoveryLoopMediaType`, `resolveDiscoveryLoopResourceIds`, `projectDiscoveryLoopMetadata`, `buildDiscoveryLoopShareFields`, `isDiscoveryLoopManifest`, `isDiscoveryLoopRecipeInstance`, plus `dedupeResourceIds` and `slugifyDiscoveryKey`.
- **Create handling** in `createAestheticPost`, after the Collection Atlas block: guarded by `isDiscoveryLoopVerseContext`, normalizes `meta.discoveryLoop`, resolves caller role for manager fields, validates resources (fail-closed reject), server-derives `mediaType`, enforces the media-or-caption content requirement, attaches `metadata.discoveryLoop`, and forces `DISCOVERY_LOOP_FEED_V2`.
- **Update handling** in `updateAestheticPost`, after the Collection Atlas merge block: reads the existing post, merges `metadata.discoveryLoop` onto the existing value, preserves sibling metadata (rebuilds the full metadata column), re-validates resources, re-derives `mediaType`, enforces the manager-field guard, and forces `DISCOVERY_LOOP_FEED_V2`.
- **Feed-list projection**: `enrichDiscoveryLoopFeedItemsMetadata` batch-fetches `metadata` + `visibility` (the self-verse feed-pool RPC omits both) and attaches a sanitized top-level `discoveryLoop`; wired into `getFeed`'s recipe branch chain.
- **Feed-item projection**: `discoveryLoopItemPatch` in `getFeedItem` attaches `metadata` + `visibility` + the sanitized `discoveryLoop` projection, spread into the whitelisted response.
- **Share enrichment**: `shareService` imports `buildDiscoveryLoopShareFields` and adds a Discovery Loop branch to the mutually-exclusive `recipeShare` chain, mapping `title` and `summary` (caption → promptLabel → dropLabel) with the fallback title `Discovery Loop post on Rora`.
- **Resource validation**: `resolveDiscoveryLoopResourceIds` dedupes, caps at 50, validates same-verse ownership via injected `listResourcesForVerse`, validates the cover, and fails closed on lookup error.
- **Role-owned field guard**: `featured`, `pinned`, `sortIndex` are only writable when `ctx.isManager === true`; verseService computes `isManager` from `resolveVerseRoleForUser` (owner or `mod/moderator/admin`).
- **Feed V2 forcing**: create and update both spread `DISCOVERY_LOOP_FEED_V2` (camelCase) so the media loop semantics are stamped on every write.

---

## 3. Metadata Contract

Final implemented shape stored at `rora_posts.metadata.discoveryLoop`:

```js
metadata.discoveryLoop = {
  kind: "media_post",            // forced
  title: "string|null",          // optional, ≤160
  caption: "string|null",        // optional metadata caption override, ≤1200
  mediaType: "image|video|gif|text_image|link|mixed|other", // server-derived
  promptKey: "slug|null",        // ≤80, derived from label if omitted
  promptLabel: "string|null",    // ≤120
  dropKey: "slug|null",          // ≤80, derived from label if omitted
  dropLabel: "string|null",      // ≤120
  tags: ["string"],              // ≤16, each ≤40, deduped ci
  moodTags: ["string"],          // ≤8, each ≤40, deduped ci
  interestTags: ["string"],      // ≤16, each ≤40, deduped ci
  sourceType: "original|link|resource|remix|reference|other", // default original
  sourceLabel: "string|null",    // ≤160
  sourceUrl: "string|null",      // http/https only, ≤2000
  credit: "string|null",         // ≤200
  featured: false,               // MANAGER-OWNED
  pinned: false,                 // MANAGER-OWNED
  sortIndex: null,               // MANAGER-OWNED finite number or null
  resourceIds: ["resource-id"],  // unique, ≤50, same-verse
  coverResourceId: "resource-id|null",
  capturedAt: "ISO string",      // default now on create, preserved on update
  updatedAt: "ISO string"        // server-owned, always now
}
```

**Deviations from the draft blueprint (all authorized by the parking3 Phase 1 brief, which is the current phase authority):**

- Enums follow the parking3 canonical shape, not the earlier Phase -1A draft:
  - `mediaType` = `image|video|gif|text_image|link|mixed|other` (draft had `image|video|mixed|link|text`).
  - `sourceType` = `original|link|resource|remix|reference|other` (draft had `original|repost|reference|resource|external|unknown`); default is `original`.
- `caption` cap is **1200** (parking3 limits), not the draft's 500.
- `credit` cap is **200** (parking3 limits), not the draft's 160.
- Draft-only fields `promptDescription`, `mediaRole` are **not** part of the Phase 1 canonical shape (parking3 omits them) and are structurally dropped.
- `DISCOVERY_LOOP_FEED_V2 = { contentFamily: "image_dominant", layoutFamily: "masonry", focusMode: "gallery" }` — exactly the parking3/Phase-0 shape. The draft's extra `compositionMode: "image_first"` is **not** included; the Phase 1 brief's Feed V2 contract omits it, and Showcase precedent forces the same three keys. (Composition mode can be added by the compiler in a later phase if the block requires it.)
- **Structural stripping** is the security wall: `normalize` only ever copies `DISCOVERY_LOOP_FIELD_KEYS` into output, so every rejected ranking/vector/profile/signal field (`loopScore`, `rankingScore`, `personalizationScore`, `viewerScore`, `tasteVector`, `embedding`, `clusterIds`, `hiddenForUsers`, `interestWeights`, `profile`, `vector`, `signals`) and any unknown key is dropped, never persisted.

---

## 4. Create / Update Behavior

- **Content requirement:** Discovery Loop is media-first, so it is **not** exempt from the media-or-caption check (unlike text-first Reader/Atlas). A post is accepted only if it has uploaded media, a post-level caption, **or** a `discoveryLoop.caption`. A title-only / metadata-only post is rejected with `Post must include media or caption.` (The existing `!readerMeta && !collectionAtlasMeta` bypass was extended with `&& !discoveryLoopHasCaption` where `discoveryLoopHasCaption` requires a non-empty `discoveryLoop.caption` — so a caption counts, a bare title does not.)
- **mediaType derivation:** `deriveDiscoveryLoopMediaType` runs server-side using the actual uploaded/current media. Priority: media present → `video`/`gif`/`image`, or `mixed` when both a video and an image/gif are present; else a `sourceUrl` with no media → `link`; else a meaningful client hint (a valid enum other than the `other` fallback) → hint; else text present → `text_image`; else `other`. The client-provided `mediaType` is a hint only. No video understanding is implied — `mediaType` is a display/facet field. (One documented sensible ordering choice: `mixed` is evaluated before pure `video`/`image` so a mixed batch is not mislabeled as one of them.)
- **Metadata merge (update):** `mergeDiscoveryLoopMetadata` preserves omitted fields from the existing value, allows empty strings/arrays and `coverResourceId: null` to clear, and clears a prompt/drop pair when its label is sent empty with no explicit key. `capturedAt` is preserved unless a valid explicit replacement is provided; `updatedAt` is always re-stamped server-side. The verseService update path rebuilds the **whole** metadata column (`{ ...existingMetadata, discoveryLoop: merged }`), so unrelated sibling metadata and existing media metadata are preserved and `metadata.discoveryLoop` is never dropped — the Phase 0 "update path eats recipe metadata" hazard is closed.
- **Resource validation:** `resolveDiscoveryLoopResourceIds` validates same-verse ownership via the injected `verseResourceModel.listResourcesForVerse`. On any dropped id or a dropped cover the create/update path returns **400 `DISCOVERY_LOOP_RESOURCE_INVALID`** (fail-closed reject, matching Collection Atlas's stricter posture, not Reader/Showcase's silent drop). A lookup exception drops the whole batch → the same 400.
- **Role enforcement:** `featured`/`pinned`/`sortIndex` are only accepted from a manager (owner or `mod/moderator/admin`, via `resolveVerseRoleForUser`). A non-manager's values are stripped to defaults on create and inherited-from-existing on update, so a member can never self-feature/pin or overwrite a manager's values.
- **Feed V2 forcing:** both paths spread `DISCOVERY_LOOP_FEED_V2` (camelCase) so `image_dominant / masonry / gallery` is stamped on every Discovery Loop write.
- **Invalid URL:** an invalid/non-http(s) `sourceUrl` produces a normalize error → the create/update path returns **400 `DISCOVERY_LOOP_METADATA_INVALID`**.
- **Guarding:** every consume site is behind `isDiscoveryLoopVerseContext(ctx)`, which reads the persisted compiled manifest (`ensureManifest`) and never trusts a client-submitted recipe key. Predefined verses (no verseId → null manifest) are never Discovery Loop, so non-recipe behavior is byte-identical.
- **Phase-1 exclusions honored:** no vector job enqueue, no self-verse signal recording, no adaptive profile update were added in the Discovery Loop path.

---

## 5. Projection / Share Behavior

- **Feed-list projection:** For a Discovery Loop verse, `enrichDiscoveryLoopFeedItemsMetadata` batch-selects `id, metadata, visibility` from `rora_posts` and attaches a top-level `discoveryLoop` (via `projectDiscoveryLoopMetadata`) plus `visibility`. Item ids are unchanged; non-recipe feeds take no extra query.
- **Feed-item projection:** `getFeedItem` attaches `metadata` + `visibility` + a top-level `discoveryLoop` projection for Discovery Loop verses.
- **Projection safety:** `projectDiscoveryLoopMetadata` returns **only** display metadata + resource **ids** — it structurally cannot emit signed URLs, bucket names, storage keys, raw resource bodies, private resource titles, ranking scores, vectors, profiles, or signal internals (only the safe key set is read). Referenced resources are still opened through Resource Core access routes.
- **Share payload:** `buildDiscoveryLoopShareFields` returns safe public fields (`title`, `summary` = caption, `promptLabel`, `dropLabel`, `sourceLabel`, and `mediaType` only when it is a meaningful non-`other` value) and only when the post carries at least a title/caption/prompt/drop; otherwise null so the generic creator/text fallback stands. It never exposes resource ids, signed URLs, or storage data. The share type remains `verse-post`; visibility gating (`isVersePostShareable`) upstream ensures only public posts reach the builder.

---

## 6. Tests

**Tests added:**

- `backend-logic/tests/discoveryLoopMetadataContract.mjs` (241 assertions): create defaults + kind forcing; optional title/caption; unknown-key and rejected-score/vector/profile/signal stripping; title ≤160, caption ≤1200, prompt/drop labels ≤120, keys slugged/≤80; tags/moodTags/interestTags dedupe + caps (16/8/16, each ≤40); sourceType enum + unknown→other + default original; mediaType hint normalization; sourceUrl http/https validation (javascript:/data:/ftp:/malformed rejected, empty→null); capturedAt default/preserve/malformed-reject; updatedAt server-owned; sortIndex finite/null; **manager-field enforcement** (manager can set on create/update; non-manager stripped on create, preserved/uneditable on update); `deriveDiscoveryLoopMediaType` for video/gif/image/mixed/link/hint/text_image/other; merge preserve/clear semantics; `resolveDiscoveryLoopResourceIds` keep/dedupe/cross-verse-drop/cover/cap-50/fail-closed/missing-dep-throws; projection safe-keys + no-leak + non-loop→null; share mapping/fallback/no-leak; manifest + instance guards; Feed V2 shape + frozen + camelCase.
- `backend-logic/tests/discoveryLoopBackendWiringContract.mjs` (21 assertions): helper import; guard via `ensureManifest`; create/update/feed-list/feed-item integration co-located with the guard; manager-role resolution present; media-or-caption requirement retained (no blanket bypass); share import + verse-post branch; no new share type; ≥3 guard sites; Reader/Showcase/Atlas wiring intact; and Phase-1 deferrals not leaked (no `discovery_loop` in the diversity catalog or resource-pack registry).

**Tests run / status:** all new tests pass (241/241, 21/21). Full recipe regression suite passes (Reader 59, Showcase 106 + wiring 8, Collection Atlas 160 + wiring 17, Reader adapter 26, Showcase adapter 37). `node --check` clean on all three touched source files.

**Untested areas (by design for Phase 1):** live end-to-end create/feed/share against a compiled `discovery_loop` manifest is deferred to Phase 5 (no compiled recipe exists until Phase 2); the wiring contract is source-level presence/co-location, which is the honest proof available pre-compiler. Actual media-type derivation over real uploaded files is exercised through unit fixtures, not a live upload.

---

## 7. Regressions Checked

- **Reader:** metadata + work-adapter contracts pass; branch unchanged.
- **Showcase:** metadata + wiring + work-adapter contracts pass; branch unchanged.
- **Collection Atlas:** metadata + wiring contracts pass; the shared content-requirement line still contains `!readerMeta && !collectionAtlasMeta` (extended, not replaced), so the atlas text-first bypass still asserts true.
- **Base media_social:** the non-recipe metadata path (`primaryAesthetic`/`vibeTags`/…) is only reached when no recipe meta is present; Discovery Loop is appended as the last ternary branch, so legacy posts are untouched.
- **Resource Core:** no new scope, no new bucket, no video resource type; validation reuses `listResourcesForVerse`; public projection returns ids only.
- **Share system:** no new share type; the `recipeShare` chain gains one mutually-exclusive branch; non-recipe shares unchanged.

---

## 8. Deferrals

Explicitly **not** implemented in Phase 1 (correctly out of scope):

- Compiler recipe declaration (`media_social.recipes.discovery_loop`, `primitiveBindings.discoveryLoop`) — Phase 2.
- Frontend `DiscoveryLoopBlock` / composer / detail / adapter / CSS — Phase 3.
- Command provider and `verseNav` bridge — Phase 4.
- Setup tasks — Phase 4.
- Starter pack / Resource Pack (`discovery-loop-starter-kit`) — Phase 4.
- Self-verse signal foundation — Phase 4A.
- Vector foundation / generic KNN / clustering — Phase 4A/4B.
- Adaptive ranking and any "For You / Personalized / Adaptive / Learns from you" behavior or copy — Phase 4A+.
- Python embedding worker changes — none.
- Design asset restoration (`docs/dl/*`) — Phase 3.

---

## 9. Risks / Follow-Ups

- **Feature/pin on removed/quarantined posts (Phase 3/4 safety requirement).** Phase 1 correctly gates `featured`/`pinned`/`sortIndex` to managers, but there is no owner-control resolver yet that prevents a manager from featuring/pinning a post that is later removed or quarantined, nor one that clears featured/pinned when a post is removed. Feed rendering already excludes removed/quarantined posts (existing post moderation), so a removed-but-featured post will not surface — but the flag can go stale. **Follow-up:** when Phase 3/4 adds the feature/pin owner-control mutator, it must (a) refuse to feature/pin a non-viewable post and (b) clear the flags on removal. Documented here as a Phase 3/4 requirement.
- **mediaType on metadata-only updates.** If a client edits only metadata and does not resend media (which the update path treats as a media wipe), `deriveDiscoveryLoopMediaType` falls back to the existing `mediaType` hint rather than flipping to `text_image`, so the facet stays stable. This is intentional but means a genuine media removal without a mediaType change will keep the old facet until the next media-bearing write. Low impact (display facet only).
- **`compositionMode` omission.** The draft suggested `compositionMode: "image_first"` in Feed V2; Phase 1 follows the parking3 three-key contract. If the Phase 3 block needs a composition mode, the compiler/primitive bindings should supply it — no backend contract change required.
- **Live proof gap.** Per `self-verse-verification-gap`, in-memory contracts + a backend-only harness have previously let wrong-column/wrong-scope bugs through. This phase's wiring test is source-level only; the real safety gate is the Phase 5 multi-member live E2E on a compiled Discovery Loop verse. No live proof is possible until Phase 2 compiles the recipe.

---

## 10. Final Recommendation

- **Phase 1 is 🟢 GREEN.** All 15 acceptance-gate items are satisfied: the helper exists; normalize/merge/project/share helpers exist; create stores `metadata.discoveryLoop` only under the recipe guard; update merge-preserves it; feed-list and feed-item return a safe top-level `discoveryLoop`; resource ids validate same-verse and fail closed; invalid source URLs 400; non-managers cannot set featured/pinned/sortIndex; `DISCOVERY_LOOP_FEED_V2` is forced with camelCase keys; ranking/vector/profile/signal fields are never persisted; share enrichment works through `verse-post`; Reader/Showcase/Collection Atlas/base media_social are not regressed; this report exists; and it gives a clear Phase 2 readiness verdict.
- **Phase 2 can start.** The metadata shape, Feed V2 semantics, projection keys, and manifest/instance guards are stable and match the recommended compiler identity, so the catalog/compiler work can build directly on them.
- **Required blueprint corrections:** update the draft recipe definition to match the shipped Phase 1 enums/limits (mediaType/sourceType sets, caption 1200, credit 200), drop `promptDescription`/`mediaRole` from the MVP shape, and note that `DISCOVERY_LOOP_FEED_V2` ships without `compositionMode` (a compiler concern if needed).
