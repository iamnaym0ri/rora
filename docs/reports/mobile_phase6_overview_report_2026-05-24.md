# RORA Mobile UI — Phase 6 Report
## `/main/overview` Mobile Cockpit + Panel Drill-Ins

Date: 2026-05-24
Scope: Frontend only. Zero backend changes. Zero new API calls.

---

## 1. Summary

Phase 6 converts `/main/overview` into a phone-native control cockpit for viewports
below 600px, built on top of the Phase 1 shell primitives and the route-specific
phone patterns established in Phases 2–5.

The desktop "orbit" cockpit and the tablet widget layout are **not** suitable for a
360–430px phone: the orbit is an absolutely-positioned SVG-connected constellation,
and the tablet widget relies on a wide expand-overlay. Phase 6 adds a dedicated
one-column phone cockpit that reuses **the exact same** OverviewSection state, data
fetches, and action handlers — no second shell, no duplicated state, no new endpoints.

The phone cockpit keeps the control-surface feel:
- A pinned cockpit header with an **Edit Slots** entry.
- Live **Total / Active / Deactivated / Unread** summary chips.
- A **default/active verse primary control card** (banner, identity, default/pin/unread
  tags, follower/following/post/supplemental metrics, and primary actions).
- A **slot / subaccount list** with avatar, identity, DEFAULT/PIN tags, unread dot/count
  badges, and a Deactivated section.
- A **panel drill-in** (bottom sheet) that renders the real cockpit surfaces
  (aesthetic native profile, profile content tabs, activity, registry panel data) via a
  shared `renderCockpitSurface()` renderer.
- A **pin / default / deactivate action sheet** mapping to the existing handlers.
- The existing **deactivate**, **enter-verse**, and **slot-edit** flows, made phone-safe.

---

## 2. What Phase 6 adds on top of Phases 1–5

- **Phase 1** gave the phone shell, topbar/dock, overlay primitives, safe-area/keyboard
  infrastructure, and `useMobileViewport`/`useBodyScrollLock`.
- **Phase 2** gave the route-scoped phone pattern, internal scroll surface, and dock-safe
  bottom padding.
- **Phase 3** gave the `data-phone-*` route-state pattern and the details/action sheet
  pattern.
- **Phase 4** gave the segmented hub + rich detail/action sheets + card action
  preservation pattern.
- **Phase 5** gave the large-component reflow escape hatch and privacy/control
  preservation pattern.

Phase 6 contributes:
- A **phone Overview root mode** (`.main-overview-section.is-phone-overview`) with a
  `data-phone-overview-view="cockpit" | "panel"` route-state marker.
- A **phone cockpit home** screen with summary chips and a default/active verse card.
- A **phone slot/subaccount list** derived from the same `cockpit.visible/overflow/
  deactivated` data.
- A **phone panel drill-in** that reuses the registry/content/activity surfaces.
- A **phone action sheet** for pin/default/deactivate.
- Phone-safe reuse of the deactivate, enter-verse, and slot-edit overlays.
- Phase 6 Overview Playwright coverage at 360/390/430.

---

## 3. Files changed

| File | Type |
| --- | --- |
| `rora-frontend/src/main/sections/OverviewSection.jsx` | Overview frontend |
| `rora-frontend/src/main/main.css` | CSS (phone-scoped Overview block) |
| `rora-frontend/tests/visual/mobile-overview-phase6.spec.ts` | test (new) |
| `docs/reports/mobile_phase6_overview_report_2026-05-24.md` | docs/report (new) |

No other files were touched by Phase 6.

> **Working-tree note:** this repository's working tree already carried a large set of
> uncommitted changes before Phase 6 (the Phase 1–5 mobile work and unrelated backend/verse
> work — e.g. `MainShell.jsx`, `FeedSection.jsx`, `index.css`, `backend-logic/**`). Those
> pre-existing modifications are **not** part of Phase 6. In particular, the pre-existing
> `src/index.css` modification was present before this session; Phase 6 did not open or edit
> `index.css` or `App.css`. `MAIN_TABLET_MEDIA_QUERY` (`src/main/utils/tabletMedia.js`) was
> not modified.

## 4. Changed files grouped by category

- **Overview frontend files:** `rora-frontend/src/main/sections/OverviewSection.jsx`
- **Mobile primitive files:** none changed (imported and reused as-is).
- **CSS files:** `rora-frontend/src/main/main.css` (one new phone-scoped Phase 6 block
  appended at the end of the file).
- **Test files:** `rora-frontend/tests/visual/mobile-overview-phase6.spec.ts` (new).
- **Docs/report files:** `docs/reports/mobile_phase6_overview_report_2026-05-24.md` (new).
- **Backend files:** none.

---

## 5. Overview mobile layout strategy

`OverviewSection` calls `useMobileViewport()` (unconditionally, with all other hooks).
When `isPhone` is true the component returns a dedicated phone tree via
`renderPhoneOverview()` **before** the desktop/tablet `if (loading) / if (error) / return`
paths, exactly mirroring the Phase 4 `if (isPhone)` branch. The desktop/tablet render
tree, the tablet media-query effects, and `MAIN_TABLET_MEDIA_QUERY` are untouched; the
phone branch is mutually exclusive with the tablet branch (`< 600px` vs the tablet
min-width range).

All phone CSS lives in `main.css` inside a single new
`@media (max-width: 599.98px) { .main-shell-root.is-phone … }` block. The section fills
the already-padded shell stage (`height: 100%`), with a pinned header and an internal
scroll surface (`.main-overview-mobile-stage`) carrying dock-safe bottom padding.

## 6. Cockpit home strategy

One vertical scroll surface containing, in order:
1. Pinned header (kicker "Cockpit", title "Overview", Edit Slots button).
2. Summary chips — Total / Active / Deactivated / Unread — from the existing
   `aggregateCounts` and `totalUnreadCount` values. The Unread chip is visually
   emphasised when `totalUnreadCount > 0`.
3. The default/active verse primary card.
4. The slot/subaccount list (+ Deactivated subsection).

This avoids a flat dashboard grid: the card is a hero control surface, and the chips and
slot list stay dense but readable at 360px.

## 7. Default/active verse card strategy

The primary card reflects `selectedSubaccount` (which `pickInitialSelection` seeds to the
default/pinned verse). It renders:
- A banner-backed hero (from `profileBanner`) with avatar, verse title, and
  `UsernameWithBadge` (preserving backer-badge state).
- Tags: Default (`selectedIsDefault`), Pinned (`isPinned`), Deactivated (`state`), and an
  unread Signal/count tag (`slotBadgeConfig` / `extractBadgeTotal`).
- A metric row — Followers / Following / Posts / supplemental — from the same resolved
  counts the tablet widget uses (`resolvedFollowersCount`, `resolvedFollowingCount`,
  `selectedPostsCount`, `selectedSupplementalMetric`).
- Primary actions: **Open panel** (opens the drill-in), **Enter verse**
  (`promptEnterVerse`), and a kebab that opens the action sheet.

Tapping the hero is equivalent to **Open panel**.

## 8. Slot/subaccount list strategy

The desktop orbit/widgets are replaced on phone by a vertical list built from
`cockpit.visible + cockpit.overflow` (active) and `cockpit.deactivated` (a labelled
subsection). Each row shows:
- Avatar (or glyph fallback) with an unread **dot/count badge** (`slotBadgeConfig`).
- Verse identity (title + `@username`), aesthetic title styling preserved.
- DEFAULT / PIN tags.

Tapping a row calls the existing `setSelectedSubId(row.id)` and opens the panel drill-in,
so selection + drill-in use existing cockpit behavior. The selected row is highlighted.
Deactivated rows show their deactivation duration and are visually dimmed. No fabricated
slot tools were added; the orbit's overflow/deactivated semantics are preserved as list
sections.

## 9. Panel drill-in strategy

The drill-in is a `MobileBottomSheet` (body owns the scroll; `useBodyScrollLock` engaged).
It shows:
- Selected verse/subaccount identity (avatar, name, username+badge, Default tag).
- A deactivated note when `state === "deactivated"`.
- A horizontally-scrolling **panel rail** built from the existing `selectedPanels`,
  switching `selectedPanelKey` via the real handler.
- The panel body via a shared **`renderCockpitSurface()`** closure — the same JSX the
  desktop/tablet cockpit uses — covering: aesthetic native profile + post focus, the
  profile content tabs (posts/activity), the aesthetic activity surface, and
  `PanelDataSurface` (statePanelRegistry / content-packet rendering via
  `resolveCockpitDetailRenderer`). The desktop detail now calls the same closure, so there
  is no surface duplication and no contract drift.
- A footer with **Enter verse** and **Actions** shortcuts.

Phone CSS only neutralises the desktop fixed heights/overflow on the reused surfaces
(`aprof__scroll`, `main-overview-content-scroll`, etc.) inside
`.main-overview-mobile-panel-surface` and clamps media to `max-width: 100%`. No new panel
endpoints were added; `GET /overview/panel-data/:verseKey/:panelKey` and the
subaccount profile/content fetches are unchanged.

## 10. Pin/default/deactivate action strategy

A `MobileActionSheet` exposes:
- **Set as default** → existing `setDefault` (disabled when already default).
- **Pin / Unpin subaccount** → existing `togglePin`.
- **Deactivate** → opens the existing deactivate prompt (styled `is-destructive`).
- Plus **Open panel** and **Enter verse** conveniences.

The deactivate prompt itself is the existing `.main-modal-overlay` markup/handlers,
reused via a shared `renderDeactivatePrompt()` closure and made phone-safe (full width,
dock-safe, z-index above the dock). Busy/disabled states are preserved from the existing
handlers; no fake controls were added; no backend changes.

## 11. Activity/read controls strategy

Activity and read/read-all controls come through `renderCockpitSurface()` unchanged:
- The profile **Activity** content tab renders unread rows with a **Mark read** button
  (`markActivityRead` → `POST /verses/activity/read`).
- The aesthetic **Activity** surface keeps **Mark all read** / **Mark read**
  (`markAllActivityRead` → `POST /verses/activity/read-all`).
- `PanelDataSurface` activity shows item counts, unread totals, and unread styling.

These are made phone-safe via width/overflow overrides only; the calls and read semantics
are untouched. Unread badges read clearly at 360px (dot + count variants).

## 12. Subaccount profile/content strategy

Subaccount profile and content surfaces are the existing components
(`AestheticNativeProfileSurface`, `AestheticPostFocusSurface`, the profile content tabs,
`OverviewPostDetail`, `MediaCarousel`) rendered inside the drill-in. Phone CSS keeps cards
and media within the sheet width and removes the desktop fixed heights so content flows in
the sheet's own scroll. Actions (enter verse, create board, select post, toggle comments)
remain the real handlers.

## 13. Empty/loading/error strategy

- **Loading:** the phone branch renders a dock-safe centered `LoadingState` cockpit.
- **Error:** a dock-safe error card with the existing **Retry** (`loadCockpit`).
- **Empty cockpit** (no active or deactivated subaccounts): a centered card with a real
  **Browse verses** CTA routing to `/main/verses`.
- **Panel loading/empty/unavailable** states are inherited from the reused surfaces
  (`PanelDataSurface` fallbacks, content-tab empty copy).

All are black/glass, topbar-safe, dock-safe, and readable at 360px.

## 14. State/data ownership preserved

- The single `OverviewSection` owns all state; no MainContext duplication, nothing moved
  into MainShell.
- The existing `/rora/main/overview/poll` polling (visible/idle intervals, visibility
  handling) runs unchanged on phone.
- Active panel data, subaccount profile/content slices, aesthetic connections, comments,
  and aesthetic activity all use the existing fetchers.
- Pin/default/deactivate/slot-edit and activity read/read-all all use the existing
  handlers and endpoints.
- `statePanelRegistry` / content-packet rendering via `resolveCockpitDetailRenderer` /
  `resolveCockpitSlotRenderer` is preserved (the slot renderer is implicitly preserved on
  desktop; the phone list uses a lightweight avatar derived from the same profile data).

## 15. API changes

None. No new endpoints, no new request shapes, no mobile-only payloads. Every call routes
through the existing `axios`/Auth/CSRF behavior.

## 16. Backend changes

None.

## 17. Confirmation

- ✅ No backend files changed.
- ✅ No new API calls added.
- ✅ `MAIN_TABLET_MEDIA_QUERY` not modified.
- ✅ `index.css` / `App.css` not used for phone rules (all phone CSS in `main.css`,
  scoped under `@media (max-width: 599.98px) .main-shell-root.is-phone`).
- ✅ Desktop/tablet snapshots not updated.
- ✅ Pin/default/deactivate/read actions preserved (mapped to existing handlers).
- ✅ `statePanelRegistry` / content-packet contracts preserved (shared
  `renderCockpitSurface`).
- ✅ Auth/axios/CSRF/legal/session behavior unchanged.
- ✅ Phase 1/2/3/4/5 mobile tests still pass (see §18).

---

## 18. Tests added / run

**Added:** `rora-frontend/tests/visual/mobile-overview-phase6.spec.ts`

Covers (at 360×740, 390×844, 430×932 where viewport-parameterised):
1. `/main/overview` renders in phone mode (`data-main-phone`, topbar, dock).
2. Phone root marker active (`data-phone-overview-view="cockpit"`).
3. No horizontal overflow (doc/shell/section).
4. Cockpit home renders (summary chips + primary card).
5. Default/active verse primary card fits width.
6. Slot/subaccount cards fit width.
7. Unread/badge summary visible.
8. Primary actions above the dock.
9. Panel drill-in opens/closes (and toggles the `panel` view marker).
10. Pin/default/deactivate action sheet opens/closes with the real actions.
11. Deactivate flow opens phone-safe; edit-slots overlay opens phone-safe.
12. Activity panel + Mark-read control phone-safe.
13. Empty cockpit is dock-safe with a real CTA.

**Commands run / results:**

| Command | Result |
| --- | --- |
| `npx playwright test tests/visual/mobile-overview-phase6.spec.ts` | **9 passed** (360/390/430 cockpit, drill-in open/close, action sheet, deactivate flow, edit-slots, activity+read, empty cockpit) |
| `npx eslint src/main/sections/OverviewSection.jsx` | clean (0 errors) |
| `git diff --check` (Phase 6 files) | no new whitespace/EOF issues introduced by Phase 6 (the pre-existing `main.css` whitespace at lines 5993/5995/12908 is from earlier uncommitted work, not Phase 6) |
| `npx playwright test mobile-shell-phase1 / feed-phase2 / messages-phase3 / verses-phase4 / profile-phase5 / settings-phase5 / share-phase5` | **all passed** — no Phase 1–5 regressions |

Two iterations were needed on Phase 6 to fix the in-section bottom-sheet layering:
1. A tall drill-in sheet placed its close (X) under the topbar → capped the drill-in
   sheet height below the topbar.
2. The action-sheet "Cancel" sat under the bottom dock → elevated the Overview
   `.main-mobile-sheet-layer` to `z-index: 230` (the same fix Phase 3/4 already apply).

## 19. Tests not run and why

- Full desktop/tablet Overview visual snapshot suites (`tablet-layout.spec.ts`,
  `verses.spec.ts`, `owner-control-room.spec.ts`, etc.) carry pre-existing baseline images;
  Phase 6 did not change desktop/tablet render paths and **snapshots were not updated**.
  Any pre-existing snapshot drift is unrelated to Phase 6 and was left untouched per the
  lockdown rules.

## 20. Known risks

- The phone Overview is a parallel phone tree sharing the desktop closure state. The reused
  drill-in surfaces (`renderCockpitSurface`) are constrained for phone via CSS overrides
  only; an unusually tall aesthetic profile relies on the bottom-sheet's own scroll.
- The slot list uses a lightweight avatar derived from profile data rather than the orbit
  `resolveCockpitSlotRenderer` component (which is positioned for the orbit); identity,
  DEFAULT/PIN, and unread badges are preserved, but bespoke per-verse orbit glyphs are not
  re-rendered in the list.
- Deeper owned/slot management beyond the existing slot-edit overlay remains out of scope
  (consistent with Phase 4 deferrals).

## 21. Instructions for Phase 7 (Verse runtime + Channel Hub mobile hardening)

1. Phase 7 targets `/verse/:verseName/*`, the generic Verse runtime, and Channel Hub —
   these are the **Verse Runtime** surface, separate from the Main shell. Do not fold them
   into MainShell or reuse `.main-shell-root.is-phone` for runtime-only chrome.
2. Reuse the established phone patterns: `useMobileViewport` for the `isPhone` branch,
   `MobileBottomSheet`/`MobileActionSheet`/`MobileDrawer` primitives, `data-phone-*`
   route-state markers, dock/topbar/keyboard-safe padding, and `@media (max-width: 599.98px)`
   scoping. Verse runtime CSS lives in `verse.css` (not `index.css`/`App.css`).
3. Channel Hub mobile should mirror the Phase 3 messages stack-navigation pattern
   (list → thread → details), preserving realtime + polling fallback.
4. Keep it frontend-only unless a verified contract blocker proves otherwise; preserve
   recipe/block/region runtime contracts and predefined-verse sealing.
5. Final QA: re-run the full Phase 1–6 mobile spec set plus the new Phase 7 specs, verify
   share/deep-link/legal flows on phone, and confirm no desktop/tablet snapshot drift.
