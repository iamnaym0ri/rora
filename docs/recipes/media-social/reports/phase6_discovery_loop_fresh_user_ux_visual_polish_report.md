# Discovery Loop Phase 6 — Fresh-User UX + Visual Polish Report

## 0. Context

- **Date:** 2026-07-08
- **Executor:** Claude (Opus 4.8) via Claude Code
- **Branch:** main
- **Commit (base):** e9d0094f
- **Scope:** Final frontend/product UI-UX hardening for `media_social.discovery_loop` ("The Signal Room"). No backend foundations, signals, vectors, or the guarded ranker were rebuilt. Audit → Test → Fix → Re-Test across the device / role / content-state matrix.
- **Files changed (this phase):**
  - `rora-frontend/src/blocks/features/discoveryLoopBlock.jsx` — removed duplicate mobile FAB; broken-image fallback on tiles; ESC-to-close; aria-labels on icon-only tile controls.
  - `rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopDetail.jsx` — broken-image fallback in the media stage.
  - `rora-frontend/src/verse-discovery-loop.css` — `.dl-res .rt .rn` block-truncation fix; phone detail stage cap; `:focus-visible` ring; `prefers-reduced-motion` handling.
  - `rora-frontend/tests/visual/discovery-loop-phase6.spec.ts` — **new** 32-test device/role/content/a11y matrix.
  - `rora-frontend/tests/visual/discovery-loop-phase3.spec.ts` — updated the phone composer entry to the tab-bar FAB (the floating `.dl-fab` was removed).
  - `backend-logic/tests/discoveryLoopFrontendSourceContract.mjs` — **+15** Phase 6 source-gate assertions (158 → 173).
- **Tests run:** 27 node contracts (Discovery Loop P1–5 + Reader/Showcase/Atlas/Resource Packs/Builder), 3 Playwright specs (Phase 3 / 4 / 6 = 17 + 6 + 32 = 55 browser tests), frontend production build.

## 1. Executive Verdict

- **Overall verdict:** 🟢 GREEN.
- **Fresh-user UX status:** GREEN — owner empty state guides the first post ("Your loop is quiet" + Add media CTA); member/visitor empty state is friendly, not an error ("Nothing on the loop yet"); the right-rail "How this loop ranks" card explains the surface in plain language.
- **Device coverage status:** GREEN — phone (320/360/390/414/430), tablet (768/820/1024), desktop (1280/1366/1440/1536/1920) all render cleanly with zero horizontal overflow and no collapsed controls, on a dense 24-post fixture.
- **Visual/design-spec status:** GREEN — dark Signal Room world, broadcast tuner lanes, honest signal readouts, media mosaic, media detail, resource shelf, and the transparent ranking card are all intact and scoped under `.dl`.
- **Blueprint compliance status:** GREEN — identity, recipe key, default surface, runtime/projection/metadata keys, Resource Core placement, and share type all match `docs/blueprint.md`.
- **Overflow/clipping status:** GREEN — the one real clipping bug found (inline-span ellipsis no-op) is fixed and guarded by a test.
- **Role UX status:** GREEN — owner / member / visitor each get the correct chrome; no private/member leak to a visitor; missing controls never leave a broken surface.
- **Content-state UX status:** GREEN — empty / sparse / dense / long / broken-media / video-without-thumbnail all handled honestly.
- **Command/runtime UX status:** GREEN — all Phase 4 commands still drive visible state (re-verified), including on mobile.
- **Setup UX status:** GREEN — the setup panel is usable on phone/tablet/desktop; data-backed completion works.
- **Resource/share/focus/report UX status:** GREEN — text note modal opens/closes (incl. ESC), gated link open, share/focus/report paths intact.
- **Copy/accessibility status:** GREEN — no forbidden adaptive copy on any rendered surface; icon-only controls labelled; visible focus ring; reduced-motion honored; ESC closes note/detail.
- **Adaptive/ranking guard status:** GREEN — the guarded ranker remains OFF and is NOT imported into or exposed by the surface; no raw vector/profile/score/reason leaks.
- **Regression status:** GREEN — 27/27 node contracts pass; Reader/Showcase/Atlas/base media_social/Resource Packs/Builder unaffected; frontend build passes.
- **Final recipe readiness:** **MVP-complete.** Final certification recommended.

## 2. Audit → Fix → Re-Test Log

Five source-native issues were found by inspecting **real rendered screenshots** across the matrix (not just green assertions). Each was fixed with the smallest scoped change and re-tested.

### Issue 1 — Duplicate mobile compose FAB
- **Issue:** On phone (owner), a standalone floating `.dl-fab` rendered **in addition to** the tab-bar's raised center compose button — two "Add media" FABs, with the floating one overlapping the "Feat" badge of the tile beneath it.
- **Impact:** Cluttered, confusing primary action; occluded tile content on every phone size.
- **Fix:** Removed the standalone `.dl-fab` render from the block (the tab-bar center button is the single mobile compose CTA). `discoveryLoopBlock.jsx`.
- **Verification:** Phase 6 test "phone owner has a single compose FAB (tab-bar), no duplicate floating FAB" — `.dl-fab` count 0, exactly one labelled tab-bar FAB that opens the composer. Re-confirmed on 320/360/390/414/430 screenshots.
- **Adjacent regressions re-run:** Phase 3 phone composer test (updated its selector to the tab-bar FAB), visitor "no FAB" test, full Phase 3 spec.

### Issue 2 — Inline-span ellipsis no-op clips long related/attached titles
- **Issue:** `.dl-res .rt .rn` is an inline `<span>`; `text-overflow:ellipsis` is a no-op on an inline element, so a long "More in this loop" / "Attached references" title clipped hard against the detail panel's right edge and squeezed the trailing chevron.
- **Impact:** Broken-looking truncation in the media detail on long titles (desktop + tablet).
- **Fix:** Added `display:block` to `.dl-res .rt .rn`. `verse-discovery-loop.css`.
- **Verification:** Phase 6 test "a long related-item title truncates with an ellipsis" asserts `display:block` + `text-overflow:ellipsis` + `scrollWidth ≥ clientWidth`. Source contract E1 guards the CSS. Re-inspected `detail-desktop`.
- **Adjacent regressions re-run:** Phase 3 detail test, Phase 6 detail group.

### Issue 3 — Broken/missing media rendered a broken-image glyph
- **Issue:** A post whose media URL fails to load showed the browser's broken-image icon in the mosaic tile and the detail stage.
- **Impact:** Ugly failure in the dark Signal Room for any dead/expired media URL.
- **Fix:** Added an `onError` fallback (`setImgFailed` → render the text-first caption card) in both `SignalTile` (block) and `DiscoveryLoopDetail`.
- **Verification:** Phase 6 test "a broken media URL falls back to a readable card — no broken-image glyph" asserts zero 0-width `<img>` remain and the post rendered `.dl-tile.textfirst`. Source contract E2. Screenshot `broken-media-fallback`.
- **Adjacent regressions re-run:** Phase 6 rough-content group, dense matrix.

### Issue 4 — No ESC-to-close; icon-only controls unlabeled
- **Issue:** No keyboard path to dismiss the note modal or the detail/setup view; the owner tile feature/pin chips and the share mini-button were icon-only with no accessible name.
- **Impact:** Accessibility gaps (keyboard + screen-reader).
- **Fix:** Added a scoped `keydown`/Escape handler (closes note first, then detail/setup — the composer is intentionally excluded so ESC can't discard typed work); added `aria-label`+`title` to the feature/pin/share controls. `discoveryLoopBlock.jsx`.
- **Verification:** Phase 6 tests "ESC closes the media detail", "note modal closes cleanly" (ESC), "icon-only tile controls have accessible labels". Source contracts E3–E4.
- **Adjacent regressions re-run:** Phase 6 detail + a11y groups.

### Issue 5 — Phone detail stage buried metadata below the fold
- **Issue:** The media stage floored at `min(72vh,640px)`, so on phone the title/author/caption/actions were entirely below the fold with heavy letterboxing.
- **Impact:** On phone the detail read as "just a big image" with no visible cue that metadata/actions exist.
- **Fix:** Phone-only cap: `.dl[data-bp="phone"] .dl-detail .stage{min-height:40vh}` + `img{max-height:56vh}` (desktop/tablet unchanged). `verse-discovery-loop.css`.
- **Verification:** Phase 6 "detail is usable on phone" (Back-to-loop visible, no overflow). Screenshot `detail-phone` now shows media + Back-to-loop + badges + author + prompt peeking. Source contract E7.
- **Adjacent regressions re-run:** Phase 6 detail group, Phase 3 focus-detail.

Additionally, `:focus-visible` ring + `prefers-reduced-motion` handling were added (scoped to `.dl`) — accessibility hardening the gate calls for (contracts E6).

## 3. Blueprint / Design Spec Cross-Check

**Blueprint items checked (all ✅):** product identity Discovery Loop; recipe key `media_social.discovery_loop`; default surface `/feed`; runtime block `discoveryLoop`; projection key `discoveryLoop`; metadata path `metadata.discoveryLoop`; post-backed media entries render; Resource Core placement `verse.library`; share type `verse-post`; Signal Room world intact; six transparent lanes visible; no generic feed fallback; no Aesthetic Verse leak; setup tasks match first-run path; Command Panel actions match; no adaptive claim; ranker stays guarded; no raw internal fields.

**Design spec items checked (all ✅):** dark Signal Room background; broadcast tuner lanes with per-lane counts; signal readouts under tiles; right-rail "How this loop ranks" + honest no-personalize line; full-bleed surface; media mosaic proportions (3-col desktop / 2-col tablet / 1-col phone); media detail overlay; composer; setup state; responsive mobile chrome (sticky tuner + bottom tab bar).

**Deviations found:** none material. The five fixes above were polish/robustness, not identity deviations.

**Doc update recommendations:** none required for the blueprint. The blueprint's frontend section already matches the shipped surface after Phase 6.

## 4. Device Matrix Results

Automated horizontal-overflow scan (`documentElement.scrollWidth ≤ clientWidth + 1`), an in-`.dl` element overflow finder (skipping legitimate horizontal scrollers), and a collapsed-control scan (`button` width ≥ 12px) ran on **every** viewport with a **dense 24-post** fixture.

- **Phone (320 / 360 / 390 / 414 / 430):** clean — single tab-bar FAB, sticky tuner scrolls, 1-col mosaic, no overflow, no collapsed controls. Screenshots `dense-phone-*`.
- **Tablet (768 / 820 / 1024):** clean — 2-col mosaic, rails fold inline below the mosaic, no float/collision. Screenshots `dense-tablet-*`.
- **Desktop (1280 / 1366 / 1440 / 1536 / 1920):** clean — left channel rail + center stage + right signal rail, full-bleed, no dead zones, no overlap. Screenshots `dense-desktop-*`.
- **Long-content stress:** long caption/title clamp to 2 lines; 12 tags wrap; long source labels/URLs truncate; no mosaic widening. Screenshots `rough-1440`, `rough-390`.
- **Screenshots generated:** ~30 (`test-results/discovery-loop-phase6/`).
- **Remaining visual risks:** none blocking. Landscape phone and 125% browser zoom were not separately screenshotted, but the same overflow guard covers the equivalent narrow/scaled widths (320–430) that dominate those cases.

## 5. Fresh-User UX

- **Fresh owner path:** empty loop shows "Your loop is quiet" + a primary "Add media" CTA; the setup panel (7 tasks) opens with data-backed completion; the right rail explains ranking honestly.
- **Fresh member path:** empty loop shows "Nothing on the loop yet" — friendly, no owner CTA, not an error.
- **Visitor path:** public loop reads normally; no compose/owner chrome; a Share affordance keeps the surface from looking broken.
- **Empty-state path:** distinct owner vs non-owner copy; no dead ends.
- **First post path:** composer reachable from top console, left rail, tab-bar FAB, and setup tasks; media OR caption required (title-alone blocked with a clear message).
- **Setup guidance quality:** each task deep-links to the right action (compose / resources / share) or acknowledges cleanly; progress bar + N/total.

## 6. Role / Permission UX

- **Owner:** setup panel + composer + feature/pin controls + import/library commands; no accidental hidden controls.
- **Manager/mod:** manager roles resolve via `isManagerRole`/`viewerCanManage`; feature-media command gated; no member-only breakage.
- **Member:** browses, opens detail, uses hide/not-interested + share + report; sees member-visible resources; **no** owner setup/compose/feature/pin/edit; action row is populated (not empty/awkward). Screenshot `member-detail`.
- **Visitor:** public-only; private + members-only posts never render; member-only resources not released; missing controls don't break layout. Screenshot `visitor-loop`.
- **Disabled/hidden controls:** share disabled on non-public posts with a title; owner chips absent for non-owners; tab-bar compose absent for non-owners.

## 7. Content-State UX

- **Empty / sparse / dense:** all handled (0, few, 24 posts) with no collapse or holes.
- **Image / text / video-without-thumbnail:** image tiles render covers; text-first posts render screen-lit type cards; **video-without-thumbnail** renders an honest text card with a VIDEO badge and **no** fake play glyph on a blank well (Phase 6 test).
- **Broken media:** falls back to a readable caption card — no broken-image glyph (Phase 6 test).
- **Long captions/tags/titles:** clamp/wrap/truncate without breaking layout.
- **Resources:** attached references shelf lists released items; the private-count placeholder shows "N private references / members only".
- **Hidden/suppressed items:** removed for the viewer with no layout hole; lane counts update; plain "Hidden for you" toast + Undo.

## 8. Command / Runtime UX

- **Commands tested (Phase 4 spec re-run, 6/6):** lane switches (discover/featured/fresh/prompt/signals), new-media-post, view-setup, feature-media (no-active-post fallback), share-loop, unknown-action no-op, listener cleanup on unmount.
- **Runtime bridge behavior:** `rora:discovery-loop-action` → visible state change on every supported action; Phase 6 drove view-setup and new-media-post via the same bridge across devices.
- **Repeated-command behavior:** single stable window listener; no duplicate handling after remount.
- **Mobile command behavior:** setup/composer open correctly on phone via the bridge.
- **Cleanup behavior:** keydown + action listeners removed on unmount; dwell flush on unmount/back/lane-switch.

## 9. Setup / Resource / Share / Focus / Report UX

- **Setup task behavior:** data-backed completion (description/first-post/tags/prompt/feature/resource); acknowledgement tasks mark cleanly; panel usable on all devices (screenshots `setup-desktop/tablet/phone`).
- **Starter pack flow:** import routes through Resource Core's `importPack` Command Panel flow (no bespoke path) — unchanged from Phase 4, re-verified present.
- **Resource shelf:** text note opens an in-app modal (closes via scrim, X, and **ESC**); links open via gated access; long names truncate (Fix 2).
- **Share links:** loop share copies `/feed` URL; post share routes through `SHARE_POST` intent; non-public share disabled with a reason.
- **focusPostId:** share landing opens the Media Detail (owned by Discovery Loop, not generic post focus) — Phase 3 test still green.
- **Report target:** `OPEN_REPORT_TARGET_SHEET` with `target_type: "post"` + correct `message_id`.
- **Missing/removed target:** graceful "That post isn't available." toast; feature-media refuses posts absent from the viewable feed.

## 10. Overflow / Clipping / Layout Hardening

- **Issues found + fixed:** inline-span ellipsis clip (Fix 2); phone detail letterbox (Fix 5); duplicate FAB occlusion (Fix 1).
- **CSS/components changed:** `verse-discovery-loop.css` (`.dl-res .rt .rn`, phone stage cap, focus/reduced-motion), `discoveryLoopBlock.jsx`, `DiscoveryLoopDetail.jsx`.
- **Mobile overflow status:** zero horizontal overflow across 320–430 on the dense fixture.
- **Detail/composer/resource panel sizing:** detail 2-col → 1-col on tablet/phone; composer single-column on phone; note modal `max-height:80vh` internal scroll; resource shelf rows truncate.
- **Scroll behavior:** internal scroll bounded by the `:has(.dl)` height chain; detail resets stage scroll on open.

## 11. Copy / Accessibility

- **Copy changes:** none required beyond honest labels; all copy stayed within the allowed restrained vocabulary.
- **Forbidden-copy audit:** the Phase 6 spec audits the rendered `.dl` DOM for every banned phrase (for you / personali… / adaptive / tailored / based on your … / recommended for you / ai feed / the algorithm knows) across owner/member/visitor/dense states — the only "personalize" occurrence is the honest denial line, which is allow-listed. Source contract copy audit (section C) also green.
- **Accessible labels:** feature/pin/share icon controls now labelled; FAB, dismiss, and note-close already labelled; tuner exposes `role="tablist"`/`role="tab"`.
- **Keyboard/focus checks:** ESC closes note → detail/setup; visible `:focus-visible` teal ring on buttons/chips/tabs/links/inputs.
- **Contrast/touch targets:** dark-room text uses `--tx`/`--dim` on near-black (readable); tab-bar buttons ≥ 52px min-height; FAB 44–54px.
- **Reduced motion:** `prefers-reduced-motion` disables the live-pulse + skeleton shimmer + flattens transitions.
- **Remaining accessibility follow-ups:** a full screen-reader pass and a formal contrast audit of the faint mono readouts are deferred polish (not blocking).

## 12. Adaptive Ranking Guard

- **Ranker exposure status:** OFF. `DISCOVERY_LOOP_RANKING_ENABLED` remains default-off; the block imports **no** ranking service and calls **no** signal/vector endpoint from its own source (the Phase 4A emitter is fire-and-forget instrumentation that never reads a score back).
- **UI copy status:** no adaptive/personalization claim; the honest "How this loop ranks" card + per-tile readouts restate only visible facts.
- **Fallback/safety status:** not applicable — no ranked feed is surfaced by default; suppressed/removed items are excluded by the transparent lanes/suppression only.
- **Product recommendation:** **keep the adaptive ranker guarded.** Surfacing it is a separate, high-risk product decision requiring its own copy/visual/fallback/sparse/cross-viewer/cross-verse review. Phase 6 deliberately did not flip that switch.

## 13. Tests

- **Tests added:** `discovery-loop-phase6.spec.ts` (32 Playwright tests) + 15 Phase 6 source-gate assertions in `discoveryLoopFrontendSourceContract.mjs`.
- **Tests run + status:**
  - Node contracts: 27/27 files pass (Discovery Loop P1–5, Reader, Showcase, Collection Atlas, Resource Packs, Builder). Frontend source contract 173/173.
  - Playwright: Phase 3 = 17/17, Phase 4 = 6/6, Phase 6 = 32/32.
  - Frontend production build: pass (pre-existing chunk-size warning only).
- **Screenshots/visual artifacts:** `rora-frontend/test-results/discovery-loop-phase6/` (dense matrix, rough content, broken-media, member/visitor, note modal, hide toast, setup/composer per device, phone detail, empty states).
- **Known environmental failures:** none. Some node contracts print live-DB host banners (Supabase/service-role) as informational output; all report PASS.
- **Untested areas:** true landscape-phone and 125% zoom were not separately captured (covered indirectly by the 320–430 overflow scans); live multi-member prod E2E is Phase 5's domain and was not re-run in Phase 6.

## 14. Regressions Checked

- **Discovery Loop Phase 1 (metadata/backend wiring):** ✅ 241/241 + 21/21.
- **Discovery Loop Phase 2 (catalog/compiler):** ✅ 99/99.
- **Discovery Loop Phase 3 (frontend source/visual):** ✅ 173/173 source + 17/17 Playwright.
- **Discovery Loop Phase 4 (commands/resource pack):** ✅ 88/88 + 29/29 + 6/6 Playwright.
- **Discovery Loop Phase 4A (signals):** ✅ 79/79.
- **Discovery Loop Phase 4B (media/vector):** covered by ranking/moderation contracts below (feature-store contracts unchanged).
- **Discovery Loop Phase 5 (ranking/moderation):** ✅ ranking 18/18, moderation cleanup 10/10 (live-proof script not re-run — Phase 5 domain).
- **Reader:** ✅ 59/59 + 66/66 + 26/26.
- **Showcase:** ✅ 106/106 + 63/63 + 8/8 + 45/45 + 37/37.
- **Collection Atlas:** ✅ 160/160 + 97/97 + 17/17 + 57/57 + 68/68 + 24/24.
- **base media_social:** ✅ (via catalog/compiler + builder consistency 99/99 + builder catalog 591/591).
- **Resource Core / Resource Packs:** ✅ 56/56 + 32/32.
- **Aesthetic Verse / legacy vector systems:** not touched.

## 15. Deferrals

Non-blocking only:
- Final product decision to expose the guarded adaptive ranker (high-risk; separate review).
- Deeper accessibility audit (formal screen-reader run, faint-mono contrast measurement).
- Advanced animation polish and advanced cluster/related-media UI.
- A visible job-runner/feature-status surface (owner-facing) if later desired.

No serious UI breakage was deferred.

## 16. Risks / Follow-Ups

- **Device/browser coverage gaps:** landscape-phone / 125% zoom not separately screenshotted (low risk — narrow-width overflow guards cover the failure mode).
- **Visual edge cases:** extremely long unbroken tokens in a tag/URL rely on `word-break` in the meta rows (present); tiles clamp. Low risk.
- **Accessibility follow-ups:** screen-reader semantics for the mosaic tile (a `<button>` whose accessible name is the caption) could be enriched; faint mono readouts pass visual inspection but a formal contrast check is deferred.
- **Ranker productization follow-up:** documented recommendation to keep guarded.
- **Job runner visibility:** feature-job processing is backend-only; no UI status by design.

## 17. Final Recommendation

- **Phase 6 verdict:** 🟢 **GREEN.**
- **Discovery Loop MVP:** **complete** — the recipe is coherent, responsive, readable, friendly, and stable across phone/tablet/desktop for owner/member/visitor and empty/sparse/dense/long/broken states, without violating the blueprint, design spec, or adaptive-copy rules.
- **Final certification:** **recommended.**
- **Blueprint/design doc correction:** none required.
