# RORA MOBILE UI — PHASE 4 REPORT
## `/main/verses` Phone-Native Verse Hub
Date: 2026-05-23

---

## 1. Summary

Phase 4 converts `/main/verses` into a phone-native **Verse Hub** below 600px,
built on top of the Phase 1 shell primitives and the Phase 2/3 route-specific
mobile patterns. On phone, the desktop hero-carousel + recommendation-rail +
tablet-drawer layout is replaced with a one-handed **segmented stack**:

- **Joined** — your joined verses as full-width cards (enter / favourite / details).
- **Discover** — recommendations + the real Browse Library (`/verses/discover`).
- **Owned** — your owned self-verses as owner-aware cards (enter / details).
- **Create** — opens the existing catalog-driven Verse Creator, made phone-safe.

The phone tree reuses **all** existing VersesSection state, data fetches, and
action handlers. No second shell, no duplicated MainContext state, no backend
changes, and no new API calls. Desktop and tablet Verse Hub render paths are
byte-for-byte untouched because every phone branch is gated behind
`isPhone` (JS) and `@media (max-width: 599.98px) .main-shell-root.is-phone`
(CSS).

---

## 2. What Phase 4 adds on top of Phases 1–3

- **Phase 1** gave: phone shell, mobile topbar/dock, overlay primitives
  (`MobileBottomSheet`, `MobileActionSheet`), keyboard/safe-area tokens.
- **Phase 2** gave: route-specific phone marker class (`is-phone-feed`),
  scoped route CSS, mobile bottom-sheet usage, route-specific Playwright spec.
- **Phase 3** gave: phone stack-navigation pattern, `data-phone-view`
  route-state attribute, full-screen subview, details bottom sheet, overlay
  z-index hardening, desktop/tablet snapshot protection.

**Phase 4 adds:**
- Phone Verse Hub root mode: `.main-verses-section.is-phone-verses` +
  `data-phone-verse-view="joined|discover|owned"`.
- A 4-way segmented nav (Joined / Discover / Owned / Create) that maps onto the
  existing `verseBrowseMode` + `hubTab` state without duplicating it.
- Phone-safe verse cards (joined, recommendation, browse-library, owned).
- A mobile **Verse Detail** bottom sheet (hero, description, stats, reasons,
  real actions).
- A mobile **Verse Action** sheet (`MobileActionSheet`) for overflow actions.
- Phone-safe Browse Library shelves + template filter.
- Phone-safe Verse Creator entry + creator-panel containment.
- Dock/topbar-safe empty / loading / error states for every view.
- Verse Hub mobile Playwright spec at 360 / 390 / 430.

---

## 3. Files changed (Phase 4 only)

| File | Type |
|------|------|
| `rora-frontend/src/main/sections/VersesSection.jsx` | Verse Hub frontend (modified) |
| `rora-frontend/src/main/main.css` | CSS (Phase 4 phone block appended) |
| `rora-frontend/tests/visual/mobile-verses-phase4.spec.ts` | Test (new) |
| `docs/reports/mobile_phase4_verse_hub_report_2026-05-23.md` | Docs/report (new) |

> The other files appearing in `git status` (`MainShell.jsx`, `FeedSection.jsx`,
> `MessagesSection.jsx`, `MainInboxOverlay.jsx`, `MainComposerOverlay.jsx`,
> `index.css`, `VerseCreatorFlow.jsx`, `src/main/mobile/*`) are **Phase 1–3**
> working-tree changes that were already present before Phase 4. Phase 4 did not
> modify any of them.

---

## 4. Changed files grouped by category

- **Verse Hub frontend files:** `src/main/sections/VersesSection.jsx`
- **Creator / owned-verse frontend files:** none (the existing
  `VerseCreatorFlow` and owned-verse fetch/render are reused as-is; phone
  containment for the creator panel is CSS-only and scoped in `main.css`).
- **Mobile primitive files:** none changed (Phase 1 `useMobileViewport`,
  `useBodyScrollLock`, `MobileBottomSheet`, `MobileActionSheet` reused).
- **CSS files:** `src/main/main.css` (one new `@media (max-width: 599.98px)`
  block at the end of the file).
- **Test files:** `tests/visual/mobile-verses-phase4.spec.ts` (new).
- **Docs / report files:** this report.
- **Backend files:** none.

---

## 5. Verse Hub mobile layout strategy

`VersesSection` now calls `useMobileViewport()`. When `isPhone` is true, the
component returns a dedicated phone tree **before** the desktop loading/error/
browse early-returns, so the desktop/tablet code paths are never entered on
phone (and vice-versa). The phone tree:

```
<section class="main-section main-verses-section is-phone-verses"
         data-phone-verse-view="joined|discover|owned">
  .main-verses-mobile           (flex column, height:100%)
    .main-verses-mobile-head     (title + subtitle, pinned)
    .main-verses-mobile-tabs     (4-up segmented nav, pinned)
    .main-verses-mobile-stage    (the ONLY vertical scroll surface)
  <MobileBottomSheet/>           (Verse Detail)
  <MobileActionSheet/>           (overflow actions)
  <VerseCreatorFlow/>            (when creatorFlowOpen)
</section>
```

The head + tabs are flex-fixed; `.main-verses-mobile-stage` is the internal
scroll container with `overflow-x: hidden` and dock-safe bottom padding. The
section itself is `overflow: hidden`, mirroring the Phase 3 messages pattern.

---

## 6. Joined mobile strategy

- Source: `dedupeByVerse(hub.joined)` — the real joined list from
  `GET /rora/main/verses/hub`.
- Rendered as one-column `.main-verses-mobile-card`s: a hero media button
  (verse hero from `verseVisuals` metadata), title (aesthetic-native styling
  preserved), 2-line description, a **Default** chip and **favourite** chip when
  applicable.
- Primary action: **Enter** → `enterVerse(row, { ui: "card" })` (existing).
- Secondary: a **favourite** toggle (`toggleFavourite`) and a **More** button
  that opens the action sheet.
- Tapping the hero opens the Verse Detail sheet.
- Empty state: dock-safe CTA → jumps to Discover.

---

## 7. Discover / Browse mobile strategy

Discover maps to the global `verseBrowseMode` (so the existing Browse Library
data path and topbar chrome are reused, not re-implemented):

- **Recommended for you** — `recommendationEntries` (the real hub
  recommendation buckets), shown only when recommendations are enabled and
  present. Each rec card carries reasons chips and real actions: **Join**
  (`joinVerse`) when not joined, **Enter** when joined, plus like/dismiss via the
  detail/action sheets.
- **Browse library** — `buildDiscoverShelves(browseVerses)` from
  `GET /verses/discover`, rendered as vertical shelves (Active / Invite only /
  Coming soon) of phone cards. Primary action: **Preview** →
  `buildVersePreviewPath(slug)` (existing navigation). A compact **Template**
  `<select>` reuses `browseTemplateFilter` / `browseTemplateOptions`.
- Loading / empty / "no match for filter" states are all phone-safe and
  dock-safe.
- No new fetches: the browse fetch already runs on `verseBrowseMode`.

---

## 8. Owned / My Verses mobile strategy

- Reachable as a first-class tab (not buried).
- Source: `ownedCarousel` (built from `resolveOwnedShowcase` over
  `GET /verses/mine?scope=owned`) — unchanged data path.
- Rendered as owner-aware `.main-verses-mobile-card`s using the real showcase
  title/description/hero, with showcase **stats** surfaced in the detail sheet.
- Primary action: **Enter verse** → `navigateToOwnedVerse(navigate, showcase)`
  (existing owned-entry behavior).
- Empty state: dock-safe CTA → jumps to Create.
- **Deferral:** `VersesSection` exposes only *open* for owned verses today
  (deeper owner management lives in Overview / Owner Control Room, outside
  `/main/verses`). Phone surfaces exactly the real action (open) and does not
  fabricate owner tools. Mobile management entry points can be added in a later
  phase if/when VersesSection gains them.

---

## 9. Create / Creator entry mobile strategy

- The **Create** segment calls the existing `setCreatorFlowOpen(true)` and
  renders the existing catalog-driven `VerseCreatorFlow` (no new builder
  endpoints, no fake recipe cards).
- Because the creator wizard renders inside the phone shell, its panel is made
  phone-safe via **CSS-only, phone-scoped** overrides in `main.css`
  (`.main-shell-root.is-phone .vc-root / .vc-panel / .vc-body / .vc-menuGrid`):
  full-viewport panel, safe-area padding, vertical body scroll, single-column
  menu grid, no horizontal overflow. `index.css` (where the base `vc-*` styles
  live) was **not** touched.
- **Deferral:** Phase 4 makes the creator *entry* and *first surface*
  phone-safe (panel containment + no overflow). Deep per-step visual polish of
  every wizard stage (identity/archetype/variant/design/review internals) is
  deferred to a later pass; it is contained and usable on phone now.

---

## 10. Verse Detail sheet / action sheet strategy

- **Verse Detail** uses Phase 1 `MobileBottomSheet`: hero/banner, description,
  recommendation reasons (when present), owned showcase stats (when present),
  and a real action list. Internal scroll + safe-area padding inherited from the
  Phase 1 sheet styles. The sheet layer z-index is raised to 230 (same hardening
  pattern as Phase 3 messages) so it paints above topbar/dock.
- **Verse Actions** uses Phase 1 `MobileActionSheet` for overflow/secondary
  actions with a Cancel affordance and destructive styling for "Not interested".
- Both sheets derive their buttons from a single `buildVerseActions(descriptor)`
  helper, guaranteeing every phone action routes to a real VersesSection handler
  (`enterVerse`, `joinVerse`, `toggleFavourite`, `toggleLike`, `toggleDismiss`,
  `navigateToOwnedVerse`, `buildVersePreviewPath`). Body scroll is locked while a
  sheet is open via `useBodyScrollLock`.

---

## 11. Verse runtime entry preservation

Opening a verse from Main is unchanged:
- Joined / recommendation cards → `enterVerse(...)` (predefined →
  `navigate('/verse/<key>')`; self-verse → `navigateToOwnedVerse`).
- Owned cards → `navigateToOwnedVerse(navigate, showcase)`.
- Browse cards → `navigate(buildVersePreviewPath(slug))`.

`VerseNav` was not touched, the Verse runtime was not merged into the Main
shell, and routing remains owned by the existing helpers. A Playwright case
confirms entering a verse navigates to `**/verse/**`.

---

## 12. Empty / loading / error strategy

Every phone view owns its states, all dock-/topbar-safe and styled black/glass:
- **Hub error** → message + Retry (`loadHub`).
- **Hub loading** → compact `LoadingState`.
- **Joined empty** → CTA to Discover.
- **Discover** → browse loading, fully-empty state, and "no match for filter"
  note.
- **Owned** → loading + empty CTA to Create.

Dock safety is provided by the stage's bottom padding
(`calc(var(--mobile-safe-bottom) + 22px)`) layered on top of the Phase 1 stage
padding that already clears the dock; verified by tests.

---

## 13. State / data ownership preserved

- `verseBrowseMode` / `toggleVerseBrowseMode` (MainContext) — reused for
  Discover; not duplicated.
- `hubTab` (local) — reused for Joined/Owned.
- `verseHubIntent`, `verseBrowseSearch`, `browseTemplateFilter`,
  `creatorFlowOpen` — preserved.
- All fetches (`/rora/main/verses/hub`, `/verses/mine?scope=owned`,
  `/verses/discover`, `/rora/main/verses/metadata`, `/rora/main/verses/likes`)
  and actions unchanged.
- Phase 4 added only **phone-local UI state**: `phoneDetail`, `phoneActions`
  (which sheet/card is open). No Verse Hub data moved into MainShell.

---

## 14. API changes

**None.** No endpoints added, removed, or reshaped. No mobile-only Verse Hub
payloads invented. Every call routes through the existing `axios.jsx` instance
(auth/CSRF/session preserved).

---

## 15. Backend changes

**None by Phase 4.** Phase 4 touched zero backend files. No verified blocker was
encountered — existing contracts fully support the mobile Verse Hub, as the
prior backend audit predicted.

> Note: `git status` shows some modified `backend-logic/**` files
> (`verseController.js`, `verseModel.js`, `templateCompiler/*`, etc.). These are
> **pre-existing** uncommitted changes from earlier work — their file mtimes are
> 2026-05-21, two days before this Phase 4 session — and were **not** modified by
> Phase 4. Phase 4's only source edits are `VersesSection.jsx` and `main.css`,
> plus the new spec and this report.

---

## 16. Confirmation checklist

- [x] No backend files changed.
- [x] No new API calls added.
- [x] `MAIN_TABLET_MEDIA_QUERY` not modified (still imported and used for
      tablet detection; untouched).
- [x] `index.css` / `App.css` not used for phone rules (creator phone fitment is
      scoped in `main.css` under `.main-shell-root.is-phone`).
- [x] Desktop/tablet snapshots not updated.
- [x] Creator-flow contracts preserved (existing component + builder endpoints).
- [x] Owned self-verse behavior preserved (real open action; no fake tools).
- [x] Verse runtime entry preserved (existing routing helpers, `VerseNav`
      untouched).
- [x] Phase 1 / 2 / 3 mobile tests still pass.
- [x] All phone Verse Hub CSS scoped through `.main-shell-root.is-phone` +
      `@media (max-width: 599.98px)`.

---

## 17. Tests added / run

**Added:** `tests/visual/mobile-verses-phase4.spec.ts` — 10 tests across
360×740 / 390×844 / 430×932, covering: phone root marker, segmented nav,
no horizontal overflow, card width fit, primary action above dock, Joined view,
Discover view (recs + browse shelves), Owned view, Create entry (creator panel
phone-safe), Verse Detail sheet open/close, Verse Action sheet open/close,
dock-safe empty state, and existing main→verse navigation on Enter.

**Run (all passing):**
- `npx playwright test tests/visual/mobile-verses-phase4.spec.ts` → **10 passed**
- `npx playwright test tests/visual/mobile-shell-phase1.spec.ts` → **6 passed**
- `npx playwright test tests/visual/mobile-feed-phase2.spec.ts` → **5 passed**
- `npx playwright test tests/visual/mobile-messages-phase3.spec.ts` → **7 passed**
- `npx playwright test tests/visual/verses.spec.ts` (desktop Verse Hub, 7
  viewports) → **7 passed** on a clean dev server, **no snapshots updated**.
  Desktop/tablet render paths are preserved by Phase 4.
- Targeted `eslint src/main/sections/VersesSection.jsx`: **no new problems**.
  The only reported items (`verseBrowseSearch` unused, `subtitleUsername`
  unused, one `react-hooks/exhaustive-deps` warning) are **pre-existing** on
  lines Phase 4 did not change.
- `git diff --check`: the only trailing-whitespace flags are **pre-existing**
  lines from earlier phases (`main.css:5993,5995,12908`); the Phase 4 block is
  clean.

---

## 18. Tests not run and why

- Full desktop/tablet visual suites beyond the Verse Hub were not exhaustively
  re-run; Phase 4's edits are gated behind `isPhone`/phone-scoped media queries,
  so non-phone render paths are unchanged by construction.
- `tablet-layout.spec.ts` was not re-run for Phase 4; the tablet Verse Hub
  detection (`MAIN_TABLET_MEDIA_QUERY`) and render path are untouched.

---

## 19. Known risks

- **Reused-dev-server flake (resolved):** an initial desktop `verses.spec.ts`
  run (executed immediately after the phone spec on the *reused* Vite dev server)
  showed a transient "Failed to load Verse Hub" state and 7 snapshot diffs. It
  did **not** reproduce: after clearing the server, a clean full run passed 7/7
  with Phase 4 present, and reverting only `VersesSection.jsx` on the churned
  server also passed — i.e. the failure tracked dev-server state, not Phase 4.
  No snapshots were updated.
- **Test-harness routing note (informational):** the shared
  `mockAuthenticatedApi` registers a broad `**/verses/**` route. The Phase 4 spec
  therefore adds spec-local, higher-precedence overrides for
  `hub`/`likes`/`metadata`/`discover`/`mine` to make the phone Verse Hub
  deterministic, and does **not** modify the shared helper, so other suites are
  unaffected.
- **Owned management depth:** only *open* is exposed for owned verses on phone
  because that is all `VersesSection` exposes today (documented deferral, §8).
- **Creator per-step polish:** entry + panel containment are phone-safe; deep
  per-stage wizard polish is deferred (§9).
- **Recommendation analytics on phone:** the phone rec cards reuse the real
  join/like/enter/dismiss handlers but do not wire the desktop
  IntersectionObserver impression/dwell instrumentation; enter events still
  fire. Can be added later if phone rec analytics are required.

---

## 20. Instructions for Phase 5 (Profile + Settings + Share / deep-link)

1. **Reuse, don't rebuild.** Follow the established pattern: add
   `useMobileViewport()` to the section, render a phone-only tree gated behind
   `isPhone`, and keep ALL phone CSS under
   `@media (max-width: 599.98px) { .main-shell-root.is-phone ... }` in
   `main.css`. Do not touch `index.css` / `App.css`, `MAIN_TABLET_MEDIA_QUERY`,
   or desktop/tablet render paths.
2. **Targets:** `/profile`, `/settings`, `/profile/:username`, and the
   share/deep-link surface `/s/:type/:id/:slug?`.
3. **Primitives:** reuse `MobileBottomSheet` / `MobileActionSheet` /
   `MobileDrawer` for settings groups, profile actions, and share sheets. Use
   `data-phone-view` if a profile/settings sub-screen stack is needed (Phase 3
   pattern).
4. **Share / deep-link:** ensure the guest/share routes (`/s/...`,
   `isGuestProfileShareRoute` in `MainShell`) render phone-safe, including the
   login redirect affordance already present in the mobile topbar.
5. **Settings density:** convert wide settings grids to single-column phone
   sections; keep destructive actions clearly styled.
6. **Tests:** add `tests/visual/mobile-profile-phase5.spec.ts` (360/390/430),
   assert the phone root marker, no horizontal overflow, dock-safety of action
   rows, and that share/deep-link routing is intact. If a section needs hub-like
   data, prefer **spec-local route overrides** over editing the shared
   `helpers.ts` (see the §19 caveat about `**/verses/**` precedence).
7. **Regression:** re-run Phase 1–4 mobile specs; do not update existing
   desktop/tablet snapshots.
