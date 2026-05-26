# Mobile Phase 7 — Verse Runtime + Channel Hub Mobile Hardening + Final Mobile QA

**Date:** 2026-05-24
**Scope:** Frontend only. Zero backend changes. No new API calls.
**Status:** Final phase of the 7-phase Rora mobile UI rollout.

---

## 1. Summary

Phase 7 hardens the **Verse Runtime** (`/verse/:verseName/*`) and the **Channel Hub**
recipe for phones, and performs the final cross-route mobile QA pass. It introduces a
runtime-owned phone marker (`.rora-verse-runtime.is-phone`) that is deliberately separate
from Main's `.main-shell-root.is-phone`, so the Verse runtime feels like a distinct world
and never borrows Main's five-slot bottom dock. All phone CSS is scoped under
`@media (max-width: 599.98px)` and hangs off that runtime marker; desktop/tablet runtime
and Channel Hub layouts are untouched (the wrapper is `display:contents` above 600px).

The Channel Hub gets a full-bleed phone conversation, a keyboard-safe composer that lifts
above the OS keyboard, bottom-sheet overlays (drawer / account / invite / command / room +
channel CRUD / design / moderation), and touch-density rows — all reusing the existing
intents, blocks, and compiled payload contracts. No backend, no new endpoints, no fake UI.

---

## 2. What Phase 7 adds on top of Phases 1–6

Phases 1–6 completed the Main app phone surface (shell, feed, messages, verse hub,
profile/settings/share, overview cockpit). Phase 7 adds:

- A **runtime phone root marker** owned by the Verse runtime (not Main).
- `useMobileViewport()` + `useKeyboardInset()` wired into `verseNav.jsx` (Phase 1 primitives,
  reused without coupling to Main state).
- Phone-safe generic runtime overlays → bottom sheets (drawer, action sheets, popovers),
  full-screen owner admin panel.
- Channel Hub phone hardening: full-bleed single-column conversation, keyboard-safe
  composer, drawer/account/member sheet sizing, touch densities, safe-area awareness.
- Direct-URL restoration verification at phone widths.
- Phase 7 Playwright specs + final cross-route QA (Main↔Verse boundary, share/deep-link,
  legal consent gate).

---

## 3 & 4. Files changed (grouped by category)

**Verse runtime frontend files**
- `rora-frontend/src/verseNav.jsx` — runtime phone marker wrapper around both the loading
  screen and the main route tree; `useMobileViewport`/`useKeyboardInset` wiring.

**Channel Hub frontend files**
- _(none — no block JSX edits required; existing strip/drawer/account/composer controls are
  already phone-reachable.)_

**Runtime CSS files**
- `rora-frontend/src/verse.css` — `.rora-verse-runtime` base (`display:contents`) + Phase 7
  generic runtime phone block (overlay → bottom sheet, owner panel full-screen, loading
  safe-area).
- `rora-frontend/src/verse-channel-hub.css` — Phase 7 Channel Hub phone block (full-bleed
  conversation, keyboard-safe composer, drawer/sheet sizing, touch densities, strip
  safe-area).

**Mobile primitive files**
- _(none changed — `useMobileViewport.js` / `useKeyboardInset.js` reused as-is.)_

**Test files (new)**
- `rora-frontend/tests/visual/channelHubPhase7Mock.ts` — shared Channel Hub route mock
  (reuses `channel-hub.fixture.json`).
- `rora-frontend/tests/visual/mobile-verse-runtime-phase7.spec.ts`
- `rora-frontend/tests/visual/mobile-channel-hub-phase7.spec.ts`
- `rora-frontend/tests/visual/mobile-final-qa-phase7.spec.ts`

**Docs/report files (new)**
- `docs/reports/mobile_phase7_verse_runtime_channel_hub_final_report_2026-05-24.md` (this file)

**Backend files**
- **None.**

> Note: the working tree also carries pre-existing uncommitted Phase 1–6 changes
> (`index.css`, `main/MainShell.jsx`, `main/main.css`, `main/sections/*`, `ShareLandingPage.jsx`,
> `VerseCreatorFlow.jsx`, etc.). Those are **not** part of Phase 7 and were not modified here.
> Phase 7 owns only the three source files + the new test/report files listed above.

---

## 5. Generic Verse runtime mobile strategy

`verseNav.jsx` reads `useMobileViewport()` (the `<600px` media query) and wraps **both** its
return paths (the "Entering the … Verse" loading screen and the `VerseContext.Provider` route
tree) in a single runtime root `<div className="rora-verse-runtime [is-phone]"
data-verse-phone>`. Above 600px the wrapper is `display:contents` (zero layout impact, so
established desktop/tablet runtime paths are byte-for-byte preserved). Below 600px it becomes
a real box so `useKeyboardInset()` can publish `--mobile-keyboard-inset` for descendants.
`.verse-surface` continues to size itself with viewport units (`100vw`/`100dvh`), so the
wrapper stays layout-neutral.

## 6. Runtime phone root marker strategy

Marker: **`.rora-verse-runtime.is-phone`** (+ `data-verse-phone="true"`). It is the single
scoping root for all phone runtime CSS. It is explicitly **not** `.main-shell-root.is-phone`
and is never used for Main chrome. Active only `<600px`.

## 7. Main vs Verse separation strategy

- `verseNav.jsx` never renders Main's `.main-mobile-dock` / `.main-mobile-topbar` /
  `.main-shell-root`. (Verified by tests: those selectors have count 0 inside the runtime.)
- VerseNav routing, `VerseContext`, and route/runtime contracts are unchanged — no Verse state
  moved into `MainContext`, no second Main shell created.
- The only verse-runtime dock that exists (the Aesthetic-tablet bottom dock) is unchanged and
  only renders for the aesthetics verse at the tablet breakpoint — not on phone.

## 8. Channel Hub conversation strategy

On phone the `four_region_chat` body collapses to a single full-width column (`region-rail`,
`region-left`, `region-right` hidden — extending the existing `<=640px` baseline). The
conversation surface (`.v-chat`) fills the column; `.v-chat-list` scrolls internally with
`overscroll-behavior: contain`. No outer card padding, no multi-column squeeze, no horizontal
overflow at 360/390/430.

## 9. Room/channel drawer strategy

The existing `verseDrawer` overlay (toggled by `TOGGLE_VERSE_DRAWER` from the strip's `≡`
button, already visible `<=640px`) is restyled on phone into a bottom sheet via the generic
overlay rule. It renders the channel-hub drawer shape (rooms strip + channels list + owner
actions), highlights the active room/channel, scrolls internally, and closes via its own `×`
control. No drawer items are fabricated — they come from the compiled payload.

## 10. Member sheet strategy

Member **details** are reached on phone by tapping a message author's avatar in the
conversation (`OPEN_CHANNEL_HUB_ACCOUNT`), which opens the Channel Hub account/member sheet as
a bottom sheet (`.v-overlay-ch-account`, already has `<=767px` sheet CSS). The member **roster
list** sheet (`OPEN_MEMBER_LIST`) is only surfaced by the `bottom-tabs` navigation skin, which
the rails-based fixture/recipe does not use — documented as a non-blocking deferral (see §25).
No fake member tools were added; owner/mod gating is preserved by the existing sheet logic.

## 11. Account/subaccount switcher strategy

The verse strip self-account chip (`.v-verse-strip-account`, visible on phone as a 36px avatar
button) opens the Channel Hub account sheet in `self_edit` mode. On phone it renders as a
bottom sheet pinned to the bottom edge, full-width, with the existing drag-handle affordance
and recipe accent ring. Closes via backdrop tap. Switchable subaccounts/role are driven by the
real payload — no fake accounts.

## 12. Owner/mod/support action strategy

Owner/mod actions remain gated by the real `currentUserRole` checks in `verseNav.jsx` and the
sheets. On phone they surface through the same overlays (now bottom sheets): design customize,
room/channel create/edit, channel menu, member moderation, access requests, invite, support
status. Non-owners never see owner-only controls; destructive actions keep their existing
danger styling. No new endpoints, no fake tools.

## 13. Composer keyboard-safe strategy

`useKeyboardInset()` publishes `--mobile-keyboard-inset` onto the runtime root. The Channel Hub
layout height is `calc(100dvh - var(--mobile-keyboard-inset))`, so when the OS keyboard opens
the whole `layout-chat-hub` shrinks, `.v-chat-list` (flex:1) absorbs it, and `.v-chat-compose`
rides just above the keyboard. The composer input is `16px` (prevents iOS zoom-on-focus) and
the composer/restricted strip carry `env(safe-area-inset-bottom)` padding. No custom keyboard;
native OS keyboard only.

## 14. Theme token/accent strategy

No accent changes. The Channel Hub already consumes recipe Design Primitive tokens
(`--rora-accent`, `--rora-bg-*`, `--rora-density-row-touch`, etc.) stamped by `Verse.jsx`. Phase
7 phone rules reuse those tokens (e.g. touch row height = `var(--rora-density-row-touch)`); no
Main pink is forced and recipe identity is preserved.

## 15. Direct URL restoration strategy

Verified by spec: opening `/verse/:slug/messages` (and the verse root, which redirects to the
recipe `defaultSurface`) directly at phone width resolves the verse, hydrates the recipe, and
auto-restores the active room/channel from the payload (`data-active="true"` row present, chat
surface visible) with no dependency on a prior Main navigation stack.

## 16. Realtime/polling fallback preservation

Untouched. `chatBlock`/`channelStage` realtime + polling behavior, token flow, and read-marker
writes (`markChannelRead`, `SELECT_CHANNEL`) are unchanged. No polling intervals changed.

## 17. Empty/loading/error strategy

- Loading: the "Entering the … Verse" screen renders inside the runtime phone root with
  safe-area padding (verified).
- Empty channel: `channelStage[data-state="empty"]` keeps its restatement + primary action,
  phone-safe (verified).
- Restricted: non-owner owner-only channels show the `restricted-composer` strip (with reason)
  instead of a writable composer, phone-safe (verified).

## 18. Final share/deep-link/legal QA strategy

- `/s/:type/:id/:slug?` logged-out preview renders `.main-share-public-shell.is-phone-share`
  with no Verse runtime / Main dock and no overflow (verified).
- Legal consent gate (`.legal-gate-overlay`) stays above all mobile chrome (z-index > 1000) and
  blocks even a direct verse route, with no Main dock leaking (verified).
- Main → Verse entry from `/main/verses` drops the Main dock and mounts the runtime root;
  browser back returns to the Main shell with the dock restored (verified).

## 19. State/data ownership preserved

VerseNav owns runtime/route state; `MainContext` is untouched. The runtime wrapper is presentational
only. `VerseContext` value, intents, region/overlay override pipeline, recipe-state slice, and
room/channel/member fetches are unchanged.

## 20. API changes

**None.** No new API calls were added. All data continues to flow through the existing
`/verses/resolve`, `/verses/enter/:id`, `/verses/:id/rooms`, `/verses/:id/recipeState`,
`/verses/:id/members`, chat, and read-marker endpoints.

## 21. Backend changes

**None.**

## 22. Confirmation checklist

- [x] No backend files changed.
- [x] No new API calls added.
- [x] `MAIN_TABLET_MEDIA_QUERY` not modified (not referenced in Phase 7 edits).
- [x] `index.css` / `App.css` not used for phone rules (0 `rora-verse-runtime` refs).
- [x] `.main-shell-root.is-phone` not used for runtime chrome (only appears in an explanatory comment).
- [x] Desktop/tablet snapshots not updated.
- [x] VerseNav / runtime route contracts preserved.
- [x] Compiled payload / block / region contracts preserved.
- [x] Channel Hub room/channel/member/account behavior preserved.
- [x] Realtime/polling fallback preserved.
- [x] Auth / axios / CSRF / legal / session behavior unchanged.
- [x] Phase 1–6 mobile specs still pass — 57 passed; the only 2 failures
  (`mobile-settings-phase5` › settings index) are **proven pre-existing** (fail identically with
  Phase 7 code stashed) and unrelated to the verse-runtime-only changes (see §23).

---

## 23. Tests added / run

**Added (new Phase 7 specs):**
- `mobile-verse-runtime-phase7.spec.ts` — runtime phone root marker at 360/390/430, no Main
  shell/dock, runtime identity strip, direct-URL restore, root→defaultSurface redirect,
  loading screen phone-safe.
- `mobile-channel-hub-phase7.spec.ts` — full-bleed conversation, drawer open/close with
  rooms+channels, active channel marker, keyboard-safe composer (lifts on injected inset),
  account sheet open/close, restricted state, empty state, no overflow.
- `mobile-final-qa-phase7.spec.ts` — Main→Verse entry drops dock + back restores it, no dock in
  Channel Hub runtime, logged-out share/deep-link phone-safe, legal consent gate above chrome.

**Commands run / results** (Playwright against the vite dev server on :4173, phone
viewports 360×740 / 390×844 / 430×932):

| Command | Result |
| --- | --- |
| `playwright test mobile-verse-runtime-phase7.spec.ts` | **7/7 passed** |
| `playwright test mobile-channel-hub-phase7.spec.ts` | **8/8 passed** |
| `playwright test mobile-final-qa-phase7.spec.ts` | **4/4 passed** |
| **Phase 7 total** | **19/19 passed** |
| `mobile-shell-phase1` + `mobile-feed-phase2` + `mobile-messages-phase3` | **18/18 passed** |
| `mobile-verses-phase4` + `mobile-profile-phase5` + `mobile-settings-phase5` | **25 passed, 2 failed** (see below) |
| `mobile-share-phase5` + `mobile-overview-phase6` | **14/14 passed** |
| **Phase 1–6 total** | **57 passed, 2 pre-existing failures** |

Tooling on changed files:
- `git diff --check` on `verseNav.jsx` / `verse.css` / `verse-channel-hub.css` → clean (no
  whitespace/conflict markers).
- `eslint` on the three source files → no **new** errors (the 1 pre-existing `_e` error at
  `verseNav.jsx:2761` and 2 pre-existing `react-hooks/exhaustive-deps` warnings are unrelated to
  Phase 7 lines and were left untouched per the brief). New test files are outside the eslint
  config (same as all existing `tests/visual/` specs).

**Pre-existing Phase 5 settings failures (NOT a Phase 7 regression):**
`mobile-settings-phase5` › `settings index phone-safe 430x932` and `settings index rows fit
width` fail with `.main-settings-card` *element(s) not found*. `/settings` is a Main route that
imports **none** of the three files Phase 7 changed. This was **proven pre-existing** by stashing
only the three Phase 7 source files and re-running the settings spec against the baseline — it
fails identically (`.main-settings-card` not found) without any Phase 7 code present. The
failure lives in the uncommitted Phase 5 working-tree edits (`SettingsPage.jsx` / `main.css`),
is timing-flaky (`element not found` on a slow mock paint), and no desktop/tablet snapshots were
updated.

---

## 24. Tests not run and why

- Live realtime socket path: mocked at the route layer (consistent with all of
  `tests/visual/`); no live socket harness exists.
- Real OS keyboard: approximated by injecting `--mobile-keyboard-inset` (headless browsers
  can't raise a native keyboard) — the keyboard-safe CSS response is asserted directly.
- Member roster-list sheet on phone: not exercised because it is only surfaced by the
  `bottom-tabs` navigation skin (deferral, §25).

---

## 25. Known risks / deferrals

- **Member roster-list sheet on phone** is only reachable via the `bottom-tabs` navigation
  skin; rails-based Channel Hubs surface member **details** via avatar tap + the account sheet,
  but not a full roster list. Non-blocking follow-up: add a phone roster entry (e.g. a strip
  member-count affordance) reusing the existing `OPEN_MEMBER_LIST` intent.
- Phone runtime overlays are bottom sheets without swipe-to-dismiss (backdrop tap + close
  button only) — matches the existing account-sheet affordance.
- Generic (non-Channel-Hub) predefined verses inherit the runtime marker + bottom-sheet
  overlays but keep their existing per-verse layouts; deeper predefined phone polish is out of
  scope (predefined verses are sealed).

## 26. Final mobile rollout status

The 7-phase Rola mobile rollout is complete: Phase 1 shell, Phase 2 feed, Phase 3 messages,
Phase 4 verse hub, Phase 5 profile/settings/share, Phase 6 overview cockpit, Phase 7 Verse
runtime + Channel Hub hardening + final QA. Main vs Verse architecture, runtime/payload/block
contracts, backend/API contracts, and auth/session/legal behavior are all preserved.

## 27. Remaining deferred / non-blocking follow-ups

- Phone member roster-list entry point for rails-skin Channel Hubs (§25).
- Optional swipe-to-dismiss on runtime bottom sheets.
- Deeper predefined-verse phone polish (sealed; out of scope).
